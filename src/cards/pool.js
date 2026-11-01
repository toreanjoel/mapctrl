// The code's own card shelf: the four base cards a body can be built on, the thirty basic cards a deck is
// drawn from, and the deck a run starts with, all as plain data. What actually plays is the shelf cards/shelf.js
// reads out of the run's settings (CFG.cards), which is this same data until a file says otherwise — so this
// file is the fallback and the seed for an export, never the thing the fight reads. Nothing here runs a game — cards/deck.js shuffles and draws the pile, cards/stats.js adds a hand up,
// game/battle.js decides when a card comes out. This file is data, so the pool can be edited (or replaced by
// one loaded from a file) without touching anything that plays.
//
// A card's `mods` are added to the base card's line, so every card carries at least one minus: the deck is a
// shape you choose, not a ladder you climb. `spd` is in percent points (5 is five per cent faster over the
// ground); `hp`, `atk`, `def` and `armor` are in the units of the base's own line, where `atk` 10 is the
// damage the moves were authored at and `def` is taken off every blow that lands.
//
// `suit` is the card's colour and its family on the shrine screen. `text` is what the player reads.
// The VFX hooks (`onDraw`, `onTick`, `onDiscard`, `vfx`) are named and left empty on purpose: active cards
// are meant to do things to the body, and that is where they will say what.

export const CARD_ATK_UNITS = 10;

export const DEFAULT_SUITS = {
  blade: { name: 'Blade', colour: '#c25a48' },
  ward: { name: 'Ward', colour: '#4f7fa8' },
  step: { name: 'Step', colour: '#7fa05a' },
  ash: { name: 'Ash', colour: '#8a6fa8' },
};

// What a body is before any card is played. `speed` is a multiplier on the vagrant's own paces, so 1 is the
// pace the moves and the model were made at.
export const DEFAULT_BASES = [
  {
    id: 'vagrant',
    name: 'The Vagrant',
    suit: 'blade',
    text: 'Even in all four. Nothing to lean on, nothing to lose.',
    stats: { hp: 80, atk: 10, speed: 1, def: 0, armor: 0, stam: 100 },
  },
  {
    id: 'warden',
    name: 'The Warden',
    suit: 'ward',
    text: 'Holds the door. Slow off the mark, hard to put down.',
    stats: { hp: 108, atk: 8, speed: 0.92, def: 2, armor: 18, stam: 130 },
  },
  {
    id: 'binder',
    name: 'The Binder',
    suit: 'ash',
    text: 'Bleeds for reach. Every cut of theirs is a little further in.',
    stats: { hp: 68, atk: 14, speed: 1.02, def: 0, armor: 4, stam: 88 },
  },
  {
    id: 'reaver',
    name: 'The Reaver',
    suit: 'step',
    text: 'First there, first to swing. Nothing spare anywhere else.',
    stats: { hp: 74, atk: 11, speed: 1.12, def: 0, armor: 0, stam: 110 },
  },
];

// Thirty, and no two alike. Kept in one block so the shape of the pool is readable at a glance: a couple of
// plain-plus cards to anchor it, then the trades — plate for pace, edge for blood, speed for armour.
export const DEFAULT_POOL = [
  { id: 'ironbark', name: 'Ironbark Plate', suit: 'ward', text: 'Bark boiled hard and strapped on.', mods: { hp: 14, spd: -3 } },
  { id: 'giledge', name: 'Gilded Edge', suit: 'blade', text: 'A blade that costs more than the hand.', mods: { atk: 3, hp: -6 } },
  { id: 'swiftboots', name: 'Swift Boots', suit: 'step', text: 'Light, and thin as paper.', mods: { spd: 8, def: -1 } },
  { id: 'graveward', name: 'Grave Ward', suit: 'ash', text: 'A name cut in the plate of it.', mods: { armor: 10, atk: -2 } },
  { id: 'longsinew', name: 'Long Sinew', suit: 'step', text: 'Stretched for the reach, and paid for.', mods: { atk: 2, spd: 3, hp: -8 } },
  { id: 'ashbulwark', name: 'Ash Bulwark', suit: 'ward', text: 'Slab of the old wall, still smoking.', mods: { armor: 16, spd: -5 } },
  { id: 'bleedingcut', name: 'Bleeding Cut', suit: 'blade', text: 'You open yourself to open them.', mods: { atk: 4, hp: -10 } },
  { id: 'pilgrims', name: "Pilgrim's Rest", suit: 'ward', text: 'Sit, eat, and go on slower than you came.', mods: { hp: 12, armor: 6, atk: -3 } },
  { id: 'hollowbones', name: 'Hollow Bones', suit: 'step', text: 'Almost nothing carrying itself.', mods: { spd: 10, hp: -12, stam: -20 } },
  { id: 'thickskin', name: 'Thick Skin', suit: 'ward', text: 'Hide cured over a fire, and it weighs what hide weighs.', mods: { def: 2, hp: 8, spd: -3 } },
  { id: 'whetstone', name: 'Whetstone', suit: 'blade', text: 'Sit still a while and put an edge on it. It is worth the sitting.', mods: { atk: 2, spd: -2 } },
  { id: 'heavygrip', name: 'Heavy Grip', suit: 'blade', text: 'Both hands on it, then.', mods: { atk: 3, spd: -4 } },
  { id: 'runnersheart', name: "Runner's Heart", suit: 'step', text: 'Beats through the plate it forgot to wear.', mods: { spd: 6, armor: -3 } },
  { id: 'cairnmail', name: 'Cairn Mail', suit: 'ward', text: 'Every stone a name. It is very heavy.', mods: { armor: 18, hp: -10 } },
  { id: 'secondwind', name: 'Second Wind', suit: 'ash', text: 'Breath comes back. The guard does not.', mods: { hp: 20, def: -2, stam: 30 } },
  { id: 'frayedcharm', name: 'Frayed Charm', suit: 'ash', text: 'Something someone tied, once.', mods: { atk: 1, def: 1, spd: -4 } },
  { id: 'rustedspite', name: 'Rusted Spite', suit: 'blade', text: 'It still cuts. It takes some of you.', mods: { atk: 5, hp: -14 } },
  { id: 'bramblecloak', name: 'Bramble Cloak', suit: 'ward', text: 'Thorn over thorn over the arm.', mods: { armor: 12, atk: -4 } },
  { id: 'stonefists', name: 'Stone Fists', suit: 'blade', text: 'Set your feet, and pay for it.', mods: { def: 2, atk: 2, spd: -10, stam: 20 } },
  { id: 'emberstride', name: 'Ember Stride', suit: 'step', text: 'Burns off the harness as you go.', mods: { spd: 7, armor: -6 } },
  { id: 'vowsilence', name: 'Vow of Silence', suit: 'ash', text: 'Nothing to say and nothing to cut.', mods: { def: 3, atk: -2 } },
  { id: 'splitknuckle', name: 'Split Knuckle', suit: 'blade', text: 'Hit them back with it.', mods: { atk: 3, def: -1 } },
  { id: 'lanternward', name: 'Lantern Ward', suit: 'ward', text: 'A light kept for the walking home.', mods: { armor: 9, hp: 4, spd: -2 } },
  { id: 'raggednerve', name: 'Ragged Nerve', suit: 'step', text: 'Twitchy, and no thicker than that.', mods: { spd: 5, hp: -3 } },
  { id: 'ossuary', name: 'Ossuary', suit: 'ward', text: 'You carry what is left of the last one.', mods: { hp: 22, spd: -6 } },
  { id: 'tallowgrip', name: 'Tallow Grip', suit: 'ash', text: 'Wax over the fingers.', mods: { atk: 1, armor: 4, spd: -2 } },
  { id: 'thornbite', name: 'Thornbite', suit: 'blade', text: 'The thorn goes in with it.', mods: { atk: 3, armor: 3, hp: -12 } },
  { id: 'quietstep', name: 'Quiet Step', suit: 'step', text: 'Nothing to hear but the ground.', mods: { spd: 5, def: 1, hp: -8 } },
  { id: 'bulwarkoath', name: 'Bulwark Oath', suit: 'ward', text: 'Sworn over a shield you cannot lift high.', mods: { armor: 8, def: 2, atk: -3 } },
  { id: 'lastrite', name: 'Last Rite', suit: 'ash', text: 'Said over you, not by you.', mods: { hp: 10, atk: 2, armor: -4 } },
];

// The deck a run starts with, if the settings file names none: twenty of the pool, in shelf order, on the
// base card every body was balanced against. The shrine screen opens on it, so a first visit is not an empty
// screen, and `?config=` can replace it with a deck the settings author picked.
export const DEFAULT_START = {
  base: 'vagrant',
  cards: DEFAULT_POOL.slice(0, 20).map((card) => card.id),
};
