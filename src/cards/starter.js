// The code's own card shelf as data: the one body every run starts as, the twenty cards of the starter pool,
// the element effects and named passives their VFX and combat sides read, and the deck a run begins on.
//
// What actually plays is what cards/shelf.js reads out of the run's settings (CFG.cards), which is this same data
// until a file says otherwise — so this file is the fallback and the seed for an export, never the thing the
// fight reads. Nothing here runs a game: cards/deck.js shuffles and attaches, cards/stats.js adds a body up,
// cards/colour.js blends the cards' colours, game/battle.js decides when a card comes out.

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
    text: 'One long step, and everything behind it.',
    mods: { atk: 50, as: -20 },
    aura: 'dust-ring',
  },
  {
    id: 'quickhand', name: 'Quickhand', kind: 'stat', hex: '#F2E6A0',
    text: 'There is no weight in the way, so there is no weight behind it.',
    mods: { as: 50, atk: -20 },
    aura: 'arm-trail',
  },
  {
    id: 'ironhide', name: 'Iron Hide', kind: 'stat', hex: '#7D8590',
    text: 'Plated over everything soft. It does not hurry.',
    mods: { dr: 15, hp: 20, spd: -20 },
    aura: 'plate-hex',
  },
  {
    id: 'vigor', name: 'Vigor', kind: 'stat', hex: '#6C9A6A',
    text: 'More of you to spend. Less of it to swing.',
    mods: { hp: 50, atk: -10, spd: -10 },
    aura: 'heart-pulse',
  },
  {
    id: 'fleetfoot', name: 'Fleetfoot', kind: 'stat', hex: '#B9A7E0',
    text: 'Off the mark before the ground knows you were on it.',
    mods: { spd: 20, dodge: -30, atk: -20 },
    aura: 'ankle-wisp',
  },
  {
    id: 'keeneye', name: 'Keen Eye', kind: 'stat', hex: '#E8C35A',
    text: 'Every seam, every gap, all at once.',
    mods: { crit: 15, critDmg: 50, dr: -10 },
    aura: 'eye-glint',
  },
  {
    id: 'glassblade', name: 'Glass Blade', kind: 'stat', hex: '#E8F4F8',
    text: 'It is the best edge you will ever hold. Hold it briefly.',
    mods: { atk: 60, crit: 5, hp: -40 },
    aura: 'shard-orbit',
  },

  // ---- effect cards (5) ---------------------------------------------------------------------------
  {
    id: 'momentum', name: 'Momentum', kind: 'effect', hex: '#FF9E40',
    text: 'Keep swinging and it keeps adding up, until something lands on you.',
    mods: { spd: 10, dr: -10 },
    passives: ['momentum'],
    aura: 'chevron-rings',
  },
  {
    id: 'secondwind', name: 'Second Wind', kind: 'effect', hex: '#E0457B',
    text: 'One room, one refusal.',
    mods: { hp: -20 },
    passives: ['secondwind'],
    aura: 'shatter-ring',
  },
  {
    id: 'thorns', name: 'Thorns', kind: 'effect', hex: '#4F7A3A',
    text: 'Hit it and it hits back, in the same place.',
    mods: { as: -20 },
    passives: ['thorns'],
    aura: 'bramble',
  },
  {
    id: 'laststand', name: 'Last Stand', kind: 'effect', hex: '#B3132E',
    text: 'The last of you is the worst of you.',
    mods: { hp: -20 },
    passives: ['laststand'],
    aura: 'cracked-outline',
  },
  {
    id: 'riposte', name: 'Riposte', kind: 'effect', hex: '#C0C8FF',
    text: 'Go through it, then answer.',
    mods: { dodge: 20 },
    passives: ['riposte'],
    aura: 'ghost-shape',
  },

  // ---- element cards (8) --------------------------------------------------------------------------
  {
    id: 'ember', name: 'Ember', kind: 'element', hex: '#FF4A1C',
    text: 'Fire. It keeps burning after the blade is out.',
    mods: { dr: -10 },
    status: 'burn',
    aura: 'rising-embers',
  },
  {
    id: 'frost', name: 'Frost', kind: 'element', hex: '#9BE7FF',
    text: 'Ice. Slower and slower, then still, then it breaks.',
    mods: { spd: -10, as: -10 },
    status: 'chill',
    aura: 'cold-mist',
  },
  {
    id: 'storm', name: 'Storm', kind: 'element', hex: '#4D7CFF',
    text: 'Lightning. It does not stop at the one you hit.',
    mods: { spd: 20, hp: -20 },
    status: 'shock',
    aura: 'arc-sparks',
  },
  {
    id: 'venom', name: 'Venom', kind: 'element', hex: '#7CFF3A',
    text: 'Toxin. It stacks, and the stack is the weapon.',
    mods: { atk: -10, hp: -10 },
    status: 'toxin',
    aura: 'green-vapour',
  },
  {
    id: 'umbra', name: 'Umbra', kind: 'element', hex: '#7A2BE2',
    text: 'Dark. What you take, you keep a little of.',
    mods: { hp: -20 },
    status: 'corrupt',
    aura: 'life-motes',
  },
  {
    id: 'radiance', name: 'Radiance', kind: 'element', hex: '#FFE38A',
    text: 'Light. Every third cut, the sky answers.',
    mods: { as: -20 },
    status: 'radiant',
    aura: 'halo-sigils',
  },
  {
    id: 'dune', name: 'Dune', kind: 'element', hex: '#D9A55B',
    text: 'Sand. It strips what was holding them together.',
    mods: { spd: -20 },
    status: 'sunder',
    aura: 'sand-swirl',
  },
  {
    id: 'gale', name: 'Gale', kind: 'element', hex: '#5EF2C0',
    text: 'Wind. Nothing lands where it was aimed.',
    mods: { spd: 10, atk: -20 },
    status: 'gust',
    aura: 'wind-ribbons',
  },
// The card's family is its suit as well as its kind: one name for what it is, so the shrine's groups, the
// family's colour and the blend's weight all read from the same field.
].map((card) => ({ ...card, suit: card.kind }));

// The element effects, as data. Nothing here plays them yet: the VFX and particle systems read this table for
// what an effect does, how big it is and how long it lasts, and the combat side reads it when statuses land.
export const DEFAULT_STATUSES = {
  burn: { name: 'Burn', kind: 'damage-over-time', seconds: 3, share: 30, text: 'hits deal 30% extra damage over 3 s' },
  chill: { name: 'Chill', kind: 'slow', perStack: 5, stacks: 4, freezeSeconds: 1.5, shatterShare: 100, text: 'each hit slows 5%; 4 stacks freeze for 1.5 s, and the next hit shatters for +100%' },
  shock: { name: 'Shock', kind: 'chain', stacks: 3, targets: 2, share: 50, text: '3 stacks discharge, chaining 50% attack to 2 nearby enemies' },
  toxin: { name: 'Toxin', kind: 'damage-over-time', stacks: 5, sharePerSecond: 4, amplify: 15, text: 'stacks to 5, each dealing 4% attack per second; at 5 the target takes +15%' },
  corrupt: { name: 'Corrupt', kind: 'leech', healShare: 8, text: 'heals for 8% of damage dealt' },
  radiant: { name: 'Radiant', kind: 'burst', every: 3, share: 150, text: 'every 3rd hit on the same target calls a pillar for 150% attack' },
  sunder: { name: 'Sunder', kind: 'strip', perHit: 5, stacks: 3, knockback: 1.4, text: "hits strip 5% of the target's DR, 3 stacks; knock back harder" },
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

// The deck a run starts with, if the settings file names none: every card in the pool, in shelf order. The
// shrine screen opens on it, so a first visit is not an empty screen, and `?config=` can replace it.
export const DEFAULT_START = {
  cards: DEFAULT_POOL.map((card) => card.id),
};
