// Debug time: hold the simulation still, step it one 60 Hz tick at a time, or let it run. The frame keeps
// drawing while it is held, so the free-fly camera, the panel and the meters still answer. Slow motion is
// the Time group's own speed (CFG.time.scale), which this leaves alone.

export const DEBUG_TICK = 1 / 60;

export function createTimeControl() {
  let paused = false;
  let steps = 0;
  // Held and quiet, the frame is not drawn at all: the harness steps the game itself and a software-GL
  // render between its steps would cost more than the steps.
  let quiet = false;
  const listeners = [];
  const changed = () => {
    for (const listener of listeners) listener(paused);
  };

  return {
    get paused() {
      return paused;
    },
    get quiet() {
      return paused && quiet;
    },
    set quiet(on) {
      quiet = Boolean(on);
    },
    pause(on = true) {
      paused = Boolean(on);
      if (!paused) steps = 0;
      changed();
    },
    toggle() {
      paused = !paused;
      if (!paused) steps = 0;
      changed();
    },
    // Holds the game and queues `count` single ticks; each frame spends one.
    step(count = 1) {
      paused = true;
      steps += Math.max(1, Math.round(count));
      changed();
    },
    // The simulation's delta for this frame: the clock's while running, one tick per queued step while held,
    // and null when held with nothing queued.
    take(dt) {
      if (!paused) return dt;
      if (steps <= 0) return null;
      steps -= 1;
      return DEBUG_TICK;
    },
    onChange(listener) {
      listeners.push(listener);
    },
  };
}
