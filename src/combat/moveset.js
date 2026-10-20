// The Vagrant's moves as data, rebuilt on every start so lab edits apply immediately.

import { CFG } from '../config.js';

export function createVagrantMoves() {
  function build(id) {
    if (id === 'dash') {
      const dash = CFG.vagrant.dash;
      const fps = CFG.combat.fps;
      return {
        id: 'dash',
        frames: { startup: 0, active: dash.time * fps, recovery: 0 },
        move: { distance: dash.distance, ease: 'linear' },
        invuln: [0, dash.invuln * fps],
        cooldown: dash.cooldown,
        hitbox: null,
      };
    }

    const data = CFG.moves.vagrant[id];
    if (!data) return null;
    return { id, ...data };
  }

  return { get: build };
}
