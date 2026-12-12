// ---------------------------------------------------------------------------
// js/net/api.js — sessions, submissions and the live leaderboard.
//
// ONLINE  (config.js filled in): Supabase Postgres + Realtime, shared by everyone.
// OFFLINE (config.js empty):     localStorage on this device only — for
//                                rehearsing; the UI shows an "offline" badge.
// The rest of the app only talks to this module, never to Supabase directly.
// ---------------------------------------------------------------------------
import { SUPABASE_URL, SUPABASE_ANON_KEY, APP, isOnline } from '../config.js';

// Single-file (UMD) build, loaded with a <script> tag. The "+esm" build is split into
// parts that iPhone Safari tried to fetch from the game's own server (404), so phones
// never connected. This file has no separate parts.
const SUPABASE_UMD = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js';
let clientPromise = null;

function loadSupabase() {
  if (window.supabase?.createClient) return Promise.resolve(window.supabase);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SUPABASE_UMD; s.async = true;
    s.onload = () => (window.supabase?.createClient ? resolve(window.supabase) : reject(new Error('Supabase did not start')));
    s.onerror = () => { s.remove(); reject(new Error('Could not load Supabase: check the internet connection')); };
    document.head.appendChild(s);
  });
}

async function client() {
  if (!isOnline()) return null;
  if (!clientPromise) {
    clientPromise = loadSupabase()
      .then(({ createClient }) => createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true } }))
      .catch(err => { clientPromise = null; throw err; });         // try again on the next poll
  }
  return clientPromise;
}

export const online = isOnline();

// ---------- local (offline) storage ----------
const LS_SUBS = 'ifd.local.submissions';
const LS_SESSION = 'ifd.local.session';
function lsGet(k, fallback) { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } }
const SESSION_DEFAULTS = { kind: 'challenge', play_mode: 'both', ends_at: null, revealed: false };
const localSession = () => ({ ...SESSION_DEFAULTS, ...lsGet(LS_SESSION, { id: 'local', name: 'Offline rehearsal', status: 'open', kind: 'practice', created_at: new Date().toISOString() }) });
const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
  : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));

/** Session helpers shared by the participant app and the presenter console. */
// Database values stay 'practice' | 'challenge'; what people see:
//   'practice'  → "Challenge"     live score visible, live race on the big screen
//   'challenge' → "Secret round"  score hidden until the presenter reveals the winners
export const isChallenge = s => (s?.kind || 'challenge') === 'challenge';   // true = secret round
export const kindLabel = s => (isChallenge(s) ? 'Secret round' : 'Challenge');
/** Short code in each session's join link (index.html?s=CODE): a new session = a new link. */
export const joinCode = s => String(s?.id || '').replace(/[^a-z0-9]/gi, '').slice(0, 6).toLowerCase();
export const resultsHidden = s => Boolean(s) && isChallenge(s) && !s.revealed;
/** Milliseconds left on the countdown, or null if no timer is running. */
export const timeLeft = s => (s?.ends_at ? Math.max(0, new Date(s.ends_at).getTime() - Date.now()) : null);
const localListeners = new Set();
const notifyLocal = () => localListeners.forEach(fn => fn());
window.addEventListener('storage', e => { if (e.key === LS_SUBS || e.key === LS_SESSION) notifyLocal(); });

// ---------- sessions ----------
/** The current session participants join: newest session that is not archived. */
export async function getCurrentSession() {
  const sb = await client();
  if (!sb) return localSession();
  const { data, error } = await sb.from('sessions').select('*')
    .in('status', ['lobby', 'open', 'closed']).order('created_at', { ascending: false }).limit(1);
  if (error) throw error;
  return data[0] ? { ...SESSION_DEFAULTS, ...data[0] } : null;
}

/** Calls cb(session) whenever the current session changes. Returns unsubscribe(). */
export function watchSession(cb) {
  let stop = false, channel = null, timer = null;
  const refresh = async () => { if (!stop) { try { cb(await getCurrentSession()); } catch (e) { console.warn(e); } } };
  refresh();
  if (!online) { localListeners.add(refresh); return () => { stop = true; localListeners.delete(refresh); }; }
  client().then(sb => {
    if (stop) return;
    channel = sb.channel('sessions-watch')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sessions' }, refresh)
      .subscribe();
  }).catch(e => console.warn(e));
  timer = setInterval(refresh, APP.pollInterval);          // fallback if websockets are blocked
  return () => { stop = true; clearInterval(timer); channel?.unsubscribe(); };
}

// ---------- waiting room (who is connected right now) ----------
// Uses Supabase Realtime "presence": nothing is stored in the database, the
// list simply follows who has the page open. Offline mode: only this device.
const roomList = state => {
  const seen = new Map();
  for (const metas of Object.values(state)) {
    const m = metas[metas.length - 1];
    if (!m?.name) continue;
    const k = m.name.trim().toLowerCase();                 // same team on two devices = one entry
    const prev = seen.get(k);
    if (!prev || (m.placed ?? 0) > (prev.placed ?? 0) || m.state === 'submitted') seen.set(k, m);
  }
  return [...seen.values()].sort((a, b) => (a.joined || 0) - (b.joined || 0));
};

/** Participant: appear in the room. me = { key, name, mode, state, placed }.
 *  Calls cb(list) when anyone joins, leaves or changes. Returns { update(patch), leave() }. */
export function joinRoom(sessionId, me, cb) {
  let info = { ...me, joined: Date.now() }, channel = null, stop = false, ready = false;
  if (!online) { cb([info]); return { update(p) { info = { ...info, ...p }; cb([info]); }, leave() {} }; }
  let sbRef = null;
  client().then(sb => {
    if (stop) return;
    sbRef = sb;
    channel = sb.channel(`room-${sessionId}`, { config: { presence: { key: me.key } } });
    channel.on('presence', { event: 'sync' }, () => cb(roomList(channel.presenceState())))
      .subscribe(status => { if (status === 'SUBSCRIBED') { ready = true; channel.track(info); } });
  }).catch(e => console.warn(e));
  return {
    update(p) { info = { ...info, ...p }; if (ready) channel.track(info); },
    leave() { stop = true; if (channel) { channel.untrack(); sbRef.removeChannel(channel); } },
  };
}

/** Presenter: watch the room. Returns unsubscribe().
 *  A channel that only listens receives no presence list, so the presenter joins too,
 *  with an entry that has no name (roomList skips it: it never shows as a team). */
export function watchRoom(sessionId, cb) {
  if (!online) { cb([]); return () => {}; }
  let channel = null, stop = false, sbRef = null;
  client().then(sb => {
    if (stop) return;
    sbRef = sb;
    channel = sb.channel(`room-${sessionId}`, { config: { presence: { key: `presenter-${Math.random().toString(36).slice(2, 8)}` } } });
    channel.on('presence', { event: 'sync' }, () => cb(roomList(channel.presenceState())))
      .subscribe(status => { if (status === 'SUBSCRIBED') channel.track({ presenter: true }); });
  }).catch(e => console.warn(e));
  return () => { stop = true; if (channel) sbRef.removeChannel(channel); };
}

// ---------- submissions ----------
export async function submitDesign({ session, team, mode, members, layout, result }) {
  const row = {
    id: uuid(),
    session_id: session.id,
    team_name: team.trim().slice(0, 30),
    mode, members: (members || '').trim().slice(0, 120),
    layout,
    total: result.total,
    breakdown: Object.fromEntries(result.criteria.map(c => [c.id, c.score])),
    penalties: result.penalties.map(p => ({ id: p.id, label: p.label, points: p.points })),
  };
  const sb = await client();
  if (!sb) {
    const subs = lsGet(LS_SUBS, []);
    if (subs.some(s => s.session_id === row.session_id && s.team_name.toLowerCase() === row.team_name.toLowerCase())) {
      throw new Error('That team name has already submitted in this session. Choose another name.');
    }
    if (session.status !== 'open' || (session.ends_at && timeLeft(session) === 0)) throw new Error('Time is up: submissions are closed.');
    const saved = { ...row, created_at: new Date().toISOString() };
    subs.push(saved); lsSet(LS_SUBS, subs); notifyLocal();
    return saved;
  }
  // No .select(): in a challenge, participants may not read results before the reveal.
  const { error } = await sb.from('submissions').insert(row);
  if (error) {
    if (error.code === '23505') throw new Error('That team name has already submitted in this session. Choose another name.');
    if (error.code === '42501') throw new Error('Submissions are closed for this session (or time is up).');
    throw new Error(error.message);
  }
  return row;
}

export async function fetchSubmissions(sessionId) {
  const sb = await client();
  if (!sb) return lsGet(LS_SUBS, []).filter(s => s.session_id === sessionId);   // offline: no hiding
  const { data, error } = await sb.from('submissions').select('*').eq('session_id', sessionId)
    .order('total', { ascending: false }).order('created_at', { ascending: true });
  if (error) throw error;
  return data;
}

/** Live leaderboard: calls cb(rows) on every change. Returns unsubscribe(). */
export function watchSubmissions(sessionId, cb) {
  let stop = false, channel = null, timer = null;
  const refresh = async () => { if (!stop) { try { cb(rank(await fetchSubmissions(sessionId))); } catch (e) { console.warn(e); } } };
  refresh();
  if (!online) { localListeners.add(refresh); return () => { stop = true; localListeners.delete(refresh); }; }
  client().then(sb => {
    if (stop) return;
    channel = sb.channel(`subs-${sessionId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'submissions', filter: `session_id=eq.${sessionId}` }, refresh)
      .subscribe();
  }).catch(e => console.warn(e));
  timer = setInterval(refresh, APP.pollInterval);
  return () => { stop = true; clearInterval(timer); channel?.unsubscribe(); };
}

/** Sort by total (desc), then earliest submission; ties share a rank. */
export function rank(rows) {
  const sorted = [...rows].sort((a, b) => b.total - a.total || new Date(a.created_at) - new Date(b.created_at));
  let rankNo = 0, prev = null;
  return sorted.map((r, i) => { if (r.total !== prev) { rankNo = i + 1; prev = r.total; } return { ...r, rank: rankNo }; });
}

// ---------- admin (requires login when online) ----------
export async function adminSignIn(email, password) {
  const sb = await client(); if (!sb) return { offline: true };
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw error; return data;
}
export async function adminSignOut() { const sb = await client(); if (sb) await sb.auth.signOut(); }
export async function adminUser() {
  const sb = await client(); if (!sb) return { email: 'offline' };
  const { data } = await sb.auth.getUser(); return data.user;
}
export async function createSession(name, { kind = 'challenge', play_mode = 'both' } = {}) {
  const sb = await client();
  const fields = { name, status: 'lobby', kind, play_mode, ends_at: null, revealed: false };
  if (!sb) { const s = { id: uuid(), ...fields, created_at: new Date().toISOString() }; lsSet(LS_SESSION, s); notifyLocal(); return s; }
  // Archive older sessions so participants always join the newest one.
  await sb.from('sessions').update({ status: 'archived' }).neq('status', 'archived');
  const { data, error } = await sb.from('sessions').insert(fields).select().single();
  if (error) {
    if (/column|schema cache/i.test(error.message)) throw new Error('Database needs the upgrade: run supabase/upgrade-1-timer-modes-reveal.sql in the Supabase SQL Editor.');
    throw error;
  }
  return { ...SESSION_DEFAULTS, ...data };
}
/** Update session fields, e.g. { status: 'open', ends_at: iso } or { revealed: true }. */
export async function updateSession(id, patch) {
  const sb = await client();
  if (!sb) { const s = { ...localSession(), ...patch }; lsSet(LS_SESSION, s); notifyLocal(); return s; }
  const { data, error } = await sb.from('sessions').update(patch).eq('id', id).select().single();
  if (error) throw error; return { ...SESSION_DEFAULTS, ...data };
}
export const setSessionStatus = (id, status) => updateSession(id, { status });
export async function deleteSubmission(id) {
  const sb = await client();
  if (!sb) { lsSet(LS_SUBS, lsGet(LS_SUBS, []).filter(s => s.id !== id)); notifyLocal(); return; }
  const { error } = await sb.from('submissions').delete().eq('id', id); if (error) throw error;
}
export async function clearSubmissions(sessionId) {
  const sb = await client();
  if (!sb) { lsSet(LS_SUBS, lsGet(LS_SUBS, []).filter(s => s.session_id !== sessionId)); notifyLocal(); return; }
  const { error } = await sb.from('submissions').delete().eq('session_id', sessionId); if (error) throw error;
}
