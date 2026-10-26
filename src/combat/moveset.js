// The Vagrant's moves as data, rebuilt on every start so lab edits apply immediately.
//
// When the rigged model is in, its clips set the timing: `timing()` returns, per move, the frames the
// clip's own swing takes at its own speed (characters/vagrantModel.js measures them), and those replace the
// panel's frames so the blade lands on the hit frames without the clip being sped up or slowed down. Damage,
// reach, arc, step and the rest stay the panel's. A roll with a clip lasts as long as its clip does.

import { CFG } from '../config.js';

export function createVagrantMoves({ timing = () => null, travel = () => null } = {}) {
  function build(id) {
    const clip = timing()?.[id] ?? null;
    if (id === 'roll') {
      const roll = CFG.vagrant.roll;
      const fps = CFG.combat.fps;
      return {
        id: 'roll',
        frames: { startup: 0, active: (clip ? clip.startup + clip.active + clip.recovery : roll.time * fps), recovery: 0 },
        // With the roll clip, the body travels evenly through the tumble (eased in and out), so it rolls
        // along the ground; without it, it leaves fast and slows as it comes back up onto its feet.
        move: { distance: roll.distance, ease: clip ? 'inOut' : 'out' },
        invuln: [0, roll.invuln * fps],
        cooldown: roll.cooldown,
        hitbox: null,
      };
    }

    const data = CFG.moves.vagrant[id];
    if (!data) return null;
    if (!clip) return { id, ...data };
    // A clip that carries the body forward (the leaping strike) moves it as far, and on the same curve, as
    // the clip's own hips travel: the body lands where the animation does.
    const root = travel()?.[id];
    const move = root ? { ...data.move, distance: root.distance, curve: root.curve, whole: true } : data.move;
    return { id, ...data, move, frames: { ...clip } };
  }

  return { get: build };
}
