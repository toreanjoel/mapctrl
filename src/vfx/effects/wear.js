// What an element leaves on a blade that is wearing it: a few small particles peeling off the steel, one shape
// per element, so a lit card is read at a glance and not only by its colour.
//
// This is the small half of an imbue, on purpose. The sheath (sheath.js) is the sheet of light that sits along the
// blade; the wear is the handful of motes, sparks, drops and shards that tell fire from ice from poison from sand
// without any of them billowing. Every spec here is a trickle: a few particles a second, a couple of centimetres
// across, half a second old by the time they let go.

import { fade } from './common.js';

// layer, particles a second, size range (m), life (s), rise (m/s up), drag, gravity, and how much the particle
// stretches along its own motion. Nothing here is bigger than 5 cm: a blade is a metre long.
const WEAR = {
  energy: { layer: 'mote', rate: 3.5, size: [0.012, 0.026], life: [0.25, 0.45], rise: [0.1, 0.35], drag: 2.4, gravity: 0 },
  fire: { layer: 'ember', rate: 6.5, size: [0.012, 0.026], life: [0.22, 0.45], rise: [0.4, 0.9], drag: 1.6, gravity: 0.4 },
  ice: { layer: 'shard', rate: 4, size: [0.012, 0.03], life: [0.3, 0.6], rise: [0.05, 0.3], drag: 3, gravity: -0.6, stretch: 0.5 },
  lightning: { layer: 'zap', rate: 5, size: [0.02, 0.05], life: [0.08, 0.16], rise: [0.1, 0.4], drag: 6, gravity: 0, stretch: 1.2 },
  water: { layer: 'drop', rate: 4.5, size: [0.012, 0.026], life: [0.3, 0.55], rise: [0.1, 0.35], drag: 1.2, gravity: -1.6, stretch: 1.6 },
  wind: { layer: 'streak', rate: 5, size: [0.01, 0.022], life: [0.2, 0.4], rise: [0.2, 0.6], drag: 1.4, gravity: 0, stretch: 2.4 },
  poison: { layer: 'drop', rate: 3.5, size: [0.014, 0.03], life: [0.35, 0.7], rise: [0.02, 0.2], drag: 2, gravity: -1.1, stretch: 1.2 },
  dark: { layer: 'wisp', rate: 4, size: [0.016, 0.035], life: [0.35, 0.7], rise: [0.15, 0.45], drag: 2.6, gravity: 0 },
  light: { layer: 'star', rate: 3, size: [0.014, 0.03], life: [0.2, 0.4], rise: [0.15, 0.5], drag: 3, gravity: 0 },
  sand: { layer: 'mote', rate: 6, size: [0.01, 0.022], life: [0.3, 0.6], rise: [-0.2, 0.15], drag: 2.8, gravity: -0.8 },
};

/**
 * The wear of one element on one blade.
 *   const w = bladeWear(vfx, pal, 'fire', { tip: tipObj, base: baseObj });
 *   w.e.rate = w.rate * strength;   // 0 while the blade is bare
 *   w.stop();
 * The particles start anywhere along the steel (tip to base, in the blade's own frame), so they peel off the
 * whole length of it and not from a point hanging beside the hand.
 */
export function bladeWear(vfx, pal, element, { tip = null, base = null, from = 0.04, span = 0.92 } = {}) {
  const s = WEAR[element] ?? WEAR.energy;
  const shape = base ? { type: 'line', to: base, from, span, radius: 0.03 } : { type: 'point' };
  const e = vfx.emit({
    layer: s.layer,
    follow: tip,
    rate: 0,
    duration: Infinity,
    shape,
    inherit: 0.12,
    velocity: { mode: 'radial', speed: [0.05, 0.28], up: s.rise },
    particle: {
      life: s.life,
      size: s.size,
      // they are born at their size and give out, never swell: a blade does not bloom
      sizeCurve: [[0, 0.7], [0.25, 1], [1, 0.35]],
      color: [[0, pal.core], [0.3, pal.main], [1, pal.deep]],
      drag: s.drag ?? 2,
      gravity: s.gravity ?? 0,
      turbulence: 0.25,
      stretch: s.stretch ?? 0,
      alpha: fade,
    },
  });
  return { e, rate: s.rate, element, spec: s, stop: () => e.stop() };
}
