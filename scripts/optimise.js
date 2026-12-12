// scripts/optimise.js — developer tool (not loaded by the website).
// Searches for a high-scoring layout with random restarts + hill climbing.
// Proves the scoring is achievable/fair and gives the presenter a reference
// "expert" solution.   Run:  node scripts/optimise.js [iterations]
import { scoreLayout } from '../js/game/scoring.js';
import { BUILDINGS } from '../js/data/buildings.js';
import { SITE } from '../js/data/site.js';
import { footprintSize } from '../js/game/geometry.js';

const ROTS = [0, 90, 180, 270];
const g = SITE.grid;
const rnd = n => Math.floor(Math.random() * n);

function snap(def, x, y, rot) {
  const { w, d } = footprintSize(def, rot);
  let x0 = Math.round((x - w / 2) / g) * g, y0 = Math.round((y - d / 2) / g) * g;
  x0 = Math.max(0, Math.min(SITE.width - w, x0));
  y0 = Math.max(0, Math.min(SITE.height - d, y0));
  return { x: x0 + w / 2, y: y0 + d / 2, rot };
}
const randomLayout = () => Object.fromEntries(BUILDINGS.map(b =>
  [b.id, snap(b, rnd(SITE.width), rnd(SITE.height), ROTS[rnd(4)])]));

function mutate(layout) {
  const out = structuredClone(layout);
  const b = BUILDINGS[rnd(BUILDINGS.length)], p = out[b.id];
  const k = rnd(3);
  if (k === 0) out[b.id] = snap(b, p.x + (rnd(9) - 4) * g, p.y + (rnd(9) - 4) * g, p.rot);
  else if (k === 1) out[b.id] = snap(b, p.x, p.y, ROTS[rnd(4)]);
  else out[b.id] = snap(b, rnd(SITE.width), rnd(SITE.height), p.rot);
  return out;
}

const iters = Number(process.argv[2] || 40000);
let best = null, bestScore = -1;
for (let restart = 0; restart < 30; restart++) {
  let cur = randomLayout(), curScore = scoreLayout(cur).total;
  for (let i = 0; i < iters / 30; i++) {
    const nxt = mutate(cur), s = scoreLayout(nxt).total;
    if (s >= curScore) { cur = nxt; curScore = s; }
  }
  if (curScore > bestScore) { best = cur; bestScore = curScore; }
}
const res = scoreLayout(best);
console.log('Best total:', res.total);
for (const c of res.criteria) {
  console.log(`  ${c.name}: ${c.score}/${c.max}`);
  for (const d of c.details) console.log(`     - ${d.label}: ${d.value} → ${d.points}/${d.max}`);
}
console.log('  Penalties:', res.penalties);
console.log(JSON.stringify(best));
