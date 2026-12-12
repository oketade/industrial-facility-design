// ---------------------------------------------------------------------------
// js/ui/leaderboard.js — renders the ranked table (participant + presenter).
// All participant-provided text is escaped before it touches innerHTML.
// ---------------------------------------------------------------------------
export const CRITERIA = [
  { id: 'flow', short: 'Flow', max: 25 },
  { id: 'logistics', short: 'Logistics', max: 25 },
  { id: 'safety', short: 'Safety', max: 20 },
  { id: 'space', short: 'Space', max: 15 },
  { id: 'access', short: 'Access', max: 15 },
];

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => (Math.round(Number(n) * 10) / 10).toString();

/** Final results: the top 3 on a podium (2nd · 1st · 3rd), shown above the full ranking. */
export function podiumHTML(rows, { meId = null } = {}) {
  const top = rows.slice(0, 3);
  if (!top.length) return '';
  const col = (r, place) => !r ? '<div class="pr-col empty"></div>' : `
    <div class="pr-col p${place}${r.id === meId ? ' me' : ''}">
      <div class="pr-medal">${['🥇', '🥈', '🥉'][place - 1]}</div>
      <div class="pr-name">${esc(r.team_name)}${r.id === meId ? ' <span class="tag you">YOU</span>' : ''}</div>
      <div class="pr-score">${fmt(r.total)}<small> / 100</small></div>
      <div class="pr-block">${place}</div>
    </div>`;
  return `<div class="podium-res">${col(top[1], 2)}${col(top[0], 1)}${col(top[2], 3)}</div>`;
}

/**
 * @param {HTMLElement} el
 * @param {Array} rows  ranked rows from api.rank()
 * @param {{ meId?: string, newIds?: Set<string>, actions?: (row) => string, race?: boolean, empty?: string }} opts
 *   race: live race rows ({ live: true, placed } while building) and rows slide to their new place.
 */
export function renderLeaderboard(el, rows, { meId = null, newIds = new Set(), actions = null, race = false, empty = null } = {}) {
  if (!rows.length) {
    el.innerHTML = `<div class="empty">${empty || '<b>No designs submitted yet.</b><br>Submissions appear here instantly.'}</div>`;
    return;
  }
  // Remember where each row was, so a team that overtakes another slides up (FLIP animation).
  const before = new Map();
  if (race) el.querySelectorAll('tr[data-key]').forEach(tr => before.set(tr.dataset.key, tr.getBoundingClientRect().top));
  const head = `
    <thead><tr>
      <th>#</th><th>Team</th><th class="num">Total</th>
      ${CRITERIA.map(c => `<th class="crit-col">${c.short}<br><small>/${c.max}</small></th>`).join('')}
      <th class="num">Penalties</th>${actions ? '<th></th>' : ''}
    </tr></thead>`;
  const body = rows.map(r => {
    const pen = (r.penalties || []).reduce((s, p) => s + Number(p.points || 0), 0);
    const cls = [r.rank === 1 ? 'winner' : '', r.id === meId ? 'me' : '', newIds.has(r.id) ? 'new' : ''].join(' ');
    const crit = CRITERIA.map(c => {
      const v = Number(r.breakdown?.[c.id] ?? 0);
      return `<td class="crit-col"><div class="mini"><span>${fmt(v)}</span><i><b style="width:${Math.max(0, Math.min(100, (v / c.max) * 100))}%"></b></i></div></td>`;
    }).join('');
    const penTitle = (r.penalties || []).map(p => `${p.label} (${p.points})`).join('\n');
    const raceTag = !race ? '' : r.live ? `<span class="tag building">BUILDING ${r.placed ?? 0}/7</span>` : '<span class="tag done">✓ SUBMITTED</span>';
    return `<tr class="${cls}" data-key="${esc(String(r.team_name || '').trim().toLowerCase())}">
      <td class="rank">${r.rank === 1 ? '🏆' : r.rank}</td>
      <td class="team">${esc(r.team_name)}<span class="tag">${r.mode === 'solo' ? 'SOLO' : 'TEAM'}</span>${raceTag}${r.id === meId ? '<span class="tag you">YOU</span>' : ''}
        ${r.members ? `<small>${esc(r.members)}</small>` : ''}</td>
      <td class="num total">${fmt(r.total)}</td>
      ${crit}
      <td class="num pen-cell ${pen ? '' : 'zero'}" title="${esc(penTitle)}">${pen ? pen : '0'}</td>
      ${actions ? `<td class="num">${actions(r)}</td>` : ''}
    </tr>`;
  }).join('');
  el.innerHTML = `<table class="board-table${race ? ' race' : ''}">${head}<tbody>${body}</tbody></table>`;
  if (!race || !before.size) return;
  el.querySelectorAll('tr[data-key]').forEach(tr => {
    const old = before.get(tr.dataset.key);
    if (old == null) { tr.classList.add('new'); return; }
    const dy = old - tr.getBoundingClientRect().top;
    if (Math.abs(dy) < 2) return;
    if (dy > 0) tr.classList.add('up');                     // moved up the ranking
    tr.style.transform = `translateY(${dy}px)`;
    tr.style.transition = 'none';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      tr.style.transition = 'transform .7s cubic-bezier(.2,.8,.2,1)';
      tr.style.transform = '';
    }));
  });
}
