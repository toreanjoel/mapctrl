// How a card's mods are written down, in one place: the shrine screen and the hand both print them, and a
// stat that was called one thing on one screen and another on the other would be a bug you only notice by
// reading. `spd` is percent points on the base's paces and the rest are the base's own units, so the two read
// differently — `+14 HP` against `+5% SPD`.

export const STAT_NAMES = { hp: 'HP', atk: 'ATK', spd: 'SPD', def: 'DEF', armor: 'ARM', stam: 'STAM' };

// [{ name, shown, good }] in the order the card lists them.
export function modLines(mods) {
  return Object.entries(mods ?? {}).map(([key, value]) => ({
    name: STAT_NAMES[key] ?? key.toUpperCase(),
    shown: `${Number(value) > 0 ? '+' : ''}${value}${key === 'spd' ? '%' : ''}`,
    good: Number(value) >= 0,
  }));
}

// The five stats in the order the base card prints them, and the name each is carried under in the three lines
// cards/stats.js keeps apart: a card's `spd` lands on the body's `speed`.
export const STAT_ROWS = [
  { key: 'hp', name: 'HP' },
  { key: 'atk', name: 'ATK' },
  { key: 'speed', name: 'SPD', percent: true },
  { key: 'def', name: 'DEF' },
  { key: 'armor', name: 'ARM' },
  { key: 'stam', name: 'STAM' },
];

const KEY_OF = { hp: 'hp', atk: 'atk', spd: 'speed', speed: 'speed', def: 'def', armor: 'armor', stam: 'stam' };

// A stat as the base card writes it: `speed` is a multiplier, and reads as a percentage of the paces.
export function statText(key, value) {
  const number = Number(value);
  if (KEY_OF[key] === 'speed') return `${Math.round(number * 100)}%`;
  return `${Math.round(number * 10) / 10}`;
}

function signed(value, key) {
  const number = Number(value);
  const rounded = Math.round(number * 10) / 10;
  return `${rounded > 0 ? '+' : ''}${rounded}${key === 'spd' ? '%' : ''}`;
}

// The base card as it stands: each stat as the body has it now, with what the hand has done to the base's own
// line beside it. `delta` is null when the hand has not moved that stat, so the face can leave it off.
export function appliedLines(line) {
  if (!line?.total || !line?.from) return [];
  return STAT_ROWS.map((row) => {
    const total = Number(line.total[row.key]);
    const from = Number(line.from[row.key]) || 1;
    const delta = row.percent ? (total / from - 1) * 100 : total - from;
    return {
      name: row.name,
      shown: statText(row.key, total),
      delta: Math.abs(delta) < 0.05 ? null : Math.round(delta * 10) / 10,
      good: delta >= 0,
    };
  });
}

// A card's own mods, with where the body's line lands after it is counted — "HP +12 → 100". With no line (the
// shrine screen, where the cards are being picked rather than held) there is nothing to land on and `after` is
// left empty.
export function modRows(mods, line = null) {
  return Object.entries(mods ?? {}).map(([key, value]) => {
    const stat = KEY_OF[key] ?? key;
    return {
      name: STAT_NAMES[key] ?? key.toUpperCase(),
      shown: signed(value, key),
      good: Number(value) >= 0,
      after: line?.total ? statText(stat, line.total[stat]) : '',
    };
  });
}

// The whole line in one sentence, for the foot of a card that is held up: what the body is while the hand is
// in it. This is the number the fight reads — the pools, the pace and the damage behind every cut.
export function appliedSummary(stats) {
  if (!stats) return '';
  return STAT_ROWS.map((row) => `${row.name} ${statText(row.key, stats[row.key])}`).join(' · ');
}
