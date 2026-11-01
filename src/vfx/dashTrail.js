// Roll smoke: the ground smoke the room already lies under, shoved out of the way of a body going through it.
//
// A roll used to draw two things of its own — a flat bright disc and an additive streak — and a streak laid on the
// floor in a pale colour reads as a lamp turned on, not as smoke. There is already a smoke system in the room
// (render/smokeStir.js, drawn by the atmosphere pass): this file hands the roll to it. It stamps the same field a
// footstep does, harder and in a ring, so the smoke leaves the spot the body rolled from and closes in behind it,
// and it leaves nothing of its own on screen. `stirImpact` is the radial push the fight already uses on a cut.
//
// The only thing still drawn here is a few slow, dull puffs off the existing dust sprites, tinted most of the way to
// the smoke's own grey so they read as the same smoke rather than as the build's light.

import { CFG } from '../config.js';
import { mixColour } from '../cards/colour.js';
import { stirImpact } from '../render/smokeStir.js';

// The smoke's own grey. A tint pulled most of the way to it keeps a fire body's smoke warm without turning the
// roll into a flare.
const SMOKE_GREY = '#9a978f';

export function createDashTrail(dust, { look = null, smoke = null } = {}) {
  let dashing = false;
  let timer = 0;
  let last = { x: 0, y: 0, z: 0 };

  const core = () => look?.core ?? null;
  // Desaturated towards the smoke's grey: the colour of the build, as smoke, not as light.
  const tint = () => (core() ? mixColour(core(), SMOKE_GREY, 0.62) : null);

  function emit(x, y, z, dirX, dirZ, size) {
    dust.puff({ x, y, z, dirX, dirZ, size, color: tint() });
  }

  // What the roll does to the smoke lying on the floor: a ring pushed out from the feet, at `stir.roll` times the
  // strength of a footstep.
  function shove(x, z, strength) {
    const scale = Math.max(0, Number(CFG.smoke?.stir?.roll ?? 2.2));
    if (scale <= 0 || !smoke) return;
    const field = typeof smoke === 'function' ? smoke() : smoke;
    if (!field) return;
    stirImpact(field, {
      x,
      z,
      radius: Number(CFG.vfx.dust?.rollRadius ?? 1.3),
      strength: strength * Number(CFG.vfx.dust?.size ?? 0.26),
      scale,
    });
  }

  return {
    update(dt, state) {
      const cfg = CFG.vfx.dust;
      const active = cfg.enabled && state.move === 'roll';
      const dirX = Math.sin(state.facing);
      const dirZ = Math.cos(state.facing);

      if (active && !dashing) {
        for (let i = 0; i < cfg.startBurst; i++) {
          emit(
            last.x + Math.random() * 0.2,
            last.y ?? 0,
            last.z + Math.random() * 0.2,
            dirX,
            dirZ,
            cfg.size * cfg.startSize * (0.7 + Math.random() * 0.5),
          );
        }
        // The feet leave the smoke behind in one shove at the start, then the motion itself keeps it parting
        // (main.js stirs the field from where the body went, so a roll parts it harder than a walk).
        shove(last.x, last.z, Number(cfg.smokeShove ?? 3));
        timer = 0;
      }
      dashing = active;
      if (!active) {
        last.x = state.position.x;
        last.y = state.position.y;
        last.z = state.position.z;
        return;
      }

      timer -= dt;
      if (timer > 0) return;
      timer = cfg.every;
      emit(
        state.position.x - dirX * 0.3,
        state.position.y,
        state.position.z - dirZ * 0.3,
        dirX,
        dirZ,
        cfg.size * (0.8 + Math.random() * 0.4),
      );
    },
  };
}
