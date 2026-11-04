// Full art: the card's picture to the edges of the screen, its name and its text along the bottom.
//
// Opened from the held-up card (ui/cardView.js) with the card it is showing, so the two always agree. The picture
// is the card's own art — the player's upload through the anime filter, or the painted placeholder — painted the
// way every other face paints it, at whatever size the window gives it.

import { fmtMod, typeLabel, STATS, isGain } from './data.js';
import { icon, ensureSprite } from './icons.js';
import { artUrl } from './art.js';
import { hudRecordOf, hudStyle } from './hud.js';

const artEscape = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const artRich = (s) => artEscape(s).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');

function artRows(card) {
  const mods = [...card.gains.map((m) => ({ ...m, g: true })), ...card.deducts.map((m) => ({ ...m, g: false }))];
  return mods
    .map((m) => {
      const s = STATS[m.stat];
      return (
        `<span class="row ${m.g ? 'gain' : 'deduct'}">${icon(s.icon, 'mc-ic')}` +
        `<span class="lbl">${artEscape(s.name.toUpperCase())}</span>` +
        `<span class="val">${fmtMod(m.stat, m.value)}</span></span>`
      );
    })
    .join('');
}

export function createFullArt({ onClose = null } = {}) {
  ensureSprite();
  const root = document.createElement('div');
  root.id = 'fullart';
  root.className = 'hidden';
  root.innerHTML =
    '<div class="art"></div>' +
    '<div class="veil"></div>' +
    '<div class="word mcui">' +
    '<div class="name"></div>' +
    '<div class="type"></div>' +
    '<div class="rows"></div>' +
    '<p class="rule"></p>' +
    '<p class="flavor"></p>' +
    '</div>' +
    '<button type="button" class="shut">Close</button>';
  document.body.append(root);

  const art = root.querySelector('.art');
  const name = root.querySelector('.name');
  const type = root.querySelector('.type');
  const rows = root.querySelector('.rows');
  const rule = root.querySelector('.rule');
  const flavor = root.querySelector('.flavor');

  let visible = false;

  /** `card` is a shelf card (cards/shelf.js); the face is built from it exactly as the held-up card is. */
  function show(card) {
    if (!card) return false;
    const record = hudRecordOf(card);
    art.style.backgroundImage = `url('${artUrl(record, hudStyle())}')`;
    name.textContent = record.name;
    type.textContent = `${typeLabel(record)} · ${String(record.no).padStart(2, '0')}`;
    rows.innerHTML = artRows(record);
    rule.innerHTML = artRich(record.passiveFull);
    rule.hidden = !record.passiveFull;
    flavor.textContent = record.flavor;
    flavor.hidden = !record.flavor;
    visible = true;
    root.classList.remove('hidden');
    return true;
  }

  function hide() {
    if (!visible) return false;
    visible = false;
    root.classList.add('hidden');
    onClose?.();
    return true;
  }

  root.querySelector('.shut').addEventListener('click', (event) => {
    event.stopPropagation();
    hide();
  });

  return {
    show,
    hide,
    get visible() {
      return visible;
    },
    root,
  };
}
