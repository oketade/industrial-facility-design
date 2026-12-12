// ---------------------------------------------------------------------------
// js/game/geometry.js — pure 2D geometry helpers (no Three.js, runs in Node).
// Rectangles are axis-aligned: { x0, y0, x1, y1 } with x0 < x1, y0 < y1.
// Buildings only rotate in 90° steps, so axis-aligned rectangles are exact.
// ---------------------------------------------------------------------------

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Footprint size after rotation (90/270 swap width and depth). */
export function footprintSize(def, rot) {
  const swap = rot === 90 || rot === 270;
  return swap ? { w: def.d, d: def.w } : { w: def.w, d: def.d };
}

/** World rectangle of a placed building. p = { x, y, rot } (centre). */
export function buildingRect(def, p) {
  const { w, d } = footprintSize(def, p.rot);
  return { x0: p.x - w / 2, y0: p.y - d / 2, x1: p.x + w / 2, y1: p.y + d / 2 };
}

/** Rotate a local offset by rot degrees (clockwise seen from above; y = south). */
export function rotateOffset(dx, dy, rot) {
  const a = (rot * Math.PI) / 180;
  const c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a));
  return { x: dx * c - dy * s + 0, y: dx * s + dy * c + 0 }; // +0 normalises -0
}

/** World position of a named door of a placed building. */
export function doorPoint(def, p, doorName) {
  const off = def.doors[doorName];
  const r = rotateOffset(off.x, off.y, p.rot);
  return { x: p.x + r.x, y: p.y + r.y };
}

export const area = r => (r.x1 - r.x0) * (r.y1 - r.y0);

/** True if rectangles share interior area (touching edges is allowed). */
export function rectsOverlap(a, b, eps = 1e-6) {
  return a.x0 < b.x1 - eps && b.x0 < a.x1 - eps && a.y0 < b.y1 - eps && b.y0 < a.y1 - eps;
}

/** Shortest distance between two rectangles (0 if touching/overlapping). */
export function rectGap(a, b) {
  const dx = Math.max(0, a.x0 - b.x1, b.x0 - a.x1);
  const dy = Math.max(0, a.y0 - b.y1, b.y0 - a.y1);
  return Math.hypot(dx, dy);
}

export const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
export const rectCentre = r => ({ x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 });

/** Distance from a point to a rectangle (0 if inside). */
export function pointRectDist(p, r) {
  const dx = Math.max(r.x0 - p.x, 0, p.x - r.x1);
  const dy = Math.max(r.y0 - p.y, 0, p.y - r.y1);
  return Math.hypot(dx, dy);
}

export function rectInside(inner, outer, eps = 1e-6) {
  return inner.x0 >= outer.x0 - eps && inner.y0 >= outer.y0 - eps &&
         inner.x1 <= outer.x1 + eps && inner.y1 <= outer.y1 + eps;
}

/** Does segment p→q pass through the interior of rect r? (Liang–Barsky clip) */
export function segmentHitsRect(p, q, r) {
  let t0 = 0, t1 = 1;
  const dx = q.x - p.x, dy = q.y - p.y;
  const checks = [[-dx, p.x - r.x0], [dx, r.x1 - p.x], [-dy, p.y - r.y0], [dy, r.y1 - p.y]];
  for (const [pp, qq] of checks) {
    if (pp === 0) { if (qq < 0) return false; continue; }
    const t = qq / pp;
    if (pp < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
    else        { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return t1 - t0 > 1e-6; // ignore grazing a single corner point
}

/** Do segments a1→a2 and b1→b2 properly cross? */
export function segmentsCross(a1, a2, b1, b2) {
  const o = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  const d1 = o(b1, b2, a1), d2 = o(b1, b2, a2), d3 = o(a1, a2, b1), d4 = o(a1, a2, b2);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

/**
 * Linear score between a "good" and a "bad" value.
 * Returns 1 at or beyond `good`, 0 at or beyond `bad`. Works in both directions
 * (good < bad for "smaller is better", good > bad for "bigger is better").
 */
export function ramp(v, good, bad) {
  if (good === bad) return v <= good ? 1 : 0;
  return clamp((bad - v) / (bad - good), 0, 1);
}
