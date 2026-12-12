// ---------------------------------------------------------------------------
// js/game/scoring.js — the rule engine. Pure function, no DOM, no Three.js,
// so it runs identically in the browser (live preview), in the admin panel
// (re-verification of submissions) and in Node (tests/scoring.test.js).
//
//   scoreLayout(layout) → { total, criteria[], penalties[], issues{}, complete }
//
// layout = { [buildingId]: { x, y, rot } }   (x, y = footprint centre, metres)
// Every threshold lives in RULES so it can be tuned in one place.
// ---------------------------------------------------------------------------

import { SITE } from '../data/site.js';
import { BUILDINGS, BUILDING_BY_ID } from '../data/buildings.js';
import {
  buildingRect, doorPoint, rectsOverlap, rectGap, rectInside, dist, area,
  pointRectDist, rectCentre, segmentHitsRect, segmentsCross, ramp,
} from './geometry.js';

export const RULES = {
  flow:      { goodTotal: 40, badTotal: 200, directionGood: 0.5 },
  logistics: { yardToWhGood: 20, yardToWhBad: 100, gateGood: 40, gateBad: 180 },
  safety:    { sepGood: 25, sepBad: 5, bufferGood: 15, bufferBad: 0, fireStrip: 6 },
  space:     { ratioGood: 0.45, ratioBad: 0.15, expansion: { w: 40, d: 30, maxGap: 10 } },
  access:    { gateGood: 40, gateBad: 150, walkGood: 10, walkBad: 80, maintGood: 10, maintBad: 80 },
  penalty:   { restricted: -10, emergency: -15, loading: -5, overlap: -10, loadingRoadGap: 5 },
};

// Buildings with walls and a roof (need fire-brigade access). Yards/parking are open.
const ROOFED = ['production', 'rawWarehouse', 'finishedWarehouse', 'maintenance', 'admin'];
const HEAVY = ['production', 'maintenance', 'loadingYard'];
const PEOPLE = ['admin', 'parking'];

const SITE_RECT = { x0: 0, y0: 0, x1: SITE.width, y1: SITE.height };
const r1 = v => Math.round(v * 10) / 10;
const m = v => `${Math.round(v)} m`;

/** Placement issues per building (used for red/green highlighting + penalties). */
export function validateLayout(layout) {
  const ids = Object.keys(layout).filter(id => BUILDING_BY_ID[id]);
  const rects = Object.fromEntries(ids.map(id => [id, buildingRect(BUILDING_BY_ID[id], layout[id])]));
  const issues = Object.fromEntries(ids.map(id => [id, []]));
  const overlaps = [], restrictedHits = [], roadHits = [], outside = [];

  for (let i = 0; i < ids.length; i++) {
    const a = ids[i];
    if (!rectInside(rects[a], SITE_RECT)) { outside.push(a); issues[a].push('Outside the site boundary'); }
    for (let j = i + 1; j < ids.length; j++) {
      const b = ids[j];
      if (rectsOverlap(rects[a], rects[b])) {
        overlaps.push([a, b]);
        issues[a].push(`Overlaps ${BUILDING_BY_ID[b].short}`);
        issues[b].push(`Overlaps ${BUILDING_BY_ID[a].short}`);
      }
    }
    for (const z of SITE.restricted) {
      if (rectsOverlap(rects[a], z)) { restrictedHits.push([a, z.id]); issues[a].push(`Inside restricted zone: ${z.name}`); }
    }
    for (const road of SITE.roads) {
      if (rectsOverlap(rects[a], road)) { roadHits.push([a, road.id]); issues[a].push(`Blocks ${road.name} (fire access)`); }
    }
  }
  return { ids, rects, issues, overlaps, restrictedHits, roadHits, outside };
}

export function scoreLayout(layout) {
  const v = validateLayout(layout);
  const { rects } = v;
  const has = id => Boolean(rects[id]);
  const def = id => BUILDING_BY_ID[id];
  const door = (id, name) => doorPoint(def(id), layout[id], name);
  const need = (...ids) => ids.filter(id => !has(id)).map(id => def(id).short);
  const criteria = [];

  // Helper: build a criterion from detail lines { label, value, points, max }
  const criterion = (id, name, max, details) => {
    const score = details.reduce((s, d) => s + d.points, 0);
    criteria.push({ id, name, max, score: r1(Math.min(max, score)), details });
  };
  const missing = (label, max, ids) => ({ label, value: `Place ${ids.join(', ')}`, points: 0, max, ok: false });
  const line = (label, value, frac, max) => ({ label, value, points: r1(frac * max), max, ok: frac >= 0.75 });

  // ---------------- 1. Production flow (25) ----------------
  {
    const R = RULES.flow, d = [];
    const miss = need('rawWarehouse', 'production', 'finishedWarehouse');
    if (miss.length) {
      d.push(missing('Material flow distance', 20, miss), missing('Straight-through flow', 5, miss));
    } else {
      const d1 = dist(door('rawWarehouse', 'feed'), door('production', 'in'));
      const d2 = dist(door('production', 'out'), door('finishedWarehouse', 'intake'));
      d.push(line('Raw → Production → Finished (door to door)', `${m(d1)} + ${m(d2)} = ${m(d1 + d2)} (target ≤ ${R.goodTotal} m)`,
        ramp(d1 + d2, R.goodTotal, R.badTotal), 20));
      // Direction: material should keep moving forward, not double back.
      const a = rectCentre(rects.rawWarehouse), b = rectCentre(rects.production), c = rectCentre(rects.finishedWarehouse);
      const u = { x: b.x - a.x, y: b.y - a.y }, w = { x: c.x - b.x, y: c.y - b.y };
      const cos = (u.x * w.x + u.y * w.y) / ((Math.hypot(u.x, u.y) * Math.hypot(w.x, w.y)) || 1);
      const frac = cos >= R.directionGood ? 1 : cos >= 0 ? 0.5 : 0;
      d.push(line('Straight-through flow (no backtracking)', frac === 1 ? 'Linear flow' : frac ? 'Flow turns a corner' : 'Flow doubles back', frac, 5));
    }
    criterion('flow', 'Production flow', 25, d);
  }

  // ---------------- 2. Logistics efficiency (25) ----------------
  {
    const R = RULES.logistics, d = [];
    for (const wh of ['rawWarehouse', 'finishedWarehouse']) {
      const miss = need('loadingYard', wh);
      if (miss.length) { d.push(missing(`Yard ↔ ${def(wh).short}`, 8, miss)); continue; }
      const g = pointRectDist(door(wh, 'dock'), rects.loadingYard);
      d.push(line(`Loading yard ↔ ${def(wh).short} dock`, `${m(g)} (target ≤ ${R.yardToWhGood} m)`, ramp(g, R.yardToWhGood, R.yardToWhBad), 8));
    }
    if (!has('loadingYard')) {
      d.push(missing('Truck gate → loading yard', 6, need('loadingYard')), missing('Truck route avoids pedestrians', 3, need('loadingYard')));
    } else {
      const yc = rectCentre(rects.loadingYard);
      const g = dist(SITE.truckGate, yc);
      d.push(line('Truck gate → loading yard', `${m(g)} (target ≤ ${R.gateGood} m)`, ramp(g, R.gateGood, R.gateBad), 6));
      const conflicts = truckConflicts(layout, rects);
      d.push(line('Truck route avoids pedestrian areas', conflicts.length ? `Crosses ${conflicts.join(', ')}` : 'Separated', conflicts.length ? 0 : 1, 3));
    }
    criterion('logistics', 'Logistics efficiency', 25, d);
  }

  // ---------------- 3. Safety (20) ----------------
  {
    const R = RULES.safety, d = [];
    const heavy = HEAVY.filter(has), people = PEOPLE.filter(has);
    if (!heavy.length || !people.length) {
      d.push(missing('Industrial ↔ people separation', 8, need(...HEAVY, ...PEOPLE)));
    } else {
      let min = Infinity, pair = '';
      for (const h of heavy) for (const p of people) {
        const g = rectGap(rects[h], rects[p]);
        if (g < min) { min = g; pair = `${def(h).short} ↔ ${def(p).short}`; }
      }
      d.push(line('Industrial ↔ office/parking separation', `Closest: ${pair} ${m(min)} (target ≥ ${R.sepGood} m)`, ramp(min, R.sepGood, R.sepBad), 8));
    }
    if (!v.ids.length) {
      d.push(missing('Buffer to restricted zones', 6, ['buildings']));
    } else {
      let min = Infinity, which = '';
      for (const id of v.ids) for (const z of SITE.restricted) {
        const g = rectGap(rects[id], z);
        if (g < min) { min = g; which = `${def(id).short} ↔ ${z.name}`; }
      }
      d.push(line('Buffer to restricted zones', `Closest: ${which} ${m(min)} (target ≥ ${R.bufferGood} m)`, ramp(min, R.bufferGood, R.bufferBad), 6));
    }
    const roofed = ROOFED.filter(has);
    if (!roofed.length) {
      d.push(missing('Fire-brigade access to every building', 6, need(...ROOFED)));
    } else {
      const blocked = roofed.filter(id => !hasFireAccess(id, rects));
      const frac = (roofed.length - blocked.length) / ROOFED.length; // unplaced count as not yet accessible
      d.push(line(`Fire access (${R.fireStrip} m clear strip on one side)`,
        blocked.length ? `No access: ${blocked.map(id => def(id).short).join(', ')}` : `${roofed.length}/${ROOFED.length} buildings accessible`, frac, 6));
    }
    criterion('safety', 'Safety', 20, d);
  }

  // ---------------- 4. Space utilisation (15) ----------------
  {
    const R = RULES.space, d = [];
    if (v.ids.length < 2) {
      d.push(missing('Compact layout', 10, ['at least 2 buildings']));
    } else {
      const bb = v.ids.reduce((b, id) => ({
        x0: Math.min(b.x0, rects[id].x0), y0: Math.min(b.y0, rects[id].y0),
        x1: Math.max(b.x1, rects[id].x1), y1: Math.max(b.y1, rects[id].y1),
      }), { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
      const footprint = v.ids.reduce((s, id) => s + area(rects[id]), 0);
      const ratio = footprint / area(bb);
      const frac = ramp(ratio, R.ratioGood, R.ratioBad) * (v.ids.length / BUILDINGS.length);
      d.push(line('Compact layout (footprint ÷ used land)', `${Math.round(ratio * 100)}% (target ≥ ${Math.round(R.ratioGood * 100)}%)`, frac, 10));
    }
    if (!has('production')) {
      d.push(missing('Expansion space next to production', 5, need('production')));
    } else {
      const ok = hasExpansionSpace(rects);
      d.push(line('Free expansion plot next to production', ok ? `${R.expansion.w}×${R.expansion.d} m plot available` : 'No room to expand production', ok ? 1 : 0, 5));
    }
    criterion('space', 'Space utilisation', 15, d);
  }

  // ---------------- 5. Accessibility (15) ----------------
  {
    const R = RULES.access, d = [];
    if (has('admin')) {
      const g = dist(SITE.mainGate, door('admin', 'entrance'));
      d.push(line('Main gate → admin entrance', `${m(g)} (target ≤ ${R.gateGood} m)`, ramp(g, R.gateGood, R.gateBad), 4));
    } else d.push(missing('Main gate → admin entrance', 4, need('admin')));
    if (has('parking')) {
      const g = pointRectDist(SITE.mainGate, rects.parking);
      d.push(line('Main gate → parking', `${m(g)} (target ≤ ${R.gateGood} m)`, ramp(g, R.gateGood, R.gateBad), 2));
    } else d.push(missing('Main gate → parking', 2, need('parking')));
    if (has('parking') && has('admin')) {
      const g = rectGap(rects.parking, rects.admin);
      d.push(line('Parking ↔ admin walking distance', `${m(g)} (target ≤ ${R.walkGood} m)`, ramp(g, R.walkGood, R.walkBad), 5));
    } else d.push(missing('Parking ↔ admin walking distance', 5, need('parking', 'admin')));
    if (has('maintenance') && has('production')) {
      const g = rectGap(rects.maintenance, rects.production);
      d.push(line('Maintenance ↔ production', `${m(g)} (target ≤ ${R.maintGood} m)`, ramp(g, R.maintGood, R.maintBad), 4));
    } else d.push(missing('Maintenance ↔ production', 4, need('maintenance', 'production')));
    criterion('access', 'Accessibility', 15, d);
  }

  // ---------------- Penalties ----------------
  const P = RULES.penalty, penalties = [];
  for (const [a, z] of v.restrictedHits) {
    penalties.push({ id: 'restricted', label: `${def(a).short} in ${SITE.restricted.find(r => r.id === z).name}`, points: P.restricted });
  }
  if (v.roadHits.length) {
    const names = [...new Set(v.roadHits.map(([a]) => def(a).short))];
    penalties.push({ id: 'emergency', label: `Emergency access blocked by ${names.join(', ')}`, points: P.emergency });
  }
  if (has('loadingYard')) {
    const gap = Math.min(...SITE.roads.map(r => rectGap(rects.loadingYard, r)));
    if (gap > P.loadingRoadGap) {
      penalties.push({ id: 'loading', label: `Loading yard is ${m(gap)} from the nearest road`, points: P.loading });
    }
  }
  for (const [a, b] of v.overlaps) {
    penalties.push({ id: 'overlap', label: `${def(a).short} overlaps ${def(b).short}`, points: P.overlap });
  }

  const subtotal = r1(criteria.reduce((s, c) => s + c.score, 0));
  const penaltyTotal = penalties.reduce((s, p) => s + p.points, 0);
  const total = r1(Math.max(0, Math.min(100, subtotal + penaltyTotal)));
  const complete = BUILDINGS.every(b => has(b.id));
  const canSubmit = complete && v.outside.length === 0;

  return { total, subtotal, penaltyTotal, criteria, penalties, issues: v.issues, complete, canSubmit, placed: v.ids.length };
}

// ---- helpers ---------------------------------------------------------------

/** Names of pedestrian areas the straight truck route (gate → yard) passes through. */
function truckConflicts(layout, rects) {
  const yc = rectCentre(rects.loadingYard);
  const hits = [];
  for (const id of PEOPLE) if (rects[id] && segmentHitsRect(SITE.truckGate, yc, rects[id])) hits.push(BUILDING_BY_ID[id].short);
  // Pedestrian path: parking → admin entrance → production staff door.
  const pts = [];
  if (rects.parking) pts.push(rectCentre(rects.parking));
  if (rects.admin) pts.push(doorPoint(BUILDING_BY_ID.admin, layout.admin, 'entrance'));
  if (rects.production) pts.push(doorPoint(BUILDING_BY_ID.production, layout.production, 'staff'));
  for (let i = 0; i < pts.length - 1; i++) {
    if (segmentsCross(SITE.truckGate, yc, pts[i], pts[i + 1])) { hits.push('pedestrian walkway'); break; }
  }
  return [...new Set(hits)];
}

/** True if at least one side of the building has a clear strip for fire engines. */
function hasFireAccess(id, rects) {
  const r = rects[id], s = RULES.safety.fireStrip;
  const strips = [
    { x0: r.x0, y0: r.y0 - s, x1: r.x1, y1: r.y0 },
    { x0: r.x0, y0: r.y1, x1: r.x1, y1: r.y1 + s },
    { x0: r.x0 - s, y0: r.y0, x1: r.x0, y1: r.y1 },
    { x0: r.x1, y0: r.y0, x1: r.x1 + s, y1: r.y1 },
  ];
  return strips.some(st =>
    rectInside(st, SITE_RECT) &&
    !Object.entries(rects).some(([o, or]) => o !== id && rectsOverlap(st, or)) &&
    !SITE.restricted.some(z => rectsOverlap(st, z)));
}

/** Is there a free expansion plot (either orientation) touching production? */
function hasExpansionSpace(rects) {
  const { w, d, maxGap } = RULES.space.expansion, g = SITE.grid, p = rects.production;
  const blockers = [...Object.entries(rects).filter(([id]) => id !== 'production').map(([, r]) => r),
                    ...SITE.roads, ...SITE.restricted];
  for (const [cw, cd] of [[w, d], [d, w]]) {
    for (let x = Math.floor((p.x0 - cw - maxGap) / g) * g; x <= p.x1 + maxGap; x += g) {
      for (let y = Math.floor((p.y0 - cd - maxGap) / g) * g; y <= p.y1 + maxGap; y += g) {
        const c = { x0: x, y0: y, x1: x + cw, y1: y + cd };
        if (rectsOverlap(c, p) || rectGap(c, p) > maxGap || !rectInside(c, SITE_RECT)) continue;
        if (!blockers.some(b => rectsOverlap(c, b))) return true;
      }
    }
  }
  return false;
}
