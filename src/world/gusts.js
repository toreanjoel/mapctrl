// Gusts: the blasts of wind a body makes, and what bends the blades around it.
//
// The wind in the blade layer is a field — a slow sway and a gust that runs across the whole apron. This
// is the other half: something happens HERE, and the grass right there leans away from it. A slash, a
// dash, a heavy landing all push one in; each is a WEDGE with a strength that fades over its life.
//
// A wedge, not a circle: a cut is aimed, so the gust carries the way the body was facing and how wide the
// move swept. A blade outside that arc is not touched at all, which is what keeps a slash from stirring
// the grass behind the character's heels. An arc of 360 has no front — a spin pushes every blade straight
// out from the body instead.
//
// Plain numbers, no three.js: `pack()` writes the eight values a blade needs per gust — where it is, how
// wide it reaches, how hard it is pushing right now, which way it is aimed, how wide its wedge is, and how
// soft that wedge's edge is — into one flat array that grass.js copies straight into shader uniforms. So
// the whole thing can be stepped from node, which is what .nullrouter/tools/world-check.mjs does.

import { CFG } from '../config.js';

// Floats per gust in the packed array: x, z, reach, push, dirX, dirZ, cos(half arc), edge softness.
export const GUST_STRIDE = 8;
// Half a degree in radians: the wedge's cosine is taken at half its arc, so this is the multiplier.
const HALF_DEGREE = Math.PI / 360;

export function createGusts(max = CFG.gust.max, heldCount = CFG.gust.held ?? 2) {
  // One slot per gust, reused in a ring: a full combo overwrites the oldest rather than growing a list.
  // The last `heldCount` slots are kept out of the ring: they belong to held winds (a charge), which a
  // burst of shots must never overwrite.
  const field = new Float32Array(max * GUST_STRIDE);
  const live = Array.from({ length: max }, () => ({
    x: 0, z: 0, radius: 0, strength: 0, age: 0, life: 0, dir: 0, arc: 90, swirl: 0, inward: false, held: null,
  }));
  const ring = Math.max(1, max - Math.max(0, heldCount));
  const heldSlots = new Map();
  let next = 0;

  // `dir` is the body's facing in radians, the same angle hitbox.js measures a hit against: the direction
  // it points is (sin, cos). `arc` is the width of the wedge in degrees — a move's hitbox.arc.
  function push({
    x = 0,
    z = 0,
    radius = CFG.gust.reach,
    strength = 1,
    life = CFG.gust.life,
    dir = 0,
    arc = 90,
  } = {}) {
    const slot = live[next];
    slot.x = x;
    slot.z = z;
    slot.radius = Math.max(0.2, radius);
    slot.strength = Math.max(0, strength) * CFG.gust.scale;
    slot.age = 0;
    slot.life = Math.max(0.05, life || CFG.gust.life);
    slot.dir = dir;
    slot.arc = Math.min(360, Math.max(1, arc));
    slot.swirl = 0;
    slot.inward = false;
    next = (next + 1) % ring;
    return slot;
  }

  // A held wind: one slot per `key`, steered every frame rather than fired once. Its push eases toward
  // `strength` instead of jumping — a charge builds the wind and a release lets it go over `CFG.gust.ease`
  // seconds — so the blades lean and stay leaning instead of flicking on each pulse. `swirl` turns the
  // push round the body: 0 is straight out, 1 is a quarter turn, the sign is the direction. `inward` turns the
  // push round: a black hole's well draws the blades and the boughs toward its middle instead of away.
  function hold(key, { x = 0, z = 0, radius = CFG.gust.reach, strength = 0, swirl = 0, inward = false } = {}) {
    let slot = heldSlots.get(key);
    if (!slot) {
      if (heldSlots.size >= live.length - ring) return null;
      slot = live[ring + heldSlots.size];
      slot.held = { target: 0, value: 0 };
      heldSlots.set(key, slot);
    }
    slot.x = x;
    slot.z = z;
    slot.radius = Math.max(0.2, radius);
    slot.arc = 360;
    slot.swirl = swirl;
    slot.inward = Boolean(inward);
    slot.held.target = Math.max(0, strength) * CFG.gust.scale;
    return slot;
  }

  // A gust does not fade evenly: it hits at full strength and lets go, so the pulse is (1 - t)² — most of
  // the movement is in the first third of its life, which is what a cut through grass looks like.
  function pulse(slot) {
    if (slot.held) return slot.held.value;
    if (slot.strength <= 0) return 0;
    const t = Math.min(1, slot.age / slot.life);
    return slot.strength * (1 - t) * (1 - t);
  }

  return {
    max: live.length,
    push,
    hold,
    update(dt) {
      const ease = 1 - Math.exp(-dt / Math.max(0.01, Number(CFG.gust.ease) || 0.18));
      for (const slot of live) {
        if (slot.held) {
          slot.held.value += (slot.held.target - slot.held.value) * ease;
          if (slot.held.value < 0.002 && slot.held.target === 0) slot.held.value = 0;
          continue;
        }
        if (slot.strength <= 0) continue;
        slot.age += dt;
        if (slot.age >= slot.life) slot.strength = 0;
      }
    },
    // Eight floats per slot, zeroed when the slot is idle so the shader can skip it. The wedge's edge is
    // soft in cosine: 0.15 is a fan of about 17 deg, which keeps a wide sweep from having a cut line
    // through the blades at its rim.
    pack() {
      for (let i = 0; i < live.length; i += 1) {
        const slot = live[i];
        const at = i * GUST_STRIDE;
        field[at] = slot.x;
        field[at + 1] = slot.z;
        field[at + 2] = slot.radius;
        field[at + 3] = pulse(slot);
        // A full circle has no aim, so its two aim floats are free: x = -1 says the push points inward.
        const round = slot.arc >= 360;
        field[at + 4] = round ? (slot.inward ? -1 : 0) : Math.sin(slot.dir);
        field[at + 5] = round ? 0 : Math.cos(slot.dir);
        field[at + 6] = Math.cos(slot.arc * HALF_DEGREE);
        // A full circle has no wedge edge to soften, so that float carries its swirl instead.
        field[at + 7] = slot.arc >= 360 ? slot.swirl : 0.15;
      }
      return field;
    },
    // The hardest any live gust is pushing, and how many are live: for the check tool, and for a console
    // line when a field is being tuned.
    get peak() {
      let peak = 0;
      for (const slot of live) peak = Math.max(peak, pulse(slot));
      return peak;
    },
    get active() {
      return live.filter((slot) => pulse(slot) > 0).length;
    },
  };
}
