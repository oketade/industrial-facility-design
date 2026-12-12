// ---------------------------------------------------------------------------
// js/admin.js — presenter console: sign-in, session control, QR join link,
// live leaderboard with score verification, 3D layout viewer, presenter screen.
// ---------------------------------------------------------------------------
import * as api from './net/api.js';
import { scoreLayout } from './game/scoring.js';
import { renderLeaderboard, podiumHTML, esc } from './ui/leaderboard.js';
import { scoreCardHTML } from './ui/scorecard.js';
import { REFERENCE_LAYOUT } from './data/reference.js';
import { startCeremony } from './ui/ceremony.js';
import { unlock as unlockSound } from './ui/sfx.js';
import { computeAwards } from './game/awards.js';

const $ = s => document.querySelector(s);
let session = null, rows = [], unsubBoard = null, peek = false, roomRows = [], unsubRoom = null;

function toast(msg, bad = false) {
  const t = $('#toast'); t.textContent = msg; t.classList.toggle('bad', bad); t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 3000);
}
async function guard(fn, okMsg) {
  try { await fn(); if (okMsg) toast(okMsg); } catch (e) { console.error(e); toast(e.message || String(e), true); }
}

// ---------- join link + QR (each session has its own link: index.html?s=CODE) ----------
const joinBase = new URL('index.html', location.href).href.replace(/\?.*$/, '');
let joinUrl = joinBase;
function updateJoinLink() {
  const next = session ? `${joinBase}?s=${api.joinCode(session)}` : joinBase;
  if (next === joinUrl && $('#qr').innerHTML) return;
  joinUrl = next;
  $('#qr').innerHTML = qrSvg(joinUrl);
  $('#join-url').value = joinUrl;
  $('#btn-openlink').href = joinUrl;
  $('#join-code').textContent = session ? `code ${api.joinCode(session).toUpperCase()}` : '';
  if (!$('#present').hidden) { $('#qr-big').innerHTML = qrSvg(joinUrl); $('#present-url').textContent = joinUrl; }
}
function qrSvg(text) {
  if (typeof window.qrcode !== 'function') return '<p class="muted small">QR library failed to load (offline?). Use the link below.</p>';
  const q = window.qrcode(0, 'M'); q.addData(text); q.make();
  return q.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
}
updateJoinLink();
// The Clipboard API only exists on https/localhost pages. Opened as http://192.168.x.x
// (Wi-Fi testing) it is missing, so fall back to selecting the link field and copying it.
async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try { await navigator.clipboard.writeText(text); return; } catch { /* fall through */ }
  }
  const field = $('#join-url');
  field.value = text;
  field.focus(); field.select(); field.setSelectionRange(0, text.length);
  if (!document.execCommand('copy')) throw new Error('Copy blocked: the link is selected, press Ctrl+C');
}
$('#btn-copy').onclick = () => guard(() => copyText(joinUrl), 'Link copied');

// ---------- auth ----------
async function boot() {
  const user = await api.adminUser().catch(() => null);
  if (api.online && !user) { $('#login-view').hidden = false; $('#console-view').hidden = true; return; }
  $('#login-view').hidden = true; $('#console-view').hidden = false;
  $('#offline-note').hidden = api.online;
  $('#who').textContent = api.online ? user.email : 'Offline mode';
  $('#btn-logout').hidden = !api.online;
  startConsole();
}
$('#login-form').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target; $('#login-error').hidden = true;
  try { await api.adminSignIn(f.email.value, f.password.value); boot(); }
  catch (err) { $('#login-error').textContent = err.message; $('#login-error').hidden = false; }
});
$('#btn-logout').onclick = async () => { await api.adminSignOut(); location.reload(); };

// ---------- score blackout (Challenge): the big screen hides scores near the end ----------
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* blocked */ } },
};
$('#t-blackout').value = String(store.get('ifd.blackout', 2));
$('#t-blackout').addEventListener('change', () => { store.set('ifd.blackout', Number($('#t-blackout').value)); drawBoards(); });
const blackoutMin = () => Number($('#t-blackout').value) || 0;
/** Challenge only: scores frozen in the last minutes, and after the end until the reveal. */
function frozen() {
  if (!session || api.isChallenge(session) || session.revealed || !blackoutMin()) return false;
  if (session.status === 'closed') return Boolean(raceData().start);       // a round that was actually played
  const left = session.status === 'open' ? api.timeLeft(session) : null;
  return left != null && left <= blackoutMin() * 60000;
}

// ---------- race history (for the "Biggest climber" award), kept per session on this laptop ----------
const raceKey = () => `ifd.race.${session?.id}`;
const raceData = () => (session ? store.get(raceKey(), {}) : {});
function recordRace() {
  if (!session || session.status !== 'open' || !session.ends_at) return;
  const d = raceData(), end = new Date(session.ends_at).getTime();
  if (!d.start) { d.start = Date.now(); d.end = end; store.set(raceKey(), d); }
  if (!d.halfRanks && Date.now() >= (d.start + end) / 2) {
    const ranks = raceRows();
    if (ranks.length) { d.halfRanks = Object.fromEntries(ranks.map(r => [r.team_name.trim().toLowerCase(), r.rank])); store.set(raceKey(), d); }
  }
}

// ---------- session control ----------
let consoleStarted = false;
function startConsole() {
  if (consoleStarted) return; consoleStarted = true;
  api.watchSession(s => {
    const changed = s?.id !== session?.id;
    session = s;
    renderSession();
    if (changed) { watchBoard(); watchRoomList(); }
  });
}
function renderSession() {
  updateJoinLink();
  $('#s-name').textContent = session ? session.name : 'No session yet: create one below';
  for (const el of [$('#s-status'), $('#present-status')]) {
    el.className = `status-pill ${el.id === 'present-status' ? 'big ' : ''}${session?.status || ''}`;
    el.textContent = session ? ({ lobby: 'Waiting room', open: 'Submissions open', closed: 'Submissions closed' }[session.status] || session.status) : 'No session';
  }
  for (const id of ['#btn-lobby', '#btn-open', '#btn-close', '#btn-clear', '#btn-tstart', '#btn-tplus', '#btn-tstop', '#btn-reveal']) $(id).disabled = !session;
  if (!session) $('.new-session').open = true;
  const kind = $('#s-kind');
  kind.hidden = !session;
  if (session) {
    const ch = api.isChallenge(session);
    kind.textContent = api.kindLabel(session).toUpperCase();
    kind.className = `kind-pill ${ch ? 'challenge' : ''}`;
    $('#s-play').textContent = { both: '· teams + solo', team: '· teams only', solo: '· solo only' }[session.play_mode] || '';
    $('#reveal-note').textContent = session.revealed ? 'Results are public. Click to replay the ceremony.'
      : ch ? 'Scores are hidden from participants until you click this. Plays the medal ceremony.' : 'Plays the medal ceremony on this screen.';
  }
  $('#btn-tplus').disabled = $('#btn-tstop').disabled = !session?.ends_at;
  tick();
  drawBoards();
}

// ---------- waiting room: who has joined, and one button to start everyone ----------
function watchRoomList() {
  unsubRoom?.(); unsubRoom = null; roomRows = [];
  if (session) unsubRoom = api.watchRoom(session.id, list => { roomRows = list; drawRoom(); });
  drawRoom();
}
function drawRoom() {
  const n = roomRows.length;
  $('#room-count').textContent = `${n} joined`;
  const chips = roomRows.map(m => {
    const st = m.state || 'waiting';
    const showScore = m.score != null && (!frozen() || peek);
    const tag = st === 'submitted' ? '<b>✓</b>' : st === 'designing' ? `<b>${m.placed ?? 0}/7${showScore ? ` · ${m.score}` : ''}</b>` : '';
    return `<li class="st-${st}">${esc(m.name)}${m.mode === 'solo' ? ' <small>solo</small>' : ''}${tag}</li>`;
  }).join('');
  $('#room-list').innerHTML = chips || '<li class="muted" style="background:none">Nobody yet: show the QR code.</li>';
  $('#present-room-list').innerHTML = chips;
  $('#present-room-count').textContent = n;
  const waitingRoom = session?.status === 'lobby';
  const min = Math.max(1, Math.min(90, Number($('#t-min').value) || 10));
  for (const b of [$('#btn-go'), $('#present-go')]) { b.hidden = !waitingRoom; b.textContent = `▶ Start ${api.kindLabel(session).toLowerCase()} (${min} min)`; }
  drawPresent();
  drawConsoleBoard();
  drawLiveCard();
}

/** Live race: every team's current score while building, submitted score once in.
 *  Final order still comes only from submissions (see the console leaderboard). */
function raceRows() {
  const teams = new Map();
  for (const m of roomRows) {
    if (m.score == null || m.state === 'waiting' || !m.placed) continue;
    teams.set(m.name.trim().toLowerCase(), { id: `live-${m.name}`, team_name: m.name, mode: m.mode, total: m.score, placed: m.placed,
      live: true, breakdown: m.bd || {}, penalties: m.pen ? [{ label: 'Penalties', points: m.pen }] : [] });
  }
  for (const r of rows) teams.set(r.team_name.trim().toLowerCase(), { ...r, live: false });
  const list = [...teams.values()].sort((a, b) => b.total - a.total || a.team_name.localeCompare(b.team_name));
  let rankNo = 0, prev = null;
  return list.map((r, i) => { if (r.total !== prev) { rankNo = i + 1; prev = r.total; } return { ...r, rank: rankNo }; });
}

/** Big screen: waiting room → live race → final results (or the lock in a secret round). */
function drawPresent() {
  const st = session?.status, hidden = api.resultsHidden(session), fz = frozen();
  const view = st === 'lobby' ? 'room' : hidden || fz ? 'hidden' : 'board';
  $('#present-room').hidden = view !== 'room';
  $('#present-hidden').hidden = view !== 'hidden';
  $('#present-board').hidden = view !== 'board';
  const race = view === 'board' && st === 'open';
  $('#present-title').textContent = view === 'room' ? 'Waiting room' : hidden ? 'Secret round in progress'
    : fz ? (st === 'open' ? 'Live race: scores frozen' : 'Time is up!')
    : race ? 'Live race' : session?.revealed || st === 'closed' ? 'Final results' : 'Live leaderboard';
  $('#present-frozen-head').hidden = !fz;
  $('#present-frozen-head').textContent = st === 'open' ? `Scores frozen: final ${blackoutMin()} minute${blackoutMin() === 1 ? '' : 's'}!` : '⏱ Who won? Find out at the reveal…';
  $('#present-hidden-note').textContent = fz ? 'Did the leader hold on, or did someone overtake in the dark?' : 'Scores stay secret until the reveal.';
  // Alphabetical, never in score order: the list must not give the ranking away.
  $('#present-sub-list').innerHTML = fz ? [...rows].sort((a, b) => a.team_name.localeCompare(b.team_name)).map(r => `<li class="st-submitted">${esc(r.team_name)} <b>✓</b></li>`).join('') : '';
  if (view !== 'board') return;
  const final = view === 'board' && !race && (session?.revealed || st === 'closed');
  $('#present-podium').hidden = !final || !rows.length;
  if (final) $('#present-podium').innerHTML = podiumHTML(rows);
  if (race) renderLeaderboard($('#present-board'), raceRows(), { race: true, empty: '<b>The race is on!</b><br>Teams appear here as soon as they place their first building.' });
  else renderLeaderboard($('#present-board'), rows);
}

// ---------- live round page (the presenter screen) + "Current round" card on the console ----------
function openLive() {
  $('#qr-big').innerHTML = qrSvg(joinUrl);
  $('#present-url').textContent = joinUrl;
  $('#present').hidden = false;
  drawPresent();
  document.documentElement.requestFullscreen?.().catch(() => {});
}
function drawLiveCard() {
  const card = $('#live-card'), st = session?.status;
  card.hidden = !session || !['lobby', 'open', 'closed'].includes(st);
  if (card.hidden) return;
  const left = st === 'open' ? api.timeLeft(session) : null;
  const n = roomRows.length;
  card.className = `live-card ${st === 'lobby' ? 'lobby' : st === 'closed' ? 'done' : ''}`;
  $('#live-card-text').textContent = st === 'lobby' ? `Waiting room · ${n} joined`
    : st === 'open' ? `Current round: LIVE${left != null ? ` · ${fmtTime(left)} left` : ''} · ${rows.length} submitted`
    : session.revealed ? 'Round finished · winners revealed' : 'Round finished · ready to reveal the winners';
  card.querySelector('b').textContent = st === 'closed' ? (session.revealed ? 'Open results →' : 'Open live page →') : 'Open live page →';
}
$('#live-card').onclick = openLive;
async function startChallenge() {
  const n = roomRows.length;
  if (!n && api.online && !confirm('Nobody has joined yet. Start anyway?')) return;
  await guard(async () => {
    const min = Math.max(1, Math.min(90, Number($('#t-min').value) || 10));
    session = await api.updateSession(session.id, { status: 'open', ends_at: new Date(Date.now() + min * 60000).toISOString() });
    store.set(raceKey(), { start: Date.now(), end: new Date(session.ends_at).getTime() });
    renderSession();
    openLive();
  }, 'Started: everyone is in, the timer is running');
}
// Rehearsal/testing aid: admin.html?debug lets the console fake room members.
if (new URLSearchParams(location.search).has('debug')) window.__room = list => { roomRows = list; drawRoom(); };
$('#btn-go').onclick = startChallenge;
$('#present-go').onclick = startChallenge;
$('#t-min').addEventListener('input', drawRoom);
$('#btn-lobby').onclick = () => guard(async () => { session = await api.setSessionStatus(session.id, 'lobby'); renderSession(); }, 'Session in lobby');
$('#btn-open').onclick = () => guard(async () => { session = await api.setSessionStatus(session.id, 'open'); renderSession(); }, 'Submissions are open');
$('#btn-close').onclick = () => guard(async () => { session = await api.setSessionStatus(session.id, 'closed'); renderSession(); }, 'Submissions closed');
// Clear & new session: open the settings with a ready-made name, one click to create.
const defaultName = () => `Challenge ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
$('#btn-reset-all').onclick = () => {
  const box = $('#new-session');
  box.open = true;
  if (!$('#new-name').value) $('#new-name').value = defaultName();
  box.scrollIntoView({ behavior: 'smooth', block: 'center' });
  $('#new-name').focus(); $('#new-name').select();
};
$('#new-form').addEventListener('submit', e => {
  e.preventDefault();
  if (session && !confirm(`End "${session.name}" and start a new session?\n\nThe current join link and QR code stop working. Everyone must scan the new QR code and enter their team name again. Results of the old session stay saved but are no longer shown.`)) return;
  guard(async () => {
    session = await api.createSession($('#new-name').value.trim(), { kind: $('#new-kind').value, play_mode: $('#new-play').value });
    $('#new-name').value = ''; $('#new-session').open = false; renderSession(); watchBoard(); watchRoomList();
  }, 'New session created: show the new QR code');
});

// ---------- countdown timer ----------
const fmtTime = ms => { const t = Math.ceil(ms / 1000); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
let autoClosing = false;
$('#btn-tstart').onclick = () => guard(async () => {
  const min = Math.max(1, Math.min(90, Number($('#t-min').value) || 10));
  session = await api.updateSession(session.id, { status: 'open', ends_at: new Date(Date.now() + min * 60000).toISOString() });
  renderSession();
}, 'Timer started: submissions are open');
/** Extra time while teams are playing (also just after 0:00, before submissions close). */
function addTime(min) {
  if (!session?.ends_at) return;
  guard(async () => {
    const base = Math.max(Date.now(), new Date(session.ends_at).getTime());
    session = await api.updateSession(session.id, { status: 'open', ends_at: new Date(base + min * 60000).toISOString() });
    const d = raceData(); if (d.start) { d.end = new Date(session.ends_at).getTime(); store.set(raceKey(), d); }
    lastFrozen = null;
    renderSession();
  }, `+${min} minute${min > 1 ? 's' : ''} added: every team's timer has moved forward`);
}
$('#btn-tplus').onclick = () => addTime(1);
$('#present-addtime').addEventListener('click', e => { const b = e.target.closest('[data-add]'); if (b) addTime(Number(b.dataset.add)); });
$('#btn-tstop').onclick = () => guard(async () => { session = await api.updateSession(session.id, { ends_at: null }); renderSession(); }, 'Timer stopped (submissions stay as they are)');

let lastFrozen = null;
function tick() {
  recordRace();
  const fz = frozen();
  if (fz !== lastFrozen) { lastFrozen = fz; drawBoards(); }        // blackout starts/ends: redraw screens
  const left = session?.status === 'open' ? api.timeLeft(session) : null;
  const txt = left == null ? '--:--' : fmtTime(left);
  $('#t-left').textContent = txt;
  if (session?.status === 'open') drawLiveCard();          // keeps "· 7:42 left" ticking
  $('#t-left').classList.toggle('urgent', left != null && left <= 60000);
  const pt = $('#present-timer');
  pt.hidden = left == null; pt.textContent = `⏱ ${txt}`; pt.classList.toggle('urgent', left != null && left <= 60000);
  $('#present-addtime').hidden = !(session?.status === 'open' && session.ends_at);
  // Time is up: close submissions a few seconds after 0:00, so the automatic
  // submissions sent by the teams' devices at the buzzer still arrive (the
  // database refuses anything later than 10 s after the end by itself).
  const over = session?.status === 'open' && session.ends_at ? Date.now() - new Date(session.ends_at).getTime() : -1;
  if (over > 12000 && !autoClosing) {
    autoClosing = true;
    api.updateSession(session.id, { status: 'closed' })
      .then(s => { session = s; renderSession(); toast('⏱ Time is up: submissions closed'); })
      .catch(e => toast(e.message, true))
      .finally(() => { autoClosing = false; });
  }
}
setInterval(tick, 250);

// ---------- reveal + ceremony ----------
async function reveal() {
  if (!session) return;
  unlockSound();
  if (!rows.length) { toast('No submissions yet.', true); return; }
  if (session.status === 'open' && !confirm('Submissions are still open. Close them and reveal the winners now?')) return;
  await guard(async () => {
    if (!session.revealed || session.status === 'open') session = await api.updateSession(session.id, { status: 'closed', revealed: true });
    renderSession();
  });
  startCeremony(rows, { awards: computeAwards(rows, raceData()), onLayout: r => openViewer(r.layout, `🏆 ${r.team_name}`, `Winner · ${r.total} points${r.members ? ` · ${r.members}` : ''}`) });
}
$('#btn-reveal').onclick = reveal;
$('#present-reveal').onclick = reveal;
$('#btn-peek').onclick = () => { peek = !peek; drawBoards(); };
$('#btn-clear').onclick = () => {
  if (!confirm(`Delete ALL submissions in "${session.name}"? This cannot be undone.`)) return;
  guard(() => api.clearSubmissions(session.id), 'Submissions deleted');
};

// ---------- leaderboard with verification ----------
function watchBoard() {
  unsubBoard?.(); unsubBoard = null;
  if (!session) { rows = []; drawBoards(); return; }
  unsubBoard = api.watchSubmissions(session.id, r => { rows = r; drawBoards(); });
}
function drawBoards() {
  const hidden = api.resultsHidden(session) || frozen();
  $('#admin-board').classList.toggle('secret', hidden && !peek);
  $('#btn-peek').hidden = !hidden;
  $('#btn-peek').textContent = peek ? '🙈 Hide scores' : '👁 Peek at scores';
  $('#present-count').textContent = rows.length;
  drawRoom();                      // also redraws the big screen and the console leaderboard
}

/** Console leaderboard: while the round runs, every team's live score (not only submissions). */
function drawConsoleBoard() {
  const live = session?.status === 'open' && !api.isChallenge(session);
  const list = live ? raceRows() : rows;
  const building = live ? list.filter(r => r.live).length : 0;
  $('#sub-count').textContent = `${rows.length} submitted${live ? ` · ${building} building` : ''}`;
  renderLeaderboard($('#admin-board'), list, {
    race: live,
    empty: live ? '<b>No scores yet.</b><br>Teams appear as soon as they place their first building.' : null,
    actions: r => {
      if (r.live) return '<span class="muted small">building…</span>';
      const re = scoreLayout(r.layout || {}).total;
      const ok = Math.abs(re - Number(r.total)) < 0.15;
      return `<span class="verify ${ok ? 'ok' : 'bad'}" title="Re-calculated: ${re}">${ok ? '✓' : `✗ ${re}`}</span>
        <button class="btn small" data-view="${r.id}">View</button>
        <button class="btn small danger" data-del="${r.id}" aria-label="Delete">✕</button>`;
    },
  });
}
$('#admin-board').addEventListener('click', e => {
  const v = e.target.closest('[data-view]'), d = e.target.closest('[data-del]');
  if (v) { const r = rows.find(x => x.id === v.dataset.view); if (r) openViewer(r.layout, `#${r.rank} ${r.team_name}`, `${r.mode === 'solo' ? 'Solo' : 'Team'}${r.members ? ` · ${r.members}` : ''}`); }
  if (d) { const r = rows.find(x => x.id === d.dataset.del); if (r && confirm(`Delete the submission from "${r.team_name}"?`)) guard(() => api.deleteSubmission(r.id), 'Deleted'); }
});
$('#btn-reference').onclick = () => openViewer(REFERENCE_LAYOUT, 'Reference solution', 'An expert layout for discussion; not the only good answer.');

// ---------- presenter screen ----------
$('#btn-present').onclick = openLive;
$('#present-close').onclick = () => { $('#present').hidden = true; if (document.fullscreenElement) document.exitFullscreen(); };

// ---------- 3D viewer ----------
let viewer = null;
async function openViewer(layout, title, sub) {
  $('#v-title').textContent = title;
  $('#v-sub').textContent = sub;
  $('#v-score').innerHTML = scoreCardHTML(scoreLayout(layout || {}), { tip: false });
  $('#viewer').showModal();
  if (!viewer) {
    const [{ createWorld }, { buildCampus }, { createPlacement }] = await Promise.all([
      import('./scene/world.js'), import('./scene/campus.js'), import('./game/placement.js')]);
    const el = $('#v-canvas');
    const world = createWorld(el, { panelOffset: false });
    buildCampus(world);
    const placement = createPlacement(world, el, { readOnly: true });
    await placement.ready;
    viewer = { world, placement, routes: false };
  }
  await viewer.placement.setLayout(layout || {}, { silent: true });
  viewer.placement.setIssues(scoreLayout(layout || {}).issues);
  viewer.world.views.overview();
}
$('#v-close').onclick = () => $('#viewer').close();
$('#v-top').onclick = () => viewer?.world.views.top();
$('#v-routes').onclick = () => { if (!viewer) return; viewer.routes = !viewer.routes; viewer.placement.setRoutes(viewer.routes); $('#v-routes').classList.toggle('primary', viewer.routes); };

boot();
