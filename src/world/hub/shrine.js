// The shrine round the portal and the path up to it.
//
// After the hub reference, asset by asset as its sheet draws them (blocks.js paints the stone): a cobbled
// forecourt at the door and a cobbled path up to it from the front lip; the arch gate of chunky blocks and
// proud voussoirs with a brass band round the opening, lower walls either side of it carrying a brass-capped
// pilaster and a crimson banner each; a curtain of block walls hugging the rim, stepped near the door and
// breaking down toward the ends; obelisk posts where the curtain breaks; stepped pedestal braziers; small
// grave markers along the path; a hooded statue on its plinth watching the path; rubble and broken walls on
// the rim. Where everything stands comes from layout.js, which the ground, the grass and the flowers read
// too, so the stones are level, bare of blades and walked round where they block.

import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { heightAt } from './groundShape.js';
import {
  shrine, shrineWalls, pathRoute, landmark, pathDistance, slabSpots, overlook, markerSpots, statueSpot, bannerPosts,
  portalSpot, obeliskSpots, rubbleSpots, kitPropSpots,
} from './layout.js';
import { LAB_SCHEMES } from './lab/palettes.js';
import { createRuinTower, createStoneMaterial, createTrimMaterial } from './lab/stone.js';
import { createBanner, createFire, createPlaza, labCreatePath } from './lab/props.js';
import { CFG, portalFootprint } from '../../config.js';
import { mulberry32 } from './lab/util.js';
import { createRockGeometry, mergeRockGeometries } from './rocks.js';
import { xrayMaterial } from '../../render/xray.js';
import { triangleCount } from './look.js';
import { createFlagstones } from './flagstones.js';
import { withKitModel, withKitInstances } from './models.js';
import { toonRamp } from '../../render/toon.js';
import {
  slateBlock, slateWallParts, slatePillarParts, slateObeliskParts, slateBrazierParts, slateGateParts, slateMesh,
  slateBrassMesh, paintSlate,
} from './blocks.js';

const groundAt = (x, z) => heightAt(x, z) ?? 0;

// The banners' cloth and the old landmark's stone still come from the lab; the banner is crimson with a gold
// sigil, as the sheet's.
export const SHRINE_SCHEME = {
  ...LAB_SCHEMES.meadowDusk,
  stone: { light: '#58627a', dark: '#222b40', top: '#dcdbe6', bottom: '#8f96b8', moss: '#4a5a2c' },
  banner: { field: '#782131', sigil: '#d0a050', border: '#b8863e' },
  paving: { stone: '#6c7184', light: '#a7a9b6', mortar: '#1C1E24' },
};

// The path's flagstones as one painted surface: the reference's own flagstones, re-painted as a seamless
// top-down texture (island-kit/tex/path_flagstones.png), laid in world space so the stones run continuously
// across the path and the forecourt whatever their outline. `onReady` runs once the image has loaded; a
// missing file leaves the material as plain joints.
const PATH_TEXTURE = 'island-kit/tex/path_flagstones.png';
function createFlagstoneMaterial(onReady) {
  // A shade darker and cooler than the painting itself: the reference's path is dusk slate, not daylight grey.
  const material = new THREE.MeshToonMaterial({ color: '#B4B2C6', gradientMap: toonRamp() });
  material.name = 'hub-flagstone-paint';
  const uniforms = { uPathMap: { value: null }, uPathScale: { value: 1 / 4.5 } };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPathXZ;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvPathXZ = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uPathMap;\nuniform float uPathScale;\nvarying vec2 vPathXZ;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= texture2D( uPathMap, vPathXZ * uPathScale ).rgb;');
  };
  material.customProgramCacheKey = () => 'hub-flagstone-paint';
  if (typeof window === 'undefined' || typeof Image === 'undefined') return material;
  new THREE.TextureLoader().load(PATH_TEXTURE, (texture) => {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    uniforms.uPathMap.value = texture;
    onReady();
  }, undefined, () => {});
  return material;
}

// A wall's collision: boxes a metre apart along its length, so a wall turned off the axes is still met
// where it stands rather than by one big square round it.
function wallBoxes(wall, thickness) {
  const boxes = [];
  const along = { x: Math.cos(wall.rotY), z: -Math.sin(wall.rotY) };
  const steps = Math.max(1, Math.round(wall.length / 0.8));
  const half = Math.max(0.4, thickness / 2 + 0.05);
  for (let i = 0; i <= steps; i += 1) {
    const s = (i / steps - 0.5) * (wall.length - 0.4);
    const x = wall.x + along.x * s;
    const z = wall.z + along.z * s;
    boxes.push({ kind: 'wall', minX: x - half, maxX: x + half, minZ: z - half, maxZ: z + half });
  }
  return boxes;
}

// The path's centre line's x at a given z, for turning the markers toward it.
function pathCentreX(z) {
  let best = null;
  for (const p of pathRoute()) if (!best || Math.abs(p.z - z) < Math.abs(best.z - z)) best = p;
  return best ? best.x : 0;
}

const boxAround = (x, z, half, kind = 'wall') => ({ kind, minX: x - half, maxX: x + half, minZ: z - half, maxZ: z + half });

// Moves a piece's parts from its own frame (base at the origin, length along +x) into the world.
function placeParts(parts, x, y, z, rotY = 0, scale = 1) {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, 0)),
    new THREE.Vector3(scale, scale, scale),
  );
  for (const g of parts) g.applyMatrix4(m);
  return parts;
}

// One grave marker, base at the origin, face toward +z: a gold-edged plinth, an upright and a stepped cap
// ('cap'), or the sheet's obelisk ('tall').
function markerParts(kind, rng) {
  if (kind === 'tall') return slateObeliskParts({ width: 0.42, height: 1.25, seed: Math.floor(rng() * 1000) });
  return [
    slateBlock(0.6, 0.18, 0.5, 0, 0.09, 0, rng, { gold: 1.4 }),
    slateBlock(0.42, 0.6, 0.32, 0, 0.18 + 0.3, 0, rng),
    slateBlock(0.54, 0.13, 0.42, 0, 0.78 + 0.065, 0, rng, { gold: 1.2, chips: false }),
    slateBlock(0.3, 0.12, 0.22, 0, 0.91 + 0.06, 0, rng, { chips: false }),
  ];
}

// A hooded figure in robes on a two-step plinth: the stand-in until the Tripo statue (island-kit B18) loads.
function statueParts(rng) {
  const parts = [
    slateBlock(1.1, 0.26, 1.1, 0, 0.13, 0, rng, { gold: 1.3 }),
    slateBlock(0.86, 0.3, 0.86, 0, 0.26 + 0.15, 0, rng),
  ];
  const profile = [
    [0.0, 0], [0.36, 0], [0.34, 0.25], [0.3, 0.7], [0.27, 1.1], [0.25, 1.3], [0.2, 1.42],
    [0.16, 1.48], [0.18, 1.56], [0.18, 1.7], [0.14, 1.82], [0.07, 1.9], [0.0, 1.93],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const robe = new THREE.LatheGeometry(profile, 10);
  robe.scale(1, 1, 0.8);
  robe.translate(0, 0.56, 0);
  robe.deleteAttribute('uv');
  parts.push(paintSlate(robe, rng, { gold: 0.5 }));
  return parts;
}

export function createShrine({ rockMaterial }) {
  const group = new THREE.Group();
  group.name = 'hub-shrine';
  const scheme = SHRINE_SCHEME;
  const labMaterials = {
    stone: xrayMaterial(createStoneMaterial(scheme)),
    trim: xrayMaterial(createTrimMaterial(scheme)),
  };
  // The flat paving under the cobbles is their joints' dark grey until the painted flagstones have loaded,
  // and then it is the path itself and the separate cobbles stand down.
  const paving = xrayMaterial(new THREE.MeshToonMaterial({ color: scheme.paving.mortar, gradientMap: toonRamp() }));
  paving.name = 'hub-mortar';
  let cobbles = null;
  const painted = xrayMaterial(createFlagstoneMaterial(() => {
    for (const mesh of [path?.mesh, court?.mesh]) if (mesh) mesh.material = painted;
    if (cobbles) cobbles.visible = false;
  }));
  const boxes = [];
  const s = shrine();
  let triangles = 0;
  const own = (object) => {
    object.traverse((node) => {
      if (!node.isMesh) return;
      node.userData.ownMaterial = true;
      triangles += triangleCount(node.geometry);
    });
    group.add(object);
  };
  // Painted blocks go into one mesh per kind of piece, so a piece's island-kit model can take its place when
  // the file has loaded; the brass the same.
  const stone = [];
  const brass = [];
  const gateStone = [];
  const gateBrass = [];
  const curtainStone = [];
  const brazierStone = [];
  const brazierBrass = [];
  const obeliskStone = [];
  const postStone = [];
  const kitPosts = [];
  const kitWalls = [];
  const kitSigns = [];
  const capStone = [];
  const kitCaps = [];
  const kitBraziers = [];
  const placement = (x, y, z, rotY = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, 0)),
    new THREE.Vector3(sx, sy, sz),
  );

  // The forecourt and the path into it.
  const path = labCreatePath({ points: pathRoute(), width: s.pathWidth, heightFn: groundAt, lift: 0.035, material: paving, seed: 6607 });
  path.mesh.name = 'hub-path';
  own(path.mesh);
  const court = createPlaza({ center: { x: s.x, z: s.z }, radius: s.radius, heightFn: groundAt, lift: 0.045, material: paving, seed: 4 });
  court.mesh.name = 'hub-court';
  own(court.mesh);
  const flagstones = createFlagstones();
  flagstones.mesh.material = xrayMaterial(flagstones.mesh.material);
  own(flagstones.mesh);
  cobbles = flagstones.mesh;
  const look = overlook();
  if (look.enabled) {
    const landing = createPlaza({ center: { x: look.x, z: look.z }, radius: look.radius, heightFn: groundAt, lift: 0.045, material: paving, seed: 9 });
    landing.mesh.name = 'hub-overlook';
    own(landing.mesh);
  }

  // The portal's stone, when the hub draws it (CFG.portal.frame 'hub'): the arch gate round the portal's
  // own opening, so the water (world/portal.js) fills it; then a lower wall either side of it, out to where
  // the curtain starts. The portal's collision is its footprint's, which spans all three.
  const door = portalSpot();
  if (CFG.portal?.frame === 'hub') {
    const foot = portalFootprint();
    const opening = foot.laneHalf * 2;
    const pierW = 2.0;
    const doorY = groundAt(door.x, door.z);
    const gate = slateGateParts({ opening, crown: foot.crown, depth: foot.depth, pierW, height: 8.6, seed: 5 });
    gateStone.push(...placeParts(gate.parts, door.x, doorY, door.z));
    gateBrass.push(...placeParts(gate.brass, door.x, doorY, door.z));
    for (const side of [-1, 1]) {
      const inner = opening / 2 + pierW - 0.1;
      const outer = foot.halfWidth + 0.4;
      const length = outer - inner;
      const x = door.x + side * (inner + length / 2);
      // Stepped: the end against the gate stands a course taller (the wall's +x end, turned for the west side).
      const parts = slateWallParts({ length, height: 5.4, thickness: 2.0, seed: 300 + side, step: 0.5 });
      gateStone.push(...placeParts(parts, x, doorY, door.z, side < 0 ? 0 : Math.PI));
    }
  }

  // The masonry the portal is set into: a tall stepped wall either side of the frame, a little behind it,
  // standing over the banners as the reference's does (island-kit wall_plain, stretched up).
  if (CFG.portal?.frame === 'hub') {
    // As tall as the arch's top and wider than the opening, as the reference's door stands in its wall.
    // Two courses of the wall model stacked rather than one stretched, so the blocks keep their shape.
    for (const side of [-1, 1]) {
      const x = door.x + side * 6.9;
      const z = door.z - 0.4;
      const y = groundAt(x, z);
      kitWalls.push(placement(x, y, z, side < 0 ? 0 : Math.PI, 1.1, 1.45, 2.2));
      kitWalls.push(placement(x + side * 0.25, y + 1.45 * 3.07 - 0.15, z - 0.1, side < 0 ? Math.PI : 0, 1.0, 1.35, 2.0));
    }
  }

  // The curtain round the gate and the ruins on the rim: stepped where they stand by the door, broken down
  // toward the ends.
  for (const wall of shrineWalls()) {
    const ruined = wall.style === 'ruined';
    const thickness = ruined ? 0.95 : 1.1;
    const parts = slateWallParts({ length: wall.length, height: wall.height, thickness, seed: wall.seed, step: ruined ? 0 : 0.45, ruin: ruined ? 0.45 : 0.08 });
    const y = groundAt(wall.x, wall.z);
    curtainStone.push(...placeParts(parts, wall.x, y, wall.z, wall.rotY));
    // The sheet's wall without its banner (island-kit wall_plain, 4 m long, 3.07 m tall) along the run:
    // taller by the door, lower where the curtain breaks down. A run taller than about a course and a half
    // is two courses stacked, the upper one turned round, so the blocks keep their shape instead of being
    // stretched; a tall run is thicker too.
    const courses = wall.height > 4.6 ? 2 : 1;
    const course = wall.height / courses;
    const deep = (ruined ? 0.85 : 1) * (1 + Math.max(0, wall.height - 3.2) * 0.12);
    for (let k = 0; k < courses; k += 1) {
      const lift = k * (course - 0.12);
      const turn = k % 2 ? Math.PI : 0;
      kitWalls.push(placement(wall.x, y + lift, wall.z, wall.rotY + turn, wall.length / 4, course / 3.07, deep * (k ? 0.92 : 1)));
    }
    boxes.push(...wallBoxes(wall, thickness));
  }

  // The banner pilasters against the lower walls, a crimson banner hanging from each.
  const banners = [];
  for (const post of bannerPosts()) {
    const pillar = slatePillarParts({ width: post.width, height: post.height, seed: 61 + post.side });
    const y = groundAt(post.x, post.z);
    gateStone.push(...placeParts(pillar.parts, post.x, y, post.z));
    gateBrass.push(...placeParts(pillar.brass, post.x, y, post.z));
    boxes.push(boxAround(post.x, post.z, post.width / 2 + 0.1));
    const banner = createBanner({ width: 0.8, height: 2.8, seed: 7 + post.side, scheme, materials: labMaterials });
    banner.group.position.set(post.x, y + pillar.topY - 0.7, post.z + post.width / 2 + 0.06);
    own(banner.group);
    banners.push(banner);
  }

  // The braziers: the sheet's stepped pedestal and stone bowl, coals and a live flame, at the room's brazier
  // spots. Their light is the room's own point light (lights/lights.js), so the fire carries none.
  const braziers = [];
  for (const [i, spot] of (CFG.room?.braziers ?? []).entries()) {
    const pedestal = slateBrazierParts({ seed: 30 + i });
    const y = groundAt(spot.x, spot.z);
    brazierStone.push(...placeParts(pedestal.parts, spot.x, y, spot.z));
    brazierBrass.push(...placeParts(pedestal.brass, spot.x, y, spot.z));
    const coals = new THREE.Mesh(new THREE.CircleGeometry(0.34, 14), new THREE.MeshBasicMaterial({ color: '#ff7a2a' }));
    coals.rotation.x = -Math.PI / 2;
    coals.position.set(spot.x, y + pedestal.coalsY, spot.z);
    own(coals);
    const fire = createFire({ size: 0.5, seed: 30 + i, light: false });
    fire.group.position.set(spot.x, y + pedestal.coalsY - 0.02, spot.z);
    own(fire.group);
    braziers.push(fire);
    kitBraziers.push({ matrix: placement(spot.x, y, spot.z, 0.3 * i, 1.6, 1.6, 1.6), coals, fire, y });
    boxes.push(boxAround(spot.x, spot.z, 0.5, 'prop'));
  }

  // The obelisk posts where the curtain breaks.
  for (const post of obeliskSpots()) {
    const parts = slateObeliskParts({ width: post.width * 1.2, height: post.height, seed: post.seed });
    postStone.push(...placeParts(parts, post.x, groundAt(post.x, post.z), post.z, post.seed));
    // The sheet's pillar (island-kit pillar) stands here once it has loaded, its banner toward the path.
    kitPosts.push(placement(post.x, groundAt(post.x, post.z), post.z, Math.atan2(-post.x, 6), 1.35, 1.35, 1.35));
    boxes.push(boxAround(post.x, post.z, post.width / 2 + 0.15));
  }

  // Rubble: a pile of tumbled blocks at each ruined wall's foot.
  const rng = mulberry32(7717);
  for (const spot of rubbleSpots()) {
    const n = 5 + Math.floor(rng() * 4);
    for (let k = 0; k < n; k += 1) {
      const size = (0.32 + rng() * 0.38) * spot.size;
      const a = rng() * Math.PI * 2;
      const r = rng() * 0.8 * spot.size;
      const x = spot.x + Math.cos(a) * r;
      const z = spot.z + Math.sin(a) * r;
      const lift = k > n - 3 ? size * 0.5 : 0;
      stone.push(slateBlock(size * (1 + rng() * 0.5), size * (0.75 + rng() * 0.35), size * (0.85 + rng() * 0.4), x, groundAt(x, z) + size * 0.36 + lift, z, rng, {
        rx: (rng() - 0.5) * 0.5, rz: (rng() - 0.5) * 0.5, ry: rng() * Math.PI,
      }));
    }
  }

  // The island kit's wooden props (Tripo models): nothing stands in for them, they appear when they load.
  for (const prop of kitPropSpots()) {
    boxes.push(boxAround(prop.x, prop.z, prop.size * 0.45, 'prop'));
    withKitModel(prop.name, (model) => {
      model.position.set(prop.x, groundAt(prop.x, prop.z), prop.z);
      model.rotation.y = prop.yaw;
      model.name = `hub-${prop.name}`;
      group.add(model);
    });
  }

  // The grave markers, turned to face the path, a little toward the front of the summit, knocked off true.
  const markers = markerSpots();
  const markerRng = mulberry32(3391);
  for (const spot of markers) {
    const yaw = Math.atan2(-Math.sign(spot.x - pathCentreX(spot.z)), 0.7) + spot.yaw;
    const parts = markerParts(spot.kind, markerRng);
    if (spot.kind === 'tall') {
      // The sheet's marker stone (island-kit sign), its stand-in kept until it loads.
      obeliskStone.push(...placeParts(parts, spot.x, groundAt(spot.x, spot.z) - 0.04, spot.z, yaw, spot.scale));
      kitSigns.push(placement(spot.x, groundAt(spot.x, spot.z) - 0.04, spot.z, yaw, spot.scale * 1.3, spot.scale * 1.3, spot.scale * 1.3));
    } else {
      // The reference's cap-stone marker (island-kit marker_cap), its stand-in kept until it loads.
      capStone.push(...placeParts(parts, spot.x, groundAt(spot.x, spot.z) - 0.04, spot.z, yaw, spot.scale));
      kitCaps.push(placement(spot.x, groundAt(spot.x, spot.z) - 0.04, spot.z, yaw, spot.scale * 1.3, spot.scale * 1.3, spot.scale * 1.3));
    }
    boxes.push(boxAround(spot.x, spot.z, 0.28 * spot.scale, 'prop'));
  }

  // The shrine's stone and brass, one mesh per kind of piece.
  const meshOf = (parts, name, brassParts = []) => {
    const out = [];
    if (parts.length) out.push(slateMesh(parts, name));
    const b = slateBrassMesh(brassParts, `${name}-brass`);
    if (b) out.push(b);
    out.forEach(own);
    return out;
  };
  meshOf(stone, 'hub-shrine-stone', brass);
  const gateMeshes = meshOf(gateStone, 'hub-gate-stone', gateBrass);
  const curtainMeshes = meshOf(curtainStone, 'hub-curtain-stone');
  const brazierMeshes = meshOf(brazierStone, 'hub-brazier-stone', brazierBrass);
  const signMeshes = meshOf(obeliskStone, 'hub-sign-stone');
  const postMeshes = meshOf(postStone, 'hub-post-stone');
  const capMeshes = meshOf(capStone, 'hub-cap-stone');
  const retire = (meshes) => meshes.forEach((m) => { m.visible = false; });

  // The island kit's models take the place of the stand-ins as they load (models.js).
  if (CFG.portal?.frame === 'hub') {
    const frame = CFG.portal.frameModel ?? {};
    withKitModel(frame.name ?? 'portal_frame', (model) => {
      model.name = 'hub-portal-frame';
      model.scale.setScalar(Number(frame.scale ?? 1));
      model.position.set(door.x + Number(frame.offsetX ?? 0), groundAt(door.x, door.z), door.z);
      group.add(model);
      retire(gateMeshes);
      for (const banner of banners) banner.group.visible = false;
    });
  }
  withKitInstances('wall_plain', kitWalls, (walls) => {
    group.add(walls);
    retire(curtainMeshes);
  });
  withKitInstances('marker_cap', kitCaps, (caps) => {
    group.add(caps);
    retire(capMeshes);
  });
  withKitInstances('pillar', kitPosts, (posts) => {
    group.add(posts);
    retire(postMeshes);
  });
  withKitInstances('sign', kitSigns, (signs) => {
    group.add(signs);
    retire(signMeshes);
  });
  withKitInstances('brazier_lit', kitBraziers.map((b) => b.matrix), (pedestals) => {
    group.add(pedestals);
    retire(brazierMeshes);
    // The model's bowl sits lower than the stand-in's: the coals and the flame go down into it.
    for (const b of kitBraziers) {
      b.coals.position.y = b.y + 1.64;
      b.fire.group.position.y = b.y + 1.6;
    }
  });

  // The statue: the island kit's Tripo model (B18) once it has loaded, the code stand-in until then.
  const statue = statueSpot();
  if (statue.enabled) {
    const standIn = slateMesh(statueParts(mulberry32(71)), 'hub-statue');
    standIn.position.set(statue.x, groundAt(statue.x, statue.z), statue.z);
    standIn.rotation.y = statue.yaw;
    standIn.scale.setScalar(statue.scale / 1.35);
    own(standIn);
    boxes.push(boxAround(statue.x, statue.z, 0.45 * statue.scale, 'prop'));
    withKitModel('statue', (model) => {
      if (standIn.parent !== group) return;
      model.name = 'hub-statue';
      model.position.copy(standIn.position);
      model.rotation.copy(standIn.rotation);
      // The reference's statue stands about half the door's height on its plinth.
      model.scale.setScalar(statue.scale);
      group.add(model);
      group.remove(standIn);
      standIn.geometry.dispose();
    });
  }

  // The old landmark, if a look turns it back on.
  const mark = landmark();
  if (mark.enabled) {
    const tower = createRuinTower({ width: mark.width, height: mark.height, seed: mark.seed, scheme, materials: labMaterials });
    tower.position.set(mark.x, groundAt(mark.x, mark.z), mark.z);
    tower.rotation.y = 0.35;
    own(tower);
    boxes.push(boxAround(mark.x, mark.z, mark.width / 2 + 0.1));
  }

  // Broken slabs, half sunk, in the boulders' own stone: one mesh.
  const slabs = slabSpots();
  if (slabs.length && rockMaterial) {
    const parts = slabs.map((spot, i) => {
      const geometry = createRockGeometry({ seed: 900 + i * 13, shape: 'slab', size: spot.size });
      const matrix = new THREE.Matrix4().compose(
        new THREE.Vector3(spot.x, groundAt(spot.x, spot.z) - spot.size * 0.12, spot.z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(spot.tilt, spot.yaw, spot.tilt * 0.6)),
        new THREE.Vector3(1, 1, 1),
      );
      return { geometry, matrix };
    });
    const mesh = new THREE.Mesh(mergeRockGeometries(parts), rockMaterial);
    mesh.name = 'hub-slabs';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    triangles += triangleCount(mesh.geometry);
    group.add(mesh);
  }

  return {
    group,
    boxes,
    banners,
    braziers,
    pathDistance,
    stats: { triangles, walls: shrineWalls().length, slabs: slabs.length, markers: markers.length, court: s.radius, landmark: mark.enabled },
  };
}
