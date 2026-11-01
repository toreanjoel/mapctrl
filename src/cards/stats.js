// Adding a set of attached cards up: what the body becomes while they are on it.
//
// Three lines, and only three: `from` is the body's own line, `add` is what the attached cards put on it, and
// `total` is what the body has right now — the one line the fight reads (game/battle.js hands it to the pools,
// the hero's pace, the resolver's damage and the crit roll). Keeping them apart is what lets a card be printed
// as "+50% ATK → 15" instead of a number the player has to add up themselves.
//
// Every mod is a percentage of the holder's own line, so one card works the same on the player, a creep and a
// boss: `hp`, `atk`, `as` (attack speed), `spd` (move speed) and `dodge` (the roll's cooldown) are percent
// points, while `dr` (damage reduction), `crit` (chance) and `critDmg` are points of their own, since those are
// already percentages. `def` and `armor` are still flat, because they are a flat number taken off a blow.
//
// Three things are held rather than allowed to run away: no stat goes below a quarter of the body's own (however
// many deducts stack), damage reduction stops at its cap, and a body always keeps one point of health and a
// quarter of its pace and attack speed, so a deck built badly is weak, not unplayable. `stam` keeps a floor too:
// a deck cannot leave a body with a guard that breaks on the first blow, because then the guard would not exist.

export const FLOORS = { floorShare: 0.25, drCap: 60, critCap: 100, minDodge: 0.4, minCritDamage: 100, minStam: 25 };

// A number, or the fallback. `Math.max(1, NaN)` is NaN, not 1, so every clamp below runs through this first:
// one bad figure in a card set used to reach the hero's pace and put the whole body at a NaN position — the
// character and the grass around it vanished, with nothing in the console. A missing or broken figure now
// counts as its floor and the room keeps playing.
const finite = (value, fallback = 0) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

// What one card puts on a body: every mod key, in points, and nothing else.
export function contribution(card) {
  const mods = card && !card.base ? card.mods ?? {} : {};
  return {
    hp: finite(mods.hp, 0),
    atk: finite(mods.atk, 0),
    as: finite(mods.as, 0),
    spd: finite(mods.spd, 0),
    dr: finite(mods.dr, 0),
    crit: finite(mods.crit, 0),
    critDmg: finite(mods.critDmg, 0),
    dodge: finite(mods.dodge, 0),
    def: finite(mods.def, 0),
    armor: finite(mods.armor, 0),
    stam: finite(mods.stam, 0),
  };
}

// `base` is the body's own line ({ stats }), `cards` everything attached to it, `rules` the floors and the cap
// (CFG.cards.rules; the defaults here are the same numbers).
export function deriveLine(base, cards = [], rules = FLOORS) {
  const floor = Math.max(0, Math.min(1, finite(rules?.floorShare, FLOORS.floorShare)));
  const drCap = finite(rules?.drCap, FLOORS.drCap);
  const critCap = finite(rules?.critCap, FLOORS.critCap);
  const minDodge = finite(rules?.minDodge, FLOORS.minDodge);
  const minCritDamage = finite(rules?.minCritDamage, FLOORS.minCritDamage);
  const minStam = finite(rules?.minStam, FLOORS.minStam);

  const from = {
    hp: Math.max(1, finite(base?.stats?.hp, 100)),
    atk: Math.max(1, finite(base?.stats?.atk, 10)),
    as: Math.max(0.1, finite(base?.stats?.as, 1)),
    speed: Math.max(0.1, finite(base?.stats?.speed, 1)),
    dr: Math.max(0, finite(base?.stats?.dr, 0)),
    crit: Math.max(0, finite(base?.stats?.crit, 5)),
    critDmg: Math.max(100, finite(base?.stats?.critDmg, 150)),
    dodge: Math.max(0.05, finite(base?.stats?.dodge, 1)),
    def: Math.max(0, finite(base?.stats?.def, 0)),
    armor: Math.max(0, finite(base?.stats?.armor, 0)),
    stam: Math.max(1, finite(base?.stats?.stam, 100)),
  };

  const add = { hp: 0, atk: 0, as: 0, spd: 0, dr: 0, crit: 0, critDmg: 0, dodge: 0, def: 0, armor: 0, stam: 0 };
  for (const card of cards) {
    // The body's own card is not added twice: it is the line everything else is built on.
    if (!card || card.base) continue;
    const row = contribution(card);
    for (const key of Object.keys(add)) add[key] += row[key];
  }

  // Percent points on the body's own line, held above the floor.
  const pct = (own, points, min) => Math.max(min, own * (1 + points / 100));
  const round = (value, places) => Math.round(value * 10 ** places) / 10 ** places;

  const total = {
    hp: Math.max(1, Math.round(pct(from.hp, add.hp, from.hp * floor))),
    atk: Math.max(0.1, round(pct(from.atk, add.atk, from.atk * floor), 2)),
    as: Math.max(0.05, round(pct(from.as, add.as, from.as * floor), 3)),
    speed: Math.max(0.05, round(pct(from.speed, add.spd, from.speed * floor), 3)),
    dr: Math.max(0, Math.min(drCap, from.dr + add.dr)),
    crit: Math.max(0, Math.min(critCap, from.crit + add.crit)),
    critDmg: Math.max(minCritDamage, from.critDmg + add.critDmg),
    dodge: Math.max(minDodge, round(pct(from.dodge, add.dodge, minDodge), 3)),
    def: Math.max(0, from.def + add.def),
    armor: Math.max(0, Math.round(from.armor + add.armor)),
    stam: Math.max(minStam, Math.round(pct(from.stam, add.stam, from.stam * floor))),
  };
  return { from, add, total };
}

// The one line the game plays. Everything that does not care which card did what — the shrine screen's running
// totals, a check — wants only this one.
export function deriveStats(base, cards = [], rules = FLOORS) {
  return deriveLine(base, cards, rules).total;
}

// What a blow actually takes: damage reduction takes its share first (the cards' cap, 60%), the body's guard
// takes `def` off what is left, and never less than one point gets through, so a heavy enough guard cannot make
// a body untouchable.
export function takeDamage(amount, stats) {
  const raw = finite(amount, 0);
  const kept = Math.max(0, Math.min(100, finite(stats?.dr, 0)));
  return Math.max(1, Math.round((raw * (1 - kept / 100) - finite(stats?.def, 0)) * 100) / 100);
}

// What a cut deals with this body behind it: the moves are authored at an attack of 10, so the attached cards
// multiply each move by `atk / 10`.
export function attackScale(stats) {
  return Math.max(0.1, finite(stats?.atk, 10) / 10);
}

// The crit roll: chance in percent, damage as a share of the blow (150 is one and a half times). `roll` is 0 to 1
// and defaults to a real die, so a check can pass 0.999 for "no" and 0 for "yes".
export function critOf(stats, roll = Math.random()) {
  const chance = Math.max(0, Math.min(100, finite(stats?.crit, 0)));
  const share = Math.max(100, finite(stats?.critDmg, 150));
  return { crit: finite(roll, 1) * 100 < chance, chance, share };
}

// How much faster than authored this body swings: attack speed is in swings a second, so 1.5 takes two thirds of
// the wait between cuts (characters/hero.js reads its own cooldown down by it).
export function attackSpeedScale(stats) {
  return Math.max(0.25, finite(stats?.as, 1));
}
