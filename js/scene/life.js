// ---------------------------------------------------------------------------
// js/scene/life.js — "life" in the world: moving trucks, cars, forklifts,
// people and chimney smoke. Any model can register a ticker; the world's
// render loop calls the tickers of objects that are actually on screen.
// Turning life off (Traffic button) freezes everything and saves battery.
// ---------------------------------------------------------------------------

export const life = {
  enabled: true,
  tickers: new Set(),          // { obj, fn(dt, t) }
  time: 0,
};

/** Register `fn(dt, time)` to run every frame while `obj` is visible in the scene. */
export function addTicker(obj, fn) {
  const t = { obj, fn };
  life.tickers.add(t);
  return () => life.tickers.delete(t);
}

/** True when obj and all its parents are visible and it is attached to a scene. */
export function isShown(obj) {
  for (let o = obj; o; o = o.parent) {
    if (!o.visible) return false;
    if (o.isScene) return true;
  }
  return false;
}

/** Run all visible tickers. Returns true if anything moved (→ render a frame). */
export function tickLife(dt) {
  if (!life.enabled || !life.tickers.size) return false;
  life.time += dt;
  let moved = false;
  for (const t of life.tickers) {
    if (!isShown(t.obj)) continue;
    t.fn(dt, life.time);
    moved = true;
  }
  return moved;
}

/**
 * Follow a looping polyline path at constant speed.
 * points: [[x, z], ...] in world units. Returns { pos:[x,z], heading } for distance d.
 */
export function pathFollower(points, { loop = true } = {}) {
  const segs = [];
  let total = 0;
  const n = loop ? points.length : points.length - 1;
  for (let i = 0; i < n; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segs.push({ a, b, len, start: total });
    total += len;
  }
  return {
    length: total,
    at(d) {
      d = loop ? ((d % total) + total) % total : Math.max(0, Math.min(total, d));
      let s = segs[segs.length - 1];
      for (const seg of segs) if (d <= seg.start + seg.len) { s = seg; break; }
      const f = s.len ? (d - s.start) / s.len : 0;
      return {
        x: s.a[0] + (s.b[0] - s.a[0]) * f,
        z: s.a[1] + (s.b[1] - s.a[1]) * f,
        heading: Math.atan2(s.b[0] - s.a[0], s.b[1] - s.a[1]),
      };
    },
  };
}
