// The hub, assembled: the summit and the rock under it, the grass's flowers, the trees, the bushes, the
// rocks and the path — one group, one collision set, one update, built into the room's own group so the
// kit room is rebuilt in place rather than a second room being added beside it.
//
// It follows the hub reference (Autumnal Shrine Island Asset Showcase.png). The summit is the only ground
// there is; past its lip is scenery to look at — the rim's stone columns, the rock under them, the dusk sky,
// the mist and the far islands (distance.js). The portal stands at the back of the summit in the shrine's
// own arch gate and curtain walls (shrine.js).
//
// Every module reads its parameters from CFG.hub and can be rebuilt from the panel: a change to a seeded
// value lands once the slider has been still for a moment, so dragging one does not rebuild the cliff sixty
// times a second.

import * as THREE from 'three';
import { CFG } from '../../config.js';
import { heightAt, edgeRadius } from './groundShape.js';
import { createGround } from './ground.js';
import { createCliff } from './islandCliff.js';
import { createRimColumns } from './rim.js';
import { createDistance } from './distance.js';
import { withKitInstances } from './models.js';
import { createFlowers } from './flowers.js';
import { createRockCluster, createRockMaterial, mergeRockGeometries } from './rocks.js';
import { createShrine } from './shrine.js';
import { createAltar } from './altar.js';
// The prototype's own trees, bushes and leaves, ported rather than imitated: the trunk and limb skeleton,
// the camera-facing sprig cards with locked roll, the leaf atlas and normal map, the litter and the fall are
// all the lab's code, running in this project. Their wind uniforms are fed from the room's field in
// windlink.js, and their materials pass through render/xray.js like every other hub material.
// Imported by their declared names: the build flattens every module into one scope, so an alias would only
// exist in the source. `createTree`, `createBush` and the leaves are the lab's own functions.
import { createTreeMaterials } from './lab/tree.js';
import { rockSpots, spotSignature } from './placement.js';
import { createPlants } from './plants.js';
import { structureSignature, paintSignature } from './plantColours.js';
import { syncHubWind, hubGustMod } from './windlink.js';
import { xrayMaterial } from '../../render/xray.js';
import { setSmokeEdge } from '../../render/smokeEdge.js';

const HUB_REBUILD_MS = 260;
// A colour picker sends a stream of values while it is dragged; the repaint waits for a short pause.
const HUB_REPAINT_MS = 90;

export function createHub({ scene = null } = {}) {
  const group = new THREE.Group();
  group.name = 'hub';
  let built = null;
  // Two signatures: a change to the plant or turf colours repaints those (tens of milliseconds); a change
  // to anything else rebuilds the whole hub, once the slider settles.
  let structureNow = structureSignature();
  let spotsNow = spotSignature();
  let paintNow = paintSignature();
  let changedAt = 0;
  let repaintAt = 0;
  // The hub's collision is the tree trunks and nothing else: the boulders are walked over, not round, so
  // there is no box anywhere that a body can run into without seeing what stops it.
  let colliders = [];
  // Told whenever the set above is replaced, so the room's collision follows a rebuild instead of keeping
  // the boxes of trees that have since moved.
  const changeListeners = [];

  // The summit's own surface, the room included: where a leaf comes to rest.
  const groundHeight = (x, z) => heightAt(x, z) ?? 0;

  function announce() {
    for (const listener of changeListeners) listener(colliders);
  }

  function buildPlants() {
    if (built.plants) {
      group.remove(built.plants.group);
      dispose(built.plants.group);
    }
    built.plants = createPlants({
      treeMaterials: built.treeMaterials,
      bushMaterials: built.bushMaterials,
      groundHeight,
    });
    group.add(built.plants.group);
    colliders = [...built.plants.boxes, ...built.shrine.boxes, ...(built.altar?.boxes ?? [])];
  }

  // A colour change: the turf and the plants, nothing else. The rock and the path stay.
  function repaint() {
    const old = built.ground;
    const ground = createGround();
    group.remove(old.group);
    dispose(old.group);
    group.add(ground.group);
    built.ground = ground;
    buildPlants();
    announce();
  }

  function dispose(target) {
    target.traverse((node) => {
      if (!node.isMesh) return;
      node.geometry?.dispose?.();
      // Materials are shared across the hub on purpose; only the per-mesh ones are disposed here.
      if (node.userData.ownMaterial) node.material?.dispose?.();
    });
  }

  function build() {
    for (const child of [...group.children]) {
      group.remove(child);
      dispose(child);
    }
    const rockMaterial = xrayMaterial(createRockMaterial());
    const parts = {};
    // The lab's materials are shared by every tree and bush on the summit: bark, leaves, and the two depth
    // materials its shadow pass needs. One set, made once, dithered where a bough covers the hero. The gust
    // patch lets a swing or a shot that bends the blades shake the boughs and the leaves it passes too.
    const treeMaterials = createTreeMaterials({ leafShape: 'maple', mods: [hubGustMod] });
    const bushMaterials = createTreeMaterials({ leafShape: 'oval', mods: [hubGustMod] });
    let key = 0;
    for (const mat of [treeMaterials.bark, treeMaterials.leaves, bushMaterials.bark, bushMaterials.leaves]) {
      xrayMaterial(mat);
      const base = mat.customProgramCacheKey.bind(mat);
      mat.customProgramCacheKey = () => `${base()}|hub${key += 1}`;
    }

    // 1. The summit, and the outline the ground smoke is kept inside.
    const ground = createGround();
    group.add(ground.group);
    parts.ground = ground.stats;
    setSmokeEdge((theta) => edgeRadius(theta));

    // 2. The rock under the lip: the platform's own underside, narrowing to a point. A toggle, so the
    // summit can stand as turf alone.
    const cliff = CFG.hub?.cliff?.enabled === false ? null : createCliff();
    if (cliff) group.add(cliff.group);
    parts.cliff = cliff?.stats ?? { triangles: 0, islandsDropped: 0 };

    // The rim: the wall of squared stone columns round the lip, between the turf and the rock.
    const rim = createRimColumns();
    group.add(rim.group);
    parts.rim = rim.stats;

    // Past the summit: the dusk sky, the mist round the base and the far islands in the haze.
    const distance = createDistance();
    group.add(distance.group);
    parts.distance = distance.stats;

    // 3. The grass's flowers — the blade layer itself stays as it is.
    const flowers = createFlowers({ seed: CFG.hub?.flowers?.seed ?? 5521 });
    flowers.mesh.material = xrayMaterial(flowers.mesh.material);
    group.add(flowers.group);
    parts.flowers = flowers.stats;

    // 4. Rocks: a few groups on the lip and round the room, nothing dense and nothing inside. No collision:
    // half-sunk in tall grass they were boxes nobody could see, so a body walks over them.
    const rockCfg = CFG.hub?.rocks ?? {};
    const rockPlace = rockSpots();
    let rockTriangles = 0;
    const rockParts = [];
    for (let i = 0; i < rockPlace.length; i += 1) {
      const spot = rockPlace[i];
      const cluster = createRockCluster({
        seed: (rockCfg.seed ?? 2213) + i * 71,
        size: Number(rockCfg.size ?? 1) * spot.size,
        sink: Number(rockCfg.sink ?? 0.35),
        material: rockMaterial,
        count: spot.pieces,
      });
      cluster.position.set(spot.x, spot.y, spot.z);
      cluster.traverse((node) => {
        if (node.isMesh) node.material = rockMaterial;
      });
      cluster.updateMatrixWorld(true);
      cluster.children.forEach((node) => {
        rockParts.push({ geometry: node.geometry, matrix: node.matrixWorld.clone() });
        rockTriangles += (node.geometry.index ? node.geometry.index.count : node.geometry.attributes.position.count) / 3;
      });
    }
    if (rockParts.length) {
      // One mesh for every boulder on the summit: they share one material and one call.
      const merged = new THREE.Mesh(mergeRockGeometries(rockParts), rockMaterial);
      merged.name = 'summit-rocks';
      merged.castShadow = true;
      merged.receiveShadow = true;
      group.add(merged);
      // The reference sheet's rocks (island-kit rocks: a boulder with smaller ones at its foot) at the same
      // spots, in place of the code clusters once the file has loaded.
      const sink = Number(rockCfg.sink ?? 0.35);
      const matrices = rockPlace.map((spot) => new THREE.Matrix4().compose(
        new THREE.Vector3(spot.x, spot.y - sink * 0.4 * spot.size, spot.z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, spot.yaw ?? 0, 0)),
        new THREE.Vector3(1, 1, 1).multiplyScalar(Number(rockCfg.size ?? 1) * spot.size),
      ));
      withKitInstances('rocks', matrices, (rocks) => {
        group.add(rocks);
        merged.visible = false;
      });
    }
    parts.rocks = { count: rockPlace.length, triangles: Math.round(rockTriangles), drawCalls: 1 };

    // 5. The shrine: the flagstone court round the portal, the path curving up to it, the ruined walls that
    // frame the door, the landmark tower and the broken slabs.
    const shrine = createShrine({ rockMaterial });
    group.add(shrine.group);
    parts.path = shrine.stats;

    // 5b. The deck's shrine: the great slate mass the card menu is opened at, standing on its own bare court
    // on the west side of the summit and facing the middle. One more piece of the hub's stone, with the hub's
    // own collision, its fires and the camera station its menu looks at it from.
    const altar = CFG.altar?.enabled === false ? null : createAltar();
    if (altar) group.add(altar.group);
    parts.altar = altar?.stats ?? { triangles: 0, height: 0 };

    // 6. The plants: hero trees, bushes, litter and the fall — the part the colours paint, so it is its own
    // group and can be rebuilt alone.
    built = { ground, cliff, flowers, shrine, altar, rockMaterial, treeMaterials, bushMaterials, plants: null };
    buildPlants();
    parts.trees = built.plants.stats.trees;
    parts.bushes = built.plants.stats.bushes;
    parts.leaves = built.plants.stats.leaves;

    if (scene) scene.add(group);
    group.userData.stats = parts;
    console.info(
      `hub · summit ${parts.ground.triangles} tris · cliff ${parts.cliff.triangles} tris (${parts.cliff.islandsDropped} islands dropped) · trees ${parts.trees.triangles} · bushes ${parts.bushes.triangles} · rocks ${parts.rocks.triangles} · shrine ${parts.path.triangles} (${parts.path.walls} walls, ${parts.path.slabs} slabs)`,
    );
    announce();
    return parts;
  }

  build();

  return {
    group,
    get boxes() {
      return colliders;
    },
    // `listener(boxes)` runs after every rebuild or repaint with the hub's new collision boxes.
    onChange(listener) {
      changeListeners.push(listener);
    },
    get stats() {
      return group.userData.stats ?? {};
    },
    // The deck's shrine, once it has been built: the screen the card menu is opened at asks it for the
    // station the camera stands on and for how close a body has to be for it to offer itself.
    get altar() {
      return built?.altar ?? null;
    },
    heightAt,
    edgeRadius,
    // The ground is the summit's own surface: anything that stands outside the room asks this.
    groundAt(x, z) {
      return heightAt(x, z);
    },
    // Called once a frame. The wind is the blade layer's own field; the flowers' toggle is live; a change to
    // any seeded parameter rebuilds the hub once the slider settles.
    update(dt) {
      syncHubWind(dt);
      built?.ground.sync();
      built?.plants?.falling.update(dt);
      built?.altar?.update?.(dt);
      if (built?.flowers) built.flowers.group.visible = Boolean(CFG.hub?.flowers?.enabled);
      const now = performance.now();
      const structure = structureSignature();
      // The shrine and the dummies are placed by hand, and their spots are not part of CFG.hub: a move of
      // either is a rebuild too, for the ground that is levelled under them.
      const spots = spotSignature();
      const paint = paintSignature();
      if (structure !== structureNow || spots !== spotsNow) {
        structureNow = structure;
        spotsNow = spots;
        paintNow = paint;
        changedAt = now;
      } else if (paint !== paintNow) {
        paintNow = paint;
        repaintAt = now;
      }
      if (changedAt && now - changedAt > HUB_REBUILD_MS) {
        changedAt = 0;
        repaintAt = 0;
        build();
      } else if (repaintAt && now - repaintAt > HUB_REPAINT_MS) {
        repaintAt = 0;
        repaint();
      }
    },
  };
}
