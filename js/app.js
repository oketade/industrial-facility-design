// ---------------------------------------------------------------------------
// js/app.js — participant app controller: screens, join form, challenge HUD,
// live scoring, site tour, submission and leaderboard.
// ---------------------------------------------------------------------------
import { BUILDINGS, BUILDING_BY_ID } from './data/buildings.js';
import { TOUR } from './data/site.js';
import { scoreLayout, validateLayout } from './game/scoring.js';
import * as api from './net/api.js';
import { renderLeaderboard, podiumHTML, esc } from './ui/leaderboard.js';
import { scoreDockHTML } from './ui/scorecard.js';
import { showPhoneResult } from './ui/ceremony.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

// ---------- persistent per-device state (best effort) ----------
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* blocked */ } },
};
let profile = store.get('ifd.profile', null);      // { name, mode, members }
let session = null;
let sessionReady;                                   // resolves once the first session info has arrived
const sessionReadyP = new Promise(r => { sessionReady = r; });
let result = scoreLayout({});
let ui = null;                                     // challenge UI, created lazily
let boardUnsub = null;
// Free play (#practice): anyone can design on their own, without an admin or a round.
// Uses its own draft and best score, never the challenge profile, room or submissions.
let free = false;
const draftKey = () => (free ? 'ifd.freeDraft' : 'ifd.draft');
const submittedKey = () => `ifd.submitted.${session?.id || 'none'}`;
const mySubmission = () => (session && !free ? store.get(submittedKey(), null) : null);

// =====================================================================
// Screens + hash routing
// =====================================================================
function show(name) {
  free = name === 'practice';
  const screen = free ? 'challenge' : name;
  $$('.screen').forEach(s => s.classList.toggle('active', s.id === `screen-${screen}`));
  if (screen === 'challenge') enterChallenge();
  if (name === 'board') enterBoard(); else { boardUnsub?.(); boardUnsub = null; }
  if (location.hash !== `#${name}`) history.replaceState(null, '', `#${name}`);
  syncRoom();
}
function route() {
  if (expired) return;
  const h = location.hash.slice(1);
  if (h === 'challenge' && profile) show('challenge');
  else if (h === 'practice') show('practice');
  else if (h === 'board') show('board');
  else show('home');
}
window.addEventListener('hashchange', route);
document.addEventListener('click', e => {
  const b = e.target.closest('[data-goto]'); if (!b) return;
  location.hash = b.dataset.goto;
});

function toast(msg, bad = false) {
  const t = $('#toast'); t.textContent = msg; t.classList.toggle('bad', bad); t.classList.add('show');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.remove('show'), 3200);
}

// =====================================================================
// Home: join form + session badge
// =====================================================================
const form = $('#join-form');
/** Which play modes the current session allows: 'both' | 'team' | 'solo'. */
const sessionPlayMode = () => session?.play_mode || 'both';
const effectiveMode = () => (sessionPlayMode() === 'both' ? profile?.mode || 'solo' : sessionPlayMode());
function syncPlayModeLock() {
  const pm = sessionPlayMode();
  for (const r of form.querySelectorAll('input[name=mode]')) {
    const allowed = pm === 'both' || r.value === pm;
    r.disabled = !allowed; r.closest('label').classList.toggle('disabled', !allowed);
    if (!allowed && r.checked) form.querySelector(`input[name=mode][value=${pm}]`).checked = true;
  }
  $('#mode-note').textContent = pm === 'solo' ? 'This round is solo only.' : pm === 'team' ? 'This round is teams only.' : '';
  syncModeFields();
}
function syncModeFields() {
  const solo = form.mode.value === 'solo';
  $('#name-label').textContent = solo ? 'Your nickname' : 'Team name';
  $('#team-name').placeholder = solo ? 'e.g. Alex' : 'e.g. Steel Planners';
  $('#members-field').hidden = solo;
}
form.addEventListener('change', syncModeFields);
if (profile) {
  form.mode.value = profile.mode; $('#team-name').value = profile.name; $('#team-members').value = profile.members || '';
}
syncModeFields();
// The button stays "Loading…" until this script runs: tapping it earlier used to send
// the form as a plain page load and lose the session code.
$('#join-btn').disabled = false;
$('#join-btn').innerHTML = 'Start challenge <span aria-hidden="true">→</span>';
form.addEventListener('submit', e => {
  e.preventDefault();
  const name = $('#team-name').value.trim();
  if (!name) { $('#team-name').focus(); return; }
  profile = { name: name.slice(0, 30), mode: form.mode.value, members: form.mode.value === 'team' ? $('#team-members').value.trim() : '', sid: session?.id || null };
  if (window.__sfxUnlock) window.__sfxUnlock();
  store.set('ifd.profile', profile);
  location.hash = 'challenge';
});

function renderSessionBadge() {
  const b = $('#session-badge');
  b.className = 'session-badge';
  let text;
  if (!api.online) { b.classList.add('offline'); text = 'Offline demo mode — results stay on this device'; }
  else if (!session) text = 'Waiting for the admin to start a session';
  else {
    b.classList.add(session.status);
    const kind = api.kindLabel(session).toUpperCase();
    text = `${kind} · ` + ({ lobby: `${session.name}: join now, the admin starts the round soon`,
             open: `${session.name}: submissions are OPEN`,
             closed: `${session.name}: submissions closed` }[session.status] || session.name);
  }
  b.querySelector('span:last-child').textContent = text;
}

// ---------- session links: each session has its own join link (?s=CODE) ----------
const linkCode = () => new URLSearchParams(location.search).get('s');
function setLinkCode(s) {
  const q = new URLSearchParams(location.search);
  q.set('s', api.joinCode(s));
  history.replaceState(null, '', `${location.pathname}?${q}${location.hash}`);
}
let expired = false;

api.watchSession(s => {
  const prev = session, firstLoad = !sessionLoaded;
  if (expired) return;
  // Opening an old session's link: that round is over, nothing to join.
  if (firstLoad && s && linkCode() && linkCode() !== api.joinCode(s)) {
    expired = true;
    $('#expired').hidden = false;
    $$('.screen').forEach(el => el.classList.remove('active'));
    return;
  }
  if (s && linkCode() && linkCode() !== api.joinCode(s)) setLinkCode(s);   // presenter reset while this page was open
  // New session = fresh start: everyone enters a team name again.
  if (profile && s) {
    if (!profile.sid) { profile.sid = s.id; store.set('ifd.profile', profile); }
    else if (profile.sid !== s.id) {
      profile = null;
      store.set('ifd.profile', null);
      $('#dlg-brief').open && $('#dlg-brief').close();
      $('#dlg-submit').open && $('#dlg-submit').close();
      if (!['#home', '', '#practice'].includes(location.hash)) location.hash = 'home';
      if (!firstLoad) toast('New round! Enter your team name to join.');
    }
  }
  session = s;
  sessionLoaded = true;
  sessionReady();
  renderSessionBadge();
  syncPlayModeLock();
  if (ui?.placement) {
    checkDraftSession();
    if (api.isChallenge(prev) !== api.isChallenge(s) || prev?.id !== s?.id) renderScorePanel();
    refreshSubmitState();
  }
  if (ui && !free && prev?.id === s?.id && prev?.status && prev.status !== s?.status && s?.status === 'open') toast('Submissions are now open!');
  const boardActive = $('#screen-board').classList.contains('active');
  if (boardActive && (prev?.id !== s?.id || prev?.revealed !== s?.revealed)) enterBoard();
  if (s?.revealed && !prev?.revealed) celebrateIfNeeded();
  tickTimer();
  syncRoom();
});

// =====================================================================
// Waiting room: in every round everyone waits here until the presenter
// presses Start; then all screens switch to the site at the same moment.
// The "in the room" list is live presence (see api.joinRoom), not stored.
// =====================================================================
let sessionLoaded = false;
const deviceKey = (() => {
  let k = store.get('ifd.deviceKey', null);
  if (!k) { k = Math.random().toString(36).slice(2, 10); store.set('ifd.deviceKey', k); }
  return k;
})();
let room = null, roomSid = null, roomList = [], roomSent = '', roomTimer = 0, wasWaiting = false;
const seenInRoom = new Set();
const onChallengeScreen = () => $('#screen-challenge').classList.contains('active');
/** A round the presenter has not started yet (or, online, no session exists yet). */
const mustWait = () => !free && Boolean(profile) && sessionLoaded && (session ? session.status === 'lobby' : api.online);
const myRoomState = () => (mySubmission() ? 'submitted' : mustWait() ? 'waiting' : 'designing');

function syncRoom() {
  const active = !$('#screen-home').classList.contains('active');
  const sid = active && !free && profile && session ? session.id : null;
  // Live race on the presenter screen: current score (never in a secret round).
  const live = () => (session && !api.isChallenge(session) && session.status !== 'lobby' ? {
    score: result.total,
    bd: Object.fromEntries(result.criteria.map(c => [c.id, c.score])),
    pen: result.penaltyTotal,
  } : { score: null });
  const info = () => ({ name: profile.name, mode: effectiveMode(), state: myRoomState(), placed: result.placed, ...live() });
  if (sid !== roomSid) {
    room?.leave(); room = null; roomSid = sid; roomList = []; seenInRoom.clear();
    if (sid) {
      const first = info(); roomSent = JSON.stringify(first);
      room = api.joinRoom(sid, { key: deviceKey, ...first }, list => { roomList = list; renderWaiting(); });
    }
  } else if (room) {
    // Send changes (state, buildings placed) at most about once a second.
    const next = JSON.stringify(info());
    if (next !== roomSent) {
      clearTimeout(roomTimer);
      roomTimer = setTimeout(() => { roomSent = JSON.stringify(info()); room?.update(info()); }, 800);
    }
  }
  renderWaiting();
}

function renderWaiting() {
  const wait = mustWait() && onChallengeScreen();
  $('#waiting').hidden = !wait;
  if (wait) {
    $('#wait-name').textContent = profile.name;
    $('#wait-kind').textContent = session ? `${session.name} · ${api.kindLabel(session)}` : 'Challenge';
    $('#wait-msg').textContent = session ? `Waiting for the admin to start the ${api.kindLabel(session).toLowerCase()}…` : 'Waiting for the admin to open the session…';
    const me = profile.name.trim().toLowerCase();
    const list = roomList.some(m => m.name.trim().toLowerCase() === me) ? roomList : [{ name: profile.name, mode: effectiveMode() }, ...roomList];
    $('#wait-count').textContent = `${list.length} joined`;
    $('#wait-list').innerHTML = list.map(m => {
      const k = m.name.trim().toLowerCase();
      const isNew = !seenInRoom.has(k); seenInRoom.add(k);
      return `<li class="${k === me ? 'me' : ''}${isNew ? ' new' : ''}">${esc(m.name)}${m.mode === 'solo' ? '<small>solo</small>' : ''}</li>`;
    }).join('');
  }
  const started = profile && session && session.status !== 'lobby';     // not: profile cleared by a new session
  if (wasWaiting && !wait && started && onChallengeScreen() && ui?.placement) onChallengeStart();
  wasWaiting = wait;
}

function onChallengeStart() {
  toast(`🚀 The ${api.kindLabel(session).toLowerCase()} has started. Good luck!`);
  ui.world.views.overview();
  if (!store.get(briefKey(), false)) openBrief();
  else if (!store.get('ifd.toured', false) && !Object.keys(ui.placement.getLayout()).length) startTour();
}

// ---------- Auto-submit when the timer reaches 0:00 ----------
// Fires ~3 s before the end so it arrives in time (the database also allows a
// 10 s grace period). Teams that already submitted are not affected.
let autoTried = null;
async function autoSubmit() {
  if (!session || autoTried === session.id || mySubmission() || !ui?.placement || !profile) return;
  const layout = ui.placement.getLayout();
  if (!Object.keys(layout).length) return;            // nothing placed: nothing to submit
  autoTried = session.id;
  if ($('#dlg-submit').open) $('#dlg-submit').close();
  try {
    const mode = effectiveMode();
    const saved = await api.submitDesign({ session, team: profile.name, mode, members: mode === 'team' ? profile.members : '', layout, result: scoreLayout(layout) });
    store.set(submittedKey(), { id: saved.id, total: saved.total, auto: true });
    refreshSubmitState(); syncRoom();
    toast('⏱ Time is up! Your layout was submitted automatically.');
  } catch (err) {
    toast(/already submitted/i.test(err.message) ? 'Your team\'s design was already submitted (from another device).' : `Automatic submit failed: ${err.message}`, true);
  }
}

// A new session starts from an empty site.
function checkDraftSession() {
  if (free || !session || !ui?.placement) return;
  const sid = store.get('ifd.draftSid', null);
  if (sid && sid !== session.id) {
    store.set('ifd.draftSid', session.id);
    if (Object.keys(ui.placement.getLayout()).length) {
      ui.placement.reset({ force: true });
      toast('New round: start from an empty site!');
    }
  } else if (!sid) store.set('ifd.draftSid', session.id);
}

// ---------- countdown (topbar + home badge) ----------
const fmtTime = ms => { const t = Math.ceil(ms / 1000); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
let lastLeft = null;
function tickTimer() {
  const el = $('#timer-chip');
  const left = !free && session?.status === 'open' ? api.timeLeft(session) : null;
  if (left == null) { el.hidden = true; lastLeft = null; return; }
  el.hidden = false;
  el.querySelector('b').textContent = left > 0 ? fmtTime(left) : '0:00';
  el.classList.toggle('urgent', left > 0 && left <= 60000);
  el.classList.toggle('over', left === 0);
  const raw = new Date(session.ends_at).getTime() - Date.now();
  if (raw <= 3000 && raw > -8000 && session.status === 'open') autoSubmit();
  if (lastLeft != null) {
    if (lastLeft > 60000 && left <= 60000) toast('⏱ One minute left!');
    if (lastLeft > 0 && left === 0) {
      if (mySubmission()?.auto) toast('⏱ Time is up! Your layout was submitted automatically.');
      else if (!mySubmission()) toast('⏱ Time is up!', true);
      refreshSubmitState();
    }
  }
  lastLeft = left;
}
setInterval(tickTimer, 250);

// =====================================================================
// Challenge screen
// =====================================================================
async function enterChallenge() {
  if (!profile && !free) { location.hash = 'home'; return; }
  $('#chip-name').textContent = free ? 'Free play' : profile.name;
  $('#chip-mode').textContent = free ? 'PRACTICE' : effectiveMode() === 'solo' ? 'SOLO' : 'TEAM';
  document.body.classList.toggle('free-play', free);
  if (ui?.placement) {
    if (ui.free !== free) {                              // switched between free play and the challenge
      ui.free = free;
      ui.placement.setReadOnly(false);
      await ui.placement.setLayout(store.get(draftKey(), {}), { silent: true });
      onLayoutChange(ui.placement.getLayout());
      checkDraftSession();
      renderScorePanel();
      if (free) toast('🎯 Free play: design freely, your best score is kept on this device.');
    }
    ui.world.requestRender(); return;
  }
  if (ui) return;

  ui = { building: true };
  try {
    // Load the 3D engine only when needed: the home screen stays light and fast.
    const [{ createWorld }, { buildCampus }, { createPlacement }] = await Promise.all([
      import('./scene/world.js'), import('./scene/campus.js'), import('./game/placement.js')]);
    const container = $('#viewport');
    const world = createWorld(container);
    const campus = buildCampus(world);
    const placement = createPlacement(world, container, {
      onChange: onLayoutChange,
      onSelect: onSelectBuilding,
      onMode: onPlacementMode,
    });
    ui = { world, campus, placement, tourIndex: -1, free };
    buildCatalogue();
    bindChallengeControls();
    await placement.ready;
    await placement.setLayout(store.get(draftKey(), {}), { silent: true });
    onLayoutChange(placement.getLayout());
    checkDraftSession();
    $('#loading').classList.add('done');
    world.views.overview();
    await Promise.race([sessionReadyP, new Promise(r => setTimeout(r, 8000))]);
    wasWaiting = mustWait();
    if (free) { if (!store.get('ifd.toured', false) && !Object.keys(placement.getLayout()).length) startTour(); else toast('🎯 Free play: design freely, your best score is kept on this device.'); }
    else if (wasWaiting) renderWaiting();                    // brief + tour come when the presenter presses Start
    else if (!store.get(briefKey(), false)) openBrief();
    else if (!store.get('ifd.toured', false) && !Object.keys(placement.getLayout()).length) startTour();
  } catch (err) {
    console.error(err);
    $('#loading').innerHTML = `<div style="max-width:420px;text-align:center;padding:20px">
      <b>The 3D view could not start.</b><br><span class="muted">${esc(err.message)}</span><br><br>
      Try a recent Chrome, Edge, Safari or Firefox with WebGL enabled.</div>`;
    ui = null;
  }
}

function buildCatalogue() {
  const ul = $('#catalogue');
  ul.innerHTML = BUILDINGS.map(b => `
    <li class="bcard" data-id="${b.id}" tabindex="0" role="button" aria-label="Place ${esc(b.name)}">
      <div class="bicon" style="background:${b.color}"><span style="aspect-ratio:${b.w}/${b.d}"></span></div>
      <div><div class="bname">${esc(b.name)}</div><div class="bmeta">${b.w} × ${b.d} m</div></div>
      <span class="bstate">PLACE</span>
      <p class="bdesc">${esc(b.desc)}</p>
    </li>`).join('');
  let lastPointer = 'mouse';
  for (const li of $$('.bcard', ul)) {
    const id = li.dataset.id;
    li.addEventListener('pointerdown', e => {
      lastPointer = e.pointerType;
      if (e.pointerType === 'mouse' && e.button === 0 && !ui.placement.getLayout()[id]) {
        e.preventDefault();
        ui.placement.startPlacing(id, { fromCard: true });
      }
    });
    li.addEventListener('click', () => {
      const placed = ui.placement.getLayout()[id];
      if (placed) { ui.placement.select(id); ui.placement.focusSelected(); return; }
      if (lastPointer !== 'mouse') ui.placement.startPlacing(id);
    });
    li.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); lastPointer = 'keyboard'; li.click(); } });
  }
}

function onPlacementMode(mode, id) {
  $$('.bcard').forEach(li => li.classList.toggle('placing', mode === 'placing' && li.dataset.id === id));
  const hint = $('#hint');
  if (mode === 'placing') {
    const touch = matchMedia('(pointer: coarse)').matches;
    hint.textContent = touch ? `Tap the map to place the ${BUILDING_BY_ID[id].short}` :
      `Drop or click on the map to place the ${BUILDING_BY_ID[id].short} · R rotates · Esc cancels`;
    hint.hidden = false;
    setSheet(false);
    if (isSheet()) setDock(false, { remember: false });   // phones: keep the map clear while placing
  } else hint.hidden = true;
}

function onSelectBuilding(id) {
  $$('.bcard').forEach(li => li.classList.toggle('selected', li.dataset.id === id));
  const bar = $('#sel-bar');
  $('#tb-rotate').disabled = $('#tb-remove').disabled = !id;
  if (!id) { bar.hidden = true; return; }
  const def = BUILDING_BY_ID[id];
  $('#sel-swatch').style.background = def.color;
  $('#sel-name').textContent = def.name;
  renderSelIssue();
  bar.hidden = false;
  hideTour();
}
function renderSelIssue() {
  const id = ui?.placement?.selected; if (!id) return;
  const iss = result.issues[id] || [];
  const el = $('#sel-issue');
  el.textContent = iss.length ? `⚠ ${iss[0]}${iss.length > 1 ? ` (+${iss.length - 1})` : ''}` : '✓ Valid position · drag to move';
  el.classList.toggle('ok', !iss.length);
}

function onLayoutChange(layout) {
  store.set(draftKey(), layout);
  if (session && !free) store.set('ifd.draftSid', session.id);
  const prev = result.total;
  result = scoreLayout(layout);
  if (free && result.complete && result.canSubmit) {
    const best = store.get('ifd.freeBest', null);
    if (!best || result.total > best.total) {
      store.set('ifd.freeBest', { total: result.total, layout, at: Date.now() });
      if (best) toast(`🎯 New personal best: ${result.total}!`);
    }
  }
  ui.placement.setIssues(result.issues);
  ui.campus?.setBlockedRoads(validateLayout(layout).roadHits.map(([, road]) => road));
  renderScoreChip(prev !== result.total);
  // Catalogue states
  $('#placed-count').textContent = `${result.placed}/${BUILDINGS.length}`;
  for (const li of $$('.bcard')) {
    const id = li.dataset.id, placed = Boolean(layout[id]), bad = (result.issues[id] || []).length > 0;
    const st = li.querySelector('.bstate');
    st.textContent = !placed ? 'PLACE' : bad ? 'FIX' : '✓';
    st.className = `bstate ${placed ? (bad ? 'err' : 'ok') : ''}`;
    li.classList.toggle('bad', bad);
  }
  renderScorePanel();
  renderSelIssue();
  renderStepper();
  refreshSubmitState();
  syncRoom();
}

const hideScore = () => !free && api.resultsHidden(session);
function renderScoreChip(bump = false) {
  const chip = $('#score-chip');
  const hidden = hideScore();
  chip.classList.toggle('hidden-score', hidden);
  chip.querySelector('.lbl').textContent = hidden ? 'Guide' : 'Score';
  $('#score-val').textContent = hidden ? '🔒' : Math.round(result.total);
  chip.querySelector('.max').textContent = hidden ? '' : '/100';
  if (bump && !hidden) {
    for (const el of [chip, $('#score-dock')]) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  }
}

// ---------- right-hand score dock (collapsible, remembers its state) ----------
const dockCrit = new Set(store.get('ifd.dockCrit', ['flow', 'g0']));
function renderScorePanel() {
  const hidden = hideScore();
  const { head, body } = scoreDockHTML(result, ui?.placement?.getLayout() || {}, { hidden, open: dockCrit });
  $('#dock-head-main').innerHTML = head;
  const b = $('#dock-body'), keep = b.scrollTop;
  b.innerHTML = body;
  b.scrollTop = keep;
  $('#score-dock').classList.toggle('challenge', hidden);
  renderScoreChip();
}
function setDock(open, { remember = true } = {}) {
  $('#score-dock').classList.toggle('collapsed', !open);
  document.body.classList.toggle('dock-collapsed', !open);     // desktop: 3D view widens
  $('#dock-head').setAttribute('aria-expanded', String(open));
  $('#score-chip').classList.toggle('open', open);
  if (remember) store.set('ifd.dockOpen', open);
}
const dockIsOpen = () => !$('#score-dock').classList.contains('collapsed');
function bindDock() {
  $('#dock-head').addEventListener('click', () => setDock(!dockIsOpen()));
  $('#score-chip').addEventListener('click', () => setDock(!dockIsOpen()));
  const body = $('#dock-body');
  body.addEventListener('toggle', e => {
    const d = e.target.closest?.('details[data-id]'); if (!d) return;
    d.open ? dockCrit.add(d.dataset.id) : dockCrit.delete(d.dataset.id);
    store.set('ifd.dockCrit', [...dockCrit]);
  }, true);
  body.addEventListener('click', e => {
    const li = e.target.closest('li[data-place], li[data-focus]'); if (!li || !ui?.placement) return;
    if (li.dataset.place) { ui.placement.startPlacing(li.dataset.place); if (isSheet()) setDock(false, { remember: false }); }
    else { ui.placement.select(li.dataset.focus); ui.placement.focusSelected(); }
  });
  setDock(store.get('ifd.dockOpen', true), { remember: false });
  // Desktop: Submit sits at the bottom of the score panel. Phones: in the bottom sheet.
  const mq = matchMedia('(max-width: 760px)');
  const placeFooter = () => {
    const foot = $('.panel-footer');
    (mq.matches ? $('#panel') : $('#dock-foot')).appendChild(foot);
  };
  mq.addEventListener('change', placeFooter);
  placeFooter();
}

function currentStage() {
  if (mySubmission()) return 4;
  if (result.complete) return 3;
  if (result.placed > 0) return 2;
  return 1;
}
function renderStepper() {
  const s = currentStage();
  for (const li of $$('#stepper li')) {
    const n = Number(li.dataset.stage);
    li.classList.toggle('done', n < s);
    li.classList.toggle('current', n === s);
  }
}

// ---------- My design: once submitted, the layout stays on screen but is view-only ----------
function applyLock() {
  const locked = Boolean(mySubmission());
  if (ui.placement.readOnly !== locked) {
    ui.placement.setReadOnly(locked);
    if (locked && isSheet()) { setDock(false, { remember: false }); setSheet(false); }   // phone: show the design itself
  }
  document.body.classList.toggle('locked', locked);
  $('#locked-banner').hidden = !locked || !onChallengeScreen();
}

function refreshSubmitState() {
  if (!ui?.placement) return;
  applyLock();
  const btn = $('#btn-submit'), note = $('#submit-note');
  const mine = mySubmission();
  let msg = '', warn = false, enabled = false, label = 'Submit design';
  if (free) {
    const best = store.get('ifd.freeBest', null);
    msg = best ? `Free play · your best: ${best.total} (this device only)` : `Free play · place all ${BUILDINGS.length} facilities to set your best score.`;
    label = '↺ Load my best'; enabled = Boolean(best) && best.total > result.total;
    btn.disabled = !enabled; btn.textContent = label; note.textContent = msg; note.classList.remove('warn');
    renderStepper();
    return;
  }
  const timeUp = session?.status === 'open' && api.timeLeft(session) === 0;
  if (mine) {
    msg = (mine.auto ? 'Submitted automatically at 0:00 ✓ ' : 'Submitted ✓ ') + (api.resultsHidden(session) ? 'Results are revealed at the end.' : `${mine.total} pts. Results after the reveal.`);
    if (session?.revealed) { label = 'View results'; enabled = true; } else { label = 'Submitted ✓'; enabled = false; }
  }
  else if (session?.revealed) { msg = 'The winners have been revealed!'; label = 'View results'; enabled = true; }
  else if (!session) { msg = 'Waiting for the admin to start a session.'; warn = true; }
  else if (session.status === 'lobby') { msg = 'Waiting for the admin to start the round.'; warn = true; }
  else if (session.status === 'closed' || timeUp) { msg = timeUp ? '⏱ Time is up: submissions are closed.' : 'Submissions are closed for this session.'; warn = true; }
  else if (!result.complete) { msg = `Place all ${BUILDINGS.length} facilities to submit (${result.placed}/${BUILDINGS.length}).`; }
  else if (!result.canSubmit) { msg = 'Fix buildings outside the site first.'; warn = true; }
  else { enabled = true; msg = hideScore() ? 'Ready to submit. You can submit only once!' : api.online ? `Ready: ${result.total} points` : 'Offline demo: result saved on this device.'; }
  btn.disabled = !enabled; btn.textContent = label;
  note.textContent = msg; note.classList.toggle('warn', warn);
  renderStepper();
}

// ---------- mobile bottom sheet ----------
const isSheet = () => matchMedia('(max-width: 760px)').matches;
function setSheet(open) {
  if (!isSheet()) return;
  $('#panel').classList.toggle('collapsed', !open);
  document.body.classList.toggle('sheet-collapsed', !open);
}
function openTab(name) {
  $$('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  $$('.tab-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === name));
  setSheet(true);
}

function bindChallengeControls() {
  const { placement, world, campus } = ui;
  $$('.tabs button').forEach(b => b.addEventListener('click', () => openTab(b.dataset.tab)));
  $('#sheet-handle').addEventListener('click', () => setSheet($('#panel').classList.contains('collapsed')));
  bindDock();
  bindBrief();
  $('#btn-rotate').addEventListener('click', () => placement.rotate());
  $('#btn-remove').addEventListener('click', () => placement.remove());
  $('#tb-rotate').addEventListener('click', () => placement.rotate());
  $('#tb-remove').addEventListener('click', () => placement.remove());
  $('#tb-reset').addEventListener('click', () => $('#btn-reset').click());
  $('#btn-focus').addEventListener('click', () => placement.focusSelected());
  $('#btn-deselect').addEventListener('click', () => placement.select(null));
  $('#btn-reset').addEventListener('click', () => {
    if (confirm('Remove all buildings from the site?')) { placement.reset(); toast('Layout cleared'); }
  });
  $$('[data-view]').forEach(b => b.addEventListener('click', () => world.views[b.dataset.view]()));
  const toggles = {
    grid: v => campus.setGrid(v),
    labels: v => { campus.setLabels(v); placement.setLabels(v); },
    routes: v => { placement.setRoutes(v); $('#route-legend').hidden = !v; },
    life: v => { world.setLife(v); store.set('ifd.life', v); },
  };
  if (store.get('ifd.life', true) === false) { $('[data-toggle="life"]').classList.remove('on'); world.setLife(false); }
  $$('[data-toggle]').forEach(b => b.addEventListener('click', () => {
    const on = !b.classList.contains('on'); b.classList.toggle('on', on); toggles[b.dataset.toggle](on);
  }));
  $$('#stepper button').forEach(b => b.addEventListener('click', () => {
    const n = Number(b.closest('li').dataset.stage);
    if (n === 1) { openTab('site'); startTour(); }
    if (n === 2) openTab('buildings');
    if (n === 3) {
      setDock(true);
      const r = $('[data-toggle="routes"]'); if (!r.classList.contains('on')) r.click();
    }
    if (n === 4) $('#btn-submit').click();
  }));
  $('#btn-tour').addEventListener('click', startTour);
  $('#tour-next').addEventListener('click', () => tourGo(ui.tourIndex + 1));
  $('#tour-prev').addEventListener('click', () => tourGo(ui.tourIndex - 1));
  $('#tour-skip').addEventListener('click', hideTour);
  $('#btn-submit').addEventListener('click', openSubmit);
  if (isSheet()) setSheet(true);
}

// ---------- Project brief (once per round, reopen with the Brief button) ----------
const briefKey = () => `ifd.briefSeen.${session?.id || 'none'}`;
function openBrief() {
  const hidden = hideScore();
  $('#brief-step').textContent = session ? `${api.kindLabel(session)} · project brief` : 'Project brief';
  $('#brief-step4').innerHTML = hidden
    ? 'Secret round: the score is <b>hidden</b>. Follow the guidelines in the right-hand panel and turn on <b>Routes</b> to see the flows.'
    : 'Watch the <b>live score</b> on the right and refine your layout. Open a criterion to see exactly what to improve.';
  $('#brief-step5').innerHTML = 'Submit when the admin opens submissions, before the timer runs out. You can submit <b>only once</b>.';
  updateBriefTime();
  const dlg = $('#dlg-brief');
  if (!dlg.open) { dlg.showModal(); dlg.scrollTop = 0; requestAnimationFrame(() => { dlg.scrollTop = 0; }); }
}
function updateBriefTime() {
  const left = session?.status === 'open' ? api.timeLeft(session) : null;
  $('#brief-time').textContent = left != null ? fmtTime(left) : '--:--';
  $('#brief-time-lbl').textContent = left != null ? 'Time remaining' : 'Timer';
  $('#brief-note').textContent = left != null ? 'The timer is running: submit before it reaches 0:00.'
    : session?.status === 'open' ? 'Submissions are open.' : 'The admin starts the timer when submissions open.';
}
function bindBrief() {
  const dlg = $('#dlg-brief');
  dlg.addEventListener('close', () => {
    const first = !store.get(briefKey(), false);
    store.set(briefKey(), true);
    if (first && ui?.placement && !mustWait() && !store.get('ifd.toured', false) && !Object.keys(ui.placement.getLayout()).length) startTour();
  });
  $('#btn-brief').addEventListener('click', openBrief);
  $('#btn-brief2').addEventListener('click', openBrief);
  $('#wait-brief').addEventListener('click', openBrief);
  $('#wait-leave').addEventListener('click', () => { location.hash = 'home'; });
  setInterval(() => { if (dlg.open) updateBriefTime(); }, 500);
}

// ---------- Stage 1: site tour ----------
function startTour() { if (!ui?.world) return; placementCancel(); tourGo(0); }
function placementCancel() { ui.placement.cancelPlacing(); ui.placement.select(null); }
function tourGo(i) {
  if (i >= TOUR.length) { hideTour(); openTab('buildings'); toast('Now drag the facilities onto the site'); return; }
  ui.tourIndex = Math.max(0, i);
  const t = TOUR[ui.tourIndex];
  $('#tour-step').textContent = `Stage 1 · Site tour ${ui.tourIndex + 1}/${TOUR.length}`;
  $('#tour-title').textContent = t.title;
  $('#tour-text').textContent = t.text;
  $('#tour-prev').disabled = ui.tourIndex === 0;
  $('#tour-next').textContent = ui.tourIndex === TOUR.length - 1 ? 'Start designing' : 'Next';
  $('#tour').hidden = false;
  setSheet(false);
  ui.world.flyTo(t.x, t.y, t.dist, { polar: t.id === 'overview' ? 0.8 : 0.95 });
}
function hideTour() { $('#tour').hidden = true; store.set('ifd.toured', true); }

// ---------- Stage 4: submit ----------
async function loadBest() {
  const best = store.get('ifd.freeBest', null); if (!best) return;
  await ui.placement.setLayout(best.layout);
  onLayoutChange(ui.placement.getLayout());
  toast(`Loaded your best layout (${best.total})`);
}
function openSubmit() {
  if (free) { loadBest(); return; }
  if (mySubmission() || session?.revealed) { location.hash = 'board'; return; }
  if (!session || session.status !== 'open') { toast('Submissions are not open yet.', true); return; }
  if (api.timeLeft(session) === 0) { toast('Time is up: submissions are closed.', true); return; }
  if (!result.canSubmit) { toast('Place all facilities first.', true); return; }
  const r = scoreLayout(ui.placement.getLayout());
  const who = `<div class="sum-row"><span>${effectiveMode() === 'solo' ? 'Player' : 'Team'}</span><b>${esc(profile.name)}</b></div>`;
  $('#dlg-summary').innerHTML = hideScore() ? `
    <div style="margin:10px 0">${who}
      <p class="muted">🔒 This is the secret round: your score stays secret until the admin reveals the winners.
      ${r.penalties.length ? `<br><b style="color:#ff9a9d">⚠ Your layout still breaks ${r.penalties.length} rule${r.penalties.length > 1 ? 's' : ''}. Check the guidelines in the right-hand panel before submitting.</b>` : ''}</p>
    </div>` : `
    <div style="margin:10px 0">${who}
      ${r.criteria.map(c => `<div class="sum-row"><span>${c.name}</span><b>${c.score} / ${c.max}</b></div>`).join('')}
      <div class="sum-row"><span>Penalties</span><b style="color:#ff9a9d">${r.penaltyTotal}</b></div>
      <div class="sum-total"><span>Total</span><b>${r.total}</b></div>
    </div>`;
  $('#dlg-error').hidden = true;
  const dlg = $('#dlg-submit');
  const confirmBtn = $('#dlg-confirm');
  confirmBtn.disabled = false; confirmBtn.textContent = 'Submit now';
  dlg.showModal();
  confirmBtn.onclick = async ev => {
    ev.preventDefault();
    confirmBtn.disabled = true; confirmBtn.textContent = 'Submitting…';
    try {
      const mode = effectiveMode();
      const saved = await api.submitDesign({ session, team: profile.name, mode, members: mode === 'team' ? profile.members : '', layout: ui.placement.getLayout(), result: r });
      store.set(submittedKey(), { id: saved.id, total: saved.total });
      dlg.close();
      refreshSubmitState();
      syncRoom();
      toast('Design submitted! This is your design, view only. Results after the reveal 🤞');
    } catch (err) {
      $('#dlg-error').textContent = err.message; $('#dlg-error').hidden = false;
      confirmBtn.disabled = false; confirmBtn.textContent = 'Try again';
    }
  };
}

// =====================================================================
// Leaderboard screen
// =====================================================================
let knownIds = new Set();
function enterBoard() {
  boardUnsub?.(); boardUnsub = null;
  $('#board-live').classList.toggle('offline', !api.online);
  $('#board-live').lastChild.textContent = api.online ? 'Live' : 'Offline (this device)';
  $('#board-back').textContent = !profile ? 'Join the challenge' : mySubmission() ? 'View my design' : 'Back to design';
  $('#podium').hidden = true;
  $('#board-back').onclick = () => { location.hash = profile ? 'challenge' : 'home'; };
  if (!session) { $('#board-session').textContent = 'No active session'; renderLeaderboard($('#board'), []); return; }
  $('#board-session').textContent = session.revealed ? `${session.name} · final results` : session.name;
  // Before the reveal, phones never show other teams' scores: the big screen is the
  // leaderboard (live race, then the score blackout and the ceremony).
  if (!session.revealed && api.online) {
    const mine = mySubmission();
    $('#my-result').hidden = true;
    $('#board').innerHTML = `<div class="empty hidden-board"><div class="lock-big">📺</div><b>Watch the big screen!</b><br>
      ${mine ? 'Your design is in. The full results appear here after the winners are revealed.'
        : api.resultsHidden(session) ? 'Results are secret until the end. Keep designing and submit before the time runs out.'
        : 'The live race is on the big screen. Keep improving your layout!'}</div>`;
    return;
  }
  knownIds = new Set();
  let first = true;
  boardUnsub = api.watchSubmissions(session.id, rows => {
    const mine = mySubmission();
    const newIds = first ? new Set() : new Set(rows.filter(r => !knownIds.has(r.id)).map(r => r.id));
    rows.forEach(r => knownIds.add(r.id)); first = false;
    renderLeaderboard($('#board'), rows, { meId: mine?.id, newIds });
    $('#podium').hidden = !session.revealed || !rows.length;
    if (session.revealed) $('#podium').innerHTML = podiumHTML(rows, { meId: mine?.id });
    const me = rows.find(r => r.id === mine?.id);
    const box = $('#my-result');
    if (me) {
      box.hidden = false;
      box.innerHTML = `<div class="big">${me.total}</div>
        <div><b>${esc(me.team_name)}</b>, you are ranked <b>#${me.rank}</b> of ${rows.length}.<br>
        <span class="muted">${me.rank === 1 ? (session.revealed ? 'You won! 🏆' : 'You are currently leading! 🏆') : `${(rows[0].total - me.total).toFixed(1)} points behind the ${session.revealed ? 'winner' : 'leader'}.`}</span></div>`;
    } else box.hidden = true;
  });
}

// ---------- reveal: personal result on the phone ----------
async function celebrateIfNeeded() {
  const mine = mySubmission();
  if (!session?.revealed || !mine) return;
  const key = `ifd.celebrated.${session.id}`;
  if (store.get(key, false)) return;
  try {
    const rows = api.rank(await api.fetchSubmissions(session.id));
    const pos = rows.findIndex(r => r.id === mine.id);
    if (pos < 0) return;
    store.set(key, true);
    // Wait a little: the presenter reveals bronze → silver → gold on the big screen first.
    setTimeout(() => showPhoneResult({ position: pos + 1, of: rows.length, total: rows[pos].total, name: rows[pos].team_name }), pos < 3 ? 6000 : 1500);
    renderScorePanel(); refreshSubmitState();
  } catch (e) { console.warn(e); }
}

// ---------- start ----------
// ?debug exposes internals in the console for testing (e.g. __ifd.ui().placement.setLayout({...})).
if (new URLSearchParams(location.search).has('debug')) window.__ifd = { ui: () => ui, scoreLayout, api };
renderSessionBadge();
route();
if (new URLSearchParams(location.search).has('debug')) window.__ifd.showPhoneResult = showPhoneResult;
