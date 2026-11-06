// Every enemy as a line: its base stats, its level, and the cards it drew.
//
// A foe is data (CFG.enemies): each `type` carries base stats in the same units a card is written in, its own
// size, and how many cards it brings to the fight — none to three for a common body, more for a boss. A spot
// in CFG.creep.spots names a `type` and a `level`; this module turns that pair into the line the body plays:
//
//   the base, raised by the level (hp, atk, speed and stam as a share of the base per level above the first;
//   def and armor flat per level), then the cards it drew added on top by cards/stats.js — the same sum the
//   player's own deck goes through, so a card is authored once and means the same thing on both sides.
//
// The draw is seeded by CFG.enemies.seed and the spot's index, so the same room is the same fight every
// reload, and a check can play it without a browser. Nothing here is a body or a tick: combat/creeps.js reads
// the line (health, damage, speed, def, armor, size) and nothing else has to know how it was arrived at.

import { CFG } from '../config.js';
import { deriveStats } from '../cards/stats.js';
import { drawCards } from '../cards/deck.js';
import { LIMITS, POOL } from '../cards/shelf.js';
import { allowedFor, tierOf } from '../cards/slots.js';
import { colourOf } from '../cards/colour.js';

// The keys a level scales. `dr` is not one of them: it is a percentage, not a pool or a pace, so it is carried
// by the type's own line and cards/stat.js adds it flat.
const STAT_KEYS = ['hp', 'atk', 'speed', 'def', 'armor', 'stam'];

function table() {
  return CFG.enemies ?? {};
}

export function enemyTypes() {
  return table().types ?? {};
}

// A type by id, with the first one standing in when the id is missing or unknown (a spot written for a kind
// of foe this build does not have still has to spawn something, and `fellBack` says it was not what was asked).
export function enemyType(id) {
  const types = enemyTypes();
  const wanted = String(id ?? '').trim();
  const first = Object.keys(types)[0];
  if (wanted && types[wanted]) return { id: wanted, type: types[wanted], fellBack: false };
  return { id: first ?? 'creep', type: types[first] ?? { name: wanted || 'enemy', base: {} }, fellBack: Boolean(wanted) };
}

export function maxLevel() {
  return Math.max(1, Math.round(Number(table().level?.max ?? 10)));
}

export function clampLevel(level) {
  const n = Math.round(Number(level));
  return Math.min(maxLevel(), Math.max(1, Number.isFinite(n) ? n : 1));
}

// How much one level above the first is worth: a share of the base for the pooled stats, a flat addition for
// the two that are not pools (def is taken off every blow, armor is measured in hit points).
export function levelMultipliers(level) {
  const step = clampLevel(level) - 1;
  const per = table().level ?? {};
  return {
    hp: 1 + Number(per.hp ?? 0) * step,
    atk: 1 + Number(per.atk ?? 0) * step,
    speed: 1 + Number(per.speed ?? 0) * step,
    stam: 1 + Number(per.stam ?? 0) * step,
    def: Number(per.def ?? 0) * step,
    armor: Number(per.armor ?? 0) * step,
  };
}

// The type's own line, raised by its level — before a single card is drawn. `def` and `armor` are added flat
// (they are not pools of hit points, one is taken off a blow and the other is spent), the other four scale.
export function scaledBase(type, level) {
  const base = type?.base ?? {};
  const mult = levelMultipliers(level);
  const out = {};
  for (const key of STAT_KEYS) out[key] = Number(base[key] ?? 0);
  for (const key of STAT_KEYS) {
    out[key] = key === 'def' || key === 'armor' ? out[key] + mult[key] : out[key] * mult[key];
    out[key] = Math.max(0, out[key]);
  }
  return out;
}

// How many cards off the run's pool this foe brings, and how many its tier allows (cards/slots.js). A basic
// creep is zero: the tier is what stops enemies scaling past the player.
export function enemyDeckSize(type) {
  const tier = tierOf(type);
  const wanted = Number(type?.deckSize ?? tier.slots);
  return Math.max(0, Math.min(tier.slots, Math.floor(Number.isFinite(wanted) ? wanted : tier.slots)));
}

export function enemyCards(type, index = 0, level = 1) {
  const size = enemyDeckSize(type);
  if (!size) return [];
  const tier = tierOf(type).name;
  const allowed = allowedFor(tier, POOL, LIMITS);
  const seed = Number(table().seed ?? 1) + Math.floor(index) * 101 + clampLevel(level) * 7;
  return drawCards(allowed.length ? allowed : POOL, size, seed);
}

// The whole line for one spot: what it is, what it is worth, and what it drew.
export function enemyLine(spot = {}, index = 0) {
  const { id: typeId, type, fellBack } = enemyType(spot?.type);
  const level = clampLevel(spot?.level ?? 1);
  const scaled = scaledBase(type, level);
  const cards = enemyCards(type, index, level);
  const stats = deriveStats({ stats: scaled }, cards);
  const tier = tierOf(type);
  // The body's colour is its build read out: the same blend the player's own cards go through, so a creep
  // carrying Ember reads warm before it swings (cards/colour.js).
  const colour = colourOf(cards, CFG.cards?.colour);
  return {
    typeId,
    name: String(type?.name ?? typeId),
    model: String(type?.model ?? 'creep'),
    color: type?.color ?? null,
    // A type that should read apart at a glance (a fast one, a heavy one) carries a `tint` its model is pulled
    // toward, and its own `cooldown` between swings — a quick body swings again sooner, a heavy one later.
    tint: type?.tint ?? null,
    cooldown: Number.isFinite(Number(type?.cooldown)) ? Number(type.cooldown) : null,
    // What the body is tinted by: its cards' blend, or its type's own colour when it carries none.
    buildColour: colour.primary,
    accent: colour.accent,
    scale: Number(type?.scale ?? CFG.creep?.scale ?? 1),
    radius: Number(type?.radius ?? CFG.creep?.radius ?? 0.9),
    boss: Boolean(type?.boss),
    tier: tier.name,
    slots: tier.slots,
    level,
    deckSize: enemyDeckSize(type),
    fellBack,
    base: scaled,
    cards,
    stats,
    // The four the fight reads: what its blow is worth, how hard it is to kill, how fast it walks and what it
    // takes off every cut that lands before the blow reaches it.
    damage: Math.max(1, Math.round(Number(stats.atk ?? 1))),
    maxHealth: Math.max(1, Math.round(Number(stats.hp ?? 1))),
    speed: Math.max(0.2, Number(stats.speed ?? 1)),
    def: Math.max(0, Number(stats.def ?? 0)),
    dr: Math.max(0, Number(stats.dr ?? 0)),
    armor: Math.max(0, Math.round(Number(stats.armor ?? 0))),
  };
}

// One line of text per foe, for the console and for a check: "Brute 3 · 4 cards · 302 hp · 19 dmg · 3.4 m/s".
export function enemyLineText(line) {
  const cards = line.cards.length;
  const parts = [
    `${line.name} ${line.level}${line.boss ? ' (boss)' : ''}`,
    `${cards} card${cards === 1 ? '' : 's'}`,
    `${line.maxHealth} hp`,
    `${line.damage} dmg`,
    `${line.speed.toFixed(1)} m/s`,
  ];
  if (line.def) parts.push(`${line.def} def`);
  if (line.armor) parts.push(`${line.armor} armor`);
  if (line.cards.length) parts.push(line.cards.map((card) => card.name).join(', '));
  return parts.join(' · ');
}
