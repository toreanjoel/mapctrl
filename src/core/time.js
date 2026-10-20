// Frame clock with the Time group's slow-motion multiplier applied to delta time.

import { CFG } from '../config.js';

export function createClock() {
  let last = performance.now();

  function tick(now) {
    const real = Math.min((now - last) / 1000, 1 / 20);
    last = now;
    return real * CFG.time.scale;
  }

  return { tick };
}
