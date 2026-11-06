// GRANDEUR: what a special does to the room on top of what it draws.
//
// A special is the big move, so a release is never one shape: whatever the style, the ground under it answers too —
// waves of lit smoke rolling out over the floor, one per level, the floor's light breathing under it, smoke lifting
// off the area after, and a bending wave at the full hold. Smoke and light only: no chunks, stars, rings or columns
// (those have edges, and a column of light buried the singularity's black hole). Every count, size and time
// here is scaled by `lv` (the charge level the hold reached, 1..3), which is the point: the longer the charge, the
// madder the room. Level 1 is a heavy hit; level 3 is a set piece.
//
// Everything lives inside the release's disc (`c.at` clamps to it, room.js draws it on the floor), so the extra
// weight never hits or looks anywhere the area does not: this is the show, and `c.hit` is the damage.

import { groundLight } from '../ground.js';
import { smokeP } from './elements.js';
import { dust } from './common.js';

const lightRGB = (c) => { const m = Math.max(...c) || 1; return c.map((v) => v / m); };
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const mul = (c, k) => c.map((v) => v * k);

/** One release's worth of room: smoke and light rolling out over the floor, in waves, slower the longer the hold. */
export function grandeur(c) {
  const { vfx, pal, lv } = c;
  const R = Number(c.area) > 0 ? Number(c.area) : 3;
  const flat = (c.centre ?? c.at(0.5)).clone().setY(0);
  // A dark style (a black hole, a collapse) keeps its middle dark: its own orb is the centre of the frame, so the
  // room answers with smoke only and no light standing in the middle of it.
  const dark = !!c.dark;
  const tone = dark ? mix([0.05, 0.05, 0.06], pal.deep, 0.45) : mix(dust(), pal.deep, 0.35);
  const glow = dark ? mul(pal.main, 0.35) : mul(pal.main, 0.65);

  // 1. The floor breathes light under the whole area, for as long as the hold was long. Never for a dark style.
  if (!dark) groundLight(vfx, pal.main, flat.clone(), { radius: R * 1.15, intensity: 0.35 + 0.1 * lv, dur: 1.0 + 0.45 * lv, flicker: 0.35 });

  // 2. Waves of smoke rolling out along the floor: one per level, each later, wider and slower than the one before
  //    it. Big see-through puffs lit by the special's colour — smoke and light, nothing with an edge.
  for (let w = 0; w < lv; w += 1) {
    vfx.after(0.05 + w * (0.28 + 0.06 * lv), () => {
      vfx.emit({
        layer: 'puff', follow: flat.clone().setY(0.18), burst: Math.round(10 + 5 * lv - 2 * w),
        shape: { type: 'ring', radius: R * (0.35 + 0.15 * w) },
        velocity: { mode: 'radial', flat: true, speed: [1.6 + 0.4 * lv, 2.8 + 0.6 * lv] },
        particle: { ...smokeP(tone, { emit: glow, size: [0.7, 1.1].map((x) => x * (1 + 0.15 * lv)), life: [1.3 + 0.3 * lv, 1.9 + 0.4 * lv], drag: 1.8, rise: 0.12, flow: 0.35 }), alpha: [[0, 0], [0.18, 0.5], [1, 0]] },
      });
      vfx.distort?.(flat.clone().setY(0.6), { radius: R * (1.1 + 0.25 * w), strength: 0.04, dur: 0.5 + 0.1 * lv });
    });
  }

  // 3. Smoke lifting off the whole area after the waves, slow, so the special lingers in the room.
  vfx.after(0.25 + 0.15 * lv, () => vfx.emit({
    layer: 'puff', follow: flat.clone().setY(0.3), rate: 8 + 4 * lv, duration: 0.6 + 0.4 * lv,
    shape: { type: 'disc', radius: R * 0.9 },
    velocity: { mode: 'none', up: [0.25, 0.6] },
    particle: { ...smokeP(tone, { emit: glow, size: [0.6, 0.95], life: [1.4, 2.0], drag: 1.2, rise: 0.3, flow: 0.4 }), alpha: [[0, 0], [0.25, 0.35], [1, 0]] },
  }));

  // 4. The full hold: one more beat — a soft flash, a heavy shake and a bending wave through the whole area.
  if (lv >= 3) {
    vfx.after(0.45, () => {
      if (!dark) vfx.screenFlash(lightRGB(pal.core), 0.12, 0.08);
      vfx.shake(0.35);
      vfx.distort?.(flat.clone().setY(0.8), { radius: R * 1.6, strength: 0.07, dur: 0.6 });
    });
  }
}

// The module as one object, for anything that reaches effects by name.
export const GRANDEUR = { grandeur };
