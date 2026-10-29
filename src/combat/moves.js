// Runs one data-driven move at a time: frames, scripted travel, hit events and cancel windows.
//
// Everything is counted in 60 Hz ticks of the body's own time (core/fixedStep.js, core/bodyTime.js): a
// body in hitstop is not updated at all, so its move does not advance either. A move is
//
//   frames   startup, active and recovery ticks; `follow` is the tail of the recovery that movement input
//            breaks out of (the follow-through)
//   hits     hit events, each opening at `at` ticks into the active frames and staying open until the next
//            event or the end of the active frames; a target is struck at most once per event, on the very
//            tick the arc first touches it, and the event's feedback rides along to the resolver
//   cancel   the tick from the move's start each kind of action may cut in: `combo` (the chain's next cut,
//            on a whiff), `roll` and `attack` (any other attack). A cut that connected opens the combo
//            cancel on the first tick after its hitstop instead.
//   release  an impact `after` ticks past the active frames: every body any hit event struck is struck
//            again, at once, with the release's own event (the string's end)
//   move     the scripted step; `during: 'active'` puts all of it inside the active frames (the string's skip)

import { CFG } from '../config.js';
import { ease } from '../core/math.js';
import { hitsBox } from './hitbox.js';

const RUNNER_EPS = 1e-6;

export function createMoveRunner({ get, hit, activate }) {
  let current = null;
  let owner = null;

  // `opts.angle` aims the move (an attack snaps to its target on tick 0), `opts.distance` replaces the
  // scripted step (the magnetised lunge).
  function start(id, who, opts = {}) {
    const def = get(id);
    if (!def) return null;
    const frames = def.frames;
    owner = who;
    // `opts.lead` ticks ahead of the startup (a cut flowing out of the last one): the frame counts up from
    // -lead, so the active frames land when they would have, and the pose holds the wind-up's start.
    const lead = Math.max(0, Number(opts.lead ?? 0));
    current = {
      def,
      frame: -lead,
      lead,
      // One set of struck targets per hit event.
      struck: (def.hits ?? [{ at: 0 }]).map(() => new Set()),
      activated: false,
      released: false,
      connected: false,
      hitFrame: null,
      angle: opts.angle ?? who.facing,
      distance: opts.distance ?? def.move?.distance ?? 0,
      end: Math.max(frames.startup + frames.active + frames.recovery, RUNNER_EPS),
      travelEnd: Math.max(frames.startup + frames.active, RUNNER_EPS),
    };
    return def;
  }

  // The move's travel curve, 0 to 1, at frame `t`. A move can carry its own (0 to 1 over the move) — the
  // rigged model's clip's own root motion — and spread it over the whole move rather than ending on the
  // active frames.
  function travelShare(t) {
    const move = current.def.move;
    const curve = typeof move?.curve === 'function' ? move.curve : ease(move?.ease);
    const span = move?.whole ? current.end : current.travelEnd;
    const begin = move?.during === 'active' ? current.def.frames.startup : 0;
    return curve(Math.max(0, Math.min(t, span) - begin) / Math.max(span - begin, RUNNER_EPS));
  }

  // Metres the move still has to carry the body, along its angle (what the world answers lands there).
  function remaining() {
    if (!current?.distance) return 0;
    return (1 - travelShare(current.frame)) * current.distance;
  }

  function travel(from, to) {
    const move = current.def.move;
    if (!current.distance) return;
    const a = travelShare(from);
    const b = travelShare(to);
    const distance = (b - a) * current.distance;
    if (!distance) return;
    owner.push(Math.sin(current.angle) * distance, Math.cos(current.angle) * distance, move?.phasing ?? false);
  }

  // The hit event open at active tick `t`, by index; -1 before the first.
  function eventAt(t) {
    const hits = current.def.hits ?? [{ at: 0 }];
    let index = -1;
    for (let i = 0; i < hits.length; i += 1) if (t >= Number(hits[i].at ?? 0) - RUNNER_EPS) index = i;
    return index;
  }

  function strike(activeTick) {
    const box = current.def.hitbox;
    if (!box) return;
    const index = eventAt(activeTick);
    if (index < 0) return;
    const event = (current.def.hits ?? [{ at: 0 }])[index];
    const struck = current.struck[index];
    // A `single` box lands on one body only, the nearest in it (the kick's one foot).
    if (box.single && struck.size > 0) return;
    let inside = owner.targets().filter((target) => !struck.has(target) && hitsBox(owner.position, current.angle, box, target));
    if (box.single && inside.length > 1) {
      const far = (t) => Math.hypot(t.position.x - owner.position.x, t.position.z - owner.position.z);
      inside = [inside.reduce((a, b) => (far(b) < far(a) ? b : a))];
    }
    for (const target of inside) {
      const order = struck.size;
      struck.add(target);
      current.connected = true;
      current.hitFrame = current.frame;
      hit({ attacker: owner, target, def: current.def, event, eventIndex: index, index: order, angle: current.angle });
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
      activate?.(current.def, { angle: current.angle, remaining: remaining() });
    }
    // Every tick that reaches the active frames tests the arc, with the event open on that tick.
    if (current.frame >= activeStart && previous < activeEnd) {
      strike(Math.max(0, Math.min(current.frame, activeEnd) - activeStart - RUNNER_EPS));
    }

    const release = current.def.release;
    if (release && !current.released && current.frame >= activeEnd + Number(release.after ?? 0) - RUNNER_EPS) {
      current.released = true;
      const marked = new Set(current.struck.flatMap((set) => [...set]));
      const live = new Set(owner.targets());
      let order = 0;
      for (const target of marked) {
        if (!live.has(target)) continue;
        hit({ attacker: owner, target, def: current.def, event: release, eventIndex: current.struck.length, index: order, release: true });
        order += 1;
      }
    }

    if (current && current.frame >= current.end - RUNNER_EPS) {
      current = null;
      owner = null;
    }
  }

  // Whether an action of `kind` ('combo', 'roll', 'attack', 'move') may cut the move short now.
  function canCancel(kind) {
    if (!current) return true;
    const { def, frame } = current;
    const f = def.frames;
    const activeEnd = f.startup + f.active;
    const cancel = def.cancel ?? {};
    if (kind === 'move') return frame >= activeEnd && frame >= current.end - Number(f.follow ?? 0) - RUNNER_EPS;
    if (kind === 'combo' && current.connected && cancel.onHit !== false) {
      // The body was frozen through the hitstop, so its first tick running again is past the contact frame.
      return frame > current.hitFrame + Number(cancel.afterHit ?? 0) - RUNNER_EPS;
    }
    const at = cancel[kind];
    const tick = typeof at === 'number' ? at : kind === 'roll' ? activeEnd : current.end;
    return frame >= tick - RUNNER_EPS;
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
    canCancel,
    stop() {
      current = null;
      owner = null;
    },
    get angle() {
      return current?.angle ?? 0;
    },
    get connected() {
      return current?.connected ?? false;
    },
    get def() {
      return current?.def ?? null;
    },
    get frame() {
      return Math.max(0, current?.frame ?? 0);
    },
    // The frame below 0 through a lead, the lead the move started with, and the ticks it has left to play.
    get rawFrame() {
      return current?.frame ?? 0;
    },
    get lead() {
      return current?.lead ?? 0;
    },
    get left() {
      return current ? current.end - current.frame : 0;
    },
    get progress() {
      return current ? Math.max(0, Math.min(1, current.frame / current.end)) : 0;
    },
    get phase() {
      return phase();
    },
  };
}
