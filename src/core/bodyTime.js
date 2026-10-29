// One body's own clock: the hitstop that freezes it and the scale its time runs at. Every character's
// mixer, move and timers run on `take(dt)`, so a hit can freeze the attacker and the target for a few ticks
// while the rest of the world keeps going. Hitstop is counted in 60 Hz ticks and runs down one per tick
// (main.js calls tick() at the top of every simulation tick), whatever the body's scale.
//
// `hold(n)` during tick T skips the body's next n updates, T+1 to T+n, whether its own update in T came
// before the hit (the attacker) or comes after it (the target, which also holds still on T itself).

export function createBodyTime() {
  const clock = {
    // Ticks of hitstop left, counting the one running now; the body does not run while it is above 0.
    freeze: 0,
    // How many ticks the current freeze was, and how far through it the body is, for the target's shake.
    freezeTotal: 0,
    scale: 1,
    hold(ticks) {
      const t = Math.max(0, Math.round(Number(ticks) || 0));
      if (t <= 0 || t + 1 <= clock.freeze) return;
      clock.freeze = t + 1;
      clock.freezeTotal = t;
    },
    // Called once at the start of every world tick.
    tick() {
      if (clock.freeze > 0) clock.freeze -= 1;
    },
    // The body's delta for this tick: 0 while frozen.
    take(dt) {
      return clock.freeze > 0 ? 0 : dt * clock.scale;
    },
    // 0 at the hit, 1 on the last frozen tick.
    get through() {
      return clock.freezeTotal > 0 ? 1 - (clock.freeze - 1) / clock.freezeTotal : 1;
    },
    get frozen() {
      return clock.freeze > 0;
    },
  };
  return clock;
}
