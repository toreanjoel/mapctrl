// The hub's one material language: toon-shaded, vertex-coloured, seeded. Every hub asset is built through
// these helpers, so no module invents a second shading model, a second fog or a second ramp.

import * as THREE from 'three';
import { CFG } from '../../config.js';
import { toonRamp } from '../../render/toon.js';

export const COLORS = () => CFG.hub?.colors ?? {};

const cache = new Map();

// A THREE.Color for a palette entry, in the renderer's working space.
export function shade(hex) {
  if (hex instanceof THREE.Color) return hex.clone();
  const key = String(hex);
  let colour = cache.get(key);
  if (!colour) {
    colour = new THREE.Color(key);
    cache.set(key, colour);
  }
  return colour.clone();
}

// A ramp of palette entries, sampled: t = 0 is the first, 1 the last.
export function hubRamp(entries, t) {
  const stops = (entries ?? []).map(shade);
  if (!stops.length) return new THREE.Color(1, 1, 1);
  if (stops.length === 1) return stops[0];
  const x = Math.max(0, Math.min(1, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  return stops[i].clone().lerp(stops[i + 1], x - i);
}

// The toon material every hub mesh shares: vertex colours, the scene's ramp, and shadows on.
export function toonVertex({ name = 'hub', side = THREE.FrontSide, flat = false } = {}) {
  const material = new THREE.MeshToonMaterial({
    vertexColors: true,
    gradientMap: toonRamp(),
    side,
  });
  material.name = name;
  material.flatShading = flat;
  return material;
}

// A vertex-colour writer: one Colour per vertex, pushed as three floats.
export function colorWriter(colors) {
  const out = new Float32Array(colors * 3);
  return {
    array: out,
    set(index, colour, factor = 1) {
      out[index * 3] = colour.r * factor;
      out[index * 3 + 1] = colour.g * factor;
      out[index * 3 + 2] = colour.b * factor;
    },
  };
}

// Merge a list of { position: Float32Array, normal, color, index } into one geometry, so a wall of two
// hundred blocks is one draw call rather than two hundred.
export function mergePieces(pieces) {
  let vertices = 0;
  let indices = 0;
  for (const piece of pieces) {
    vertices += piece.position.length / 3;
    indices += piece.index ? piece.index.length : piece.position.length / 3;
  }
  const position = new Float32Array(vertices * 3);
  const normal = new Float32Array(vertices * 3);
  const color = new Float32Array(vertices * 3);
  const index = new Uint32Array(indices);
  let v = 0;
  let at = 0;
  for (const piece of pieces) {
    const count = piece.position.length / 3;
    position.set(piece.position, v * 3);
    if (piece.normal) normal.set(piece.normal, v * 3);
    if (piece.color) color.set(piece.color, v * 3);
    if (piece.index) {
      for (let i = 0; i < piece.index.length; i += 1) index[at + i] = piece.index[i] + v;
      at += piece.index.length;
    } else {
      for (let i = 0; i < count; i += 1) index[at + i] = v + i;
      at += count;
    }
    v += count;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

// Merge generated geometries — each with position, colour and normal — into one, baking a matrix per piece
// where one is given. A ring of ledges, or a summit's worth of boulders, becomes one draw call.
export function mergeToonGeometries(entries) {
  let vertices = 0;
  let indices = 0;
  for (const { geometry } of entries) {
    vertices += geometry.attributes.position.count;
    indices += geometry.index ? geometry.index.count : geometry.attributes.position.count;
  }
  const position = new Float32Array(vertices * 3);
  const normal = new Float32Array(vertices * 3);
  const color = new Float32Array(vertices * 3);
  const index = new Uint32Array(indices);
  const vector = new THREE.Vector3();
  const normalVector = new THREE.Vector3();
  let v = 0;
  let at = 0;
  for (const { geometry, matrix } of entries) {
    const source = geometry.attributes;
    const count = source.position.count;
    for (let i = 0; i < count; i += 1) {
      vector.fromBufferAttribute(source.position, i);
      if (matrix) vector.applyMatrix4(matrix);
      position[(v + i) * 3] = vector.x;
      position[(v + i) * 3 + 1] = vector.y;
      position[(v + i) * 3 + 2] = vector.z;
      if (source.normal) {
        normalVector.fromBufferAttribute(source.normal, i);
        if (matrix) normalVector.transformDirection(matrix);
        normal[(v + i) * 3] = normalVector.x;
        normal[(v + i) * 3 + 1] = normalVector.y;
        normal[(v + i) * 3 + 2] = normalVector.z;
      }
      if (source.color) {
        color[(v + i) * 3] = source.color.getX(i);
        color[(v + i) * 3 + 1] = source.color.getY(i);
        color[(v + i) * 3 + 2] = source.color.getZ(i);
      } else {
        color[(v + i) * 3] = 1;
        color[(v + i) * 3 + 1] = 1;
        color[(v + i) * 3 + 2] = 1;
      }
    }
    if (geometry.index) {
      for (let i = 0; i < geometry.index.count; i += 1) index[at + i] = geometry.index.getX(i) + v;
      at += geometry.index.count;
    } else {
      for (let i = 0; i < count; i += 1) index[at + i] = v + i;
      at += count;
    }
    v += count;
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(position, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(color, 3));
  merged.setIndex(new THREE.BufferAttribute(index, 1));
  merged.computeBoundingSphere();
  return merged;
}

export function triangleCount(geometry) {
  if (!geometry) return 0;
  return (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;
}
