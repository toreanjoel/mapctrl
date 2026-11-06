// Card actives: the light a card's number key (1, 2, 3 — room.js) puts on the blade.
//
// No wait, no cast and no timer of its own: a key lights its card at once and that is the whole of it, and pressing
// it again only refreshes the light. While a card is lit the hero's blade wears its element and its colour and the
// small marks that element leaves (game/vfx.js, vfx/effects/wear.js), and a blow that lands while it is lit leaves
// that card's effect.
//
// The one exception is a card whose special is a boon (specials.js boonFor): a buff is worn, not swung, so its key
// does not light the blade at all — room.js lands the boon on the body instead, and this file only ever holds the
// cards that go on the steel.
//
// The other half of a card is its special (cards/specials.js): F fires it, and it is what a pinned card is for.
//
// Several cards can be lit at once, each on its own clock: light ember, then frost a second later, and both are on
// the blade until ember's runs out — the blade blends every card that is still lit and goes back to bare steel when
// the last one goes. The clock is the game clock (the room ticks it every frame), so a paused or suspended body
// does not burn its light. The seconds are the caller's (room.js: the card's `active.imbue`, else CFG.ult.imbue):
// this file reads no config.

import { boonFor } from './specials.js';

// card id → { s: seconds its light still has to run, n: when it was lit, newest last }
const lit = new Map();
let seq = 0; // the order lights were put on the blade in: the last one pressed is the one it shows

/** Does this card have a light at all? */
export function hasActive(card) {
  return Boolean(card?.active);
}

/** Light a card: its element and colour stay on the blade for `seconds`. 0 (or less) puts it out. */
export function light(card, seconds) {
  if (!card?.id) return 0;
  const s = Math.max(0, Number(seconds) || 0);
  // Pressing a key makes that card the active one: it takes the newest stamp, even when it was already lit, so
  // switching cards changes the blade at once instead of waiting for the last light to run out.
  if (s > 1e-3) lit.set(card.id, { s, n: ++seq });
  else lit.delete(card.id);
  return s;
}

/** Put a card's light out before its time. */
export function douse(card) {
  if (card?.id) lit.delete(card.id);
}

/** Seconds of imbue a card still has, 0 when it is not lit. */
export function litFor(card) {
  return card?.id ? (lit.get(card.id)?.s ?? 0) : 0;
}

export function isLit(card) {
  return litFor(card) > 1e-3;
}

/**
 * The cards of a hand that are lit right now, the most recently lit first: what the blade wears, primary first.
 * Order is by stamp and not by hand position, so the card whose key was pressed last is the one the blade looks
 * like — press another and it changes there and then, with the older card still lit underneath it.
 */
export function litCards(cards = []) {
  if (!lit.size) return [];
  return cards.filter(isLit).sort((a, b) => (lit.get(b.id)?.n ?? 0) - (lit.get(a.id)?.n ?? 0));
}

/** Light every card in a hand for `seconds` (the special, room.js), or put them all out with 0. */
export function lightAll(cards = [], seconds = 0, skip = null) {
  let n = 0;
  for (const card of cards) {
    // the blade takes the cards that are swung: an element card, or any card whose special is a blast. A card whose
    // special is a boon (specials.js boonFor) is worn, not swung — lighting it would put a buff's colour round the
    // steel, so a special lights the whole hand except the boons in it.
    if (!card?.id || (seconds > 0 && boonFor(card))) continue;
    // and except the card that is pinned: a pinned card is the special, not steel, so it is never lit (room.js
    // holds the pin; this file is told, and does not read the panel).
    if (skip && (skip === card.id || skip.has?.(card.id))) continue;
    light(card, seconds);
    n += 1;
  }
  return n;
}

// The light clock run down by `dt`, entries at (or under) zero dropped.
function run(map, dt) {
  for (const [id, e] of map) {
    const next = e.s - dt;
    if (next <= 1e-3) map.delete(id);
    else map.set(id, { s: next, n: e.n });
  }
}

export function tick(dt) {
  if (!(dt > 0) || !lit.size) return;
  run(lit, dt);
}

/** Put every light out: a new deck, a rest at the shrine, a reload. */
export function clear() {
  lit.clear();
}

// The module as one object, for the game, which reaches it by this name (room.js, ui/cardHud.js). The build puts
// every game module in one scope and only the VFX kit gets a namespace, so a star import of this file would be
// stripped and leave the name undefined at run time; and `light`, `clear` and `tick` are far too common in the
// shared scope to be imported bare.
export const actives = { hasActive, light, douse, litFor, isLit, litCards, lightAll, tick, clear };
