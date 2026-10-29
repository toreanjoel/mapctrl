// The fixed 60 Hz simulation tick. The frame's delta goes into an accumulator and comes out as whole ticks,
// so a move's frame data means the same thing on a 60, 120 or 144 Hz screen; what is left over is `alpha`,
// how far the drawn frame sits between the last tick and the next, for interpolating the bodies.

export const SIM_HZ = 60;
export const SIM_DT = 1 / SIM_HZ;

export function createFixedStep({ hz = SIM_HZ, maxSteps = 6 } = {}) {
  const step = 1 / hz;
  let carry = 0;
  return {
    // How many ticks this frame runs. A long hitch is capped rather than run as a burst of catch-up ticks.
    advance(dt) {
      carry += Math.max(0, dt);
      let count = Math.floor(carry / step + 1e-9);
      if (count > maxSteps) {
        count = maxSteps;
        carry = 0;
      } else {
        carry -= count * step;
      }
      return count;
    },
    reset() {
      carry = 0;
    },
    get alpha() {
      return Math.min(1, Math.max(0, carry / step));
    },
    step,
  };
}
