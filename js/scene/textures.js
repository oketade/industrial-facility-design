// ---------------------------------------------------------------------------
// js/scene/textures.js — procedural textures drawn on <canvas>.
// No image files to download → fast on mobile, nothing to host.
// Every texture is cached, so each one is created only once.
// ---------------------------------------------------------------------------
import * as THREE from 'three';

const cache = new Map();

function make(key, size, draw, { repeat = [1, 1], srgb = true } = {}) {
  const k = `${key}|${repeat}`;
  if (cache.has(k)) return cache.get(k);
  const c = document.createElement('canvas');
  c.width = Array.isArray(size) ? size[0] : size;
  c.height = Array.isArray(size) ? size[1] : size;
  const g = c.getContext('2d');
  draw(g, c.width, c.height);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  cache.set(k, t);
  return t;
}

// Deterministic pseudo-random so textures look the same on every device.
function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

function noise(g, w, h, base, spread, count, seed, sizeMax = 2) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const v = (r() - 0.5) * spread;
    g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
    const s = 1 + r() * sizeMax;
    g.fillRect(r() * w, r() * h, s, s);
  }
}

export const tex = {
  grass: (rep = [60, 60]) => make('grass', 256, (g, w, h) => {
    noise(g, w, h, '#5f7d3f', 0.35, 9000, 7, 3);
    const r = rng(3);
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(120,150,70,${r() * 0.4})`; g.fillRect(r() * w, r() * h, 1, 3 + r() * 4); }
  }, { repeat: rep }),

  plot: (rep = [24, 16]) => make('plot', 256, (g, w, h) => {
    noise(g, w, h, '#7c8a5a', 0.3, 8000, 11, 3);
    const r = rng(5);
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(140,125,90,${r() * 0.25})`; g.beginPath(); g.arc(r() * w, r() * h, 4 + r() * 14, 0, 7); g.fill(); }
  }, { repeat: rep }),

  asphalt: (rep = [1, 1]) => make('asphalt', 256, (g, w, h) => noise(g, w, h, '#3d4146', 0.25, 12000, 21, 1.5), { repeat: rep }),

  concrete: (rep = [1, 1]) => make('concrete', 256, (g, w, h) => {
    noise(g, w, h, '#a9aaa4', 0.18, 7000, 31, 2);
    g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 2; g.strokeRect(0, 0, w, h);
  }, { repeat: rep }),

  gravel: (rep = [1, 1]) => make('gravel', 256, (g, w, h) => noise(g, w, h, '#8b877d', 0.45, 14000, 41, 2.5), { repeat: rep }),

  // Corrugated metal cladding: vertical ribs. Tinted by material colour.
  cladding: (rep = [1, 1]) => make('cladding', 128, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 8) {
      const grd = g.createLinearGradient(x, 0, x + 8, 0);
      grd.addColorStop(0, '#d4d6d8'); grd.addColorStop(0.5, '#ffffff'); grd.addColorStop(1, '#bfc2c5');
      g.fillStyle = grd; g.fillRect(x, 0, 8, h);
    }
  }, { repeat: rep }),

  roof: (rep = [1, 1]) => make('roof', 128, (g, w, h) => {
    noise(g, w, h, '#8a9096', 0.15, 2500, 51, 2);
    g.fillStyle = 'rgba(0,0,0,0.12)';
    for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 2, h);
  }, { repeat: rep }),

  // Office curtain wall: rows of windows with mullions.
  windows: (rep = [1, 1]) => make('windows', 256, (g, w, h) => {
    g.fillStyle = '#e8eaec'; g.fillRect(0, 0, w, h);
    const r = rng(61);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) {
      const lit = r() > 0.7;
      const grd = g.createLinearGradient(0, y * 64, 0, y * 64 + 48);
      grd.addColorStop(0, lit ? '#9fc6e6' : '#4e6d86'); grd.addColorStop(1, lit ? '#d6e9f5' : '#2c4257');
      g.fillStyle = grd; g.fillRect(x * 32 + 3, y * 64 + 10, 26, 44);
    }
  }, { repeat: rep }),

  // Horizontal strip windows for industrial halls.
  stripWindows: (rep = [1, 1]) => make('stripWindows', [256, 32], (g, w, h) => {
    g.fillStyle = '#2f4659'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(180,215,240,0.45)'; g.fillRect(0, 2, w, 10);
    g.fillStyle = '#c9ced3';
    for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 3, h);
  }, { repeat: rep }),

  rollerDoor: () => make('rollerDoor', 64, (g, w, h) => {
    g.fillStyle = '#b9bec4'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1);
  }),

  hazard: (rep = [1, 1]) => make('hazard', 64, (g, w, h) => {
    g.fillStyle = '#f2c230'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1b1b1b';
    for (let i = -h; i < w; i += 32) { g.beginPath(); g.moveTo(i, h); g.lineTo(i + 16, h); g.lineTo(i + 16 + h, 0); g.lineTo(i + h, 0); g.fill(); }
  }, { repeat: rep }),

  water: (rep = [4, 4]) => make('water', 256, (g, w, h) => {
    noise(g, w, h, '#3d6a78', 0.12, 3000, 71, 3);
    g.strokeStyle = 'rgba(200,230,240,0.18)'; g.lineWidth = 1.5;
    const r = rng(73);
    for (let i = 0; i < 40; i++) { const x = r() * w, y = r() * h; g.beginPath(); g.arc(x, y, 6 + r() * 12, 0.2, 1.4); g.stroke(); }
  }, { repeat: rep }),

  // Parking bays: one row of bays with white lines (tile vertically for rows).
  parking: (rep = [1, 1]) => make('parking', 256, (g, w, h) => {
    noise(g, w, h, '#45494e', 0.22, 9000, 81, 1.5);
    g.fillStyle = '#e9e9e2';
    for (let x = 0; x <= w; x += 256 / 10) g.fillRect(Math.min(x, w - 3), 0, 3, h * 0.42);
    for (let x = 0; x <= w; x += 256 / 10) g.fillRect(Math.min(x, w - 3), h * 0.58, 3, h * 0.42);
  }, { repeat: rep }),

  yard: (rep = [1, 1]) => make('yard', 256, (g, w, h) => {
    noise(g, w, h, '#8f918d', 0.2, 9000, 91, 2);
    g.strokeStyle = '#f2c230'; g.lineWidth = 3;
    for (let x = 28; x < w; x += 50) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h * 0.45); g.stroke(); }
    g.setLineDash([10, 8]); g.strokeStyle = '#ffffff';
    g.beginPath(); g.moveTo(0, h * 0.7); g.lineTo(w, h * 0.7); g.stroke();
  }, { repeat: rep }),

  // Striped/hatched overlay for restricted zones.
  hatch: (color = '#e5484d') => make(`hatch${color}`, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = color; g.lineWidth = 6;
    for (let i = -w; i < w * 2; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); }
  }),
};

/** Screen-size factor for labels: smaller on narrow portrait screens. */
export const labelScale = () => (innerWidth < 760 ? 0.78 : 1);

/** A text sprite texture (labels and signs). Returns { texture, aspect }. */
export function textTexture(text, { bg = 'rgba(15,20,26,0.88)', fg = '#ffffff', accent = null, font = 600, px = 44 } = {}) {
  const k = `text|${text}|${bg}|${fg}|${accent}|${px}`;
  if (cache.has(k)) return cache.get(k);
  const c = document.createElement('canvas'), g = c.getContext('2d');
  const fontStr = `${font} ${px}px Inter, system-ui, sans-serif`;
  g.font = fontStr;
  const tw = Math.ceil(g.measureText(text).width);
  c.width = tw + px * 1.2 + (accent ? px * 0.5 : 0); c.height = Math.round(px * 1.7);
  g.font = fontStr;
  if (bg) { g.fillStyle = bg; roundRect(g, 0, 0, c.width, c.height, px * 0.35); g.fill(); }
  let x = px * 0.6;
  if (accent) { g.fillStyle = accent; g.beginPath(); g.arc(x + px * 0.12, c.height / 2, px * 0.2, 0, 7); g.fill(); x += px * 0.5; }
  g.fillStyle = fg; g.textBaseline = 'middle'; g.fillText(text, x, c.height / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const out = { texture: t, aspect: c.width / c.height };
  cache.set(k, out);
  return out;
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
