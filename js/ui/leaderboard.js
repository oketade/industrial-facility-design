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

/**
 * @param {HTMLElement} el
 * @param {Array} rows  ranked rows from api.rank()
 * @param {{ meId?: string, newIds?: Set<string>, actions?: (row) => string }} opts
 */
export function renderLeaderboard(el, rows, { meId = null, newIds = new Set(), actions = null } = {}) {
  if (!rows.length) {
    el.innerHTML = `<div class="empty"><b>No designs submitted yet.</b><br>Submissions appear here instantly.</div>`;
    return;
  }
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
    return `<tr class="${cls}">
      <td class="rank">${r.rank === 1 ? '🏆' : r.rank}</td>
      <td class="team">${esc(r.team_name)}<span class="tag">${r.mode === 'solo' ? 'SOLO' : 'TEAM'}</span>${r.id === meId ? '<span class="tag you">YOU</span>' : ''}
        ${r.members ? `<small>${esc(r.members)}</small>` : ''}</td>
      <td class="num total">${fmt(r.total)}</td>
      ${crit}
      <td class="num pen-cell ${pen ? '' : 'zero'}" title="${esc(penTitle)}">${pen ? pen : '0'}</td>
      ${actions ? `<td class="num">${actions(r)}</td>` : ''}
    </tr>`;
  }).join('');
  el.innerHTML = `<table class="board-table">${head}<tbody>${body}</tbody></table>`;
}
