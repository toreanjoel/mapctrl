// Seeds, noise and small maths for the hub's generators. Everything hangs off one `SEED` object, so nothing
// here can shadow a name another module already declares: the build joins every module into one scope.
//
// Every hub asset is built from a seed, so the same number gives the same summit, the same tree and the
// same wall every load. Nothing here imports three.js: the node checks in .nullrouter/tools read the same
// functions the page does.

export const SEED = {
  // mulberry32: a small seeded generator.
  seeded(seed) {
    let a = (Number(seed) || 0) >>> 0;
    return function next() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },

  clamp(value, min, max) {
    return value < min ? min : value > max ? max : value;
  },

  clamp01(value) {
    return SEED.clamp(value, 0, 1);
  },

  mix(a, b, t) {
    return a + (b - a) * t;
  },

  smoothstep(edge0, edge1, x) {
    if (edge0 === edge1) return x < edge0 ? 0 : 1;
    const t = SEED.clamp01((x - edge0) / (edge1 - edge0));
    return t * t * (3 - 2 * t);
  },

  // A hash of two integers, the lattice for the value noise below.
  hash2(x, y, seed) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  },

  // Value noise in [0, 1], smooth in x and z, seeded so two fields never share a lattice.
  noise2(x, z, seed = 1) {
    const xi = Math.floor(x);
    const zi = Math.floor(z);
    const fx = x - xi;
    const fz = z - zi;
    const ux = fx * fx * (3 - 2 * fx);
    const uz = fz * fz * (3 - 2 * fz);
    const a = SEED.hash2(xi, zi, seed);
    const b = SEED.hash2(xi + 1, zi, seed);
    const c = SEED.hash2(xi, zi + 1, seed);
    const d = SEED.hash2(xi + 1, zi + 1, seed);
    return SEED.mix(SEED.mix(a, b, ux), SEED.mix(c, d, ux), uz);
  },

  // Fractal value noise, still in [0, 1].
  fbm(x, z, seed = 1, octaves = 3, gain = 0.5) {
    let sum = 0;
    let amp = 1;
    let norm = 0;
    let fx = x;
    let fz = z;
    for (let i = 0; i < octaves; i += 1) {
      sum += SEED.noise2(fx, fz, seed + i * 131) * amp;
      norm += amp;
      amp *= gain;
      fx *= 2.02;
      fz *= 2.02;
    }
    return norm > 0 ? sum / norm : 0;
  },

  // Signed noise in [-1, 1], for the shapes that want a push either way.
  signedNoise2(x, z, seed = 1) {
    return SEED.fbm(x, z, seed, 3) * 2 - 1;
  },

  // A generator with the helpers a generator wants: between, pick, signed and chance.
  random(seed) {
    const next = SEED.seeded(seed);
    return {
      next,
      between: (min, max) => min + (max - min) * next(),
      signed: (amount = 1) => (next() * 2 - 1) * amount,
      pick: (list) => list[Math.floor(next() * list.length) % list.length],
      chance: (p) => next() < p,
    };
  },
};
