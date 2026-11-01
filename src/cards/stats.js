// Adding a hand up: what the body becomes with the cards that are in it.
//
// Three lines, and only three: `from` is the base card's own line, `add` is what the cards in the hand put on
// it, and `total` is what the body has right now — the one line the fight reads (game/battle.js hands it to
// the pools, the hero's pace and the resolver's damage). Keeping them apart is what lets a card be printed as
// "+12 HP → 100" instead of a number the player has to add up themselves.
//
// The cards are added in the units the base is written in: `hp`, `atk`, `armor`, `def` and `stam` are
// absolute, `spd` is percent points on the base's paces (5 is five per cent faster). Two things are clamped
// rather than allowed to run away: a body never comes out with less than one point of health and never with
// less than a fifth of its pace, so a deck built badly is weak, not unplayable. Armour is a pool, so it cannot
// go below none. `stam` is the guard's pool (game/vitals.js), and it keeps a floor too: a deck cannot leave a
// body with a guard that breaks on the first blow, because then the guard would not exist at all.

const MIN_PACE = 0.2;
const MIN_STAM = 25;

// The line a single card contributes, in the base's units. `spd` becomes `pace` here (percent points), so the
// three lines can be added up without a special case in the middle of the sum.
export function contribution(card) {
  const mods = card && !card.base ? card.mods ?? {} : {};
  return {
    hp: Number(mods.hp ?? 0),
    atk: Number(mods.atk ?? 0),
    pace: Number(mods.spd ?? 0),
    def: Number(mods.def ?? 0),
    armor: Number(mods.armor ?? 0),
    stam: Number(mods.stam ?? 0),
  };
}

export function deriveLine(base, cards = []) {
  const from = {
    hp: Number(base?.stats?.hp ?? 1),
    atk: Number(base?.stats?.atk ?? 1),
    speed: Number(base?.stats?.speed ?? 1),
    def: Number(base?.stats?.def ?? 0),
    armor: Number(base?.stats?.armor ?? 0),
    stam: Number(base?.stats?.stam ?? 100),
  };
  const add = { hp: 0, atk: 0, pace: 0, def: 0, armor: 0, stam: 0 };
  for (const card of cards) {
    // The base card is not added twice: it is the line the hand is built on.
    if (!card || card.base) continue;
    const row = contribution(card);
    add.hp += row.hp;
    add.atk += row.atk;
    add.pace += row.pace;
    add.def += row.def;
    add.armor += row.armor;
    add.stam += row.stam;
  }
  return {
    from,
    add,
    total: {
      hp: Math.max(1, Math.round(from.hp + add.hp)),
      atk: Math.max(1, from.atk + add.atk),
      speed: Math.max(MIN_PACE, from.speed * (1 + add.pace / 100)),
      def: Math.max(0, from.def + add.def),
      armor: Math.max(0, Math.round(from.armor + add.armor)),
      stam: Math.max(MIN_STAM, Math.round(from.stam + add.stam)),
    },
  };
}

// The one line the game plays. Everything that does not care which card did what — the shrine screen's running
// totals, a check — wants only this one.
export function deriveStats(base, cards = []) {
  return deriveLine(base, cards).total;
}

// What a blow actually takes: the body's guard takes `def` off it first, and never less than one point gets
// through, so a heavy enough guard cannot make a body untouchable.
export function takeDamage(amount, stats) {
  return Math.max(1, Math.round(Number(amount ?? 0) - Number(stats?.def ?? 0)));
}

// What a cut deals with this body behind it: the moves are authored at CARD_ATK_UNITS, and the base card's own
// `atk` is that same scale, so the hand multiplies each move by `atk / CARD_ATK_UNITS`.
export function attackScale(stats) {
  return Math.max(0.1, Number(stats?.atk ?? 10) / 10);
}
