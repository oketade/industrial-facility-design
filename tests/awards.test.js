// tests/awards.test.js — special awards shown before the medals (node --test).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeAwards } from '../js/game/awards.js';

const t0 = Date.parse('2026-12-12T10:00:00Z');
const at = min => new Date(t0 + min * 60000).toISOString();
const FULL = { a: 1, b: 1, c: 1, d: 1, e: 1, f: 1, g: 1 };          // 7 facilities placed
const row = (team_name, rank, total, bd, min, layout = FULL) => ({ team_name, rank, total, created_at: at(min), layout,
  breakdown: { flow: bd[0], logistics: bd[1], safety: bd[2], space: 10, access: 10 } });

// The top 3 have the best category scores, but they are never eligible.
const rows = [
  row('Alpha', 1, 92, [25, 25, 20], 2),
  row('Bravo', 2, 88, [25, 24, 20], 3),
  row('Charlie', 3, 85, [24, 24, 19], 4),
  row('Delta', 4, 70, [22, 12, 10], 9),
  row('Echo', 5, 66, [15, 20, 10], 8),
  row('Foxtrot', 6, 60, [12, 10, 18], 7),
  row('Golf', 7, 50, [10, 9, 9], 5),
  row('Hotel', 8, 40, [9, 9, 8], 1, { a: 1, b: 1 }),               // first, but incomplete
];
const byId = list => Object.fromEntries(list.map(x => [x.id, x.team]));

test('awards never go to the top 3, and each team wins at most one', () => {
  const awards = computeAwards(rows, { start: t0, halfRanks: { golf: 8 } });
  const teams = awards.map(a => a.team);
  for (const top of ['Alpha', 'Bravo', 'Charlie']) assert.ok(!teams.includes(top), `${top} must not win an award`);
  assert.equal(new Set(teams).size, teams.length);
  assert.deepEqual(byId(awards), { flow: 'Delta', logistics: 'Echo', safety: 'Foxtrot', climber: 'Golf' });
});

test('fastest finisher is the first complete layout among the remaining teams', () => {
  const fast = computeAwards(rows, { start: t0 }).find(x => x.id === 'fastest');
  assert.equal(fast.team, 'Golf');                                   // Hotel was earlier but incomplete
  assert.match(fast.detail, /5:00 after the start/);
});

test('biggest climber compares half-time rank with final rank', () => {
  const c = computeAwards(rows, { halfRanks: { golf: 8, hotel: 9 } }).find(x => x.id === 'climber');
  assert.equal(c.team, 'Golf');
  assert.match(c.detail, /8th at half-time → 7th at the end \(\+1 place\)/);
  const flat = computeAwards(rows, { halfRanks: { golf: 7, hotel: 8 } });
  assert.equal(flat.find(x => x.id === 'climber'), undefined);
});

test('three teams or fewer: no special awards', () => {
  assert.deepEqual(computeAwards(rows.slice(0, 3)), []);
  assert.deepEqual(computeAwards([]), []);
});
