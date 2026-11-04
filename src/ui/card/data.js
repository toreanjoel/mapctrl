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
  };
}

/** Every card of the run's pool, in shelf order, as records. */
export function cardRecords(line = null) {
  return poolCards().map((card, index) => cardRecord(card, index + 1, line));
}
