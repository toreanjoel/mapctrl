// Turning toward the aim for one body: the feet are not on the cursor, so the facing lags it. The aim has
// to hold outside a deadzone for a delay before the body starts to turn, the turn eases up to its rate and
// eases into the goal, and a body standing still only turns inside a cone around the way it is planted —
// past that it has to move its feet. Everything is in `aim.turn` (config.js) and in the lab's Feel ·
// turning group; a rate of 0 snaps, which is the old behaviour.
//
// The body's dt is 0 while it is in hitstop, so a freeze never spends the delay or the turn.

import { angleDelta } from './math.js';

const TURN_DEG = Math.PI / 180;

function clamp(value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value;
}

export function createTurn() {
  const turn = {
    // Seconds the aim has held outside the deadzone; the delay runs down from it.
    hold: 0,
    // Degrees a second the body is turning at now, eased toward the rate.
    speed: 0,
    // The aim is past the deadzone but the delay has not run out yet.
    waiting: false,
    // A turn is under way: it finishes the last degrees through the deadzone.
    turning: false,
    // Standing still, and the aim is past the free cone: the feet have to move first.
    held: false,
    // The facing the body is planted on, for the still cone. Null until the body first asks.
    planted: null,
    // The angle the body is turning toward this tick, after the cone. Null when nothing asks for it.
    goal: null,

    forget() {
      turn.hold = 0;
      turn.speed = 0;
      turn.waiting = false;
      turn.turning = false;
      turn.held = false;
      turn.goal = null;
    },

    // The new facing: `from` turned toward `goal` by this tick's allowance.
    // `moving` means the feet are carrying the body (a wish input), which lets it turn all the way round.
    toward(from, goal, dt, cfg = {}, moving = false) {
      const rate = Number(cfg.rate ?? 0) * TURN_DEG;
      const deadzone = Math.max(0, Number(cfg.deadzone ?? 0)) * TURN_DEG;
      const delay = Math.max(0, Number(cfg.delay ?? 0));
      const accel = Math.max(0, Number(cfg.accel ?? 0));
      const free = Math.max(0, Number(cfg.freeAngle ?? 180)) * TURN_DEG;

      if (turn.planted === null) turn.planted = from;
      // A moving body plants as it goes, so the cone follows the feet; a stopped one keeps where it stood.
      if (moving) turn.planted = from;

      // A rate of 0 is the old snap: no deadzone, no delay, no cone.
      if (rate <= 0) {
        turn.hold = 0;
        turn.speed = 0;
        turn.waiting = false;
        turn.held = false;
        turn.goal = goal;
        return goal;
      }

      // The still cone: a planted body will not swing further than `free` round from where it stands.
      let aim = goal;
      turn.held = false;
      if (!moving && free < Math.PI) {
        const off = angleDelta(turn.planted, goal);
        if (Math.abs(off) > free) {
          aim = turn.planted + Math.sign(off) * free;
          turn.held = true;
        }
      }
      turn.goal = aim;

      const delta = angleDelta(from, aim);
      const off = Math.abs(delta);

      // Inside the deadzone the hands rest: no turn, and the speed runs back to nothing so the next turn
      // starts from a standstill instead of straight back at the rate. The deadzone only starts a turn: one
      // already under way finishes the last few degrees instead of leaving the body parked inside it.
      if (off <= (turn.turning ? 0.35 * TURN_DEG : deadzone)) {
        turn.hold = 0;
        turn.turning = false;
        turn.waiting = false;
        turn.speed = Math.max(0, turn.speed - (rate * dt) / Math.max(accel, 1e-3));
        return from;
      }

      turn.hold += dt;
      if (turn.hold < delay) {
        turn.waiting = true;
        turn.speed = 0;
        return from;
      }
      turn.waiting = false;
      turn.turning = true;

      // Up to the rate over `accel` seconds, and back down over the last of the turn: the body leans into it
      // and settles into the aim rather than hitting it at speed.
      const top = rate;
      turn.speed = accel > 0 ? Math.min(top, turn.speed + (top * dt) / accel) : top;
      const soft = turn.speed * accel;
      const settle = accel > 0 && soft > 1e-4 ? clamp(off / soft, 0.12, 1) : 1;
      const step = Math.min(off, turn.speed * settle * dt);
      return from + Math.sign(delta) * step;
    },
  };
  return turn;
}
