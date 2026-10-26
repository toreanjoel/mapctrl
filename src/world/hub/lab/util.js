import * as THREE from 'three';

/** Small, fast, seedable RNG. Same seed -> same tree. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** CPU value noise, used for grass clumping and terrain. Returns 0..1. */
export function makeNoise2D(seed = 1) {
  const rnd = mulberry32(seed);
  const perm = new Uint8Array(512);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const vals = Float32Array.from({ length: 256 }, () => rnd());
  const fade = (t) => t * t * (3 - 2 * t);
  const v = (x, y) => vals[perm[(x & 255) + perm[y & 255]]];
  return function (x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = fade(xf), w = fade(yf);
    const a = v(xi, yi), b = v(xi + 1, yi), c = v(xi, yi + 1), d = v(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
  };
}

/**
 * Chain shader patches onto a built-in material.
 * A mod is { key: string, apply(shader, material) }. Mods run in order.
 */
export function extendMaterial(material, ...mods) {
  const list = mods.flat().filter(Boolean);
  material.onBeforeCompile = (shader) => { for (const m of list) m.apply(shader, material); };
  const key = list.map((m) => m.key).join('|');
  material.customProgramCacheKey = () => key;
  material.needsUpdate = true;
  return material;
}

/**
 * Double-sided cards normally flip their normal on the back face. With the soft,
 * "spherical" normals we bake into leaves and grass that flip makes black blotches,
 * so this mod keeps the authored normal on both sides.
 */
export const noFaceFlip = {
  key: 'noFaceFlip',
  apply(shader) {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')
    );
  },
};

/**
 * Keeps alpha-tested cards from thinning out and vanishing in the distance.
 * Scales alpha up as the texture drops to smaller mip levels.
 */
export const alphaMipFix = {
  key: 'alphaMipFix',
  apply(shader) {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <alphatest_fragment>',
      /* glsl */ `
      #ifdef USE_MAP
      {
        vec2 ts = vec2( textureSize( map, 0 ) );
        vec2 dx = dFdx( vMapUv * ts ), dy = dFdy( vMapUv * ts );
        float mip = max( 0.0, 0.5 * log2( max( dot( dx, dx ), dot( dy, dy ) ) ) );
        diffuseColor.a *= 1.0 + mip * 0.28;
      }
      #endif
      #include <alphatest_fragment>`
    );
  },
};

/**
 * Fades leaf cards out as they turn edge-on to the camera, so they never show as
 * thin slivers. Uses the true card plane (from screen derivatives), not the soft
 * shading normal.
 */
export const cardEdgeFade = {
  key: 'cardEdgeFade',
  apply(shader) {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <alphatest_fragment>',
      /* glsl */ `
      {
        vec3 gN = normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) );
        float facing = abs( dot( gN, normalize( vViewPosition ) ) );
        diffuseColor.a *= smoothstep( 0.04, 0.22, facing );
      }
      #include <alphatest_fragment>`
    );
  },
};

/**
 * Tileable value noise on a gx * gy lattice. Returns (u, v) => 0..1 for u, v in [0, 1),
 * wrapping seamlessly at the edges. Used to build textures that repeat without seams.
 */
export function periodicNoise(gx, gy, seed) {
  const r = mulberry32(seed), g = Float32Array.from({ length: gx * gy }, () => r());
  const sm = (t) => t * t * (3 - 2 * t);
  return (u, v) => {
    const x = u * gx, y = v * gy, xi = Math.floor(x), yi = Math.floor(y);
    const fx = sm(x - xi), fy = sm(y - yi);
    const x0 = ((xi % gx) + gx) % gx, y0 = ((yi % gy) + gy) % gy, x1 = (x0 + 1) % gx, y1 = (y0 + 1) % gy;
    const a = g[y0 * gx + x0], b = g[y0 * gx + x1], c = g[y1 * gx + x0], d = g[y1 * gx + x1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

/**
 * Per-vertex convexity for an indexed geometry: > 0 on ridges and edges, < 0 in creases.
 * Normalised to roughly -1..1 by local edge length. Stored as the `curv` attribute and used
 * by the rock shader for edge highlights and cavity darkening.
 */
export function computeConvexity(geometry, strength = 1) {
  const pos = geometry.attributes.position, nor = geometry.attributes.normal, idx = geometry.index.array;
  const n = pos.count;
  const sum = new Float32Array(n * 3), cnt = new Float32Array(n), elen = new Float32Array(n);
  const add = (a, b) => {
    const dx = pos.getX(b) - pos.getX(a), dy = pos.getY(b) - pos.getY(a), dz = pos.getZ(b) - pos.getZ(a);
    sum[a * 3] += dx; sum[a * 3 + 1] += dy; sum[a * 3 + 2] += dz; cnt[a]++;
    elen[a] += Math.hypot(dx, dy, dz);
  };
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];
    add(a, b); add(a, c); add(b, a); add(b, c); add(c, a); add(c, b);
  }
  const out = new Float32Array(n);
  const raw = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (!cnt[i]) continue;
    const mx = sum[i * 3] / cnt[i], my = sum[i * 3 + 1] / cnt[i], mz = sum[i * 3 + 2] / cnt[i];
    const L = elen[i] / cnt[i] || 1;
    // neighbours sit "below" the normal on a convex edge
    raw[i] = -(mx * nor.getX(i) + my * nor.getY(i) + mz * nor.getZ(i)) / L;
  }
  // remove the overall roundness so flat facets read as 0, edges > 0, creases < 0
  const sorted = Float32Array.from(raw).sort();
  const median = sorted[sorted.length >> 1];
  for (let i = 0; i < n; i++) out[i] = Math.max(-1, Math.min(1, (raw[i] - median) * 6 * strength));
  geometry.setAttribute('curv', new THREE.BufferAttribute(out, 1));
  return geometry;
}

// The lab's modules import `smoothstep` from here; in the reference it lived in util.js, and in this project
// the one implementation is core/math.js. Re-exported rather than copied, so there is a single smoothstep.
import { smoothstep } from '../../../core/math.js';
export { smoothstep };
