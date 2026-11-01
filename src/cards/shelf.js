// The shelf the run plays from: the card set the settings name, read once at boot (after the config file or
// the browser's store has landed) and handed out as copies from then on.
//
// Everything that shows or plays a card reads it from here — the shrine screen, the hand on the HUD, the deck
// game/battle.js arms — so a card set authored in `mapctrl-settings.json` (or in any `?config=` file) is what
// the run is built from, and a change to it is a change to the game, not a code edit. Before the settings are
// read the exports below are the code's own shelf (cards/starter.js), so a tool that never boots a run still
// sees the shipped cards.

import { CFG } from '../config.js';
import {
  DEFAULT_BASES,
  DEFAULT_LIMITS,
  DEFAULT_PASSIVES,
  DEFAULT_POOL,
  DEFAULT_START,
  DEFAULT_STATUSES,
  DEFAULT_SUITS,
} from './starter.js';
import { problemText, readShelf } from './authoring.js';
import { colourOf } from './colour.js';

// Live, so a reader that imported them sees a reloaded shelf. `baseCards()` and the like copy what they hand
// out, but the lists themselves are the shelf's own: do not push to them.
export let SUITS = DEFAULT_SUITS;
export let BASE_CARDS = DEFAULT_BASES;
export let POOL = DEFAULT_POOL;
export let START = DEFAULT_START;
// The element effects, the effect cards' named passives, and which tier may carry which card: data the VFX and
// particle systems and the enemy tiers read.
export let STATUSES = DEFAULT_STATUSES;
export let PASSIVES = DEFAULT_PASSIVES;
export let LIMITS = DEFAULT_LIMITS;

let problems = [];
let loaded = null;
let byId = index(DEFAULT_POOL, DEFAULT_BASES);

function index(pool, bases) {
  return new Map([...pool, ...bases].map((card) => [card.id, card]));
}

// Reads a `cards` block (CFG.cards by default) into the shelf. Returns what was read and what was wrong with
// it; the problems are logged once, here, so a typo in a settings file says so in the console and the room
// still opens. Safe to call again: the last read wins.
export function loadShelf(raw = CFG.cards, { log = true } = {}) {
  const shelf = readShelf(raw);
  SUITS = shelf.suits;
  BASE_CARDS = shelf.bases;
  POOL = shelf.pool;
  START = shelf.start;
  STATUSES = { ...DEFAULT_STATUSES, ...(raw?.statuses ?? {}) };
  PASSIVES = { ...DEFAULT_PASSIVES, ...(raw?.passives ?? {}) };
  LIMITS = { ...DEFAULT_LIMITS, ...(raw?.limits ?? {}) };
  problems = shelf.problems;
  byId = index(shelf.pool, shelf.bases);
  loaded = { bases: shelf.bases.length, pool: shelf.pool.length, start: shelf.start.cards.length, problems: problems.length };
  if (log && problems.length && typeof console !== 'undefined') {
    console.warn(`[cards] ${problems.length} problem${problems.length === 1 ? '' : 's'} in the card set — playing what is valid`);
    for (const problem of problems) console.warn(`[cards] ${problemText(problem)}`);
  }
  return shelf;
}

// What loadShelf made of the last read: null until it has been called.
export function shelfLoaded() {
  return loaded;
}

// Every entry of the settings' card set that was skipped, clamped or filled in, in reading order.
export function shelfProblems() {
  return problems.map((problem) => ({ ...problem }));
}

// A card by id, or null. Copies are handed out, so a card that is modified in play cannot rewrite the shelf.
export function cardById(id) {
  const card = byId.get(id);
  return card ? { ...card, mods: { ...(card.mods ?? {}) }, stats: card.stats ? { ...card.stats } : undefined } : null;
}

export function baseCards() {
  return BASE_CARDS.map((card) => cardById(card.id));
}

// The pool as the shrine screen shows it: copies, in shelf order.
export function poolCards() {
  return POOL.map((card) => cardById(card.id));
}

// The deck a run starts with, shaped for the shrine screen's `open(prefill)`: the body's own card and the ids of
// the cards picked. A card the shelf no longer has is left out, so a settings file that renamed a card starts on
// the ones it still has.
export function startDeck() {
  return {
    base: cardById(START.base) ?? BASE_CARDS[0] ?? null,
    cardIds: START.cards.filter((id) => byId.has(id)),
  };
}

// The colour the build's blend weighs each card family by (cards/colour.js), and the colour of a body carrying
// nothing: read live so a settings file can retune how strongly an element card reads.
export function colourRules() {
  const colour = CFG.cards?.colour ?? {};
  return {
    weights: colour.weights,
    none: colour.none,
    fadeSeconds: colour.fadeSeconds,
  };
}

// The colour of a set of cards, as the body would wear it: { primary, accent, weight, cards }.
export function colourOfCards(cards = []) {
  return colourOf(cards, colourRules());
}
