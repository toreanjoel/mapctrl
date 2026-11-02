// The stat column at the bottom left of the fight: each stat's icon, its name, what the body has now, and what
// the hand has done to it — an augment in green, a deduct in red. The core three are always shown; any other stat
// appears the moment a card moves it, so a deck built on crit shows its crit and a plain one stays three lines.
// Clicking the column holds up the body's own card (ui/cardView.js), where every stat is listed.

import { STAT_ROWS, statText } from '../cards/labels.js';
import { STAT_ICONS } from './icons.js';

// Always on the column, whatever the hand holds. Health is in the top-left vitals.
const CORE = new Set(['atk', 'def', 'speed']);

// What the column shows for a line: [{ key, name, shown, delta, good }].
export function statColumnRows(line) {
  if (!line?.total || !line?.from) return [];
  const rows = [];
  for (const row of STAT_ROWS) {
    const total = Number(line.total[row.key]);
    const from = Number(line.from[row.key]);
    if (!Number.isFinite(total)) continue;
    const relative = row.percent || row.seconds;
    const raw = relative ? (from ? (total / from - 1) * 100 : 0) : total - (Number.isFinite(from) ? from : total);
    const delta = Math.abs(raw) < 0.05 ? null : Math.round(raw * 10) / 10;
    if (!CORE.has(row.key) && delta == null) continue;
    if (row.key === 'hp' && delta == null) continue;
    const good = delta == null ? true : row.key === 'dodge' ? delta <= 0 : delta >= 0;
    rows.push({
      key: row.key,
      name: row.name,
      shown: statText(row.key, total),
      delta: delta == null ? '' : `${delta > 0 ? '+' : '−'}${Math.abs(delta)}${relative ? '%' : ''}`,
      good,
      moved: delta != null,
    });
  }
  return rows;
}

export function createStatColumn({ onOpen = null } = {}) {
  const el = document.createElement('div');
  el.className = 'stats';
  el.title = 'the body as it stands — open its card';
  el.addEventListener('click', (event) => {
    event.stopPropagation();
    onOpen?.();
  });
  let key = '';

  function update(line) {
    const rows = statColumnRows(line);
    const next = rows.map((r) => `${r.key}:${r.shown}:${r.delta}`).join('|');
    if (next === key) return;
    key = next;
    el.innerHTML = rows
      .map((r) => {
        const tone = r.moved ? (r.good ? 'up' : 'down') : '';
        return `<span class="s ${tone}" data-stat="${r.key}">${STAT_ICONS[r.key] ?? ''}<span>${r.name}</span><b>${r.shown}</b><em>${r.delta}</em></span>`;
      })
      .join('');
  }

  return { el, update };
}
