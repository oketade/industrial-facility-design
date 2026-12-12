// tests/scoring.test.js — run with:  node --test tests/
// Uses only Node's built-in test runner (no npm install needed).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreLayout, validateLayout } from '../js/game/scoring.js';
import { rotateOffset, segmentHitsRect, rectsOverlap, rectGap, ramp, doorPoint } from '../js/game/geometry.js';
import { BUILDING_BY_ID } from '../js/data/buildings.js';

import { REFERENCE_LAYOUT as GOOD } from '../js/data/reference.js';

test('geometry: rotation is clockwise seen from above (y points south)', () => {
  assert.deepEqual(rotateOffset(10, 0, 90), { x: 0, y: 10 });
  assert.deepEqual(rotateOffset(10, 0, 180), { x: -10, y: 0 });
  assert.deepEqual(rotateOffset(0, 10, 270), { x: 10, y: 0 });
});

test('geometry: overlap ignores touching edges, gap measures clearance', () => {
  const a = { x0: 0, y0: 0, x1: 10, y1: 10 };
  assert.equal(rectsOverlap(a, { x0: 10, y0: 0, x1: 20, y1: 10 }), false);
  assert.equal(rectsOverlap(a, { x0: 9, y0: 0, x1: 20, y1: 10 }), true);
  assert.equal(rectGap(a, { x0: 13, y0: 14, x1: 20, y1: 20 }), 5);
});

test('geometry: segment/rect intersection and ramp', () => {
  const r = { x0: 0, y0: 0, x1: 10, y1: 10 };
  assert.equal(segmentHitsRect({ x: -5, y: 5 }, { x: 15, y: 5 }, r), true);
  assert.equal(segmentHitsRect({ x: -5, y: 20 }, { x: 15, y: 20 }, r), false);
  assert.equal(ramp(10, 20, 100), 1);
  assert.equal(ramp(60, 20, 100), 0.5);
  assert.equal(ramp(30, 25, 5), 1);   // bigger-is-better direction
});

test('door positions rotate with the building', () => {
  const def = BUILDING_BY_ID.rawWarehouse;
  assert.deepEqual(doorPoint(def, { x: 100, y: 100, rot: 0 }, 'feed'), { x: 120, y: 100 });
  assert.deepEqual(doorPoint(def, { x: 100, y: 100, rot: 180 }, 'feed'), { x: 80, y: 100 });
});

test('reference layout scores high with no penalties and is submittable', () => {
  const r = scoreLayout(GOOD);
  assert.equal(r.penalties.length, 0);
  assert.ok(r.total >= 85, `expected ≥ 85, got ${r.total}`);
  assert.equal(r.complete, true);
  assert.equal(r.canSubmit, true);
  const maxSum = r.criteria.reduce((s, c) => s + c.max, 0);
  assert.equal(maxSum, 100);
  for (const c of r.criteria) assert.ok(c.score >= 0 && c.score <= c.max);
});

test('scoring is deterministic', () => {
  assert.deepEqual(scoreLayout(GOOD), scoreLayout(structuredClone(GOOD)));
});

test('empty and partial layouts cannot be submitted', () => {
  const empty = scoreLayout({});
  assert.equal(empty.total, 0);
  assert.equal(empty.canSubmit, false);
  const partial = scoreLayout({ production: GOOD.production });
  assert.equal(partial.complete, false);
  assert.equal(partial.canSubmit, false);
});

test('overlap penalty: -10 per overlapping pair', () => {
  const L = structuredClone(GOOD);
  L.admin = { ...L.parking }; // admin on top of parking
  const r = scoreLayout(L);
  const overlaps = r.penalties.filter(p => p.id === 'overlap');
  assert.equal(overlaps.length, 1);
  assert.equal(overlaps[0].points, -10);
  assert.ok(r.issues.admin.some(s => s.includes('Overlaps')));
});

test('restricted zone penalty: -10 per building in a zone', () => {
  const L = structuredClone(GOOD);
  L.maintenance = { x: 220, y: 15, rot: 0 }; // inside substation
  const r = scoreLayout(L);
  assert.ok(r.penalties.some(p => p.id === 'restricted' && p.points === -10));
});

test('blocked emergency access: -15 once, even if several roads are blocked', () => {
  const L = structuredClone(GOOD);
  L.parking = { x: 120, y: 100, rot: 0 };   // on spine road
  L.admin = { x: 150, y: 64, rot: 0 };      // on logistics road
  const r = scoreLayout(L);
  const em = r.penalties.filter(p => p.id === 'emergency');
  assert.equal(em.length, 1);
  assert.equal(em[0].points, -15);
});

test('poor loading access: -5 when the yard is far from every road', () => {
  const L = structuredClone(GOOD);
  L.loadingYard = { x: 60, y: 140, rot: 0 }; // x 45-75, y 127.5-152.5, far from roads
  L.parking = { x: 190, y: 140, rot: 0 };
  const r = scoreLayout(L);
  assert.ok(r.penalties.some(p => p.id === 'loading' && p.points === -5));
});

test('total is clamped to 0..100', () => {
  const pile = Object.fromEntries(Object.keys(GOOD).map(id => [id, { x: 220, y: 18, rot: 0 }]));
  const r = scoreLayout(pile);
  assert.equal(r.total, 0);
});

test('outside the boundary is flagged and blocks submission', () => {
  const L = structuredClone(GOOD);
  L.parking = { x: 2, y: 2, rot: 0 };
  const v = validateLayout(L);
  assert.deepEqual(v.outside, ['parking']);
  assert.equal(scoreLayout(L).canSubmit, false);
});

test('a careless layout scores clearly lower than the reference', () => {
  const BAD = {
    production: { x: 200, y: 120, rot: 0 }, rawWarehouse: { x: 30, y: 20, rot: 0 },
    finishedWarehouse: { x: 90, y: 20, rot: 0 }, loadingYard: { x: 70, y: 140, rot: 0 },
    maintenance: { x: 100, y: 140, rot: 0 }, admin: { x: 220, y: 50, rot: 0 }, parking: { x: 150, y: 20, rot: 0 },
  };
  const bad = scoreLayout(BAD).total, good = scoreLayout(GOOD).total;
  assert.ok(bad < good - 30, `bad=${bad} good=${good}`);
});
