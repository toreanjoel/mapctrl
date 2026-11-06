// Authoring: what a card set written into the settings is allowed to be, checked before a run starts.
//
// The shelf is data now (CFG.cards, carried in the exported settings file), and anything a person types into
// a JSON file is going to be wrong somewhere: an id that names no card, a stat called `armour`, a base with no
// health. So nothing downstream ever reads the file directly — cards/shelf.js runs it through here first, and
// what comes out is a shelf the rest of the game can trust: ids unique across bases and pool, every mod a
// number on a stat the game actually reads, every base with six stats inside their floors, and a starting deck
// that only names cards that exist.
//
// Nothing is thrown away silently. Every entry that was dropped, clamped or filled in leaves a `problem`
// behind, and the shelf logs it once (console) — the run carries on with what is valid, because a card set is
// something to experiment with, and one typo must not stop the room from opening.

// The code's own shelf: the fallback for anything the settings do not say, and the seed of an export.
import { DEFAULT_BASES, DEFAULT_POOL, DEFAULT_STATUSES, DEFAULT_SUITS } from './starter.js';

// The stats a body is written in (cards/stats.js reads exactly these) and the mods a card may add. A card's mods
// are percent points except `dr`, `crit`, `critDmg` and the two flat ones, `def` and `armor`.
export const BASE_STATS = ['hp', 'atk', 'as', 'speed', 'dr', 'crit', 'critDmg', 'dodge', 'stam', 'def', 'armor'];
export const MOD_STATS = ['hp', 'atk', 'as', 'spd', 'dr', 'crit', 'critDmg', 'dodge', 'def', 'armor', 'stam'];

// Below these a body cannot be played: no health, no cut, no pace, a roll with no cooldown left, a guard that
// breaks on its first block. The same floors cards/stats.js clamps the totals to.
const FLOOR = { hp: 1, atk: 1, as: 0.1, speed: 0.1, dr: 0, crit: 0, critDmg: 100, dodge: 0.05, stam: 25, def: 0, armor: 0 };

// How many decimals each stat is kept to, so a file written with 10.329999 does not read back that way.
// Every key a card or a body can be written in must be here: a missing one used to make `10 ** undefined` NaN,
// and one `spd` card then turned the whole body's speed into NaN (the character and the grass disappeared).
// A key with no entry is kept as it is rather than rounded into a number that is not one.
const ROUND = {
  hp: 0, atk: 2, as: 3, spd: 4, speed: 4, dr: 1, crit: 1, critDmg: 1, dodge: 3, def: 2, armor: 0, stam: 0,
};
const round = (key, value) => {
  const places = ROUND[key];
  if (!Number.isFinite(places) || !Number.isFinite(value)) return value;
  return Math.round(value * 10 ** places) / 10 ** places;
};

const textOf = (value, fallback = '') => (typeof value === 'string' ? value.trim() : fallback);
const idOf = (value) => {
  const id = textOf(value).toLowerCase();
  return /^[a-z0-9][a-z0-9_-]*$/.test(id) ? id : '';
};
const numberOr = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

// One line for the console, the panel and a check: "start deck emberfang is not in the pool".
export function problemText(problem) {
  return `${problem.where} ${problem.why}`;
}

// The raw `cards` block of the settings in, a shelf out. `problems` is every entry that was skipped, clamped
// or filled in, in the order they were read.
export function readShelf(raw = {}) {
  const problems = [];
  const skip = (where, why) => problems.push({ level: 'skip', where, why });
  const fix = (where, why) => problems.push({ level: 'fix', where, why });
  const block = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};

  // ---- the suits ---------------------------------------------------------------------------------
  const suits = {};
  for (const [key, suit] of Object.entries(DEFAULT_SUITS)) suits[key] = { ...suit };
  const rawSuits = block.suits;
  if (rawSuits !== undefined && (!rawSuits || typeof rawSuits !== 'object' || Array.isArray(rawSuits))) {
    fix('suits', 'is not a table of suits, the code\'s four are used');
  } else if (rawSuits) {
    for (const [key, value] of Object.entries(rawSuits)) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        skip(`suit ${key}`, 'is not an object with a name and a colour');
        continue;
      }
      const name = textOf(value.name, suits[key]?.name ?? key);
      const colour = textOf(value.colour);
      if (!colour) fix(`suit ${key}`, `has no colour, took ${suits[key]?.colour ?? DEFAULT_SUITS.ash.colour}`);
      suits[key] = { name, colour: colour || suits[key]?.colour || DEFAULT_SUITS.ash.colour };
    }
  }
  const suitOf = (id, value, kind) => {
    const suit = textOf(value);
    // A card written with only a `kind` is in that family; one with neither falls to the plain stat cards.
    const fallback = suits[kind] ? kind : 'stat';
    if (!suit) return fallback;
    if (suits[suit]) return suit;
    fix(`card ${id}`, `suit ${suit} is not a suit, took ${fallback}`);
    return fallback;
  };

  // ---- the base cards ----------------------------------------------------------------------------
  const bases = [];
  const baseIds = new Set();
  let rawBases = block.bases;
  if (rawBases !== undefined && !Array.isArray(rawBases)) {
    fix('bases', 'is not a list, the code\'s four are used');
    rawBases = undefined;
  }
  const baseList = rawBases ?? DEFAULT_BASES;
  const fallbackStats = DEFAULT_BASES[0].stats;
  baseList.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      skip(`base #${index + 1}`, 'is not a card');
      return;
    }
    const id = idOf(entry.id);
    if (!id) {
      skip(`base #${index + 1}`, 'has no id (lowercase letters, digits, - and _)');
      return;
    }
    if (baseIds.has(id)) {
      skip(`base ${id}`, 'the id is used twice');
      return;
    }
    const source = entry.stats && typeof entry.stats === 'object' && !Array.isArray(entry.stats) ? entry.stats : null;
    if (!source) fix(`base ${id}`, `has no stats, the ${DEFAULT_BASES[0].id}'s are used`);
    const stats = {};
    for (const key of BASE_STATS) {
      const given = numberOr(source?.[key]);
      if (given === null) {
        if (source) fix(`base ${id}`, `${key} is missing, took ${fallbackStats[key]}`);
        stats[key] = fallbackStats[key];
        continue;
      }
      const held = Math.max(FLOOR[key], given);
      if (held !== given) fix(`base ${id}`, `${key} ${given} is under the floor, held at ${FLOOR[key]}`);
      stats[key] = round(key, held);
    }
    for (const key of Object.keys(source ?? {})) {
      if (!BASE_STATS.includes(key)) fix(`base ${id}`, `dropped stat ${key} (the stats are ${BASE_STATS.join(', ')})`);
    }
    baseIds.add(id);
    bases.push({
      id,
      name: textOf(entry.name, id),
      suit: suitOf(id, entry.suit, 'stat'),
      text: textOf(entry.text),
      stats,
    });
  });
  if (!bases.length) {
    fix('bases', 'none of them could be read, the code\'s four are used');
    for (const base of DEFAULT_BASES) bases.push({ ...base, stats: { ...base.stats } });
    for (const base of bases) baseIds.add(base.id);
  }

  // ---- the pool ----------------------------------------------------------------------------------
  const pool = [];
  const poolIds = new Set();
  let rawPool = block.pool;
  if (rawPool !== undefined && !Array.isArray(rawPool)) {
    fix('pool', 'is not a list, the code\'s thirty are used');
    rawPool = undefined;
  }
  (rawPool ?? DEFAULT_POOL).forEach((entry, index) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      skip(`card #${index + 1}`, 'is not a card');
      return;
    }
    const id = idOf(entry.id);
    if (!id) {
      skip(`card #${index + 1}`, 'has no id (lowercase letters, digits, - and _)');
      return;
    }
    if (poolIds.has(id) || baseIds.has(id)) {
      skip(`card ${id}`, baseIds.has(id) ? 'is also a base card, the pool one is dropped' : 'the id is used twice');
      return;
    }
    const source = entry.mods && typeof entry.mods === 'object' && !Array.isArray(entry.mods) ? entry.mods : null;
    if (!source) fix(`card ${id}`, 'has no mods, so it changes nothing yet');
    const mods = {};
    for (const [key, value] of Object.entries(source ?? {})) {
      if (!MOD_STATS.includes(key)) {
        fix(`card ${id}`, `dropped mod ${key} (the mods are ${MOD_STATS.join(', ')})`);
        continue;
      }
      const given = numberOr(value);
      if (given === null) {
        fix(`card ${id}`, `mod ${key} is not a number, dropped`);
        continue;
      }
      const kept = round(key, given);
      if (!Number.isFinite(kept)) {
        fix(`card ${id}`, `mod ${key} could not be read as a number, dropped`);
        continue;
      }
      if (kept) mods[key] = kept;
    }
    // Anything else on the entry rides along untouched: that is where a card's hooks live (`aura`, `passives`,
    // `vfx`, `limits` and the like), which the VFX and particle systems will read, and an unknown one costs
    // nothing. Three of them are checked, because the rest of the game reads them by name.
    const extra = {};
    for (const [key, value] of Object.entries(entry)) {
      if (['id', 'name', 'suit', 'text', 'mods', 'kind', 'hex', 'status'].includes(key)) continue;
      extra[key] = value;
    }
    const kindOf = (given) => {
      const kind = textOf(given).toLowerCase();
      if (['stat', 'effect', 'element'].includes(kind)) return kind;
      if (kind) fix(`card ${id}`, `kind ${kind} is not stat, effect or element, took ${textOf(entry.suit) || 'stat'}`);
      return suits[textOf(entry.suit)] ? textOf(entry.suit) : 'stat';
    };
    const kind = kindOf(entry.kind);
    const suit = suitOf(id, entry.suit, kind);
    const colour = textOf(entry.hex);
    let hex = colour;
    if (!colour) {
      hex = suits[suit]?.colour ?? '#9aa3ad';
      fix(`card ${id}`, `has no colour, took its family's ${hex}`);
    } else if (!/^#?[0-9a-fA-F]{6}$/.test(colour)) {
      hex = suits[suit]?.colour ?? '#9aa3ad';
      fix(`card ${id}`, `colour ${colour} is not a hex colour, took its family's ${hex}`);
    }
    if (!hex.startsWith('#')) hex = `#${hex}`;
    // Every card has two halves — the `active` a number key draws on the blade and the special it brings to F —
    // and a `vfx` element for the steel to take. A card set written before cards had them (any file or store
    // older than the rework) has neither, and then nothing lights: `hasActive` says no to every card, so the keys
    // do nothing, the body has no smoke and the blade stays bare steel. So the halves are filled here, from the
    // code's own card of that id where there is one, and from the kind where the id is new. What the file does
    // set is always kept.
    const code = DEFAULT_POOL.find((card) => card.id === id) ?? null;
    const element = kind === 'element';
    const imbue = numberOr(entry.imbue) ?? code?.imbue ?? (element ? 7 : 6);
    const halves = {
      vfx: code?.vfx,
      onHit: code?.onHit,
      imbue,
      dps: code?.dps,
      active: code?.active ?? (element
        ? { kind: 'cast', reach: 4.5, radius: 2.2, damage: 15 }
        : { kind: 'buff', status: 'power', dur: 6 }),
    };
    const took = [];
    const held = (key) => {
      const value = extra[key];
      if (value === undefined || value === null) return false;
      // `active` is what a key draws on: anything but an object with a kind in it is not one.
      if (key === 'active') return typeof value === 'object' && !Array.isArray(value) && Boolean(value.kind);
      return true;
    };
    for (const [key, value] of Object.entries(halves)) {
      if (held(key)) continue;
      if (value === undefined || value === null) continue;
      extra[key] = value;
      took.push(key);
    }
    if (took.length) fix(`card ${id}`, `has no ${took.join(', ')} — took ${code ? 'the code card\'s' : 'what its kind gives'}, or nothing would light`);
    const statuses = Object.keys({ ...DEFAULT_STATUSES, ...(block.statuses ?? {}) });
    let status = textOf(entry.status);
    if (status && !statuses.includes(status)) {
      fix(`card ${id}`, `status ${status} is not one of ${statuses.join(', ')}, dropped`);
      status = '';
    }
    const passives = Array.isArray(entry.passives)
      ? entry.passives.map((name) => textOf(name)).filter(Boolean)
      : [];
    poolIds.add(id);
    pool.push({
      id,
      name: textOf(entry.name, id),
      kind,
      suit,
      hex,
      text: textOf(entry.text),
      mods,
      ...(status ? { status } : {}),
      ...(passives.length ? { passives } : {}),
      ...extra,
    });
  });

  // ---- the deck a run starts with ----------------------------------------------------------------
  const deckSize = Math.max(1, Math.round(numberOr(block.deckSize) ?? 10));
  const rawStart = block.start && typeof block.start === 'object' && !Array.isArray(block.start) ? block.start : null;
  const cards = [];
  if (rawStart && Array.isArray(rawStart.cards)) {
    for (const value of rawStart.cards) {
      const id = idOf(value);
      if (!id) {
        skip('start deck', `"${value}" is not an id`);
        continue;
      }
      if (!poolIds.has(id)) {
        skip(`start deck ${id}`, baseIds.has(id) ? 'is a base card, not one of the pool' : 'is not in the pool');
        continue;
      }
      if (cards.includes(id)) {
        fix(`start deck ${id}`, 'is in it twice, the second is dropped');
        continue;
      }
      if (cards.length >= deckSize) {
        fix(`start deck ${id}`, `is past the ${deckSize} cards a deck holds, dropped`);
        continue;
      }
      cards.push(id);
    }
  } else {
    if (rawStart) fix('start deck', 'has no cards list');
    for (const card of pool.slice(0, deckSize)) cards.push(card.id);
  }
  const wantedBase = idOf(rawStart?.base);
  const base = baseIds.has(wantedBase) ? wantedBase : bases[0].id;
  if (rawStart?.base !== undefined && !baseIds.has(wantedBase)) {
    fix('start deck', `base "${rawStart.base}" is not a base card, took ${base}`);
  }

  return { suits, bases, pool, start: { base, cards }, deckSize, problems };
}
