// ---------------------------------------------------------------------------
// js/ui/sfx.js — tiny synthesised sound effects (Web Audio API).
// No audio files, no copyright issues. Browsers only allow sound after a
// click/tap, so call unlock() from a user gesture first.
// ---------------------------------------------------------------------------
let ctx = null, master = null;
let muted = (() => { try { return localStorage.getItem('ifd.muted') === '1'; } catch { return false; } })();

export function unlock() {
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
  } catch { /* no audio available */ }
}
window.__sfxUnlock = unlock;

export const isMuted = () => muted;
export function setMuted(m) {
  muted = m;
  try { localStorage.setItem('ifd.muted', m ? '1' : '0'); } catch { /* ignore */ }
  if (master) master.gain.value = m ? 0 : 0.5;
}

const ok = () => ctx && !muted;
const now = () => ctx.currentTime;

function tone({ freq = 440, to = null, type = 'sine', start = 0, dur = 0.2, vol = 0.3, attack = 0.01 }) {
  const t = now() + start;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}

let noiseBuf = null;
function noise({ start = 0, dur = 0.1, vol = 0.3, freq = 1200, q = 0.8, type = 'bandpass' }) {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = now() + start;
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(master); src.start(t); src.stop(t + dur + 0.05);
}

/** Snare drumroll that swells, ending in a cymbal-ish crash. */
export function drumroll(seconds = 2) {
  if (!ok()) return;
  const hits = Math.floor(seconds * 22);
  for (let i = 0; i < hits; i++) {
    const p = i / hits;
    noise({ start: i / 22, dur: 0.06, vol: 0.05 + p * 0.25, freq: 1800, q: 0.6 });
  }
  noise({ start: seconds, dur: 1.2, vol: 0.35, freq: 6000, q: 0.3, type: 'highpass' });
  tone({ freq: 90, to: 50, type: 'sine', start: seconds, dur: 0.4, vol: 0.5 });
}

/** Reversing-truck beeps. */
export function reverseBeeps(n = 4) {
  if (!ok()) return;
  for (let i = 0; i < n; i++) tone({ freq: 1050, type: 'square', start: i * 0.55, dur: 0.28, vol: 0.08 });
}

/** Slide whistle (penguin slide). */
export function slideWhistle() {
  if (!ok()) return;
  tone({ freq: 500, to: 1400, type: 'sine', dur: 0.6, vol: 0.2 });
  tone({ freq: 1400, to: 700, type: 'sine', start: 0.65, dur: 0.35, vol: 0.2 });
}

export function boing() {
  if (!ok()) return;
  tone({ freq: 180, to: 520, type: 'triangle', dur: 0.25, vol: 0.3 });
}

export function pop(start = 0) {
  if (!ok()) return;
  noise({ start, dur: 0.25, vol: 0.4, freq: 900, q: 0.5 });
  tone({ freq: 160, to: 60, start, dur: 0.3, vol: 0.3 });
}

/** Fireworks: whoosh up + crackle. */
export function firework(start = 0) {
  if (!ok()) return;
  tone({ freq: 300, to: 1600, type: 'sawtooth', start, dur: 0.5, vol: 0.04 });
  pop(start + 0.5);
  for (let i = 0; i < 8; i++) noise({ start: start + 0.6 + i * 0.05 + Math.random() * 0.05, dur: 0.05, vol: 0.12, freq: 4000, q: 2 });
}

/** Short triumphant fanfare (original melody). */
export function fanfare(big = true) {
  if (!ok()) return;
  const notes = big
    ? [[523, 0, 0.18], [659, 0.18, 0.18], [784, 0.36, 0.18], [1047, 0.54, 0.6], [784, 1.2, 0.18], [1047, 1.38, 0.9]]
    : [[659, 0, 0.15], [784, 0.15, 0.15], [988, 0.3, 0.5]];
  for (const [f, st, d] of notes) {
    tone({ freq: f, type: 'square', start: st, dur: d, vol: 0.07 });
    tone({ freq: f / 2, type: 'triangle', start: st, dur: d, vol: 0.12 });
  }
}

/** Soft "ding" for small UI moments. */
export function ding() {
  if (!ok()) return;
  tone({ freq: 1320, type: 'sine', dur: 0.5, vol: 0.15 });
  tone({ freq: 1980, type: 'sine', dur: 0.4, vol: 0.06 });
}

/** Lion roar: low growl with rumble. */
export function roar(start = 0) {
  if (!ok()) return;
  tone({ freq: 120, to: 70, type: 'sawtooth', start, dur: 1.1, vol: 0.18, attack: 0.15 });
  noise({ start, dur: 1.1, vol: 0.25, freq: 300, q: 0.7, type: 'lowpass' });
}
