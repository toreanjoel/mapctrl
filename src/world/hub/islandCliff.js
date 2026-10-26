// Task 2: the rock the summit stands on — the lab's floating-island underside, under our own outline.
//
// The first pass (cliff.js, kept and unused) meshed its own chunks on a coarse metre grid, and at the lip
// that read as broken pieces of land with holes through to the abyss. The lab already sculpts this exact
// thing (lab/islandRock.js): a lopsided inverted-mountain core, plane-cut blocks under the soil, spikes to
// one tip and chips in the crevices, fused and meshed as one surface at a third of a metre, with the soil
// blanket and the crevice occlusion baked in. It is built here round the summit's outline and drawn in the
// lab's rock material, so the cliff and the boulders on top are the same stone.

import * as THREE from 'three';
import { CFG } from '../../config.js';
import { edgeRadius } from './groundShape.js';
import { buildIslandRock } from './lab/islandRock.js';
import { createRockMaterial } from './rocks.js';
import { triangleCount } from './look.js';
import { xrayMaterial } from '../../render/xray.js';
import { hazed } from './haze.js';

// The lab's island is tuned at a 26 m radius; its rock starts this far under the turf at that size.
const LAB_RADIUS = 26;
const LAB_TOP = -1.88;

function cliffSettings() {
  const hub = CFG.hub?.cliff ?? {};
  return {
    seed: Math.round(hub.seed ?? 4),
    voxel: Math.max(0.2, Number(hub.voxel ?? 0.32)),
    depth: Number(hub.depth ?? 34),
  };
}

export function createCliff() {
  const config = cliffSettings();
  const ground = CFG.hub?.ground ?? {};
  const radius = Number(ground.radius ?? 27);
  const S = radius / LAB_RADIUS;
  const rock = buildIslandRock({
    edgeAt: (theta) => edgeRadius(theta, ground),
    top: LAB_TOP * S,
    depth: config.depth,
    radius,
    seed: config.seed,
    voxel: config.voxel,
  });

  // Hazed by depth (haze.js): the rock sinks into the mist under the summit instead of stopping against the sky.
  const material = hazed(xrayMaterial(createRockMaterial({ bakedAO: true })));
  const mesh = new THREE.Mesh(rock.geometry, material);
  mesh.name = 'hub-cliff';
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.userData.ownMaterial = true;

  const group = new THREE.Group();
  group.name = 'hub-cliff';
  group.add(mesh);

  return {
    group,
    mesh,
    radiusAt: rock.radiusAt,
    stats: {
      triangles: triangleCount(rock.geometry),
      drawCalls: 1,
      chunks: rock.chunks,
      islandsDropped: rock.droppedPieces,
      grid: rock.grid.join('x'),
      voxel: config.voxel,
    },
  };
}
