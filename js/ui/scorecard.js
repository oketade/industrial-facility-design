// js/ui/scorecard.js — HTML for the score breakdown (participant panel + presenter viewer).
import { esc } from './leaderboard.js';

export function scoreCardHTML(r, { tip = true } = {}) {
  const crit = r.criteria.map(c => `
    <details class="crit">
      <summary>
        <span class="crit-name">${c.name}</span><span class="crit-pts">${c.score} / ${c.max}</span>
        <span class="bar"><i style="width:${(c.score / c.max) * 100}%"></i></span>
      </summary>
      <ul>${c.details.map(d => `
        <li class="${d.ok ? '' : 'no'}"><span class="ic">${d.ok ? '✓' : '!'}</span>
          <span class="lab">${esc(d.label)}<small>${esc(d.value)}</small></span>
          <span class="p">${d.points}/${d.max}</span></li>`).join('')}
      </ul>
    </details>`).join('');
  const pens = r.penalties.length ? `
    <div class="penalties"><h4>Penalties (${r.penaltyTotal})</h4>
      ${r.penalties.map(p => `<div><span>${esc(p.label)}</span><b>${p.points}</b></div>`).join('')}</div>` : '';
  return `
    <div class="score-total"><span class="big">${r.total}</span><span class="of">/ 100</span>
      <span class="sub">Criteria ${r.subtotal}<br>Penalties ${r.penaltyTotal}</span></div>
    ${crit}${pens}
    ${tip ? '<p class="tip">Tap a criterion to see exactly how it is measured. Turn on <b>Routes</b> to see the flows on the map.</p>' : ''}`;
}

// ---------------------------------------------------------------------------
// Secret round: no numbers, only guidelines + rule-break warnings.
// Targets are read from RULES so the guide always matches the real scoring.
// ---------------------------------------------------------------------------
import { RULES } from '../game/scoring.js';

const R = RULES;
export const GUIDE = [
  { name: 'Production flow', max: 25, tips: [
    'Put <b>Production</b> between the <b>Raw materials</b> and <b>Finished goods</b> warehouses.',
    `Keep the material path short: raw → production → finished, door to door, about <b>${R.flow.goodTotal} m or less</b> in total.`,
    'Materials should move in <b>one direction</b> (in a line), never doubling back.',
  ] },
  { name: 'Logistics', max: 25, tips: [
    `Put the <b>Loading yard</b> right against <b>both warehouse docks</b> (within ${R.logistics.yardToWhGood} m). Rotate the warehouses so their dock doors face the yard.`,
    `Keep the Loading yard close to the <b>truck gate</b> on the east side (within ${R.logistics.gateGood} m).`,
    'Trucks must not drive through <b>Parking</b>, <b>Admin</b> or the walkway parking → admin → production.',
  ] },
  { name: 'Safety', max: 20, tips: [
    `Keep <b>Production, Maintenance and the Loading yard</b> at least <b>${R.safety.sepGood} m</b> away from <b>Admin and Parking</b>.`,
    `Stay at least <b>${R.safety.bufferGood} m</b> away from restricted zones (substation, wetland, gas pipeline).`,
    `Leave a clear <b>${R.safety.fireStrip} m strip</b> on at least one side of every building for fire engines.`,
  ] },
  { name: 'Space use', max: 15, tips: [
    'Keep the campus <b>compact</b>: no big empty gaps between buildings.',
    `Leave a free <b>${R.space.expansion.w} × ${R.space.expansion.d} m</b> plot next to Production for future expansion.`,
  ] },
  { name: 'Accessibility', max: 15, tips: [
    `Put the <b>Admin entrance</b> and <b>Parking</b> near the <b>main entrance</b> (south), within ${R.access.gateGood} m.`,
    `Parking right next to Admin (within ${R.access.walkGood} m walk).`,
    `Maintenance right next to Production (within ${R.access.maintGood} m).`,
  ] },
];
const RULE_BREAKS = [
  'Never build on the roads: they are fire-brigade access <b>(big penalty)</b>.',
  'Never build inside a restricted zone.',
  'Buildings must not overlap.',
  'The Loading yard must touch a road.',
];

// ---------------------------------------------------------------------------
// Right-hand score dock (participant app). Returns { head, body } HTML.
//   "Challenge" (practice) → live score ring, criteria with every sub-check, penalties, issues
//   "Secret round" (hidden) → lock ring, guideline accordions, rule-break issues
// `open` = Set of criterion ids the user has expanded (kept across re-renders).
// ---------------------------------------------------------------------------
import { BUILDINGS } from '../data/buildings.js';

const CHEV = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
const tone = f => (f >= 0.75 ? 'good' : f >= 0.4 ? 'mid' : 'low');

function ringSVG(frac, text, sub, cls) {
  const R = 27, C = 2 * Math.PI * R, f = Math.max(0, Math.min(1, frac));
  return `<span class="ring ${cls}">
    <svg viewBox="0 0 64 64" aria-hidden="true"><circle class="trk" cx="32" cy="32" r="${R}"/>
      <circle class="val" cx="32" cy="32" r="${R}" stroke-dasharray="${(C * f).toFixed(1)} ${C.toFixed(1)}"/></svg>
    <b>${text}</b>${sub ? `<small>${sub}</small>` : ''}</span>`;
}

/** Issues list: unplaced buildings, rule breaks, outside boundary. */
function issueItems(r, layout, hidden) {
  const items = [];
  for (const b of BUILDINGS) if (!layout[b.id]) items.push({ text: `${b.name} not placed yet`, place: b.id, kind: 'todo' });
  for (const p of r.penalties) items.push({ text: p.label, pts: hidden ? null : p.points, kind: 'bad' });
  for (const [id, list] of Object.entries(r.issues)) {
    if (list.some(t => t.startsWith('Outside'))) items.push({ text: `${BUILDINGS.find(b => b.id === id).short} is outside the site boundary`, focus: id, kind: 'bad' });
  }
  return items;
}
function issuesHTML(items) {
  return `<section class="dock-issues">
    <h4>Layout issues <span>${items.length}</span></h4>
    ${items.length ? `<ul>${items.map(i => `
      <li class="${i.kind}" ${i.place ? `data-place="${i.place}"` : ''} ${i.focus ? `data-focus="${i.focus}"` : ''}>
        <i></i><span>${esc(i.text)}</span>${i.pts != null ? `<b>${i.pts}</b>` : ''}</li>`).join('')}</ul>`
      : '<p class="dock-ok">✓ No issues. Every facility is placed and no rule is broken.</p>'}
  </section>`;
}

export function scoreDockHTML(r, layout, { hidden = false, open = new Set() } = {}) {
  const items = issueItems(r, layout, hidden);
  if (hidden) {
    const head = `${ringSVG(r.placed / BUILDINGS.length, '🔒', `${r.placed}/${BUILDINGS.length}`, 'lock')}
      <span class="dock-title"><b>Secret round</b><small>Score is hidden until the reveal. Follow the guidelines below.</small></span>`;
    const body = GUIDE.map((g, i) => {
      const id = `g${i}`;
      return `<details class="dcrit guide" data-id="${id}" ${open.has(id) ? 'open' : ''}>
        <summary>${CHEV}<span class="dname">${g.name}</span><span class="dpts">${g.max} pts</span></summary>
        <ul>${g.tips.map(t => `<li><i class="tip-dot"></i><div>${t}</div></li>`).join('')}</ul></details>`;
    }).join('') + `
      <details class="dcrit guide" data-id="gp" ${open.has('gp') ? 'open' : ''}><summary>${CHEV}<span class="dname">Penalties to avoid</span><span class="dpts"></span></summary>
        <ul>${RULE_BREAKS.map(t => `<li class="no"><i class="tip-dot bad"></i><div>${t}</div></li>`).join('')}</ul></details>
      ${issuesHTML(items)}`;
    return { head, body, total: null };
  }
  const head = `${ringSVG(r.total / 100, Math.round(r.total), '/ 100', tone(r.total / 100))}
    <span class="dock-title"><b>Live layout score</b><small>Recalculated on every change${r.penaltyTotal ? ` · penalties ${r.penaltyTotal}` : ''}</small></span>`;
  const crit = r.criteria.map(c => {
    const f = c.score / c.max;
    return `<details class="dcrit" data-id="${c.id}" ${open.has(c.id) ? 'open' : ''}>
      <summary>${CHEV}<span class="dname">${c.name}</span><span class="dpts"><b>${c.score}</b> / ${c.max}</span>
        <span class="dbar ${tone(f)}"><i style="width:${f * 100}%"></i></span></summary>
      <ul>${c.details.map(d => {
        const df = d.max ? d.points / d.max : 0;
        return `<li class="${d.ok ? 'ok' : df > 0 ? 'part' : 'no'}"><i class="sub-dot"></i>
          <div><b>${esc(d.label)}</b><small>${esc(d.value)}</small></div><span class="sp">${d.points}/${d.max}</span></li>`;
      }).join('')}</ul></details>`;
  }).join('');
  return { head, body: crit + issuesHTML(items), total: r.total };
}

export function guideHTML(r) {
  const warns = r.penalties.map(p => `<div><span>⚠ ${esc(p.label)}</span></div>`).join('');
  return `
    <div class="guide-head">
      <span class="lock">🔒</span>
      <div><b>Challenge mode: score hidden</b><small>Follow the guidelines below. Scores are revealed at the end.</small></div>
    </div>
    ${warns ? `<div class="penalties"><h4>Fix these problems</h4>${warns}</div>` : `<div class="guide-ok">${r.complete ? '✓ No rule breaks found' : `Place all buildings (${r.placed}/7)`}</div>`}
    ${GUIDE.map((g, i) => `
      <details class="crit guide" ${i === 0 ? 'open' : ''}>
        <summary><span class="crit-name">${g.name}</span><span class="crit-pts">worth ${g.max} pts</span></summary>
        <ul>${g.tips.map(t => `<li><span class="ic">→</span><span class="lab">${t}</span><span></span></li>`).join('')}</ul>
      </details>`).join('')}
    <details class="crit guide"><summary><span class="crit-name">Penalties</span><span class="crit-pts">avoid</span></summary>
      <ul>${RULE_BREAKS.map(t => `<li class="no"><span class="ic">✕</span><span class="lab">${t}</span><span></span></li>`).join('')}</ul></details>
    <p class="tip">Turn on <b>Routes</b> to see material, truck and pedestrian paths on the map.</p>`;
}
