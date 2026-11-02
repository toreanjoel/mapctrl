// One card face, drawn the same in the hand and held up big (ui/cardView.js): a trading-card frame in the
// overlay's look.
//
//   ┌──────────────────────────┐
//   │ NAME                  ±  │  title bar, and the gem: + augment, − deduct, ± both
//   │ ┌──────────────────────┐ │
//   │ │        (icon)        │ │  art: the stat the card does most to, over the card's own colour
//   │ └──────────────────────┘ │
//   │ AUGMENT · BLADE        ◇ │  type line
//   │ ┌──────────────────────┐ │
//   │ │ ⚔ +50% ATK      → 15 │ │  text box: each mod, green for a gain and red for a cost
//   │ │ ↻ −20% AS      → 80% │ │
//   │ │ flavour, when big    │ │
//   │ └──────────────────────┘ │
//   └──────────────────────────┘
//
// Only the base stats have art (ui/icons.js); a card is drawn with its main stat's icon until it has its own.

import { SUITS } from '../cards/shelf.js';
import { STAT_ROWS } from '../cards/labels.js';
import { STAT_ICONS, cardSign, statKey } from './icons.js';

const SIGNS = { augment: '+', deduct: '−', mixed: '±' };
const KINDS = { augment: 'augment', deduct: 'deduct', mixed: 'augment · deduct' };
// A row's printed name back to its stat, so a row carries its stat's icon.
const KEY_BY_NAME = Object.fromEntries([...STAT_ROWS.map((row) => [row.name, row.key]), ['SPD', 'speed']]);

const escape = (text) => String(text ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// `lines` are the rows to print: a drawn card's mods (cards/labels.js modRows) or the body's line (appliedLines).
// `big` adds the flavour text and the landed values.
export function cardFace(card, { lines = [], big = false } = {}) {
  const sign = card.base ? { kind: 'augment', stat: 'body' } : cardSign(card.mods);
  const suit = SUITS[card.suit]?.name ?? '';
  const kind = card.base ? 'body' : KINDS[sign.kind];
  const art = card.base ? STAT_ICONS.body : STAT_ICONS[sign.stat] ?? STAT_ICONS.crit;
  const rows = (card.base && !big ? lines.filter((line) => line.delta != null) : lines)
    .slice(0, big ? 12 : 3)
    .map((line) => {
      const key = KEY_BY_NAME[line.name] ?? statKey(line.name.toLowerCase());
      const tone = line.delta != null ? (line.delta === 0 ? '' : line.good ? 'up' : 'down') : line.good ? 'up' : 'down';
      const value = line.delta != null
        ? `<b>${escape(line.shown)}</b>${line.delta ? `<em>${line.delta > 0 ? '+' : '−'}${Math.abs(line.delta)}</em>` : ''}`
        : `<b>${escape(line.shown)}</b>${big && line.after ? `<em>→ ${escape(line.after)}</em>` : ''}`;
      return `<li class="${tone}">${STAT_ICONS[key] ?? ''}<span>${escape(line.name)}</span>${value}</li>`;
    })
    .join('');
  return (
    `<div class="tcg-frame">` +
    `<div class="tcg-title"><span>${escape(card.name)}</span><i class="gem ${sign.kind}">${card.base ? '◆' : SIGNS[sign.kind]}</i></div>` +
    `<div class="tcg-art">${art}</div>` +
    `<div class="tcg-type"><span>${escape(kind)}${suit ? ` · ${escape(suit)}` : ''}</span><i></i></div>` +
    `<div class="tcg-text"><ul>${rows || '<li class="none"><span>no change yet</span></li>'}</ul>` +
    (big && card.text ? `<p>${escape(card.text)}</p>` : '') +
    `</div>` +
    `</div>`
  );
}

// The classes a card element wears: its kind (for the gem and the frame) and whether it is the body's own.
export function cardClasses(card) {
  return `tcg ${card.base ? 'base augment' : cardSign(card.mods).kind}`;
}
