// Runs one data-driven move at a time: frames, scripted travel, hit windows and cancels.

import { CFG } from '../config.js';
import { ease } from '../core/math.js';
import { hitsArc } from './hitbox.js';

export function createMoveRunner({ get, hit, activate }) {
  let current = null;
  let owner = null;

  function start(id, who) {
    const def = get(id);
    if (!def) return null;
    const frames = def.frames;
    owner = who;
    current = {
      def,
      frame: 0,
      hits: new Set(),
      activated: false,
      angle: who.facing,
      end: Math.max(frames.startup + frames.active + frames.recovery, 1e-3),
      travelEnd: Math.max(frames.startup + frames.active, 1e-3),
    };
    return def;
  }

  function travel(from, to) {
    const move = current.def.move;
    if (!move?.distance) return;
    // A move can carry its own travel curve (0 to 1 over the move) — the rigged model's clip's own root
    // motion — and spread it over the whole move rather than ending on the active frames.
    const curve = typeof move.curve === 'function' ? move.curve : ease(move.ease);
    const span = move.whole ? current.end : current.travelEnd;
    const a = curve(Math.min(from, span) / span);
    const b = curve(Math.min(to, span) / span);
    const distance = (b - a) * move.distance;
    if (!distance) return;
    owner.push(Math.sin(current.angle) * distance, Math.cos(current.angle) * distance, move.phasing === true);
  }

  function strike() {
    const box = current.def.hitbox;
    if (!box) return;
    for (const target of owner.targets()) {
      if (current.hits.has(target)) continue;
      if (!hitsArc(owner.position, current.angle, box, target)) continue;
      const index = current.hits.size;
      current.hits.add(target);
      hit({ attacker: owner, target, def: current.def, index });
    }
  }

  function update(dt) {
    if (!current) return;
    const previous = current.frame;
    current.frame = Math.min(current.frame + dt * CFG.combat.fps, current.end);
    travel(previous, current.frame);

    const frames = current.def.frames;
    const activeStart = frames.startup;
    const activeEnd = frames.startup + frames.active;
    if (!current.activated && current.frame >= activeStart) {
      current.activated = true;
      activate?.(current.def);
    }
    if (current.frame >= activeStart && previous < activeEnd) strike();

    if (current.frame >= current.end) {
      current = null;
      owner = null;
    }
  }

  function phase() {
    if (!current) return null;
    const frames = current.def.frames;
    if (current.frame < frames.startup) return 'startup';
    if (current.frame < frames.startup + frames.active) return 'active';
    return 'recovery';
  }

  return {
    start,
    update,
    // Any action may start once the active frames are over; that is the combo and dash-cancel window.
    canAct() {
      if (!current) return true;
      return current.frame >= current.def.frames.startup + current.def.frames.active;
    },
    get def() {
      return current?.def ?? null;
    },
    get frame() {
      return current?.frame ?? 0;
    },
    get progress() {
      return current ? Math.min(1, current.frame / current.end) : 0;
    },
    get phase() {
      return phase();
    },
  };
}
