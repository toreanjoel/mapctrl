// Task 1: the ground the courtyard stands on — the flat top of a mountain summit, not a floating island.
//
// A polar grid whose radius is the irregular outline from groundShape.js: rings out from the middle, the
// height read from `heightAt`, cells under the room's own floor dropped because the floor mesh owns that
// surface. The last ring rolls over the lip and an extra skirt of earth hangs under it, so the turf meets
// the cliff (task 2) without a seam showing from the gameplay camera.
//
// The turf carries the floor's own tiled grass texture, in world space at the floor's scale, so the tiled
// ground runs on from the room's floor to the lip without a seam. The panel's turf colours tint it: each is
// taken against the default turf, so at the defaults the texture shows as it is, drier patches warm it, and
// the lip darkens to earth as it rolls away. Until the texture is in, the turf is drawn in the flat colours.

import * as THREE from 'three';
import { CFG } from '../../config.js';
import { edgeRadius, heightAt, outsideRoom } from './groundShape.js';
import { SEED } from './seed.js';
import { COLORS, shade, toonVertex, hubRamp, triangleCount } from './look.js';
import { loadFloorTextures } from '../floor.js';
import { floorPlan } from '../floorPlan.js';

// The turf colour the texture is drawn at as it is: a picker on this shows the file's own grass.
const TURF_AS_IS = '#4F5A28';
// How far a drier patch warms the texture toward the dry-turf colour, and the most any tint brightens it.
const TURF_PATCH = 0.25;
const TURF_TINT_MAX = 1.6;
// How much darker the turf is at the lip than in the middle.
const RIM_DARK = 0.42;

export function createGround() {
  const ground = CFG.hub?.ground ?? {};
  const rings = Math.max(8, Math.round(ground.rings ?? 54));
  const segments = Math.max(16, Math.round(ground.segments ?? 132));
  const colours = COLORS();

  const turf = [shade(colours.turf ?? '#4F5A28'), shade(colours.turfWarm ?? '#8A8A3A')];
  const soil = shade(colours.soil ?? '#2A2419');
  const moss = shade(colours.moss ?? '#5A6B33');
  // The same colours as multipliers on the texture: each over the turf the texture already is.
  const asIs = shade(TURF_AS_IS);
  const over = (colour) =>
    new THREE.Color(
      Math.min(TURF_TINT_MAX, colour.r / asIs.r),
      Math.min(TURF_TINT_MAX, colour.g / asIs.g),
      Math.min(TURF_TINT_MAX, colour.b / asIs.b),
    );
  const turfOver = over(turf[0]);
  const warmOver = over(turf[1]);
  const mossOver = over(moss);
  const soilOver = over(soil);

  const centreX = 0;
  const centreZ = 0;

  // One grid of vertices: ring 0 is the middle, ring `rings` is the outline, and ring `rings + 1` is the
  // earth skirt hanging under the lip.
  const columns = segments + 1;
  const rows = rings + 2;
  const position = new Float32Array(rows * columns * 3);
  const color = new Float32Array(rows * columns * 3);
  // The tints for the textured turf, swapped in for `color` once the grass file is in.
  const textured = new Float32Array(rows * columns * 3);

  for (let ring = 0; ring <= rings; ring += 1) {
    const t = ring / rings;
    for (let segment = 0; segment < columns; segment += 1) {
      const theta = (segment / segments) * Math.PI * 2;
      const edge = edgeRadius(theta, ground);
      const radius = edge * t;
      const x = centreX + Math.cos(theta) * radius;
      const z = centreZ + Math.sin(theta) * radius;
      const i = ring * columns + segment;
      let y;
      if (ring === rings) {
        // The outline itself: the lip's lowest point.
        y = heightAt(Math.cos(theta) * radius * 0.999, Math.sin(theta) * radius * 0.999, ground) ?? -ground.lip;
      } else {
        y = heightAt(x, z, ground) ?? 0;
      }
      position[i * 3] = x;
      position[i * 3 + 1] = y;
      position[i * 3 + 2] = z;

      // Turf: olive, drier and warmer in patches, darker and greener where it is damp.
      const patch = SEED.fbm(x * 0.22 + 3.1, z * 0.22 - 7.7, 991 + (ground.seed ?? 0), 3);
      const fine = SEED.noise2(x * 0.9, z * 0.9, 401 + (ground.seed ?? 0));
      let tint = hubRamp(turf, patch * 0.75 + fine * 0.25);
      tint.lerp(moss, SEED.smoothstep(0.55, 0.95, SEED.fbm(x * 0.14 - 2.3, z * 0.14 + 5.9, 77 + (ground.seed ?? 0), 2)) * 0.35);
      // The turf runs to the edge and darkens as it rolls over, mossy rather than bare: the grass hangs
      // over the rim's stones, as the reference's does, with no band of earth between.
      const lipT = SEED.smoothstep(ground.lipStart ?? 0.86, 1, t);
      tint.lerp(moss.clone().multiplyScalar(0.7), lipT * 0.6);
      // The island's outer band falls into shade, so the eye stays on the lit court and its fires.
      const rimShade = 1 - SEED.smoothstep(0.5, 0.97, t) * RIM_DARK;
      tint.multiplyScalar(rimShade);
      // The ground under the floor is never seen, but the seam is: darken it a touch.
      tint.multiplyScalar(0.92 + fine * 0.16);
      color[i * 3] = tint.r;
      color[i * 3 + 1] = tint.g;
      color[i * 3 + 2] = tint.b;

      // The same patches over the texture: the drier ones warmer, the damp ones mossier, earth at the lip.
      const over = turfOver.clone().lerp(warmOver, patch * TURF_PATCH);
      over.lerp(mossOver, SEED.smoothstep(0.55, 0.95, SEED.fbm(x * 0.14 - 2.3, z * 0.14 + 5.9, 77 + (ground.seed ?? 0), 2)) * 0.25);
      over.lerp(mossOver.clone().multiplyScalar(0.7), lipT * 0.6);
      over.multiplyScalar((0.94 + fine * 0.12) * rimShade);
      textured[i * 3] = over.r;
      textured[i * 3 + 1] = over.g;
      textured[i * 3 + 2] = over.b;
    }
  }

  // The skirt: the same outline, a metre and a half lower, tucked in far enough that its bottom edge is
  // always inside the rock (which reaches 0.966 of the outline at its narrowest there), so no slit of sky
  // shows between the earth and the stone.
  const skirt = rings + 1;
  for (let segment = 0; segment < columns; segment += 1) {
    const theta = (segment / segments) * Math.PI * 2;
    const edge = edgeRadius(theta, ground);
    const x = Math.cos(theta) * edge * 0.94;
    const z = Math.sin(theta) * edge * 0.94;
    const i = skirt * columns + segment;
    position[i * 3] = x;
    position[i * 3 + 1] = -ground.lip - 1.6;
    position[i * 3 + 2] = z;
    color[i * 3] = soil.r;
    color[i * 3 + 1] = soil.g;
    color[i * 3 + 2] = soil.b;
    textured[i * 3] = soilOver.r;
    textured[i * 3 + 1] = soilOver.g;
    textured[i * 3 + 2] = soilOver.b;
  }

  // World-space texture coordinates, in metres: the texture's repeat turns them into the floor's tiling.
  const uv = new Float32Array(rows * columns * 2);
  for (let i = 0; i < rows * columns; i += 1) {
    uv[i * 2] = position[i * 3];
    uv[i * 2 + 1] = position[i * 3 + 2];
  }

  // Cells: every one of them. Nothing is left open. Wound so the faces point up: the angle runs from +x
  // toward +z, which is clockwise seen from above, and the other winding left the turf facing down —
  // culled from every camera, so the void showed between the blades.
  const indices = [];
  for (let ring = 0; ring < rings + 1; ring += 1) {
    for (let segment = 0; segment < segments; segment += 1) {
      const a = ring * columns + segment;
      const b = ring * columns + segment + 1;
      const c = (ring + 1) * columns + segment + 1;
      const d = (ring + 1) * columns + segment;
      indices.push(a, c, d, a, b, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  const material = toonVertex({ name: 'hub-ground' });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'hub-ground';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  // Its own material and texture copy (the image is shared): both go when the turf is repainted.
  mesh.userData.ownMaterial = true;

  // The floor's grass, at the floor's scale. A copy of the texture, not the floor's own, so its repeat can
  // carry the scale while the floor's uvs carry it themselves; the image underneath is the same one.
  let metres = 0;
  function fitTexture() {
    const span = floorPlan(CFG.floor.metres).metres;
    if (!material.map || span === metres) return;
    metres = span;
    material.map.repeat.set(1 / span, 1 / span);
  }
  if (typeof document !== 'undefined') {
    loadFloorTextures()
      .then(({ grass }) => {
        if (!grass) return;
        material.map = grass.clone();
        material.map.needsUpdate = true;
        geometry.getAttribute('color').array.set(textured);
        geometry.getAttribute('color').needsUpdate = true;
        fitTexture();
        material.needsUpdate = true;
      })
      .catch(() => {});
  }

  const group = new THREE.Group();
  group.name = 'hub-ground';
  group.add(mesh);

  return {
    group,
    mesh,
    // Once a frame: follows the floor's texture-scale slider.
    sync: fitTexture,
    heightAt: (x, z) => heightAt(x, z, ground),
    onSummit: (x, z) => outsideRoom(x, z) > 0 && heightAt(x, z, ground) !== null,
    stats: {
      triangles: triangleCount(geometry),
      rings,
      segments,
      edgeRadiusMin: Math.min(...Array.from({ length: 24 }, (_, i) => edgeRadius((i / 24) * Math.PI * 2, ground))),
      edgeRadiusMax: Math.max(...Array.from({ length: 24 }, (_, i) => edgeRadius((i / 24) * Math.PI * 2, ground))),
    },
  };
}

// The ground under the walls and the path is dead level: everything that stands on it can be placed at
// y = 0 and stay there.
export const GROUND_LEVEL = 0;
export { heightAt, edgeRadius };
