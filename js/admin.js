// ---------------------------------------------------------------------------
// js/admin.js — presenter console: sign-in, session control, QR join link,
// live leaderboard with score verification, 3D layout viewer, presenter screen.
// ---------------------------------------------------------------------------
import * as api from './net/api.js';
import { scoreLayout } from './game/scoring.js';
import { renderLeaderboard, esc } from './ui/leaderboard.js';
import { scoreCardHTML } from './ui/scorecard.js';
import { REFERENCE_LAYOUT } from './data/reference.js';
import { startCeremony } from './ui/ceremony.js';
import { unlock as unlockSound } from './ui/sfx.js';

const $ = s => document.querySelector(s);
let session = null, rows = [], unsubBoard = null, peek = false;

function toast(msg, bad = false) {
  const t = $('#toast'); t.textContent = msg; t.classList.toggle('bad', bad); t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 3000);
}
async function guard(fn, okMsg) {
  try { await fn(); if (okMsg) toast(okMsg); } catch (e) { console.error(e); toast(e.message || String(e), true); }
}

// ---------- join link + QR ----------
const joinUrl = new URL('index.html', location.href).href.replace(/\?.*$/, '');
function qrSvg(text) {
  if (typeof window.qrcode !== 'function') return '<p class="muted small">QR library failed to load (offline?). Use the link below.</p>';
  const q = window.qrcode(0, 'M'); q.addData(text); q.make();
  return q.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
}
$('#qr').innerHTML = qrSvg(joinUrl);
$('#join-url').value = joinUrl;
$('#btn-openlink').href = joinUrl;
$('#btn-copy').onclick = () => guard(() => navigator.clipboard.writeText(joinUrl), 'Link copied');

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

// ---------- session control ----------
let consoleStarted = false;
function startConsole() {
  if (consoleStarted) return; consoleStarted = true;
  api.watchSession(s => {
    const changed = s?.id !== session?.id;
    session = s;
    renderSession();
    if (changed) watchBoard();
  });
}
function renderSession() {
  $('#s-name').textContent = session ? session.name : 'No session yet: create one below';
  for (const el of [$('#s-status'), $('#present-status')]) {
    el.className = `status-pill ${el.id === 'present-status' ? 'big ' : ''}${session?.status || ''}`;
    el.textContent = session ? ({ lobby: 'Lobby · designing', open: 'Submissions open', closed: 'Submissions closed' }[session.status] || session.status) : 'No session';
  }
  for (const id of ['#btn-lobby', '#btn-open', '#btn-close', '#btn-clear', '#btn-tstart', '#btn-tplus', '#btn-tstop', '#btn-reveal']) $(id).disabled = !session;
  if (!session) $('.new-session').open = true;
  const kind = $('#s-kind');
  kind.hidden = !session;
  if (session) {
    const ch = api.isChallenge(session);
    kind.textContent = ch ? 'CHALLENGE' : 'PRACTICE';
    kind.className = `kind-pill ${ch ? 'challenge' : ''}`;
    $('#s-play').textContent = { both: '· teams + solo', team: '· teams only', solo: '· solo only' }[session.play_mode] || '';
    $('#reveal-note').textContent = session.revealed ? 'Results are public. Click to replay the ceremony.'
      : ch ? 'Scores are hidden from participants until you click this. Plays the medal ceremony.' : 'Plays the medal ceremony on this screen.';
  }
  $('#btn-tplus').disabled = $('#btn-tstop').disabled = !session?.ends_at;
  tick();
  drawBoards();
}
$('#btn-lobby').onclick = () => guard(async () => { session = await api.setSessionStatus(session.id, 'lobby'); renderSession(); }, 'Session in lobby');
$('#btn-open').onclick = () => guard(async () => { session = await api.setSessionStatus(session.id, 'open'); renderSession(); }, 'Submissions are open');
$('#btn-close').onclick = () => guard(async () => { session = await api.setSessionStatus(session.id, 'closed'); renderSession(); }, 'Submissions closed');
$('#new-form').addEventListener('submit', e => {
  e.preventDefault();
  guard(async () => {
    session = await api.createSession($('#new-name').value.trim(), { kind: $('#new-kind').value, play_mode: $('#new-play').value });
    $('#new-name').value = ''; renderSession(); watchBoard();
  }, 'New session created (lobby)');
});

// ---------- countdown timer ----------
const fmtTime = ms => { const t = Math.ceil(ms / 1000); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
let autoClosing = false;
$('#btn-tstart').onclick = () => guard(async () => {
  const min = Math.max(1, Math.min(90, Number($('#t-min').value) || 10));
  session = await api.updateSession(session.id, { status: 'open', ends_at: new Date(Date.now() + min * 60000).toISOString() });
  renderSession();
}, 'Timer started: submissions are open');
$('#btn-tplus').onclick = () => guard(async () => {
  const base = Math.max(Date.now(), new Date(session.ends_at).getTime());
  session = await api.updateSession(session.id, { status: 'open', ends_at: new Date(base + 60000).toISOString() });
  renderSession();
}, '+1 minute');
$('#btn-tstop').onclick = () => guard(async () => { session = await api.updateSession(session.id, { ends_at: null }); renderSession(); }, 'Timer stopped (submissions stay as they are)');

function tick() {
  const left = session?.status === 'open' ? api.timeLeft(session) : null;
  const txt = left == null ? '--:--' : fmtTime(left);
  $('#t-left').textContent = txt;
  $('#t-left').classList.toggle('urgent', left != null && left <= 60000);
  const pt = $('#present-timer');
  pt.hidden = left == null; pt.textContent = `⏱ ${txt}`; pt.classList.toggle('urgent', left != null && left <= 60000);
  // Time is up: close submissions (the database also refuses late submissions by itself).
  if (left === 0 && !autoClosing) {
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
  startCeremony(rows, { onLayout: r => openViewer(r.layout, `🏆 ${r.team_name}`, `Winner · ${r.total} points${r.members ? ` · ${r.members}` : ''}`) });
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
  $('#sub-count').textContent = `${rows.length} submission${rows.length === 1 ? '' : 's'}`;
  const hidden = api.resultsHidden(session);
  $('#admin-board').classList.toggle('secret', hidden && !peek);
  $('#btn-peek').hidden = !hidden;
  $('#btn-peek').textContent = peek ? '🙈 Hide scores' : '👁 Peek at scores';
  $('#present-board').hidden = hidden;
  $('#present-hidden').hidden = !hidden;
  $('#present-count').textContent = rows.length;
  $('#present-title').textContent = hidden ? 'Challenge in progress' : session?.revealed ? 'Final results' : 'Live leaderboard';
  renderLeaderboard($('#admin-board'), rows, {
    actions: r => {
      const re = scoreLayout(r.layout || {}).total;
      const ok = Math.abs(re - Number(r.total)) < 0.15;
      return `<span class="verify ${ok ? 'ok' : 'bad'}" title="Re-calculated: ${re}">${ok ? '✓' : `✗ ${re}`}</span>
        <button class="btn small" data-view="${r.id}">View</button>
        <button class="btn small danger" data-del="${r.id}" aria-label="Delete">✕</button>`;
    },
  });
  renderLeaderboard($('#present-board'), rows.slice(0, 12));
}
$('#admin-board').addEventListener('click', e => {
  const v = e.target.closest('[data-view]'), d = e.target.closest('[data-del]');
  if (v) { const r = rows.find(x => x.id === v.dataset.view); if (r) openViewer(r.layout, `#${r.rank} ${r.team_name}`, `${r.mode === 'solo' ? 'Solo' : 'Team'}${r.members ? ` · ${r.members}` : ''}`); }
  if (d) { const r = rows.find(x => x.id === d.dataset.del); if (r && confirm(`Delete the submission from "${r.team_name}"?`)) guard(() => api.deleteSubmission(r.id), 'Deleted'); }
});
$('#btn-reference').onclick = () => openViewer(REFERENCE_LAYOUT, 'Reference solution', 'An expert layout for discussion; not the only good answer.');

// ---------- presenter screen ----------
$('#btn-present').onclick = () => {
  $('#qr-big').innerHTML = qrSvg(joinUrl);
  $('#present-url').textContent = joinUrl;
  $('#present').hidden = false;
  document.documentElement.requestFullscreen?.().catch(() => {});
};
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
