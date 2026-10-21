// Rolling frame rate, measured from real timestamps rather than the slowed clock: the HUD prints it
// and render/post.js spends it on the shaft march's step budget.

export function createFpsMeter({ period = 0.25 } = {}) {
  let last = performance.now();
  let frames = 0;
  let elapsed = 0;
  let value = 60;

  function sample() {
    const now = performance.now();
    elapsed += now - last;
    last = now;
    frames += 1;
    if (elapsed >= period * 1000) {
      value = (frames * 1000) / elapsed;
      frames = 0;
      elapsed = 0;
    }
    return value;
  }

  return {
    sample,
    get value() {
      return value;
    },
  };
}
