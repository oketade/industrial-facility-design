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
// Challenge mode: no numbers, only guidelines + rule-break warnings.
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
