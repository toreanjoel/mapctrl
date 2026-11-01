// The aura shapes, as data: each card names one, and the name is what the VFX builds. A shape is geometry only
// — where it sits, how many pieces, how it moves — with no colour anywhere in it. The colour always comes from
// the body wearing it (vfx/look.js), so the same shape reads as fire on one character and ice on another.
//
// One aura per body: the shape of the heaviest card it carries (cards/colour.js heaviestCard). It is a
// silhouette, not a label — a bramble reads at a glance from across the room, and its tint says the rest.
//
//   at      where the whole shape hangs: feet, shin, waist, chest, head, weapon
//   spin    degrees a second the pieces orbit at (0 stands still)
//   pulse   period in seconds and how far it swells (0.3 is a third bigger at the peak)
//   parts   what it is made of; `kind` is one of AURA_KINDS, `role` core (the blend) or edge (the accent)
//   size    roughly metres; radius how far out the pieces sit

export const AURA_AT = { feet: 0.02, shin: 0.3, waist: 0.9, chest: 1.3, head: 1.72, weapon: 1.1 };

export const AURA_KINDS = ['ring', 'disc', 'halo', 'spike', 'chevron', 'mote', 'crystal', 'ribbon', 'pillar', 'shell'];

export const AURA_FALLBACK = 'plain-ring';

const ring = (radius, size, role = 'core', extra = {}) => ({ kind: 'ring', radius, size, role, ...extra });

// The basic indicator, drawn instead of a card's shape while CFG.vfx.aura.shapes is false: one ring on the ground
// under the body, in the build's colour, and nothing worn on the body at all. Every body has it, cards or not —
// an empty build shows it in the pale-steel colour cards/colour.js starts from.
export const RING = {
  at: 'feet',
  pulse: { period: 2.2, amount: 0.05 },
  parts: [
    // A soft pool inside the ring, so the ring sits on light rather than on paint.
    { kind: 'disc', radius: 0.56, role: 'core', opacity: 0.22, height: 0.004 },
    ring(0.58, 0.032, 'edge', { opacity: 0.95, height: 0.014 }),
  ],
};

export const AURAS = {
  // ---- stat cards ------------------------------------------------------------------------------
  // Heavy Edge: a dust ring at the feet that thumps on each swing.
  'dust-ring': {
    at: 'feet',
    pulse: { period: 0.42, amount: 0.28 },
    parts: [ring(0.62, 0.05), { kind: 'mote', count: 6, radius: 0.62, size: 0.035, role: 'edge', rise: 0.25 }],
  },
  // Quickhand: faint afterimages trailing the arms.
  'arm-trail': {
    at: 'waist',
    spin: 40,
    parts: [
      { kind: 'ribbon', count: 3, radius: 0.34, size: 0.05, height: 0.46, role: 'edge', tilt: 0.5 },
      { kind: 'ribbon', count: 3, radius: 0.26, size: 0.04, height: 0.4, role: 'core', tilt: -0.5 },
    ],
  },
  // Iron Hide: hexagon plating that shimmers over the body when hit.
  'plate-hex': {
    at: 'chest',
    spin: 18,
    parts: [{ kind: 'chevron', count: 6, radius: 0.42, size: 0.05, arc: 1.05, role: 'core', tilt: 1.0 }],
  },
  // Vigor: a slow heartbeat pulse of light from the chest.
  'heart-pulse': {
    at: 'chest',
    pulse: { period: 1.15, amount: 0.22 },
    parts: [
      { kind: 'shell', radius: 0.34, size: 0.34, role: 'core' },
      { kind: 'ring', radius: 0.2, size: 0.03, role: 'edge', tilt: 1.57 },
    ],
  },
  // Fleetfoot: wisps trailing from the ankles.
  'ankle-wisp': {
    at: 'shin',
    spin: 60,
    parts: [{ kind: 'mote', count: 5, radius: 0.28, size: 0.04, role: 'edge', rise: 0.35 }],
  },
  // Keen Eye: a glint at the eyes.
  'eye-glint': {
    at: 'head',
    pulse: { period: 0.7, amount: 0.35 },
    parts: [{ kind: 'crystal', count: 2, radius: 0.08, size: 0.035, role: 'edge', tilt: 0.2 }],
  },
  // Glass Blade: small crystal shards orbiting the weapon.
  'shard-orbit': {
    at: 'weapon',
    spin: 95,
    parts: [{ kind: 'crystal', count: 5, radius: 0.3, size: 0.05, role: 'edge', tilt: 0.3 }],
  },

  // ---- effect cards ----------------------------------------------------------------------------
  // Momentum: chevron rings at the feet, one per stack.
  'chevron-rings': {
    at: 'feet',
    pulse: { period: 0.55, amount: 0.2 },
    parts: [{ kind: 'chevron', count: 3, radius: 0.55, size: 0.06, arc: 4.0, role: 'core', spread: 0.09 }],
  },
  // Second Wind: a faint ring round the body that shatters when used.
  'shatter-ring': {
    at: 'waist',
    pulse: { period: 1.6, amount: 0.12 },
    parts: [{ kind: 'ring', radius: 0.52, size: 0.035, role: 'edge', tilt: 1.57 }],
  },
  // Thorns: bramble spikes that bristle outward when hit.
  bramble: {
    at: 'waist',
    pulse: { period: 0.9, amount: 0.18 },
    parts: [{ kind: 'spike', count: 9, radius: 0.46, size: 0.07, height: 0.2, role: 'edge', tilt: 0.15 }],
  },
  // Last Stand: a cracked, flickering outline that flares below 30%.
  'cracked-outline': {
    at: 'chest',
    pulse: { period: 0.26, amount: 0.3 },
    parts: [{ kind: 'shell', radius: 0.46, size: 0.46, role: 'edge' }],
  },
  // Riposte: a ghost silhouette left behind.
  'ghost-shape': {
    at: 'waist',
    parts: [
      { kind: 'shell', radius: 0.4, size: 0.4, role: 'edge', spread: 0.22 },
      { kind: 'ring', radius: 0.34, size: 0.03, role: 'core' },
    ],
  },

  // ---- element cards ---------------------------------------------------------------------------
  // Ember: rising embers, heat shimmer.
  'rising-embers': {
    at: 'feet',
    spin: 24,
    parts: [
      { kind: 'mote', count: 12, radius: 0.5, size: 0.045, role: 'core', rise: 0.85 },
      { kind: 'disc', radius: 0.55, size: 0.55, role: 'edge', tilt: 0 },
    ],
  },
  // Frost: cold mist around the feet.
  'cold-mist': {
    at: 'feet',
    spin: 12,
    parts: [
      { kind: 'disc', count: 3, radius: 0.7, size: 0.7, role: 'core', spread: 0.16 },
      { kind: 'mote', count: 6, radius: 0.45, size: 0.04, role: 'edge', rise: 0.18 },
    ],
  },
  // Storm: arcing sparks, afterimages while moving.
  'arc-sparks': {
    at: 'waist',
    spin: 210,
    parts: [
      { kind: 'crystal', count: 7, radius: 0.55, size: 0.05, role: 'edge', rise: 0.3 },
      { kind: 'ring', radius: 0.4, size: 0.025, role: 'core', tilt: 1.57 },
    ],
  },
  // Venom: drips from the weapon, low green vapour.
  'green-vapour': {
    at: 'waist',
    pulse: { period: 1.35, amount: 0.16 },
    parts: [
      { kind: 'disc', count: 2, radius: 0.5, size: 0.5, role: 'core', spread: 0.2 },
      { kind: 'mote', count: 5, radius: 0.3, size: 0.04, role: 'edge', rise: -0.2 },
    ],
  },
  // Umbra: shadow wisps; life motes drift from targets into the body.
  'life-motes': {
    at: 'chest',
    spin: 45,
    parts: [{ kind: 'mote', count: 8, radius: 0.62, size: 0.035, role: 'edge', rise: 0.3 }],
  },
  // Radiance: a halo ring and faint sigils under the feet.
  'halo-sigils': {
    at: 'head',
    spin: 30,
    pulse: { period: 0.8, amount: 0.2 },
    parts: [
      { kind: 'halo', radius: 0.24, size: 0.02, role: 'core' },
      { kind: 'ring', count: 4, radius: 0.6, size: 0.04, role: 'edge', height: -1.7, arc: 1.1 },
    ],
  },
  // Dune: sand swirling at the feet.
  'sand-swirl': {
    at: 'feet',
    spin: 75,
    parts: [
      { kind: 'mote', count: 10, radius: 0.62, size: 0.04, role: 'core', rise: 0.3 },
      { kind: 'ring', radius: 0.5, size: 0.04, role: 'edge' },
    ],
  },
  // Gale: wind ribbons spiralling round the body.
  'wind-ribbons': {
    at: 'waist',
    spin: 130,
    parts: [
      { kind: 'ribbon', count: 4, radius: 0.4, size: 0.045, height: 0.62, role: 'edge', tilt: 0.9 },
      { kind: 'ribbon', count: 2, radius: 0.3, size: 0.035, height: 0.5, role: 'core', tilt: -0.9 },
    ],
  },

  // A card with a name no shape is built for: a quiet ring, so the colour still shows.
  [AURA_FALLBACK]: {
    at: 'feet',
    pulse: { period: 0.9, amount: 0.14 },
    parts: [ring(0.5, 0.035)],
  },
};

export function auraNames() {
  return Object.keys(AURAS);
}

// The shape a name asks for, or null when nothing should be drawn. `plain-ring` catches any name the VFX has
// not been taught yet, so a new card in the settings still reads as its colour.
export function auraSpec(name) {
  const key = String(name ?? '').trim();
  if (!key) return null;
  return AURAS[key] ?? AURAS[AURA_FALLBACK];
}

export function knowsAura(name) {
  return Object.prototype.hasOwnProperty.call(AURAS, String(name ?? '').trim());
}
