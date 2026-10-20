// Freezes the simulation for a few frames on impact while presentation keeps running.

export function createHitstop() {
  let remaining = 0;

  return {
    trigger(seconds) {
      if (seconds > 0) remaining = Math.max(remaining, seconds);
    },
    advance(dt) {
      remaining = Math.max(0, remaining - dt);
    },
    get active() {
      return remaining > 0;
    },
    get remaining() {
      return remaining;
    },
  };
}
