// The Vagrant's moves as data, rebuilt on every start so lab edits apply immediately.

import { CFG } from '../config.js';

export function createVagrantMoves() {
  function build(id) {
    if (id === 'roll') {
      const roll = CFG.vagrant.roll;
      const fps = CFG.combat.fps;
      return {
        id: 'roll',
        frames: { startup: 0, active: roll.time * fps, recovery: 0 },
        // Eased out: the body leaves fast and slows as it comes back up onto its feet.
        move: { distance: roll.distance, ease: 'out' },
        invuln: [0, roll.invuln * fps],
        cooldown: roll.cooldown,
        hitbox: null,
      };
    }

    const data = CFG.moves.vagrant[id];
    if (!data) return null;
    return { id, ...data };
  }

  return { get: build };
}
