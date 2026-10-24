// The ground smoke's numbers, without three.js: how dense it reads at a given hour, what a ray
// crossing so many metres of it covers, and the volume it is made of. render/passes/atmosphere.js
// marches the same volume in GLSL, so .nullrouter/tools/smoke-check.mjs can hold it to its rules
// without a GL context.
//
// It is a VOLUME, not a layer of noise: the density is read at (x, y, z), so the smoke is a body
// with billows, holes, overhangs and a ragged lid rather than a flat floor pattern cut off at a
// height. The pass composites it front to back, so a ray sees the insides of that body shaded —
// bright thin edges, dark cores — the way a cloud reads, instead of one flat wash of colour.

import { CFG } from '../config.js';

// Metres of layer crossed, times density, turned into coverage. The pass does this per step in its
// march, so a thin veil in front of a thick bank is composited correctly instead of averaged.
export const SMOKE_SCALE = 2.4;

// The smoke's density as the pass reads it: switched off whole when `on` is false, and thinned by
// daylight when `dayScale` asks for it — one setting can read heavy at midnight and thin at noon.
export function smokeDensity(smoke = CFG.smoke, dayFactor = CFG.daynight?.factor ?? 0) {
  if (!smoke || smoke.on === false) return 0;
  const density = Math.max(0, Number(smoke.density) || 0);
  const day = Math.min(1, Math.max(0, Number(smoke.dayScale) || 0));
  const factor = Math.min(1, Math.max(0, Number(dayFactor) || 0));
  return density * (1 - factor * day);
}

// How far a ray is pulled towards the smoke's colour, given the metres of layer it crossed. The
// pass no longer uses this to composite — it goes step by step — but the check marches rays with
// it, and it is what tells a slider's worth in metres.
export function smokeCoverage(metres, density) {
  const light = Math.max(0, Number(metres) || 0) * Math.max(0, Number(density) || 0) * SMOKE_SCALE;
  return 1 - Math.exp(-light);
}

// The lid: a point's top is `height` × (0.35 + 1.25 × the field there), so the tallest billow
// stands 1.6 of the layer's height and nothing is above that. The pass marches only this slab.
export const SMOKE_TOP = 1.6;

// What the stir grid's blue channel means: the MASS still standing at that spot as a multiple of
// the usual, from 0 (blown clean) up to this. The pass decodes it back.
export const SMOKE_MASS = 2;

// --- the field ---------------------------------------------------------------------------------
// Hoskins' hash, the same arithmetic the shader runs. It is all multiplies and fracts — no sin —
// which is what makes a 3D field cost about what the old 2D one did.
function fract(x) {
  return x - Math.floor(x);
}

function smokeHash3(x, y, z) {
  let px = fract(x * 0.1031);
  let py = fract(y * 0.1031);
  let pz = fract(z * 0.1031);
  const d = px * (py + 33.33) + py * (pz + 33.33) + pz * (px + 33.33);
  px += d;
  py += d;
  pz += d;
  return fract((px + py) * pz);
}

function smokeNoise3(x, y, z) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);
  const h = (dx, dy, dz) => smokeHash3(ix + dx, iy + dy, iz + dz);
  const x00 = h(0, 0, 0) + (h(1, 0, 0) - h(0, 0, 0)) * ux;
  const x10 = h(0, 1, 0) + (h(1, 1, 0) - h(0, 1, 0)) * ux;
  const x01 = h(0, 0, 1) + (h(1, 0, 1) - h(0, 0, 1)) * ux;
  const x11 = h(0, 1, 1) + (h(1, 1, 1) - h(0, 1, 1)) * ux;
  const y0 = x00 + (x10 - x00) * uy;
  const y1 = x01 + (x11 - x01) * uy;
  return y0 + (y1 - y0) * uz;
}

// Three octaves, each offset so they do not line up on the same lattice. The weights sum to 1, so
// the sum stays in 0..1 with its mean near a half.
export function smokeFbm(x, y, z) {
  let n = smokeNoise3(x, y, z) * 0.5334;
  n += smokeNoise3(x * 2.02 + 5.2, y * 2.02 + 1.3, z * 2.02 + 9.7) * 0.2667;
  n += smokeNoise3(x * 4.03 + 11.5, y * 4.03 + 7.7, z * 4.03 + 3.1) * 0.2;
  return n;
}

export function smokeErode(smoke = CFG.smoke) {
  const value = Number(smoke?.erode);
  return Number.isFinite(value) ? Math.min(0.75, Math.max(0, value)) : 0.42;
}

// The volume's density at a world point. `stir` is the grid's answer there (render/smokeStir.js):
// where the fluid has carried the smoke from, and how much mass is still standing — so the smoke
// is read from back there and the billows visibly slide, thinned to whatever flowed in.
export function smokeField(world, smoke = CFG.smoke, time = 0, stir = null) {
  const height = Math.max(0.001, Number(smoke.height) || 1);
  const y = Math.max(0, world.y);
  if (y > height * SMOKE_TOP) return 0;
  const scale = Number(smoke.scale) || 0;
  const drift = Number(smoke.drift) || 0;
  // How much finer the field is vertically than horizontally: 1 is cubes, above that the rolls are
  // wider than they are tall, which is what makes them lie over a floor as billows.
  const vertical = Math.max(0.05, Number(smoke.vertical) || 1);
  const px = (world.x - (stir?.x ?? 0)) * scale + time * drift;
  const pz = (world.z - (stir?.z ?? 0)) * scale + time * drift * 0.6;
  const py = y * scale * vertical;
  const n = smokeFbm(px, py, pz);
  // Cut the low end away instead of masking it: what is left is billows with gaps between them,
  // overhangs and thin edges — which is what a volume has and a height mask does not.
  const shaped = n - smokeErode(smoke);
  if (shaped <= 0) return 0;
  // The lid rolls with the same field, so the top of the bank is a moving surface, not a plane.
  const top = height * (0.35 + 1.25 * n);
  const t = Math.min(1, Math.max(0, (y - top * 0.55) / Math.max(top * 0.45, 1e-4)));
  const lid = 1 - t * t * (3 - 2 * t);
  const mass = stir ? Math.max(0, stir.dens ?? 1) : 1;
  return shaped * 1.7 * lid * mass;
}
