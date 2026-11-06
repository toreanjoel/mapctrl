// The special cards: what F fires, pinned or not.
//
// Nothing here is drawn or equipped: the library below is the shelf F picks from, and the cards bring one each.
// A body with nothing pinned has no special (resolveSpecial below), so the moves are the cards and nothing else.
//
//   - a BLAST (kind 'blast') is a burst that runs down the facing line and hits what it finds. `style` names its
//     shape (`vfx/effects/ult.js` STYLES: rift, inferno, storm, bloom, singularity, meteor, glacier, tidal,
//     tornado, collapse, nova, gale, strikes, dash), `damage` is one hit point, `radius` what that point reaches,
//     `reach` how far the burst runs, `charge` how long a hold takes and `stages` how many hit points there are
//     (each stage is one point, the last one hits twice as hard).
//   - a BOON (kind 'buff') is a special that lands on the body that fired it: a heal, armour, or one of the kit's
//     buffs. `effect` says what it does, `amount` how much (a share of max health for a heal, points of health for
//     armour, a share for the rest) and `dur` how many seconds a buff lasts.
//
// Every card carries one of these (cards/starter.js `special`), so pinning any card in the hand gives the body a
// special. With nothing pinned only an equipped card answers (cards.special in the settings), and by default the
// body carries none. Only the pool
// decides which cards exist; this file only decides what a card's special looks like when it fires.

// The blast library: one entry per shape the kit can play, in the colours of the element it belongs to.
export const BLASTS = [
  {
    id: 'rift', name: 'Rift', kind: 'blast', style: 'rift', hex: '#B08CFF',
    text: 'Something opens, and the ground remembers it.',
    charge: 1.0, stages: 3, damage: 26, radius: 2.2, reach: 5.0,
  },
  {
    id: 'strikes', name: 'Thousand Cuts', kind: 'blast', style: 'strikes', hex: '#E8F2FF',
    text: 'Every cut you meant to make, at once.',
    charge: 0.9, stages: 3, damage: 16, radius: 1.8, reach: 4.0,
  },
  {
    id: 'inferno', name: 'Inferno', kind: 'blast', style: 'inferno', hex: '#FF4A1C',
    text: 'A wall of flame, rolling where you point it.',
    charge: 1.0, stages: 3, damage: 22, radius: 2.4, reach: 5.0,
  },
  {
    id: 'storm', name: 'Stormfall', kind: 'blast', style: 'storm', hex: '#4D7CFF',
    text: 'Lightning does not stop at the one you hit.',
    charge: 0.95, stages: 3, damage: 24, radius: 2.6, reach: 6.0,
  },
  {
    id: 'corrosion', name: 'Corrosion', kind: 'blast', style: 'bloom', hex: '#7CFF3A',
    text: 'It does not burn. It keeps eating.',
    charge: 1.0, stages: 3, damage: 14, radius: 2.4, reach: 4.0,
  },
  {
    id: 'singularity', name: 'Singularity', kind: 'blast', style: 'singularity', hex: '#7A2BE2',
    text: 'Stand still. It will come to you.',
    charge: 1.2, stages: 3, damage: 30, radius: 2.6, reach: 4.0,
  },
  {
    id: 'meteor', name: 'Falling Star', kind: 'blast', style: 'meteor', hex: '#FF7A3C',
    text: 'One stone, and the whole sky behind it.',
    charge: 1.1, stages: 3, damage: 40, radius: 2.4, reach: 5.5,
  },
  {
    id: 'glacier', name: 'Glacier', kind: 'blast', style: 'glacier', hex: '#9BE7FF',
    text: 'Slower, then still, then it breaks.',
    charge: 1.05, stages: 3, damage: 20, radius: 2.2, reach: 5.0,
  },
  {
    id: 'tidal', name: 'Whirlpool', kind: 'blast', style: 'tidal', hex: '#3CB8FF',
    text: 'The floor turns, and takes them down with it.',
    charge: 0.95, stages: 3, damage: 18, radius: 2.6, reach: 5.5,
  },
  {
    id: 'tornado', name: 'Dust Devil', kind: 'blast', style: 'tornado', hex: '#D9A55B',
    text: 'Sand takes the skin off first.',
    charge: 0.9, stages: 3, damage: 16, radius: 2.4, reach: 4.5,
  },
  {
    id: 'collapse', name: 'Collapse', kind: 'blast', style: 'collapse', hex: '#8B3BFF',
    text: 'A weight that was always there, arriving.',
    charge: 1.1, stages: 3, damage: 28, radius: 2.3, reach: 4.5,
  },
  {
    id: 'nova', name: 'Nova', kind: 'blast', style: 'nova', hex: '#FFE38A',
    text: 'Everything at once, from where you stand.',
    charge: 1.0, stages: 3, damage: 24, radius: 3.0, reach: 3.0,
  },
  {
    id: 'gale', name: 'Gale', kind: 'blast', style: 'gale', hex: '#5EF2C0',
    text: 'Nothing lands where it was aimed.',
    charge: 0.85, stages: 3, damage: 15, radius: 2.2, reach: 7.0,
  },
  {
    id: 'dash', name: 'Throughline', kind: 'blast', style: 'dash', hex: '#C0C8FF',
    text: 'You go through them, and then they are cut.',
    charge: 0.8, stages: 3, damage: 18, radius: 1.6, reach: 6.0,
  },
  {
    id: 'fireball', name: 'Fireball', kind: 'blast', style: 'volley', hex: '#FF6A2A',
    text: 'One after another, and the last one is the one they remember.',
    charge: 0.8, stages: 3, damage: 14, radius: 2.6, reach: 6.0,
  },
];

// The boons: specials that land on the body that fires them. `effect` is what room.js does with it (battle.js
// vitals for the first two, the kit's statuses for the rest); `amount` is a share of max health for a heal, and a
// share of the buff's own worth for the rest. A boon plays nothing round the body but its outline (game/vfx.js boon).
export const BOONS = [
  {
    id: 'mend', name: 'Mend', kind: 'buff', effect: 'heal', amount: 0.3, dur: 0, style: 'nova', hex: '#6C9A6A',
    text: 'Hold still a moment, and most of it comes back.',
    charge: 0.8, stages: 2, damage: 0, radius: 1.6, reach: 1.5,
  },
  {
    id: 'aegis', name: 'Aegis', kind: 'buff', effect: 'armor', amount: 0.4, dur: 0, style: 'nova', hex: '#7D8590',
    text: 'A plate that is not on you, and takes the blow anyway.',
    charge: 0.7, stages: 2, damage: 0, radius: 1.6, reach: 1.5,
  },
  {
    id: 'surge', name: 'Surge', kind: 'buff', effect: 'power', amount: 0.35, dur: 8, style: 'nova', hex: '#FF9E40',
    text: 'Everything you swing is heavier than it looks.',
    charge: 0.6, stages: 2, damage: 0, radius: 1.6, reach: 1.5,
  },
  {
    id: 'quicken', name: 'Quicken', kind: 'buff', effect: 'haste', amount: 0.35, dur: 8, style: 'nova', hex: '#F2E6A0',
    text: 'There is no weight in the way.',
    charge: 0.6, stages: 2, damage: 0, radius: 1.6, reach: 1.5,
  },
  {
    id: 'ward', name: 'Ward', kind: 'buff', effect: 'guard', amount: 0.3, dur: 8, style: 'nova', hex: '#7FA0D8',
    text: 'The guard comes back up on its own.',
    charge: 0.6, stages: 2, damage: 0, radius: 1.6, reach: 1.5,
  },
  // Evade is the one boon that stops blows rather than mending them: for `dur` seconds every blow that would land
  // is rolled against `amount`, and a roll under it is a dodge — the same answer a roll's invulnerable ticks give,
  // with no move to make (characters/hero.js `evade`). Momentum carries it, so a body that keeps swinging also
  // stops being hit. 0.9 misses one blow in ten; 1 dodges them all.
  {
    id: 'sidestep', name: 'Sidestep', kind: 'buff', effect: 'evade', amount: 0.9, dur: 6, style: 'nova', hex: '#FF9E40',
    text: 'For as long as you keep moving, nothing arrives where you were.',
    charge: 0.6, stages: 2, damage: 0, radius: 1.6, reach: 1.5,
  },
  {
    id: 'focus', name: 'Focus', kind: 'buff', effect: 'focus', amount: 0.3, dur: 6, style: 'nova', hex: '#E8C35A',
    text: 'Every seam, every gap, all at once.',
    charge: 0.6, stages: 2, damage: 0, radius: 1.6, reach: 1.5,
  },
  {
    id: 'bloom', name: 'Bloom', kind: 'buff', effect: 'regen', amount: 0.4, dur: 8, style: 'nova', hex: '#7CFF3A',
    text: 'It knits while you keep moving.',
    charge: 0.6, stages: 2, damage: 0, radius: 1.6, reach: 1.5,
  },
  // The stat and effect cards each bring one of these (CARD_SPECIAL below), so no two of them fire the same thing.
  {
    id: 'edge', name: 'Edge', kind: 'buff', effect: 'power', amount: 0.45, dur: 8, style: 'nova', hex: '#8E5B4A',
    text: 'The cut arrives before the swing does.',
    charge: 0.6, stages: 2, damage: 0, radius: 1.6, reach: 1.5,
  },
  {
    id: 'flow', name: 'Flow', kind: 'buff', effect: 'haste', amount: 0.45, dur: 8, style: 'nova', hex: '#5EF2C0',
    text: 'One motion, and the next one already started.',
    charge: 0.6, stages: 2, damage: 0, radius: 1.6, reach: 1.5,
  },
  {
    id: 'barbs', name: 'Barbs', kind: 'buff', effect: 'guard', amount: 0.45, dur: 8, style: 'nova', hex: '#4F7A3A',
    text: 'Every answer costs the one who asks.',
    charge: 0.6, stages: 2, damage: 0, radius: 1.6, reach: 1.5,
  },
  {
    id: 'lastword', name: 'Last Word', kind: 'buff', effect: 'power', amount: 0.6, dur: 6, style: 'nova', hex: '#B3132E',
    text: 'Said once, at the end, and it is enough.',
    charge: 0.6, stages: 2, damage: 0, radius: 1.6, reach: 1.5,
  },
  {
    id: 'parry', name: 'Parry', kind: 'buff', effect: 'focus', amount: 0.45, dur: 6, style: 'nova', hex: '#C0C8FF',
    text: 'Take it on the guard, then put it back.',
    charge: 0.6, stages: 2, damage: 0, radius: 1.6, reach: 1.5,
  },
];

export const DEFAULT_SPECIALS = [...BLASTS, ...BOONS];

// The kit status a boon leaves on the body, for its look (game/vfx.js status). A heal has no status of its own,
// so it plays the kit's regen.
export const BOON_STATUS = { heal: 'regen', armor: 'guard', power: 'power', haste: 'haste', guard: 'guard', focus: 'focus', regen: 'regen', evade: 'haste' };

// A stat or effect card's own `active.status` → the boon it carries, when it has no entry in CARD_SPECIAL.
const STATUS_BOON = { power: 'surge', guard: 'aegis', haste: 'quicken', regen: 'mend', focus: 'focus' };

// Every stat and effect card fires a boon of its own (cards/starter.js `special`): this is which one. Twelve
// cards, twelve names, so the hand never shows the same special twice and a pin means something.
export const CARD_SPECIAL = {
  heavyedge: 'edge',
  quickhand: 'flow',
  ironhide: 'aegis',
  vigor: 'mend',
  fleetfoot: 'ward',
  keeneye: 'focus',
  glassblade: 'surge',
  momentum: 'sidestep',
  secondwind: 'bloom',
  thorns: 'barbs',
  laststand: 'lastword',
  riposte: 'parry',
};

// Nothing is equipped unless a card says so: F has no move of its own. A body with nothing pinned fires nothing
// (room.js says as much on the press), because the moves are the cards — pin one and F is that card's special.
export const NO_SPECIAL = null;

/** The floor area a special covers at the stage a hold reached: the card's own `radius` on a tap, and `step` more
 *  for each level after that (CFG.ult.levelRadius, 0.35 → 1x, 1.35x, 1.7x). The release's floor circle is drawn at
 *  this same number (room.js ultRelease → vfx/effects/ult.js), so the circle on the ground is the area that is
 *  hit, not a ring around it. */
/** The shapes that come down somewhere rather than going out from the body: held, they aim at the cursor (inside
 *  the card's reach) and land there. The rest (a wave, a wall of fire, a tear, a dash) start at the feet. */
export const PLACED_STYLES = new Set(['storm', 'tidal', 'tornado', 'collapse', 'singularity', 'meteor', 'gale', 'bloom', 'volley']);

export function specialRadius(S, stage = 1, step = 0.35) {
  const base = Number(S?.radius ?? 2.2);
  const level = Math.max(1, Math.min(3, Math.round(Number(stage)) || 1));
  const grow = Math.max(0, Number(step) || 0);
  return base * (1 + grow * (level - 1));
}

/** The blast an element card carries: its own element's shape (`ult`), in its own colour and numbers. */
function blastOfCard(card) {
  const a = card.active ?? {};
  return {
    id: card.id,
    name: card.name,
    kind: 'blast',
    hex: card.hex,
    text: card.text ?? '',
    style: card.ult ?? 'auto',
    charge: Number(a.charge ?? 1.0),
    stages: Math.max(1, Math.floor(Number(a.stages ?? 3))),
    damage: Number(a.damage ?? 26),
    radius: Number(a.radius ?? 2.2),
    reach: Number(a.reach ?? 5),
    source: card.id,
  };
}

/** The boon a stat or effect card carries, in its own colour and under its own name. */
function boonOfCard(card, id) {
  const boon = BOONS.find((b) => b.id === id) ?? BOONS[0];
  return { ...boon, source: card.id, hex: card.hex ?? boon.hex, name: card.name ?? boon.name, text: card.text ?? boon.text };
}

/**
 * Any card → the special it fires. An element card brings its element's blast; a stat or effect card brings a
 * boon (its own `active.status` says which); a card that states a `special` outright brings that. Every card has
 * one, so a pinned card always gives F something to fire.
 *
 * A card may state its special three ways, and a settings file is written by hand, so all three are read: an
 * inline object (the shape of the library entries), a half-written object that names one by `id`, and the id on its
 * own as a string. Whatever the card says wins, field by field, over the library entry of that id — a file that only
 * names its buff still gets the effect, the amount and the duration the look and the numbers need (room.js
 * boonRelease, game/vfx.js boon), instead of falling back to a heal it never asked for.
 */
export function specialFor(card) {
  if (!card) return null;
  const own = card.special;
  const said = own && typeof own === 'object' && !Array.isArray(own) ? own : null;
  const key = typeof own === 'string' ? own : said?.id;
  const named = typeof key === 'string' ? (specialOf(key) ?? specialOf(key, DEFAULT_SPECIALS)) : null;
  // the library entry under that id, when the card is that kind of thing or says nothing about its kind: what the
  // card wrote wins field by field, and what it left out (a buff's effect, its duration) is the library's
  const base = named && (!said?.kind || said.kind === named.kind) ? named : null;
  const made = base ? { ...base, ...(said ?? {}) } : said;
  if (made) {
    return { ...made, id: made.id ?? card.id, name: made.name ?? card.name, hex: made.hex ?? card.hex, source: card.id };
  }
  if (named) return { ...named, id: named.id ?? card.id, name: named.name ?? card.name, hex: named.hex ?? card.hex, source: card.id };
  if (card.kind === 'element') return blastOfCard(card);
  return boonOfCard(card, CARD_SPECIAL[card.id] ?? STATUS_BOON[card.active?.status] ?? 'surge');
}

/** The library entry by id, or null. */
export function specialOf(id, list = DEFAULT_SPECIALS) {
  return (list ?? DEFAULT_SPECIALS).find((card) => card.id === id) ?? null;
}

/** Is this special one that lands on the body that fired it? */
export function isBoon(s) {
  return s?.kind === 'buff';
}

/**
 * The boon a card carries, or null: the cards whose key press lands on the BODY and never on the blade (room.js
 * fireActive). A buff has nothing to swing — its own `dur` is how long it is worn — so the card that brings one shows
 * as an outline and a word round the hero (game/vfx.js boon), while every other card lights the blade.
 */
export function boonFor(card) {
  const s = specialFor(card);
  return isBoon(s) ? s : null;
}

/**
 * What F fires (room.js). The pinned card is the body's signature move: a card in the pool brings its own special
 * (specialFor), and an id that is only in the library is that entry. With nothing pinned, only an equipped card in
 * the settings answers (cards.special) — and with neither, F has nothing and room.js says so. That is on purpose:
 * the moves are the cards, so a body that has pinned nothing has no special to fall back on.
 */
export function resolveSpecial({ pinned = null, special = null, pool = [], specials = null } = {}) {
  const list = Array.isArray(specials) && specials.length ? specials : DEFAULT_SPECIALS;
  if (pinned) {
    const card = (pool ?? []).find((c) => c.id === pinned) ?? specialOf(pinned, list) ?? specialOf(pinned, DEFAULT_SPECIALS);
    const made = card ? specialFor(card) : null;
    if (made) return made;
  }
  return specialOf(special, list) ?? specialOf(special, DEFAULT_SPECIALS);
}
