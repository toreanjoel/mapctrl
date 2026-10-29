// A character's moves as data, rebuilt on every start so lab edits apply on the next swing.
//
// The frames are the config's, always: the rigged model retimes its clips onto them (vagrantModel.js reads
// each move's `anim`), so the panel's numbers are what plays. The global snappiness divides every startup
// and recovery (never the active frames, so reach and hits stay as tuned). The roll is built from the
// character's own roll block.

import { CFG } from '../config.js';

export function createMoveset(character = 'vagrant') {
  function build(id) {
    const snap = Math.max(0.25, Number(CFG.feel?.snappiness ?? 1));
    const stats = CFG[character] ?? {};
    if (id === 'roll') {
      const roll = stats.roll ?? {};
      const ticks = Math.max(4, Number(roll.ticks ?? 22));
      const invuln = Array.isArray(roll.invuln) ? roll.invuln : [1, 12];
      return {
        id: 'roll',
        frames: { startup: 0, active: ticks, recovery: 0, follow: 0 },
        // `through` (default on) rolls through enemies; walls and props still stop it.
        move: { distance: Number(roll.distance ?? 3.8), ease: 'inOut', phasing: roll.through === false ? false : 'enemies' },
        steer: [0, 0, 0],
        invuln: [Number(invuln[0]), Number(invuln[1])],
        cancel: { attack: Number(roll.attackFrom ?? ticks), combo: Number(roll.attackFrom ?? ticks), roll: ticks },
        cooldown: Number(roll.cooldown ?? 0.4),
        anim: { range: [0, 1], marks: [0, 1], blendIn: 1, blendOut: 4 },
        hitbox: null,
      };
    }

    const data = CFG.moves[character]?.[id];
    if (!data) return null;
    const f = data.frames;
    const frames = {
      startup: Math.max(0, f.startup / snap),
      active: Math.max(1, f.active),
      recovery: Math.max(0, f.recovery / snap),
      follow: Math.max(0, Number(f.follow ?? 0) / snap),
    };
    // The cancels move with the phases they sit in.
    const shift = (tick) => {
      if (typeof tick !== 'number') return tick;
      if (tick <= f.startup) return tick / snap;
      if (tick <= f.startup + f.active) return frames.startup + (tick - f.startup);
      return frames.startup + frames.active + (tick - f.startup - f.active) / snap;
    };
    const cancel = Object.fromEntries(Object.entries(data.cancel ?? {}).map(([k, v]) => [k, shift(v)]));
    return { id, ...data, frames, cancel };
  }

  return { get: build };
}

// The Vagrant's, under the name the first pass gave it.
export const createVagrantMoves = () => createMoveset('vagrant');
