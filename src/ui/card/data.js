// The card record the template draws, built from this game's own card shelf (cards/shelf.js, seeded by
// cards/starter.js) instead of the Style Lab's hand-written starter table.
//
// One record drives every layout: `gains` and `deducts` are the card's mods split by whether they help, `hex` is
// the colour the art and the outline are painted in, `passiveShort` is the one line a full card carries and
// `passiveFull` the rule the inspect card prints. Nothing here touches the scene.
//
// Ported from the Style Lab's `src/card-ui/data.js`. The stat table keeps the game's keys (`critDmg`, `def`,
// `armor`) and the game's units, so a card prints the same figures the shrine screen does.

import { PASSIVES, STATUSES, SUITS, poolCards } from '../../cards/shelf.js';
import { BOONS, BLASTS, DEFAULT_SPECIALS, specialFor, specialOf } from '../../cards/specials.js';
import { bodyStatOf, statText } from '../../cards/labels.js';
import { cardUi } from './colour.js';

/** Every stat a card can move. `better` decides gain vs deduct; `points` prints a figure without a %. */
export const STATS = {
  hp: { name: 'Max HP', abbr: 'HP', icon: 'stat-hp', better: 'higher', points: false },
  atk: { name: 'Attack', abbr: 'ATK', icon: 'stat-atk', better: 'higher', points: false },
  as: { name: 'Attack speed', abbr: 'AS', icon: 'stat-as', better: 'higher', points: false },
  spd: { name: 'Move speed', abbr: 'SPD', icon: 'stat-spd', better: 'higher', points: false },
  dr: { name: 'Damage reduction', abbr: 'DR', icon: 'stat-dr', better: 'higher', points: true },
  crit: { name: 'Crit chance', abbr: 'CRIT', icon: 'stat-crit', better: 'higher', points: true },
  critDmg: { name: 'Crit damage', abbr: 'CDMG', icon: 'stat-cdmg', better: 'higher', points: true },
  // The roll's cooldown: a minus is a gain.
  dodge: { name: 'Dodge cooldown', abbr: 'DODGE', icon: 'stat-dodge', better: 'lower', points: false },
  stam: { name: 'Stamina', abbr: 'STAM', icon: 'stat-stam', better: 'higher', points: false },
  def: { name: 'Defence', abbr: 'DEF', icon: 'stat-dr', better: 'higher', points: true },
  armor: { name: 'Armour', abbr: 'ARM', icon: 'stat-dr', better: 'higher', points: true },
};

/** Does this mod help the holder? */
export const isGain = (m) => (STATS[m.stat]?.better === 'lower' ? m.value < 0 : m.value > 0);

/** A signed mod as written on a card: "+50%", "−15" (true minus sign). */
export const fmtMod = (stat, v) => `${v > 0 ? '+' : '−'}${Math.abs(v)}${STATS[stat]?.points ? '' : '%'}`;

/** The card's family as the face prints it: "Stat", "Effect", "Element · Burn". */
export function typeLabel(card) {
  const suit = SUITS[card.suit]?.name ?? 'Stat';
  if (card.category !== 'element') return suit;
  return `${suit} · ${STATUSES[card.status]?.name ?? card.status ?? '—'}`;
}

// The rule a card carries, out of the element and passive tables the fight itself reads.
function ruleOf(card) {
  const parts = [];
  const status = card.status ? STATUSES[card.status] : null;
  if (status) parts.push(`${status.name} — ${status.text}`);
  for (const id of card.passives ?? []) {
    const passive = PASSIVES[id];
    if (passive) parts.push(`${passive.name} — ${passive.text}`);
  }
  return parts.join(' ');
}

// One line for the full card: the first clause of the rule, which is what the card is about.
function shortOf(rule) {
  if (!rule) return '';
  const first = rule.split(';')[0].trim();
  return first.length > 118 ? `${first.slice(0, 115).trimEnd()}…` : first;
}

/* ---------- the two things a card does with a key ---------- */

// Every card carries an imbue (its key lights it on the blade) and a special (F fires it). Both are printed on the
// reading face, so no card is ever a set of numbers with no word for what it does in the fight.
//
// The on-hit words: the element table names eight of them, and the rest are the plain names the card's own `onHit`
// uses (cards/starter.js), which the fight applies as the card's damage over time (game/dot.js) whatever they read.
const HIT_NAMES = { bleed: 'Bleed', poison: 'Poison', curse: 'Curse', stun: 'Stun', weaken: 'Weaken', vulnerable: 'Vulnerable' };
function hitName(key) {
  if (!key) return '';
  if (STATUSES[key]?.name) return STATUSES[key].name;
  return HIT_NAMES[key] ?? `${key[0].toUpperCase()}${key.slice(1)}`;
}

/** What the card's number key does, in the card's own words: the element it lights, what it leaves, how long. */
export function imbueOf(card) {
  const seconds = Math.round(Number(card.imbue ?? 0) * 10) / 10;
  const hit = hitName(card.onHit);
  const dps = Number(card.dps ?? 0);
  const what = hit ? `${hit}${dps > 0 ? ` ${dps}/s` : ''} on every blow` : 'its colour on the blade';
  return { label: 'Imbue', key: '1–3', text: seconds > 0 ? `${what} · ${seconds} s` : what };
}

/** What F does with the card pinned, in the same words: a blast's figures, or a boon's share and its seconds. */
export function specialLine(card) {
  // A card states its special one of two ways: an object (every pool card, cards/starter.js) or an id into the
  // library. Both read here, so the base card's face names the special it is actually equipped with — and with
  // nothing equipped (the default, cards/specials.js resolveSpecial) it names none, rather than borrowing one.
  const raw = card.special;
  if (raw == null && card.base) return null;
  const s = typeof raw === 'string'
    ? specialOf(raw, DEFAULT_SPECIALS) ?? specialFor(card)
    : raw ?? specialFor(card);
  if (!s) return null;
  // The move's own name, out of the library it comes from: a stat card's boon is renamed to the card (so the name
  // would only repeat the title), and an element card's blast is its element's shape. Twelve boons and fourteen
  // blasts, so no two cards read as the same move.
  const move = s.kind === 'buff'
    ? BOONS.find((boon) => boon.id === s.id)?.name
    : BLASTS.find((blast) => blast.style === s.style)?.name;
  const label = move ?? s.name;
  const pct = Math.round(Number(s.amount ?? 0) * 100);
  const dur = Math.round(Number(s.dur ?? 0));
  if (s.kind === 'buff') {
    const what = {
      heal: () => `heals ${pct}% of max HP`,
      armor: () => `${pct}% armour`,
      evade: () => `${pct}% of blows miss`,
      power: () => `+${pct}% attack`,
      haste: () => `+${pct}% attack speed`,
      guard: () => `+${pct}% guard`,
      focus: () => `+${pct}% crit`,
      regen: () => `${pct}% health back over time`,
    }[s.effect]?.() ?? `${pct}% ${s.effect}`;
    return { label, key: 'F', text: dur > 0 ? `${what}, for ${dur} s` : what };
  }
  const stages = Math.max(1, Math.round(Number(s.stages ?? 1)));
  const damage = Math.round(Number(s.damage ?? 0));
  const reach = Math.round(Number(s.reach ?? 0) * 10) / 10;
  return { label, key: 'F', text: `${damage} damage × ${stages}${reach > 0 ? `, ${reach} m` : ''}` };
}

// Where a mod puts the body: the stat as it would read with this card on it. Nothing to land on (the sandbox,
// or the shrine, where cards are picked rather than held) leaves it empty.
function afterOf(stat, line) {
  const total = line?.total;
  if (!total) return '';
  const key = bodyStatOf(stat);
  const value = Number(total[key]);
  return Number.isFinite(value) ? statText(key, value) : '';
}

/** A shelf card (cards/shelf.js) as the template's record. `no` is its place in the shelf. `line` is the body's
 * live stat line (cards/labels.js), and gives each mod the figure it lands on — "HP +50% → 150". */
export function cardRecord(card, no = 1, line = null) {
  const mods = Object.entries(card.mods ?? {})
    .filter(([stat, value]) => STATS[stat] && Number(value))
    .map(([stat, value]) => ({ stat, value: Number(value), after: afterOf(stat, line) }));
  const rule = ruleOf(card);
  const summary = card.kind === 'stat' || card.kind === 'base';
  const hex = card.hex ?? '#B8925A';
  return {
    id: card.id,
    no,
    name: card.name,
    hex,
    ui: cardUi(hex),
    category: card.kind ?? card.suit ?? 'stat',
    suit: card.suit ?? card.kind ?? 'stat',
    status: card.status ?? null,
    art: card.art ?? null,
    gains: mods.filter(isGain),
    deducts: mods.filter((m) => !isGain(m)),
    summary,
    passiveShort: summary ? '' : shortOf(rule),
    passiveFull: summary ? rule || 'No rule beyond its numbers.' : rule || card.text || '',
    flavor: card.text ?? '',
    // Both halves of the key, so a card read on its own says what its number does and what F does with it.
    imbue: imbueOf(card),
    special: specialLine(card),
  };
}

/** Both halves of a card's key as one line, for a card too small to print them (a hand card's title). */
export function keyLine(card) {
  const imbue = imbueOf(card);
  const special = specialLine(card);
  return `${imbue.text}, on keys 1-3${special ? ` · F: ${special.label}, ${special.text}` : ''}`;
}

/** Every card of the run's pool, in shelf order, as records. */
export function cardRecords(line = null) {
  return poolCards().map((card, index) => cardRecord(card, index + 1, line));
}
