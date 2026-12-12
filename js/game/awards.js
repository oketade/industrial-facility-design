// ---------------------------------------------------------------------------
// js/game/awards.js — special awards announced before the medals.
//
// They go to teams OUTSIDE the top 3 (so they never give away the podium) and
// each team wins at most one, so more teams get a moment on the big screen.
//
//   🏭 Best production flow   highest Production flow score
//   🚚 Best logistics         highest Logistics score
//   🛡️ Safest site            highest Safety score
//   📈 Biggest climber        most places gained from half-time (live race) to the end
//   ⚡ Fastest finisher       first to submit a complete layout (all 7 facilities)
//
// Pure functions (no DOM): used by the presenter console, covered by tests.
// ---------------------------------------------------------------------------
export const PODIUM = 3;
const COMPLETE = 7;

const key = name => String(name || '').trim().toLowerCase();
const ord = n => `${n}${[, 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th'}`;
const fmt = n => (Math.round(Number(n) * 10) / 10).toString();
const time = s => (s?.created_at ? new Date(s.created_at).getTime() : Infinity);
const mmss = ms => { const t = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

/** Best row by one criterion; ties go to the higher total, then the earlier submission. */
function bestBy(rows, id) {
  let best = null;
  for (const r of rows) {
    const v = Number(r.breakdown?.[id] ?? 0);
    const b = best && Number(best.breakdown?.[id] ?? 0);
    if (!best || v > b || (v === b && (r.total > best.total || (r.total === best.total && time(r) < time(best))))) best = r;
  }
  return best;
}

/**
 * @param rows   ranked submissions (api.rank): { team_name, total, breakdown, created_at, rank }
 * @param race   { start?: ms, halfRanks?: { [lowercase team name]: rank } } recorded during the round
 * @returns      [{ id, emoji, title, team, detail }] in the order they are announced
 */
export function computeAwards(rows, race = {}) {
  const eligible = [...(rows || [])].sort((a, b) => a.rank - b.rank).slice(PODIUM);
  if (!eligible.length) return [];
  const awards = [], used = new Set();
  const free = () => eligible.filter(r => !used.has(key(r.team_name)));
  const give = (r, a) => { used.add(key(r.team_name)); awards.push({ ...a, team: r.team_name }); };
  for (const [id, emoji, title, label, max] of [
    ['flow', '🏭', 'Best production flow', 'Production flow', 25],
    ['logistics', '🚚', 'Best logistics', 'Logistics', 25],
    ['safety', '🛡️', 'Safest site', 'Safety', 20],
  ]) {
    const r = bestBy(free(), id);
    if (r && Number(r.breakdown?.[id] ?? 0) > 0) give(r, { id, emoji, title, detail: `${label} ${fmt(r.breakdown[id])} / ${max}` });
  }

  const half = race.halfRanks || {};
  let climber = null;
  for (const r of free()) {
    const h = half[key(r.team_name)];
    if (!h) continue;
    const gain = h - r.rank;
    if (gain >= 1 && (!climber || gain > climber.gain || (gain === climber.gain && r.rank < climber.r.rank))) climber = { r, gain, h };
  }
  if (climber) give(climber.r, { id: 'climber', emoji: '📈', title: 'Biggest climber',
    detail: `${ord(climber.h)} at half-time → ${ord(climber.r.rank)} at the end (+${climber.gain} place${climber.gain === 1 ? '' : 's'})` });

  const complete = r => !r.layout || Object.keys(r.layout).length >= COMPLETE;
  const fast = free().filter(r => complete(r) && Number.isFinite(time(r))).sort((a, b) => time(a) - time(b))[0];
  if (fast) give(fast, { id: 'fastest', emoji: '⚡', title: 'Fastest finisher',
    detail: race.start && time(fast) > race.start
      ? `Complete layout submitted just ${mmss(time(fast) - race.start)} after the start`
      : 'First to submit a complete layout' });
  return awards;
}
