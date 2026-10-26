// The room's floor: one flat, flush surface of seamless ground textures.
//
// It used to be one kit piece per cell — 80 slabs of flat colour, each a different height (the grass
// tile stands 0.32 m proud, the slate 0.06) with a lit side face at every border. That is what read as a
// hard grid: 2 m of one shade, a step, 2 m of another. Here the floor is three coplanar quads at y = 0
// (grass, the cobble walkway, grass), carrying the seamless tiled textures in assets/ground/tiled/,
// sampled in world space so the texture runs on across cell borders instead of restarting at each one.
// Nothing overlaps, so nothing z-fights, and there is not one step anywhere: the surface is flush.
//
// Two materials, so two draw calls for the whole floor where the kit took eighty.

import * as THREE from 'three';
import { CFG, PALETTE } from '../config.js';
import { toonMaterial } from '../render/toon.js';
import { floorPlan } from './floorPlan.js';

const FLOOR_TEX_DIR = 'ground/tiled';

function loadFloorTexture(loader, file, renderer) {
  return loader.loadAsync(`assets/${FLOOR_TEX_DIR}/${file}`).then((texture) => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    // A floor is seen at a grazing angle at the room's far edge, where a plain mip chain smears it flat.
    texture.anisotropy = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() ?? 8);
    return texture;
  });
}

// The grass and cobble files, loaded once and shared: the floor and the summit's turf (hub/ground.js) draw
// the same grass, so the tiling runs on past the floor's edge to the lip instead of stopping at the room.
const floorTextures = { grass: null, cobble: null, promise: null };

export function loadFloorTextures(renderer) {
  if (!floorTextures.promise) {
    const loader = new THREE.TextureLoader();
    floorTextures.promise = Promise.all([
      loadFloorTexture(loader, 'grass.png', renderer),
      loadFloorTexture(loader, 'cobblestone.png', renderer),
    ]).then(([grass, cobble]) => {
      floorTextures.grass = grass;
      floorTextures.cobble = cobble;
      return floorTextures;
    });
  }
  return floorTextures.promise;
}

// One horizontal quad, counter-clockwise from above, its uv in texture repeats: `metres` is how much
// ground one repeat covers.
function quad(shape, x0, z0, x1, z1, y, metres) {
  const base = shape.positions.length / 3;
  shape.positions.push(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1);
  shape.uvs.push(x0 / metres, z0 / metres, x1 / metres, z0 / metres, x1 / metres, z1 / metres, x0 / metres, z1 / metres);
  shape.indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
}

export function createGroundFloor(renderer) {
  const group = new THREE.Group();
  group.name = 'floor';

  const lane = floorPlan().lane;

  // The flat colours show until the textures arrive, so the room is never a hole for a frame.
  const grassMaterial = toonMaterial(PALETTE.room.floor);
  const cobbleMaterial = toonMaterial(PALETTE.room.floor);
  // Settles once the textures are in (or have failed), so the page can stay covered until the floor is
  // drawn in its own grass rather than in the flat stand-in colour.
  const ready = loadFloorTextures(renderer)
    .then(({ grass, cobble }) => {
      // White, because the file's own colour is the floor's colour; nothing is tinted on top of it.
      grassMaterial.map = grass;
      grassMaterial.color.set(0xffffff);
      grassMaterial.needsUpdate = true;
      cobbleMaterial.map = cobble;
      cobbleMaterial.color.set(0xffffff);
      cobbleMaterial.needsUpdate = true;
    })
    .catch((error) => console.warn(`floor · ground textures did not load · ${error.message}`));

  function build() {
    const current = floorPlan(CFG.floor.metres);
    const metres = current.metres;
    const shape = { positions: [], uvs: [], indices: [] };
    quad(shape, current.grass[0].x0, current.grass[0].z0, current.grass[0].x1, current.grass[0].z1, 0, metres);
    const grassWest = shape.indices.length;
    quad(shape, current.walkway.x0, current.walkway.z0, current.walkway.x1, current.walkway.z1, 0, metres);
    const walkway = shape.indices.length;
    quad(shape, current.grass[1].x0, current.grass[1].z0, current.grass[1].x1, current.grass[1].z1, 0, metres);
    const grassEast = shape.indices.length;

    // The south edge is the only one in sight: the other three stand behind a wall or the apron. Its
    // face looks south, into the camera, so the floor reads as a cut of ground rather than a sheet.
    const cut = current.skirt;
    const skirt = shape.positions.length / 3;
    shape.positions.push(cut.x0, cut.y0, cut.z, cut.x1, cut.y0, cut.z, cut.x1, cut.y1, cut.z, cut.x0, cut.y1, cut.z);
    shape.uvs.push(
      cut.x0 / metres, 0,
      cut.x1 / metres, 0,
      cut.x1 / metres, (cut.y0 - cut.y1) / metres,
      cut.x0 / metres, (cut.y0 - cut.y1) / metres,
    );
    shape.indices.push(skirt, skirt + 2, skirt + 1, skirt, skirt + 3, skirt + 2);
    const skirtEnd = shape.indices.length;

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(shape.positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(shape.uvs, 2));
    geometry.setIndex(shape.indices);
    const normals = new Float32Array(shape.positions.length);
    for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
    for (let i = skirt * 3; i < normals.length; i += 3) {
      normals[i] = 0;
      normals[i + 2] = 1;
    }
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    // One geometry, two materials: the walkway is its own group, so the floor is drawn in two calls.
    geometry.addGroup(0, grassWest, 0);
    geometry.addGroup(grassWest, walkway - grassWest, 1);
    geometry.addGroup(walkway, grassEast - walkway, 0);
    geometry.addGroup(grassEast, skirtEnd - grassEast, 0);
    geometry.computeBoundingSphere();
    return geometry;
  }

  const mesh = new THREE.Mesh(build(), [grassMaterial, cobbleMaterial]);
  mesh.name = 'floor-surface';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  group.add(mesh);

  // The apron the nature stands on carries the same grass as the floor. It used to be flat earth, which
  // meant the blade layer could only ever end at a hard ring of bare ground; on grass, the blades fade
  // into the ground texture they were standing on and the field has no edge to see.
  //
  // It runs out to the same rim on all four sides now, not just to the north: the room used to stand on
  // the apron's south edge with the void behind it, so the floor looked like the bottom of the world.
  // Centred, the ground carries on behind the camera and the room sits in the middle of the field.
  function buildApron() {
    const current = floorPlan(CFG.floor.metres);
    const shape = { positions: [], uvs: [], indices: [] };
    const rim = {
      x: Number(CFG.room.apron?.x) + 1 || 40,
      north: Number(CFG.room.apron?.north) - 1 || -30,
      south: Number(CFG.room.apron?.south) + 1 || 30,
    };
    quad(shape, -rim.x, rim.north, rim.x, rim.south, -0.05, current.metres);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(shape.positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(shape.uvs, 2));
    geometry.setIndex(shape.indices);
    const normals = new Float32Array(shape.positions.length);
    for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.computeBoundingSphere();
    return geometry;
  }

  // Phase 6: the summit's own ground (src/world/hub/ground.js) is the outside surface now, so the flat
  // apron plane is only built when the hub is switched off. Left on, it would be a 39 by 29 m sheet lying
  // across the cliff and the depths.
  const apron = CFG.hub?.enabled === false ? new THREE.Mesh(buildApron(), grassMaterial) : null;
  if (apron) {
    apron.name = 'apron';
    apron.receiveShadow = true;
    group.add(apron);
  }

  // The ground texture's scale is a look control, so a change rebuilds the uv span and nothing else.
  let metres = CFG.floor.metres;
  return {
    group,
    ready,
    mesh: () => mesh,
    apron: () => apron,
    get lane() {
      return lane;
    },
    // Called once a frame: picks up a change of the texture scale.
    update() {
      if (CFG.floor.metres === metres) return;
      metres = CFG.floor.metres;
      mesh.geometry.dispose();
      mesh.geometry = build();
      if (apron) {
        apron.geometry.dispose();
        apron.geometry = buildApron();
      }
    },
  };
}
