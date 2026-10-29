// The world's time on impact. Hitstop itself is per body now (core/bodyTime.js); what is left here is the
// global slow-down a finisher asks for — the world running at `scale` for a few ticks — and the old
// whole-world freeze, which only the kill still uses.

export function createHitstop() {
  let remaining = 0;
  let slowTicks = 0;
  let slowScale = 1;

  return {
    trigger(seconds) {
      if (seconds > 0) remaining = Math.max(remaining, seconds);
    },
    // The world at `scale` for the next `ticks` ticks.
    slow(scale, ticks) {
      slowScale = Math.min(slowTicks > 0 ? slowScale : 1, Math.max(0.05, scale));
      slowTicks = Math.max(slowTicks, ticks);
    },
    // One tick: returns the share of a tick the world runs this tick.
    advance(dt) {
      remaining = Math.max(0, remaining - dt);
      if (slowTicks <= 0) return 1;
      slowTicks -= 1;
      return slowScale;
    },
    get active() {
      return remaining > 0;
    },
    get slowed() {
      return slowTicks > 0;
    },
    get remaining() {
      return remaining;
    },
  };
}
