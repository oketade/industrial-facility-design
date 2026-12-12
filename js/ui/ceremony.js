// ---------------------------------------------------------------------------
// js/ui/ceremony.js — the winners' show.
//
//   startCeremony(rows, { onLayout })  presenter screen: intro → 🥉 → 🥈 → 🥇 → finale
//   showPhoneResult({ position, of, total, name })   personal result on a phone
//
// Everything is DOM + CSS animation + one confetti/firework canvas. The animals
// are emoji, sounds are synthesised (sfx.js), so nothing has to be downloaded.
// ---------------------------------------------------------------------------
import { esc } from './leaderboard.js';
import * as sfx from './sfx.js';

const wait = ms => new Promise(r => setTimeout(r, ms));
const fmt = n => (Math.round(Number(n) * 10) / 10).toString();

// ===================================================================== particles
function createParticles(canvas) {
  const g = canvas.getContext('2d');
  let parts = [], raf = 0, rainUntil = 0, rainColors = [];
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const resize = () => { canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr; };
  resize(); addEventListener('resize', resize);
  const W = () => canvas.width, H = () => canvas.height;

  function confettiPiece(x, y, colors, burst = false) {
    const a = Math.random() * Math.PI * 2, sp = burst ? 6 + Math.random() * 10 : 0;
    return {
      kind: 'confetti', x, y,
      vx: burst ? Math.cos(a) * sp * dpr : (Math.random() - 0.5) * 2 * dpr,
      vy: burst ? (Math.sin(a) * sp - 6) * dpr : (2 + Math.random() * 3) * dpr,
      rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
      w: (6 + Math.random() * 8) * dpr, h: (4 + Math.random() * 6) * dpr,
      color: colors[Math.floor(Math.random() * colors.length)], life: 1, decay: burst ? 0.004 : 0,
    };
  }
  function tick() {
    g.clearRect(0, 0, W(), H());
    if (performance.now() < rainUntil) {
      for (let i = 0; i < 4; i++) parts.push(confettiPiece(Math.random() * W(), -20, rainColors));
    }
    for (const p of parts) {
      if (p.kind === 'confetti') {
        p.vy += 0.12 * dpr * (p.decay ? 1.4 : 0.35); p.vx *= 0.99; p.x += p.vx + Math.sin(p.rot) * 0.6 * dpr; p.y += p.vy; p.rot += p.vr;
        p.life -= p.decay;
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.globalAlpha = Math.max(0, p.life);
        g.fillStyle = p.color; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.rot * 2)) + 1); g.restore();
      } else { // spark
        p.vy += 0.05 * dpr; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx; p.y += p.vy; p.life -= p.decay;
        g.globalAlpha = Math.max(0, p.life); g.fillStyle = p.color;
        g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill();
      }
    }
    g.globalAlpha = 1;
    parts = parts.filter(p => p.life > 0 && p.y < H() + 40);
    if (parts.length > 1400) parts.splice(0, parts.length - 1400);
    raf = requestAnimationFrame(tick);
  }
  raf = requestAnimationFrame(tick);
  return {
    rain(ms, colors) { rainUntil = performance.now() + ms; rainColors = colors; },
    burst(x, y, colors, n = 120) { for (let i = 0; i < n; i++) parts.push(confettiPiece(x * dpr, y * dpr, colors, true)); },
    firework(x, y, color) {
      const n = 70;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, sp = (2.5 + Math.random() * 3.5) * dpr;
        parts.push({ kind: 'spark', x: x * dpr, y: y * dpr, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: (1.5 + Math.random() * 1.8) * dpr,
          color: Math.random() < 0.25 ? '#fff6d5' : color, life: 1, decay: 0.012 + Math.random() * 0.01 });
      }
    },
    clear() { parts = []; rainUntil = 0; },
    destroy() { cancelAnimationFrame(raf); removeEventListener('resize', resize); },
  };
}

const GOLD = ['#ffd54a', '#f5a524', '#ffe9a3', '#fff', '#e8b400'];
const SILVER = ['#e6edf5', '#b8c4d2', '#ffffff', '#9fb0c4'];
const BRONZE = ['#e0955a', '#c26b2e', '#f3c09a', '#fff'];
const PARTY = ['#f5a524', '#3fb27f', '#4f8fd9', '#e5484d', '#9b8cf0', '#ffd54a'];

// ===================================================================== art
const FORKLIFT_SVG = `
<svg class="forklift" viewBox="0 0 320 190" aria-hidden="true">
  <rect x="118" y="6" width="8" height="150" rx="2" fill="#4b5563"/>
  <rect x="132" y="6" width="8" height="150" rx="2" fill="#4b5563"/>
  <rect x="110" y="96" width="34" height="58" rx="3" fill="#6b7280"/>
  <rect x="0" y="146" width="140" height="8" rx="2" fill="#9ca3af"/>
  <rect x="150" y="86" width="170" height="64" rx="6" fill="#f5a524"/>
  <rect x="198" y="28" width="86" height="8" rx="3" fill="#1f2937"/>
  <rect x="200" y="34" width="6" height="54" fill="#1f2937"/><rect x="276" y="34" width="6" height="54" fill="#1f2937"/>
  <path d="M208 40 L274 40 L274 86 L208 86 Z" fill="#9ad1ff" opacity=".55"/>
  <rect x="290" y="96" width="30" height="40" rx="4" fill="#374151"/>
  <rect x="150" y="132" width="170" height="18" fill="#d38b0f"/>
  <circle cx="186" cy="158" r="24" fill="#111827"/><circle cx="186" cy="158" r="9" fill="#6b7280"/>
  <circle cx="288" cy="158" r="24" fill="#111827"/><circle cx="288" cy="158" r="9" fill="#6b7280"/>
  <circle cx="300" cy="20" r="7" fill="#ff5a3c" class="beacon"/>
</svg>`;
const CHIMNEY = side => `
  <div class="chimney ${side}">
    <div class="smoke s1"></div><div class="smoke s2"></div><div class="smoke s3"></div>
    <div class="stack"><i></i><i></i></div><div class="factory"><b></b><b></b><b></b></div>
  </div>`;

function card(row, place) {
  const medal = ['🥇', '🥈', '🥉'][place - 1];
  const label = ['1st place', '2nd place', '3rd place'][place - 1];
  return `
    <div class="cer-card p${place}">
      <div class="cer-medal">${medal}</div>
      <div class="cer-place">${label}</div>
      <div class="cer-name">${esc(row.team_name)}</div>
      ${row.members ? `<div class="cer-members">${esc(row.members)}</div>` : ''}
      <div class="cer-score"><b>${fmt(row.total)}</b> / 100 <span class="tag">${row.mode === 'solo' ? 'SOLO' : 'TEAM'}</span></div>
    </div>`;
}

// ===================================================================== presenter
export function startCeremony(rows, { onLayout, awards = [] } = {}) {
  sfx.unlock();
  document.querySelector('.cer')?.remove();
  const top = rows.slice(0, 3);
  const root = document.createElement('div');
  root.className = 'cer';
  root.innerHTML = `
    <canvas class="cer-fx"></canvas>
    <div class="cer-stage"></div>
    <div class="cer-caption"></div>
    <div class="cer-controls">
      <button class="btn small" data-act="mute"></button>
      <button class="btn primary" data-act="next">Next ▶</button>
      <button class="icon-btn" data-act="close" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>`;
  document.body.appendChild(root);
  const fx = createParticles(root.querySelector('.cer-fx'));
  const stage = root.querySelector('.cer-stage');
  const caption = root.querySelector('.cer-caption');
  const nextBtn = root.querySelector('[data-act=next]');
  const muteBtn = root.querySelector('[data-act=mute]');
  const renderMute = () => { muteBtn.textContent = sfx.isMuted() ? '🔇 Sound off' : '🔊 Sound on'; };
  renderMute();

  let token = 0;          // increments on every scene so old timers stop
  const alive = t => t === token && root.isConnected;
  const say = (html) => { caption.classList.remove('show'); void caption.offsetWidth; caption.innerHTML = html; caption.classList.add('show'); };
  const setStage = html => { stage.innerHTML = html; caption.classList.remove('show'); };

  // ----- scenes
  const scenes = [];
  scenes.push(async t => {
    setStage(`<div class="cer-intro"><div class="trophy">🏆</div><h1>And the winners are…</h1>
      <p>${rows.length} design${rows.length === 1 ? '' : 's'} submitted</p></div>`);
    if (!rows.length) { say('No designs were submitted in this session.'); return; }
    await wait(400); if (!alive(t)) return;
    say(awards.length ? `First, ${awards.length} special award${awards.length === 1 ? '' : 's'} for teams outside the top 3! Press <b>Next ▶</b> (or Space)`
      : top.length >= 3 ? 'Press <b>Next ▶</b> (or Space) to reveal 3rd place' : 'Press <b>Next ▶</b> (or Space) to reveal the winners');
  });

  awards.forEach((a, i) => scenes.push(async t => {   // ---------- category awards
    setStage(`<div class="cer-drum"><span>🏅</span><h2>${esc(a.title)}…</h2></div>`);
    sfx.drumroll(1.2); await wait(1300); if (!alive(t)) return;
    setStage(`<div class="cer-award"><div class="aw-emoji">${a.emoji}</div><div class="aw-title">${esc(a.title)}</div>
      <div class="aw-team">${esc(a.team)}</div><div class="aw-detail">${esc(a.detail)}</div></div>`);
    await wait(40); if (!alive(t)) return;
    stage.querySelector('.cer-award').classList.add('in');
    sfx.pop(0.4); sfx.ding();
    fx.burst(innerWidth / 2, innerHeight * 0.42, PARTY, 90);
    const last = i === awards.length - 1;
    say(last ? (top.length >= 3 ? 'And now… the podium. Press <b>Next ▶</b> for 3rd place' : 'And now… the winners. Press <b>Next ▶</b>') : `Award ${i + 1} of ${awards.length}. Press <b>Next ▶</b>`);
  }));

  if (top[2]) scenes.push(async t => {          // ---------- 🥉 forklift + turtle
    setStage(`<div class="cer-drum"><span>🥁</span><h2>3rd place…</h2></div>`);
    sfx.drumroll(1.8); await wait(1900); if (!alive(t)) return;
    setStage(`
      <div class="floor"></div>
      <div class="bronze-wrap">${card(top[2], 3)}</div>
      <div class="fork-rig">
        ${FORKLIFT_SVG}
        <div class="fork-load"><div class="crate">🥉</div><span class="turtle">🐢</span></div>
      </div>`);
    sfx.reverseBeeps(6);
    await wait(3300); if (!alive(t)) return;
    const rig = stage.querySelector('.fork-rig'), load = stage.querySelector('.fork-load');
    load.classList.add('drop');
    sfx.pop(0.35); await wait(450); if (!alive(t)) return;
    stage.querySelector('.bronze-wrap').classList.add('up');
    await wait(450); if (!alive(t)) return;
    fx.burst(innerWidth / 2, innerHeight * 0.45, BRONZE, 90);
    stage.querySelector('.turtle').classList.add('wave');
    say('🐢 <i>“Slow and steady builds the factory!”</i>');
    await wait(1800); if (!alive(t)) return;
    rig.classList.add('leave');
  });

  if (top[1]) scenes.push(async t => {          // ---------- 🥈 penguin slide
    setStage(`<div class="cer-drum"><span>🥁</span><h2>2nd place…</h2></div>`);
    sfx.drumroll(1.8); await wait(1900); if (!alive(t)) return;
    setStage(`
      <div class="floor ice"></div>
      <div class="silver-wrap">${card(top[1], 2)}</div>
      <div class="penguin-rig"><span class="penguin">🐧</span><span class="p-medal">🥈</span></div>
      <div class="sparkles">${'<i>✨</i>'.repeat(8)}</div>`);
    sfx.slideWhistle();
    const rig = stage.querySelector('.penguin-rig');
    rig.classList.add('slide');
    await wait(1700); if (!alive(t)) return;
    sfx.boing(); rig.classList.add('stand');
    await wait(500); if (!alive(t)) return;
    stage.querySelector('.silver-wrap').classList.add('up');
    stage.querySelector('.sparkles').classList.add('on');
    fx.burst(innerWidth / 2, innerHeight * 0.4, SILVER, 110);
    sfx.fanfare(false);
    say('🐧 <i>“So close… the penguin believes in you!”</i>');
  });

  scenes.push(async t => {                      // ---------- 🥇 grand opening
    if (!top[0]) { setStage(''); say('No winner yet.'); return; }
    setStage(`<div class="cer-drum big"><span>🥁</span><h2>And the winner is…</h2></div>`);
    sfx.drumroll(2.8); await wait(2900); if (!alive(t)) return;
    for (const n of [3, 2, 1]) {
      setStage(`<div class="countdown">${n}</div>`); sfx.ding();
      await wait(750); if (!alive(t)) return;
    }
    setStage(`
      ${CHIMNEY('left')}${CHIMNEY('right')}
      <div class="gold-wrap">${card(top[0], 1)}<div class="crown">👑</div></div>
      <div class="lion-rig"><div class="hardhat"></div><span class="lion">🦁</span></div>
      <div class="ribbon"><i class="l"></i><i class="r"></i><span class="bow">🎀</span></div>
      <div class="scissors">✂️</div>`);
    await wait(50); if (!alive(t)) return;
    stage.querySelectorAll('.chimney').forEach(c => c.classList.add('up'));
    await wait(1100); if (!alive(t)) return;
    const shoot = (i) => {
      const left = i % 2 === 0;
      const x = left ? innerWidth * 0.12 : innerWidth * 0.88;
      sfx.firework();
      setTimeout(() => { if (alive(t)) fx.firework(x + (Math.random() - 0.5) * 140, innerHeight * (0.15 + Math.random() * 0.15), GOLD[i % GOLD.length]); }, 500);
    };
    for (let i = 0; i < 4; i++) setTimeout(() => alive(t) && shoot(i), i * 450);
    await wait(1500); if (!alive(t)) return;
    stage.querySelector('.scissors').classList.add('cut');
    await wait(1000); if (!alive(t)) return;
    stage.querySelector('.ribbon').classList.add('cut'); sfx.pop();
    await wait(500); if (!alive(t)) return;
    stage.querySelector('.gold-wrap').classList.add('up');
    stage.querySelector('.lion-rig').classList.add('in'); sfx.roar();
    await wait(1200); if (!alive(t)) return;
    stage.querySelector('.crown').classList.add('drop');
    await wait(700); if (!alive(t)) return;
    sfx.fanfare(true);
    fx.rain(7000, GOLD); fx.burst(innerWidth / 2, innerHeight * 0.4, GOLD, 160);
    say('🦁 <b>Chief Industrial Planner of the Year!</b>');
    for (let i = 4; i < 10; i++) setTimeout(() => alive(t) && shoot(i), 900 + (i - 4) * 700);
  });

  scenes.push(async t => {                      // ---------- finale
    fx.clear();
    const podium = [top[1], top[0], top[2]].map((r, i) => r ? `
      <div class="pod pod${[2, 1, 3][i]}"><div class="pod-name">${esc(r.team_name)}</div><div class="pod-score">${fmt(r.total)}</div>
        <div class="pod-block">${['🥈', '🥇', '🥉'][i]}</div></div>` : '<div class="pod empty"></div>').join('');
    setStage(`<div class="finale"><h1>Congratulations! 🎉</h1><div class="podium">${podium}</div>
      ${top[0] && onLayout ? '<button class="btn primary big" data-act="layout">🏗️ Show the winning layout in 3D</button>' : ''}</div>`);
    fx.rain(2500, PARTY);
    stage.querySelector('[data-act=layout]')?.addEventListener('click', () => { close(); onLayout(top[0]); });
    nextBtn.hidden = true;
  });

  let idx = -1;
  function next() {
    if (idx >= scenes.length - 1) return;
    idx++; token++;
    fx.clear();
    sfx.unlock();
    scenes[idx](token);
  }
  function close() { token++; fx.destroy(); root.remove(); removeEventListener('keydown', onKey); }
  function onKey(e) {
    if (e.key === ' ' || e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); next(); }
    if (e.key === 'Escape') close();
  }
  addEventListener('keydown', onKey);
  root.addEventListener('click', e => {
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (a === 'next') next();
    if (a === 'close') close();
    if (a === 'mute') { sfx.setMuted(!sfx.isMuted()); renderMute(); }
  });
  next();
  return { next, close };
}

// ===================================================================== phone
export function showPhoneResult({ position, of, total, name }) {
  document.querySelector('.cer-phone')?.remove();
  const medal = position <= 3;
  const info = [
    { m: '🥇', a: '🦁', t: 'You won!', c: 'Chief Industrial Planner of the Year!', col: GOLD },
    { m: '🥈', a: '🐧', t: '2nd place!', c: 'So close… the penguin believes in you!', col: SILVER },
    { m: '🥉', a: '🐢', t: '3rd place!', c: 'Slow and steady builds the factory!', col: BRONZE },
  ][position - 1];
  const root = document.createElement('div');
  root.className = `cer-phone ${medal ? `p${position}` : 'plain'}`;
  root.innerHTML = `
    <canvas class="cer-fx"></canvas>
    <div class="phone-card">
      ${medal ? `<div class="ph-animal">${info.a}</div><div class="ph-medal">${info.m}</div><h2>${info.t}</h2><p class="ph-cap"><i>“${info.c}”</i></p>`
              : `<div class="ph-animal">🏗️</div><h2>Rank ${position} of ${of}</h2><p class="ph-cap">Nice work! Every great campus starts with a first layout.</p>`}
      <div class="ph-name">${esc(name)}</div>
      <div class="ph-score"><b>${fmt(total)}</b> / 100</div>
      <button class="btn primary full">See the leaderboard</button>
    </div>`;
  document.body.appendChild(root);
  const fx = createParticles(root.querySelector('.cer-fx'));
  if (medal) { fx.rain(position === 1 ? 6000 : 3000, info.col); fx.burst(innerWidth / 2, innerHeight * 0.35, info.col, 100); sfx.fanfare(position === 1); }
  else { fx.burst(innerWidth / 2, innerHeight * 0.35, PARTY, 50); sfx.ding(); }
  if (navigator.vibrate && medal) navigator.vibrate([80, 60, 80, 60, 200]);
  root.querySelector('button').onclick = () => { fx.destroy(); root.remove(); location.hash = 'board'; };
}
