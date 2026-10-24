// Cel shading: one shared toon ramp for every material in the scene.
//
// The ramp is a single-row texture mapping half-Lambert (0..1) to a shade, and every toon material
// points at the same texture object for its whole life. A band, the count or the softness changing
// rewrites that texture's bytes in place — no material is touched, no shader is recompiled, however
// many meshes are in the room.

import * as THREE from 'three';
import { CFG } from '../config.js';

export const TOON_RAMP_SIZE = 128;
export const TOON_MIN_BANDS = 2;
export const TOON_MAX_BANDS = 5;

let ramp = null;
let toonRampData = null;
let toonSnapshot = null;

export function toonSmoothstep(edge0, edge1, x) {
  if (edge1 <= edge0) return x < edge0 ? 0 : 1;
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// The shades the ramp steps through: `count` of them, sampled out of the stored band list. Three
// bands at a count of three is the list itself; two keeps its ends; five interpolates in between.
export function toonBandLevels(bands, count) {
  const list = (Array.isArray(bands) && bands.length ? bands : [1]).map((value) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 1;
  });
  const wanted = Math.round(Number(count));
  const n = Math.min(TOON_MAX_BANDS, Math.max(TOON_MIN_BANDS, Number.isFinite(wanted) ? wanted : list.length));
  const last = list.length - 1;
  const levels = [];
  for (let i = 0; i < n; i += 1) {
    const x = last <= 0 ? 0 : (i / (n - 1)) * last;
    const lo = Math.floor(x);
    const hi = Math.min(last, lo + 1);
    levels.push(list[lo] + (list[hi] - list[lo]) * (x - lo));
  }
  return levels;
}

// One byte per texel: level i fills the span between boundary i and i+1, and softness spreads each
// boundary over a window, so 0 is a hard step and 1 blurs a whole band.
export function toonRampBytes(bands, count, softness) {
  const levels = toonBandLevels(bands, count);
  const n = levels.length;
  const raw = Number(softness);
  const half = (Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : 0) * 0.5 / n;
  const bytes = new Uint8Array(TOON_RAMP_SIZE);
  for (let j = 0; j < TOON_RAMP_SIZE; j += 1) {
    const u = (j + 0.5) / TOON_RAMP_SIZE;
    let value = levels[0];
    for (let i = 1; i < n; i += 1) {
      const edge = i / n;
      const t = half <= 0 ? (u < edge ? 0 : 1) : toonSmoothstep(edge - half, edge + half, u);
      value += (levels[i] - value) * t;
    }
    bytes[j] = Math.round(Math.min(1, Math.max(0, value)) * 255);
  }
  return bytes;
}

function createRamp() {
  toonRampData = new Uint8Array(TOON_RAMP_SIZE);
  ramp = new THREE.DataTexture(toonRampData, TOON_RAMP_SIZE, 1, THREE.RedFormat);
  ramp.minFilter = THREE.NearestFilter;
  ramp.magFilter = THREE.NearestFilter;
  ramp.generateMipmaps = false;
  ramp.needsUpdate = true;
  return ramp;
}

// Called once a frame. The guard means nothing happens at all while the three values sit still, and
// one texture upload happens when they move — never one per mesh, never a recompile.
export function toonSync(force = false) {
  const { bands, count, softness } = CFG.toon;
  const key = `${bands.join(',')}|${count}|${softness}`;
  if (!force && key === toonSnapshot) return false;
  toonSnapshot = key;
  if (!ramp) createRamp();
  toonRampData.set(toonRampBytes(bands, count, softness));
  // A hard ramp wants the step exact; a soft one wants the interpolation the texels now hold.
  const filter = Number(softness) > 0 ? THREE.LinearFilter : THREE.NearestFilter;
  if (ramp.magFilter !== filter) ramp.magFilter = filter;
  ramp.needsUpdate = true;
  return true;
}

export function toonRamp() {
  if (!ramp) toonSync(true);
  return ramp;
}

export function toonMaterial(color, options = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonRamp(), ...options });
}

export function teamMaterial(color) {
  return toonMaterial(color, {
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.35,
  });
}

// A kit piece arrives with a Standard material carrying a flat base colour and nothing to sample.
// One toon material per source keeps the kit's own palette while answering to the shared ramp, so a
// band change moves the floor and the walls with the characters.
export function toonFromSource(source) {
  const material = new THREE.MeshToonMaterial({
    color: source.color ? source.color.clone() : new THREE.Color('#ffffff'),
    gradientMap: toonRamp(),
  });
  if (source.map) material.map = source.map;
  if (source.emissive) {
    material.emissive.copy(source.emissive);
    material.emissiveIntensity = source.emissiveIntensity ?? 1;
  }
  material.vertexColors = Boolean(source.vertexColors);
  material.side = source.side ?? THREE.FrontSide;
  material.transparent = Boolean(source.transparent);
  material.opacity = source.opacity ?? 1;
  material.alphaTest = source.alphaTest ?? 0;
  return material;
}

// Swaps every mesh in a loaded GLB onto the toon ramp. The environment carries no outline hull: the
// kit is read as surfaces, and the characters keep the ink line that separates them from it.
export function toonifyKit(root) {
  const cache = new Map();
  const convert = (source) => {
    if (!source) return source;
    let material = cache.get(source.uuid);
    if (!material) {
      material = toonFromSource(source);
      cache.set(source.uuid, material);
    }
    return material;
  };
  root.traverse((node) => {
    if (!node.isMesh) return;
    node.material = Array.isArray(node.material) ? node.material.map(convert) : convert(node.material);
  });
  return root;
}
