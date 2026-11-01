// The shrine screen: choose what the body is, then choose the twenty cards it carries in.
//
// It is not the tuning panel. The panel is for building the game; this is the thing the player sees when they
// walk up to the shrine and open it — a base card on the left, the pool they own on the right, and the running
// totals of the deck they are making held under the base so every pick is felt immediately. Twenty exactly,
// or it will not close. The same screen is where a deck is rebuilt between rounds, so it opens on whatever was
// in the deck last time and the cards are simply put back.
//
// Everything here is DOM and data: `onBegin({ base, cardIds })` hands the finished deck to game/battle.js and
// the 3D behind the scrim is the shrine itself (world/hub/altar.js), framed by the station camera.

import { CFG } from '../config.js';
import { baseCards, poolCards, SUITS } from '../cards/shelf.js';
import { modLines } from '../cards/labels.js';
import { deriveStats } from '../cards/stats.js';
import { STAT_ROWS, statText } from '../cards/labels.js';

export function createShrineMenu({ onBegin = null, onClose = null } = {}) {
  const bases = baseCards();
  const pool = poolCards();
  // A deck is `deckSize` cards out of the pool the settings carry. A pool authored smaller than that cannot
  // fill one, so the screen asks for as many as there are rather than never closing.
  const deckSize = () => Math.min(Math.max(1, Math.round(Number(CFG.cards?.deckSize ?? 20))), Math.max(1, pool.length));

  const root = document.createElement('div');
  root.id = 'shrine';
  root.className = 'hidden';

  const sheet = document.createElement('div');
  sheet.className = 'sheet';

  // Head
  const head = document.createElement('div');
  head.className = 'head';
  const title = document.createElement('div');
  title.className = 'title';
  title.textContent = 'The Shrine';
  const count = document.createElement('div');
  count.className = 'count';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'ghost';
  close.textContent = 'back';
  head.append(title, count, close);

  const body = document.createElement('div');
  body.className = 'body';

  // Left: the base card, and what the deck adds up to.
  const left = document.createElement('div');
  left.className = 'left';
  const baseHead = document.createElement('div');
  baseHead.className = 'label';
  baseHead.textContent = 'Base';
  const baseList = document.createElement('div');
  baseList.className = 'bases';
  const totals = document.createElement('div');
  totals.className = 'totals';
  left.append(baseHead, baseList, totals);

  // Right: the pool.
  const right = document.createElement('div');
  right.className = 'right';
  const poolHead = document.createElement('div');
  poolHead.className = 'label';
  poolHead.textContent = 'Cards';
  const grid = document.createElement('div');
  grid.className = 'grid';
  right.append(poolHead, grid);

  body.append(left, right);

  // Foot
  const foot = document.createElement('div');
  foot.className = 'foot';
  const note = document.createElement('div');
  note.className = 'note';
  const begin = document.createElement('button');
  begin.type = 'button';
  begin.className = 'begin';
  begin.textContent = 'Take it up';
  foot.append(note, begin);

  sheet.append(head, body, foot);
  root.append(sheet);
  document.body.append(root);

  // State: the body's base, and the pool ids picked, in the order they were picked.
  let base = bases[0];
  let picked = [];
  let open = false;

  const baseNodes = new Map();
  for (const card of bases) {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = 'basecard';
    node.dataset.suit = card.suit;
    node.dataset.id = card.id;
    node.innerHTML =
      `<span class="cname">${card.name}</span>` +
      `<span class="cstats">${STAT_ROWS.map((row) => `<i>${row.name} ${statText(row.key, card.stats[row.key])}</i>`).join('')}</span>` +
      `<span class="ctext">${card.text}</span>`;
    node.addEventListener('click', () => {
      base = card;
      sync();
    });
    baseNodes.set(card.id, node);
    baseList.append(node);
  }

  const poolNodes = new Map();
  for (const card of pool) {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = 'card';
    node.dataset.suit = card.suit;
    const mods = modLines(card.mods);
    node.innerHTML =
      `<span class="cname">${card.name}</span>` +
      `<span class="cmods">${mods.map((m) => `<i class="${m.good ? 'up' : 'down'}">${m.name} ${m.shown}</i>`).join('')}</span>` +
      `<span class="ctext">${card.text}</span>` +
      '<span class="pip"></span>';
    node.addEventListener('click', () => toggle(card.id));
    poolNodes.set(card.id, node);
    grid.append(node);
  }

  function toggle(id) {
    const at = picked.indexOf(id);
    if (at >= 0) picked.splice(at, 1);
    else if (picked.length < deckSize()) picked.push(id);
    sync();
  }

  // The running totals of what is picked so far.
  function sync() {
    const cards = picked.map((id) => pool.find((card) => card.id === id)).filter(Boolean);
    const stats = deriveStats(base, cards);
    const was = base.stats;
    for (const [id, node] of baseNodes) node.classList.toggle('on', id === base.id);
    totals.innerHTML = `<span class="label">this deck</span>${STAT_ROWS.map((row) => {
      const value = row.key === 'speed' ? Math.round(stats.speed * 100) : stats[row.key];
      const before = row.key === 'speed' ? Math.round(was.speed * 100) : was[row.key];
      const delta = value - before;
      const sign = delta > 0 ? 'up' : delta < 0 ? 'down' : '';
      const suffix = row.key === 'speed' ? '%' : '';
      return `<div class="stat"><span>${row.name}</span><b>${value}${suffix}</b><i class="${sign}">${delta > 0 ? '+' : ''}${delta || ''}</i></div>`;
    }).join('')}`;
    for (const [id, node] of poolNodes) {
      const at = picked.indexOf(id);
      node.classList.toggle('on', at >= 0);
      node.querySelector('.pip').textContent = at >= 0 ? String(at + 1) : '';
    }
    const full = picked.length === deckSize();
    count.textContent = `${picked.length} / ${deckSize()} cards`;
    begin.disabled = !full;
    note.textContent = full
      ? 'Twenty. The deck is what you will have, and what you will have to draw.'
      : `${deckSize() - picked.length} more to choose.`;
  }

  function show() {
    open = true;
    root.classList.remove('hidden');
    sync();
  }

  function hide() {
    if (!open) return;
    open = false;
    root.classList.add('hidden');
  }

  close.addEventListener('click', () => {
    hide();
    onClose?.();
  });
  begin.addEventListener('click', () => {
    if (picked.length !== deckSize()) return;
    hide();
    onBegin?.({ base, cardIds: picked.slice() });
  });

  // `prefill` is the deck as it was: the screen opens on it rather than empty, which is what a rebuild between
  // rounds wants.
  function openWith(prefill = null) {
    if (prefill?.base) base = bases.find((card) => card.id === prefill.base.id) ?? base;
    if (Array.isArray(prefill?.cardIds)) picked = prefill.cardIds.slice(0, deckSize());
    show();
  }

  sync();

  return {
    open: openWith,
    close: hide,
    get visible() {
      return open;
    },
    get base() {
      return base;
    },
    get picked() {
      return picked.slice();
    },
    // For the checks: what the screen would hand over, without a click.
    build: () => ({ base, cardIds: picked.slice() }),
  };
}
