// The hub's plants: the hero trees, the bushes, the leaf litter and the fall. One group, built apart from
// the rock, because it is the part the panel's colours paint: a colour change rebuilds this (a few tens of
// milliseconds) and the turf, not the whole summit.
//
// Every tree is the lab's own `createTree`; every bush is its `createBush`. Their colours are the panel's
// five per plant, turned into the lab's palette shape by plantColours.js.

import * as THREE from 'three';
import { CFG } from '../../config.js';
import { createTree } from './lab/tree.js';
import { createBush } from './lab/bush.js';
import { createLeafLitter, FallingLeaves } from './lab/leaves.js';
import { treeSpots, bushSpots } from './placement.js';
import { treePalette, bushPalette } from './plantColours.js';
import { withKitInstances } from './models.js';

export function createPlants({ treeMaterials, bushMaterials, groundHeight }) {
  const group = new THREE.Group();
  group.name = 'hub-plants';
  const boxes = [];
  const treesCfg = CFG.hub?.trees ?? {};
  const palette = treePalette();

  // The hero trees, at the spots placement.js gives the blade layer too.
  const treePlace = treeSpots();
  const canopy = [];
  const drop = [];
  let treeTriangles = 0;
  for (let i = 0; i < treePlace.length; i += 1) {
    const spot = treePlace[i];
    const height = Number(treesCfg.height ?? 7.2) * spot.scale;
    const tree = createTree({
      seed: (treesCfg.seed ?? 3109) + i * 53,
      palette: spot.tone === 'gold' ? treePalette(1, 'gold') : palette,
      leafShape: 'maple',
      trunkHeight: height * 0.42,
      trunkRadius: 0.42 * spot.scale * Number(treesCfg.thick ?? 1),
      limbs: Math.round(Number(treesCfg.limbs ?? 5)),
      limbLength: height * 0.5,
      limbAngle: Number(treesCfg.limbAngle ?? 52),
      gnarl: Number(treesCfg.gnarl ?? 0.35),
      clusterSize: Number(treesCfg.clump ?? 1.7) * spot.scale,
      leafDensity: Number(treesCfg.leaves ?? 1.25),
      cardSize: 0.95 * spot.scale,
      materials: treeMaterials,
    });
    tree.group.position.set(spot.x, spot.y, spot.z);
    group.add(tree.group);
    canopy.push({ x: spot.x, y: spot.y, z: spot.z, radius: tree.canopy.extents.x });
    for (const p of tree.dropPoints) drop.push({ x: p.x + spot.x, y: p.y + spot.y, z: p.z + spot.z });
    treeTriangles += tree.stats.trunkTris + tree.stats.leafCards * 2;
    boxes.push({ kind: 'tree', minX: spot.x - 0.45, maxX: spot.x + 0.45, minZ: spot.z - 0.45, maxZ: spot.z + 0.45 });
  }

  // Bushes: at the wall foot and round the lip, sparse. One palette, each bush a shade lighter or darker
  // so a row of them is not a row of copies.
  const bushCfg = CFG.hub?.bushes ?? {};
  const bushPlace = bushSpots();
  let bushTriangles = 0;
  // The reference sheet's bushes (island-kit bush_red / bush_yellow / bush_green), one instanced mesh per
  // colour at the same spots; each colour's leaf-card bushes stand in until its file has loaded.
  const KIT_BUSH = { red: 'bush_red', gold: 'bush_yellow', green: 'bush_green' };
  const kitBushes = { red: [], gold: [], green: [] };
  const standIns = { red: [], gold: [], green: [] };
  for (let i = 0; i < bushPlace.length; i += 1) {
    const spot = bushPlace[i];
    const bush = createBush({
      seed: (bushCfg.seed ?? 8807) + i * 31,
      size: Number(bushCfg.size ?? 1) * spot.scale,
      palette: bushPalette(0.86 + ((i * 37) % 11) / 36, spot.tone),
      leafShape: 'oval',
      leafDensity: Number(bushCfg.leaves ?? 1.3),
      materials: bushMaterials,
    });
    bush.group.position.set(spot.x, spot.y, spot.z);
    group.add(bush.group);
    const tone = KIT_BUSH[spot.tone] ? spot.tone : 'red';
    standIns[tone].push(bush.group);
    const size = Number(bushCfg.size ?? 1) * spot.scale * 1.5;
    kitBushes[tone].push(new THREE.Matrix4().compose(
      new THREE.Vector3(spot.x, spot.y - 0.08, spot.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (i * 2.399) % (Math.PI * 2), 0)),
      new THREE.Vector3(size, size * (0.9 + ((i * 13) % 5) * 0.05), size),
    ));
    bushTriangles += bush.stats.trunkTris + bush.stats.leafCards * 2;
  }

  // Off for now: next to the reference the kit's bush models read as glossy balls, and the leaf-card bushes
  // carry the sheet's leafy crowns better. `CFG.hub.bushes.kit` turns them back on.
  for (const tone of bushCfg.kit ? Object.keys(KIT_BUSH) : []) {
    withKitInstances(KIT_BUSH[tone], kitBushes[tone], (bushes) => {
      group.add(bushes);
      for (const standIn of standIns[tone]) standIn.visible = false;
    });
  }

  // The leaves: the lab's litter under every canopy and its fall from real points on each crown.
  const litter = createLeafLitter({
    trees: canopy,
    heightFn: groundHeight,
    count: Math.max(0, Math.round(treesCfg.litter ?? 900)),
    palette,
    seed: (treesCfg.seed ?? 3109) + 9,
  });
  group.add(litter);
  const falling = new FallingLeaves({
    sources: drop,
    heightFn: groundHeight,
    count: Math.max(0, Math.round(treesCfg.falling ?? 90)),
    palette,
    seed: (treesCfg.seed ?? 3109) + 3,
  });
  group.add(falling.mesh);

  return {
    group,
    boxes,
    falling,
    stats: {
      trees: { count: treePlace.length, triangles: Math.round(treeTriangles), canopy: canopy.length },
      bushes: { count: bushPlace.length, triangles: bushTriangles },
      leaves: { falling: falling.leaves.length, litter: litter.count, canopy: canopy.length },
    },
  };
}
