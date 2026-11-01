// Roll dust: a burst behind the hero as the roll starts, then puffs and streaks along the path. The smoke and the
// streak take the body's own colour (`look`, vfx/look.js) so a roll reads as part of the build: ember smoke for
// a fire body, cold mist for an ice one.

import { CFG } from '../config.js';

export function createDashTrail(dust, { look = null } = {}) {
  let dashing = false;
  let timer = 0;
  let last = { x: 0, y: 0, z: 0 };

  const core = () => look?.core ?? null;
  const glow = () => look?.glow ?? core();

  function emit(x, y, z, dirX, dirZ, size) {
    dust.puff({ x, y, z, dirX, dirZ, size, color: core() });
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
      dust.streak({ x: state.position.x, y: state.position.y, z: state.position.z, dirX, dirZ, color: glow() });
    },
  };
}
