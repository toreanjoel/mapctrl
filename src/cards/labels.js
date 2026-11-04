// How a card's mods are written down, and how a body's line reads, in one place: the shrine screen and the hand
// both print them, and a stat called one thing on one screen and another on the other is a bug you only notice by
// reading. Every mod is percent points except damage reduction, crit chance and crit damage, which are points of
// their own, and the two flat ones, DEF and ARM.
//
// One key reads backwards: `dodge` is the roll's cooldown, so a minus is a gain and a plus is a cost. `good` says
// which way is which, so a card's face does not have to know.

export const STAT_NAMES = {
  hp: 'HP', atk: 'ATK', as: 'AS', spd: 'SPD', dr: 'DR', crit: 'CRIT', critDmg: 'CRIT DMG',
  dodge: 'DODGE', def: 'DEF', armor: 'ARM', stam: 'STAM',
};

// The stats that are points of their own rather than percent points, so their mods print without a %.
const POINTS_OF_THEIR_OWN = new Set(['dr', 'crit', 'critDmg', 'def', 'armor']);

// A plus on these is a cost, not a gain.
const NEGATIVE_GOOD = new Set(['dodge']);

const isGood = (key, value) => (NEGATIVE_GOOD.has(key) ? Number(value) <= 0 : Number(value) >= 0);
const unitOf = (key) => (POINTS_OF_THEIR_OWN.has(key) ? '' : '%');

// [{ name, shown, good }] in the order the card lists them.
export function modLines(mods) {
  return Object.entries(mods ?? {}).map(([key, value]) => ({
    name: STAT_NAMES[key] ?? key.toUpperCase(),
    shown: `${Number(value) > 0 ? '+' : ''}${value}${unitOf(key)}`,
    good: isGood(key, value),
  }));
}

// The stats in the order a body prints them, and the name each is carried under in the three lines
// cards/stats.js keeps apart: a card's `spd` lands on the body's `speed`.
export const STAT_ROWS = [
  { key: 'hp', name: 'HP' },
  { key: 'atk', name: 'ATK' },
  { key: 'as', name: 'AS', percent: true },
  { key: 'speed', name: 'SPD', percent: true },
  { key: 'dr', name: 'DR' },
  { key: 'crit', name: 'CRIT' },
  { key: 'critDmg', name: 'CRIT DMG' },
  { key: 'dodge', name: 'DODGE', seconds: true },
  { key: 'stam', name: 'STAM' },
  { key: 'def', name: 'DEF' },
  { key: 'armor', name: 'ARM' },
];

const KEY_OF = {
  hp: 'hp', atk: 'atk', as: 'as', spd: 'speed', speed: 'speed', dr: 'dr', crit: 'crit', critDmg: 'critDmg',
  dodge: 'dodge', def: 'def', armor: 'armor', stam: 'stam',
};

/** The body's own name for a card's stat (`spd` lands on `speed`), so a face can print where a mod puts it. */
export const bodyStatOf = (key) => KEY_OF[key] ?? key;

// A stat as the body has it: a pace or a cooldown as a percentage of what it was made at, the rest as a number.
export function statText(key, value) {
  const number = Number(value);
  const row = STAT_ROWS.find((entry) => entry.key === key);
  if (row?.percent) return `${Math.round(number * 100)}%`;
  if (row?.seconds) return `${Math.round(number * 100) / 100}s`;
  return `${Math.round(number * 10) / 10}`;
}

function signed(key, value) {
  const number = Number(value);
  const rounded = Math.round(number * 10) / 10;
  return `${rounded > 0 ? '+' : ''}${rounded}${unitOf(key)}`;
}

// The body's line as it stands: each stat as it is now, with what the attached cards have done to it beside it.
// `delta` is null when the cards have not moved that stat, so a card's face can leave it off.
export function appliedLines(line) {
  if (!line?.total || !line?.from) return [];
  return STAT_ROWS.map((row) => {
    const total = Number(line.total[row.key]);
    const from = Number(line.from[row.key]) || 1;
    const delta = row.percent || row.seconds ? (total / from - 1) * 100 : total - from;
    return {
      name: row.name,
      shown: statText(row.key, total),
      delta: Math.abs(delta) < 0.05 ? null : Math.round(delta * 10) / 10,
      good: row.key === 'dodge' ? delta <= 0 : delta >= 0,
    };
  });
}

// A card's own mods, with where the body's line lands once it is counted — "HP +50% → 150". With no line (the
// shrine screen, where the cards are being picked rather than held) there is nothing to land on and `after` is
// left empty.
export function modRows(mods, line = null) {
  return Object.entries(mods ?? {}).map(([key, value]) => {
    const stat = KEY_OF[key] ?? key;
    return {
      name: STAT_NAMES[key] ?? key.toUpperCase(),
      shown: signed(key, value),
      good: isGood(key, value),
      after: line?.total ? statText(stat, line.total[stat]) : '',
    };
  });
}

// The whole line in one sentence, for the foot of a card that is held up: what the body is while the cards are
// on it. This is the number the fight reads — the pools, the pace, the damage behind every cut, the crit.
export function appliedSummary(stats) {
  if (!stats) return '';
  return STAT_ROWS.map((row) => `${row.name} ${statText(row.key, stats[row.key])}`).join(' · ');
}
