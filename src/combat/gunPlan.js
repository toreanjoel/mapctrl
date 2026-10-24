// The gun's trigger, without three.js: how many pulses a frame fires and how long the wait is between
// them. There is no magazine and no reload — the interval is the only thing that gates a shot, so the
// trigger can be held for as long as the player likes. combat/gun.js flies the rounds; this is the part
// .nullrouter/tools/gun-check.mjs steps.

import { CFG } from '../config.js';

// A frame long enough to owe more than this (a stall, a backgrounded tab) is paid as this many at most,
// so one hitch cannot spend the whole pool. The rest of the wait carries into the next frame.
export const MAX_PER_FRAME = 8;

export function gunNumbers(cfg = CFG.gun) {
  // The interval is the unit a shot is tuned in, in seconds between pulses; `rate` is only the reciprocal
  // and is read back for anything that wants shots a second.
  const interval = Math.max(0.01, Number(cfg.interval) || 1 / 11);
  return { interval, rate: 1 / interval };
}

export function createTrigger(cfg = CFG.gun) {
  const trigger = {
    // Seconds until the next pulse may leave; 0 means a press fires at once.
    wait: 0,

    // One frame: `held` the trigger. Returns how many pulses leave this frame — more than one when a frame
    // is longer than the interval between them, so the rate holds at any frame rate.
    step(dt, { held = false } = {}) {
      const n = gunNumbers(cfg);
      if (!held) {
        // Let go: the wait is dropped, so the next press fires on its own frame instead of finishing the
        // last burst's rhythm.
        trigger.wait = 0;
        return 0;
      }
      let shots = 0;
      trigger.wait -= dt;
      while (trigger.wait <= 0 && shots < MAX_PER_FRAME) {
        shots += 1;
        trigger.wait += n.interval;
      }
      // Still in debt past the cap: start the next wait from now rather than firing a burst to catch up.
      if (trigger.wait < 0) trigger.wait = 0;
      return shots;
    },
  };
  return trigger;
}
