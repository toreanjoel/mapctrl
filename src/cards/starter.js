// The code's own card shelf as data: the one body every run starts as, the twenty cards of the starter pool,
// the element effects and named passives their VFX and combat sides read, and the deck a run begins on.
//
// What actually plays is what cards/shelf.js reads out of the run's settings (CFG.cards), which is this same data
// until a file says otherwise — so this file is the fallback and the seed for an export, never the thing the
// fight reads. Nothing here runs a game: cards/deck.js shuffles and attaches, cards/stats.js adds a body up,
// cards/colour.js blends the cards' colours, game/battle.js decides when a card comes out.

import { specialFor } from './specials.js';

// One body, no classes. Everything that makes a run different is the cards it is carrying: they attach
// mid-fight, they are put back when the slots are full, and the body is whatever is attached right now.
//
// Every mod is a percentage of the holder's own line, so one card works the same on the player, a creep and a
// boss: `hp`, `atk`, `as`, `spd` and `dodge` are percent points (50 is fifty per cent), while `dr` (damage
// reduction), `crit` (chance) and `critDmg` are points of their own, since those are already percentages.
// `dodge` is a cooldown, so a plus is a cost and a minus is a gain.
//
// Every card carries a deduct: nothing is a free upgrade, and the pool is a shape you choose, not a ladder you
// climb.

// The points a stat is worth: one point is +10% of max HP, attack, attack speed or move speed, +5% damage
// reduction or crit chance, +25% crit damage, or -10% dodge cooldown. A standard card is about +5 points for -2;
// Glass Blade is the one high-risk card at +7/-4.
export const POINTS = { hp: 10, atk: 10, as: 10, spd: 10, dr: 5, crit: 5, critDmg: 25, dodge: -10 };

// Every run starts as this. `speed` is a multiplier on the paces the moves were authored at (5 m/s on the
// ground), `as` is swings per second at 1, `dodge` is the roll's cooldown in seconds, `stam` the guard's pool.
export const DEFAULT_CHARACTER = {
  id: 'vagrant',
  name: 'The Vagrant',
  text: 'One body, and whatever it picks up.',
  // The one special card this body carries, if any (cards/specials.js): it is never drawn, only equipped. None by
  // default — the moves come off the cards the body pins, and with nothing pinned F has nothing to fire.
  special: null,
  stats: { hp: 100, atk: 10, as: 1, speed: 1, dr: 0, crit: 5, critDmg: 150, dodge: 1, stam: 100, def: 0, armor: 0 },
};

// Kept as a list of one so every reader that asks for "the bases" still has an answer. There is no choice in it:
// a settings file may write its own body stats, but there is only ever one body.
export const DEFAULT_BASES = [
  { ...DEFAULT_CHARACTER, suit: 'stat', stats: { ...DEFAULT_CHARACTER.stats } },
];

// The card families, which are also the pool's three groups: and the weight each carries in the build's colour,
// so one element card beside two stat cards still reads as that element.
export const DEFAULT_SUITS = {
  stat: { name: 'Stat', colour: '#9aa3ad', weight: 1 },
  effect: { name: 'Effect', colour: '#c98d5a', weight: 2 },
  element: { name: 'Element', colour: '#7fa0d8', weight: 3 },
};

// Twenty: seven stat cards, five effect cards and eight element cards. Ten of them are effect-only and carry no
// stat boost at all. `aura` is the shape its aura takes — the shape says which card it is, and the colour always
// comes from the body's blend, never from the card.
export const DEFAULT_POOL = [
  // ---- stat cards (7) -----------------------------------------------------------------------------
  {
    id: 'heavyedge', name: 'Heavy Edge', kind: 'stat', hex: '#8E5B4A',
    vfx: 'energy', onHit: 'vulnerable', dps: 3, imbue: 6,
    active: { kind: 'buff', status: 'power', dur: 7 },
    text: 'One long step, and everything behind it.',
    mods: { atk: 50, as: -20 },
    aura: 'dust-ring',
  },
  {
    id: 'quickhand', name: 'Quickhand', kind: 'stat', hex: '#F2E6A0',
    vfx: 'energy', onHit: 'bleed', dps: 4, imbue: 6,
    active: { kind: 'buff', status: 'haste', dur: 6 },
    text: 'There is no weight in the way, so there is no weight behind it.',
    mods: { as: 50, atk: -20 },
    aura: 'arm-trail',
  },
  {
    id: 'ironhide', name: 'Iron Hide', kind: 'stat', hex: '#7D8590',
    vfx: 'energy', onHit: 'weaken', dps: 1, imbue: 8,
    active: { kind: 'buff', status: 'guard', dur: 8 },
    text: 'Plated over everything soft. It does not hurry.',
    mods: { dr: 15, hp: 20, spd: -20 },
    aura: 'plate-hex',
  },
  {
    id: 'vigor', name: 'Vigor', kind: 'stat', hex: '#6C9A6A',
    vfx: 'energy', onHit: 'bleed', dps: 2, imbue: 8,
    active: { kind: 'buff', status: 'regen', dur: 8 },
    text: 'More of you to spend. Less of it to swing.',
    mods: { hp: 50, atk: -10, spd: -10 },
    aura: 'heart-pulse',
  },
  {
    id: 'fleetfoot', name: 'Fleetfoot', kind: 'stat', hex: '#B9A7E0',
    vfx: 'energy', onHit: 'chill', dps: 2, imbue: 6,
    active: { kind: 'buff', status: 'haste', dur: 5 },
    text: 'Off the mark before the ground knows you were on it.',
    mods: { spd: 20, dodge: -30, atk: -20 },
    aura: 'ankle-wisp',
  },
  {
    id: 'keeneye', name: 'Keen Eye', kind: 'stat', hex: '#E8C35A',
    vfx: 'energy', onHit: 'vulnerable', dps: 2, imbue: 7,
    active: { kind: 'buff', status: 'focus', dur: 6 },
    text: 'Every seam, every gap, all at once.',
    mods: { crit: 15, critDmg: 50, dr: -10 },
    aura: 'eye-glint',
  },
  {
    id: 'glassblade', name: 'Glass Blade', kind: 'stat', hex: '#E8F4F8',
    vfx: 'energy', onHit: 'bleed', dps: 6, imbue: 5,
    active: { kind: 'buff', status: 'power', dur: 5 },
    text: 'It is the best edge you will ever hold. Hold it briefly.',
    mods: { atk: 60, crit: 5, hp: -40 },
    aura: 'shard-orbit',
  },

  // ---- effect cards (5) ---------------------------------------------------------------------------
  // An effect card's `active` is kept for what it was going to do — a buff on the body rather than a cast in front
  // of it, `active.kind` 'buff' and `status` one of the kit's buffs (power, guard, haste, regen, focus). Nothing
  // fires it: a key only lights its card on the blade (room.js fireActive), so `status` and `dur` are data only.
  // `cd` and `imbue` are what the key reads, as on every card with an active.
  {
    id: 'momentum', name: 'Momentum', kind: 'effect', hex: '#FF9E40',
    vfx: 'energy', onHit: 'bleed', dps: 3, imbue: 6,
    active: { kind: 'buff', status: 'haste', dur: 6 },
    text: 'Keep swinging and it keeps adding up, until something lands on you.',
    mods: { spd: 10, dr: -10 },
    passives: ['momentum'],
    aura: 'chevron-rings',
  },
  {
    id: 'secondwind', name: 'Second Wind', kind: 'effect', hex: '#E0457B',
    vfx: 'energy', onHit: 'bleed', dps: 1, imbue: 8,
    active: { kind: 'buff', status: 'regen', dur: 6 },
    text: 'One room, one refusal.',
    mods: { hp: -20 },
    passives: ['secondwind'],
    aura: 'shatter-ring',
  },
  {
    id: 'thorns', name: 'Thorns', kind: 'effect', hex: '#4F7A3A',
    vfx: 'energy', onHit: 'bleed', dps: 2, imbue: 6,
    active: { kind: 'buff', status: 'guard', dur: 6 },
    text: 'Hit it and it hits back, in the same place.',
    mods: { as: -20 },
    passives: ['thorns'],
    aura: 'bramble',
  },
  {
    id: 'laststand', name: 'Last Stand', kind: 'effect', hex: '#B3132E',
    vfx: 'energy', onHit: 'curse', dps: 2, imbue: 8,
    active: { kind: 'buff', status: 'power', dur: 8 },
    text: 'The last of you is the worst of you.',
    mods: { hp: -20 },
    passives: ['laststand'],
    aura: 'cracked-outline',
  },
  {
    id: 'riposte', name: 'Riposte', kind: 'effect', hex: '#C0C8FF',
    vfx: 'energy', onHit: 'weaken', dps: 2, imbue: 6,
    active: { kind: 'buff', status: 'focus', dur: 6 },
    text: 'Go through it, then answer.',
    mods: { dodge: 20 },
    passives: ['riposte'],
    aura: 'ghost-shape',
  },

  // ---- element cards (8) --------------------------------------------------------------------------
  // Element cards are the only ones whose element changes what the blade draws: `active` is what its number key
  // (1, 2, 3 — room.js) lights, `onHit` what its blows leave on the target, and `ult` the shape its element gives a
  // special. `active.imbue` is how many seconds that card then stays lit on the blade (cards/actives.js): pressing
  // the key is what turns it on, and every card that is lit shows its element and colour on the blade at once
  // (game/vfx.js). `damage`, `radius` and `reach` are no longer cast by the key: they are what a pinned card brings
  // to the special (cards/specials.js resolveSpecial).
  {
    id: 'ember', name: 'Ember', kind: 'element', hex: '#FF4A1C',
    vfx: 'fire', onHit: 'burn', dps: 5, imbue: 7,
    ult: 'inferno',
    active: { kind: 'cast', reach: 8.0, radius: 3.0, damage: 20 },
    text: 'Fire. It keeps burning after the blade is out.',
    mods: { dr: -10 },
    status: 'burn',
    aura: 'rising-embers',
  },
  {
    id: 'frost', name: 'Frost', kind: 'element', hex: '#9BE7FF',
    vfx: 'ice', onHit: 'chill', dps: 2, imbue: 6,
    ult: 'glacier',
    active: { kind: 'cast', reach: 8.0, radius: 3.0, damage: 15 },
    text: 'Ice. Slower and slower, then still, then it breaks.',
    mods: { spd: -10, as: -10 },
    status: 'chill',
    aura: 'cold-mist',
  },
  {
    id: 'storm', name: 'Storm', kind: 'element', hex: '#4D7CFF',
    vfx: 'lightning', onHit: 'shock', dps: 4, imbue: 8,
    ult: 'storm',
    active: { kind: 'cast', reach: 7.0, radius: 2.7, damage: 22 },
    text: 'Lightning. It does not stop at the one you hit.',
    mods: { spd: 20, hp: -20 },
    status: 'shock',
    aura: 'arc-sparks',
  },
  {
    id: 'venom', name: 'Venom', kind: 'element', hex: '#7CFF3A',
    vfx: 'poison', onHit: 'poison', dps: 5, imbue: 5,
    ult: 'bloom',
    active: { kind: 'cast', reach: 5.5, radius: 2.6, damage: 10 },
    text: 'Toxin. It stacks, and the stack is the weapon.',
    mods: { atk: -10, hp: -10 },
    status: 'toxin',
    aura: 'green-vapour',
  },
  {
    id: 'umbra', name: 'Umbra', kind: 'element', hex: '#7A2BE2',
    vfx: 'dark', onHit: 'curse', dps: 3, imbue: 7,
    ult: 'singularity',
    active: { kind: 'cast', reach: 6.0, radius: 2.6, damage: 18 },
    text: 'Dark. What you take, you keep a little of.',
    mods: { hp: -20 },
    status: 'corrupt',
    aura: 'life-motes',
  },
  {
    id: 'radiance', name: 'Radiance', kind: 'element', hex: '#FFE38A',
    vfx: 'light', onHit: 'stun', dps: 2, imbue: 9,
    ult: 'nova',
    active: { kind: 'cast', reach: 6.0, radius: 3.0, damage: 20 },
    text: 'Light. Every third cut, the sky answers.',
    mods: { as: -20 },
    status: 'radiant',
    aura: 'halo-sigils',
  },
  {
    id: 'dune', name: 'Dune', kind: 'element', hex: '#D9A55B',
    vfx: 'sand', onHit: 'vulnerable', dps: 2, imbue: 7,
    ult: 'tornado',
    active: { kind: 'cast', reach: 5.5, radius: 3.0, damage: 16 },
    text: 'Sand. It strips what was holding them together.',
    mods: { spd: -20 },
    status: 'sunder',
    aura: 'sand-swirl',
  },
  {
    id: 'gale', name: 'Gale', kind: 'element', hex: '#5EF2C0',
    vfx: 'wind', onHit: 'weaken', dps: 2, imbue: 6,
    ult: 'gale',
    active: { kind: 'cast', reach: 8.0, radius: 2.7, damage: 15 },
    text: 'Wind. Nothing lands where it was aimed.',
    mods: { spd: 10, atk: -20 },
    status: 'gust',
    aura: 'wind-ribbons',
  },

  // ---- the rest of the specials (7) ----------------------------------------------------------------
  // Every blast style the kit has is carried by a card, so nothing in the dev menu is out of reach in play: water
  // brings the whirlpool, and the fire, dark and energy cards below bring the shapes their first card does not.
  {
    id: 'tide', name: 'Whirlpool', kind: 'element', hex: '#3CB8FF',
    vfx: 'water', onHit: 'soak', dps: 2, imbue: 7,
    ult: 'tidal',
    active: { kind: 'cast', reach: 7.0, radius: 3.0, damage: 17 },
    text: 'Water. It turns, it pulls them in, and then it lets go.',
    mods: { spd: -10 },
    status: 'soak',
    aura: 'cold-mist',
  },
  {
    id: 'cinder', name: 'Cinder', kind: 'element', hex: '#FF6A2A',
    vfx: 'fire', onHit: 'burn', dps: 4, imbue: 6,
    ult: 'volley',
    active: { kind: 'cast', reach: 7.0, radius: 2.8, damage: 14 },
    text: 'Fire, thrown. One after another, and the last is the one they remember.',
    mods: { atk: 10, dr: -10 },
    status: 'burn',
    aura: 'rising-embers',
  },
  {
    id: 'starfall', name: 'Falling Star', kind: 'element', hex: '#FF7A3C',
    vfx: 'fire', onHit: 'burn', dps: 6, imbue: 6,
    ult: 'meteor',
    active: { kind: 'cast', reach: 7.0, radius: 2.6, damage: 34 },
    text: 'Fire, from very high up. Once, and enough.',
    mods: { as: -20, atk: 10 },
    status: 'burn',
    aura: 'rising-embers',
  },
  {
    id: 'hollow', name: 'Hollow', kind: 'element', hex: '#8B3BFF',
    vfx: 'dark', onHit: 'curse', dps: 3, imbue: 7,
    ult: 'collapse',
    active: { kind: 'cast', reach: 6.0, radius: 2.8, damage: 18 },
    text: 'Dark. The ground gives way under them, and then it closes.',
    mods: { hp: -10, spd: -10 },
    status: 'corrupt',
    aura: 'life-motes',
  },
  {
    id: 'rift', name: 'Rift', kind: 'element', hex: '#B08CFF',
    vfx: 'energy', onHit: 'vulnerable', dps: 2, imbue: 7,
    ult: 'rift',
    active: { kind: 'cast', reach: 7.0, radius: 2.6, damage: 20 },
    text: 'A tear in the air, and everything in it torn with it.',
    mods: { dr: -10 },
    status: 'sunder',
    aura: 'ghost-shape',
  },
  {
    id: 'myriad', name: 'Thousand Cuts', kind: 'element', hex: '#E8F2FF',
    vfx: 'energy', onHit: 'bleed', dps: 3, imbue: 6,
    ult: 'strikes',
    active: { kind: 'cast', reach: 6.0, radius: 2.6, damage: 12 },
    text: 'You are not fast enough to see it, and neither are they.',
    mods: { as: 15, atk: -10 },
    aura: 'shard-orbit',
  },
  {
    id: 'throughline', name: 'Throughline', kind: 'element', hex: '#C0C8FF',
    vfx: 'energy', onHit: 'weaken', dps: 2, imbue: 6,
    ult: 'dash',
    active: { kind: 'cast', reach: 7.0, radius: 2.0, damage: 20 },
    text: 'You go through them, and then they are cut.',
    mods: { spd: 15, hp: -10 },
    aura: 'chevron-rings',
  },
// The card's family is its suit as well as its kind: one name for what it is, so the shrine's groups, the
// family's colour and the blend's weight all read from the same field.
//
// Every card carries both halves of the key: `imbue` seconds of light (a light card is lit on the blade, its own
// element and colour on it, and its `onHit` left by every blow), and a `special` (cards/specials.js specialFor):
// an element card brings its element's blast, a stat or effect card brings a boon — a heal, armour, or one of the
// kit's buffs. Pinning any card gives F that special; with nothing pinned the body has none of its own.
].map((card) => ({ ...card, suit: card.kind, special: specialFor(card) }));

// The element effects, as data. Nothing here plays them yet: the VFX and particle systems read this table for
// what an effect does, how big it is and how long it lasts, and the combat side reads it when statuses land.
export const DEFAULT_STATUSES = {
  burn: { name: 'Burn', kind: 'damage-over-time', seconds: 3, share: 30, text: 'hits deal 30% extra damage over 3 s' },
  chill: { name: 'Chill', kind: 'slow', perStack: 14, stacks: 4, freezeSeconds: 1.6, shatterShare: 100, text: 'each hit slows 14%; 4 stacks freeze for 1.6 s, and the next hit shatters for double damage' },
  shock: { name: 'Shock', kind: 'chain', stacks: 3, targets: 2, share: 50, text: '3 stacks discharge, chaining 50% attack to 2 nearby enemies' },
  toxin: { name: 'Toxin', kind: 'damage-over-time', stacks: 5, sharePerSecond: 4, amplify: 15, text: 'stacks to 5, each dealing 4% attack per second; at 5 the target takes +15%' },
  corrupt: { name: 'Corrupt', kind: 'leech', healShare: 8, text: 'heals for 8% of damage dealt' },
  radiant: { name: 'Radiant', kind: 'burst', every: 3, share: 150, text: 'every 3rd hit on the same target calls a pillar for 150% attack' },
  sunder: { name: 'Sunder', kind: 'strip', perHit: 5, stacks: 3, knockback: 1.4, text: "hits strip 5% of the target's DR, 3 stacks; knock back harder" },
  soak: { name: 'Soak', kind: 'slow', perStack: 8, stacks: 3, text: 'each hit slows 8%, 3 stacks; a soaked target takes lightning and frost harder' },
  gust: { name: 'Gust', kind: 'push', knockback: 1.6, radius: 3.2, push: 0.8, text: 'harder knockback; a dodge releases a gust that pushes enemies away' },
};

// The named effects an effect card carries, in the same spirit: what it does and how big.
export const DEFAULT_PASSIVES = {
  momentum: { name: 'Momentum', window: 2, perHit: 5, maxStacks: 6, resetsOn: 'hurt', text: 'each hit within 2 s of the last adds +5% attack, up to 6 stacks; all stacks drop when you take damage' },
  secondwind: { name: 'Second Wind', reviveShare: 30, invulnerable: 1, per: 'room', text: 'once per room a lethal hit revives you at 30% health with 1 s of invulnerability' },
  thorns: { name: 'Thorns', reflect: 30, kind: 'melee', text: 'reflects 30% of melee damage taken back to the attacker' },
  laststand: { name: 'Last Stand', below: 30, atk: 40, as: 30, text: 'below 30% health: +40% attack and +30% attack speed' },
  riposte: { name: 'Riposte', crit: 100, share: 50, on: 'dodge', text: 'dodging through an attack makes your next hit a guaranteed crit with +50% damage' },
};

// Which tier of foe may carry which card. Everything not named here works on any tier; these are the ones the
// author's sheet restricts, because on a basic creep they read as unfair.
export const DEFAULT_LIMITS = {
  riposte: ['boss'],
  secondwind: ['elite', 'boss'],
  thorns: ['elite', 'boss'],
  umbra: ['elite', 'boss'],
  laststand: ['boss'],
};

// The deck a run starts with, if the settings file names none: ten of the pool's twenty (cards.deckSize), one of
// each kind so a first hand already shows a stat, a passive and an element. The shrine screen opens on it, so a
// first visit is not an empty screen, and `?config=` can replace it.
export const DEFAULT_START = {
  cards: ['heavyedge', 'ironhide', 'fleetfoot', 'keeneye', 'glassblade', 'momentum', 'secondwind', 'riposte', 'ember', 'frost'],
};
