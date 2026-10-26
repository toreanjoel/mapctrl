// Task 8: loose rock on the summit, and the same shape reused for the ledges down in the depths.
//
// The shape is the lab's own `labCreateRockGeometry`: a lumpy sphere cut by a dozen-plus random planes,
// each cut leaving a flat facet with a soft bevel where facets meet, the cut depth sliding the result from
// round to blocky. That is chiselled stone rather than a noise blob, which is what the first pass got
// wrong: welding a cut sphere back together and smoothing its normals erased every facet, so the boulders
// read as grey potatoes.
//
// The shading is the lab's `labCreateRockMaterial`: world-space triplanar texture (so any scale keeps the
// same texel density), a top-to-bottom gradient, sedimentary bands, weathering streaks, light on worn
// edges and dark in the creases from the geometry's own `curv` attribute, moss on upward faces. The cliff
// and the ledges share this material, so a boulder and the cliff are the same stone.

import * as THREE from 'three';
import { CFG } from '../../config.js';
import { SEED } from './seed.js';
import { labCreateRockGeometry, labCreateRockMaterial, LAB_ROCK_SHAPES } from './lab/rock.js';

// The five shapes the brief asks for, as the lab's presets: boulder, slab, block, spire, pebble.
export const ROCK_SHAPES = LAB_ROCK_SHAPES;

// How finely the sphere is cut before the planes do the work. The lab's 14 is ~4.5k triangles, the top of
// the budget for a boulder; 10 is ~2.4k and reads the same at gameplay distance.
// Unset, it follows the rock's size: a fist-sized piece at 5 reads the same as at 10 for a fifth of the
// triangles, and the summit carries forty clusters of them.
function facets(detail, size = 1) {
  if (detail === undefined || detail === null) return Math.max(5, Math.min(10, Math.round(4 + size * 6)));
  return Math.max(4, Math.min(14, Math.round(detail)));
}

// One rock: the lab's plane-cut geometry, sized in metres.
export function createRockGeometry({ seed = 1, shape = 'block', size = 1, detail = null, ...rest } = {}) {
  return labCreateRockGeometry({
    seed,
    shape: ROCK_SHAPES[shape] ? shape : 'block',
    size,
    detail: facets(detail, size),
    ...rest,
  });
}

// One material for every rock on the summit, every ledge in the depths and the cliff under them. The
// gradient runs from just under the turf to past the deepest ledge, so a rock keeps the same stone at any
// height it is dropped at.
export function createRockMaterial({ bakedAO = false, vertexColors = false } = {}) {
  const cfg = CFG.hub?.rocks ?? {};
  return labCreateRockMaterial({
    palette: cfg.palette ?? 'slate',
    gradTop: Number(cfg.gradTop ?? 4),
    gradBottom: Number(cfg.gradBottom ?? -34),
    moss: Number(cfg.moss ?? 0.8),
    mossStart: Number(cfg.mossStart ?? 0.62),
    textureScale: Number(cfg.textureScale ?? 0.16),
    edge: Number(cfg.edge ?? 0.62),
    cavity: Number(cfg.cavity ?? 0.45),
    strata: Number(cfg.strata ?? 0.1),
    streaks: Number(cfg.streaks ?? 0.28),
    bakedAO,
    vertexColors,
  });
}

// A boulder with smaller pieces round it, bedded rather than dropped: the lab's geometry is already flat
// underneath (`flatBottom`), and sinking it a third of its height puts the turf over the base.
export function createRockCluster({ seed = 1, size = 1, sink = 0.35, material = null, count = 3 } = {}) {
  const rand = SEED.random(seed);
  const group = new THREE.Group();
  group.name = 'hub-rock-cluster';
  const shared = material ?? createRockMaterial();
  const shapes = ['boulder', 'block', 'slab', 'spire', 'pebble'];
  const main = rand.pick(['boulder', 'block', 'slab']);
  const mesh = new THREE.Mesh(createRockGeometry({ seed, shape: main, size }), shared);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.position.y = -size * sink;
  mesh.rotation.y = rand.between(0, Math.PI * 2);
  group.add(mesh);

  for (let i = 1; i < count; i += 1) {
    const small = size * rand.between(0.28, 0.55);
    const shape = rand.pick(shapes);
    const piece = new THREE.Mesh(createRockGeometry({ seed: seed + i * 37, shape, size: small }), shared);
    const angle = rand.between(0, Math.PI * 2);
    const distance = size * rand.between(0.75, 1.45);
    piece.position.set(Math.cos(angle) * distance, -small * sink, Math.sin(angle) * distance);
    piece.rotation.y = rand.between(0, Math.PI * 2);
    piece.castShadow = true;
    piece.receiveShadow = true;
    group.add(piece);
  }
  group.userData.material = shared;
  return group;
}

// Every rock on the summit and every ledge below it as one geometry: the lab's shape keeps its `curv`
// attribute, which the toon merge in look.js would drop, and worn edges read from it.
export function mergeRockGeometries(entries) {
  // Written out rather than pulled from three's addons: the build flattens every module into one scope, so a
  // second `mergeGeometries` binding anywhere in the project is a duplicate declaration at load.
  let vertices = 0;
  let indices = 0;
  const prepared = entries.map(({ geometry, matrix }) => {
    const clone = geometry.clone();
    clone.applyMatrix4(matrix);
    vertices += clone.attributes.position.count;
    indices += clone.index.count;
    return clone;
  });
  const position = new Float32Array(vertices * 3);
  const normal = new Float32Array(vertices * 3);
  const curv = new Float32Array(vertices);
  const index = new Uint32Array(indices);
  let v = 0;
  let at = 0;
  for (const geometry of prepared) {
    const count = geometry.attributes.position.count;
    position.set(geometry.attributes.position.array, v * 3);
    normal.set(geometry.attributes.normal.array, v * 3);
    if (geometry.attributes.curv) curv.set(geometry.attributes.curv.array, v);
    const source = geometry.index.array;
    for (let i = 0; i < source.length; i += 1) index[at + i] = source[i] + v;
    at += source.length;
    v += count;
    geometry.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(position, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  merged.setAttribute('curv', new THREE.BufferAttribute(curv, 1));
  merged.setIndex(new THREE.BufferAttribute(index, 1));
  merged.computeBoundingSphere();
  return merged;
}

export function rockCount(group) {
  return group.children.length;
}
