// Builds the kit room out of the loaded templates: floor, walls, props, nature, and the collision set
// that goes with them.
//
// Every piece keeps its modelled size — nothing here scales a clone. Wall boxes and the pillars' shafts
// come from the pieces' own geometry, so the gate lane and the walk over a pillar's debris both stay
// open. The set is the whole of the kit room's collision: nothing of the placeholder's sizes survives.

import * as THREE from 'three';
import { CFG } from '../config.js';
import { clearance, localBox, upperBox, worldBox } from './measure.js';
import { kitLayout } from './kitLayout.js';
import { createGroundFloor } from './floor.js';
import { xrayMaterial } from '../render/xray.js';
import { createHub } from './hub/index.js';

// Vertices below this height decide where the gate arch is solid: its posts stop a body, its lane has
// nothing under the lintel.
const ARCH_CLEAR_HEIGHT = 1.7;
// The broken pillar's debris spreads out below this; only what stands above it blocks.
const PILLAR_SHAFT = 0.8;

export function createKitRoom(templates, renderer) {
  const group = new THREE.Group();
  group.name = 'kit-room';

  const { width, depth } = CFG.room;
  const halfWidth = width / 2;
  const halfDepth = depth / 2;
  const { walls, props, nature } = kitLayout();
  const colliders = [];
  const missing = new Set();

  // `cover` marks a piece as something a body can hide behind: its material is cloned and patched so the
  // fragment dithers away where it covers the hero (see render/xray.js). Cloned because the kit shares one
  // material between every piece cut from it — patching the template would dissolve every wall at once.
  // The walls are patched too: the south wall used to be dropped wholesale when the camera swung behind
  // it, which took the room's back away for as long as the fight was down there. It stays now, and the
  // hero is seen through it instead.
  function place(entry, { castShadow = true, cover = false } = {}) {
    const template = templates[entry.name];
    if (!template) {
      if (!missing.has(entry.name)) console.warn(`kit room · no piece named "${entry.name}"`);
      missing.add(entry.name);
      return null;
    }
    const piece = template.clone(true);
    piece.position.set(entry.x ?? 0, entry.y ?? 0, entry.z ?? 0);
    piece.rotation.set(0, entry.rotY ?? 0, entry.rotZ ?? 0);
    piece.traverse((node) => {
      if (!node.isMesh) return;
      node.castShadow = castShadow;
      node.receiveShadow = true;
      if (!cover) return;
      node.material = Array.isArray(node.material)
        ? node.material.map((one) => xrayMaterial(one.clone()))
        : xrayMaterial(node.material.clone());
    });
    group.add(piece);
    return piece;
  }

  // A wall's run is where it sits along the wall; its depth decides how far out the body goes, so the
  // room-side face lands on the floor edge whatever the piece's model depth is.
  function placeWall(entry) {
    const template = templates[entry.name];
    if (!template) {
      place(entry);
      return;
    }
    const rotY = entry.rotY ?? 0;
    const shape = worldBox(localBox(template), 0, 0, rotY);
    let x = 0;
    let z = 0;
    if (entry.face === 'north') {
      x = entry.run;
      z = -halfDepth - shape.maxZ;
    } else if (entry.face === 'south') {
      // Turned to face into the room: its room-side face lands on the floor's south edge, and the rest of
      // the piece is outside it.
      x = entry.run;
      z = halfDepth - shape.minZ;
    } else if (entry.face === 'east') {
      x = halfWidth - shape.minX;
      z = entry.run;
    } else {
      x = -halfWidth - shape.maxX;
      z = entry.run;
    }

    // One course, so every piece casts: there is nothing stacked above the walls to keep out of the key
    // light's way any more.
    const piece = place({ ...entry, x, z }, { cover: true });
    if (!piece) return;

    if (entry.name === 'gate_arch') {
      const { spans } = clearance(template, ARCH_CLEAR_HEIGHT);
      for (const span of spans) {
        colliders.push({
          kind: 'wall',
          minX: x + span.min,
          maxX: x + span.max,
          minZ: z + shape.minZ,
          maxZ: z + shape.maxZ,
        });
      }
      return;
    }
    colliders.push({ kind: 'wall', ...worldBox(localBox(template), x, z, rotY) });
  }

  // The floor is one flush surface of ground texture, not a kit piece per cell: eighty flat-coloured
  // slabs of four different heights gave the room a hard 2 m grid. See world/floor.js.
  const floor = createGroundFloor(renderer);
  group.add(floor.group);
  // With the hub built, the summit's own turf and paving are the ground everywhere, rolling and curving
  // where this flat sheet and its straight cobble lane cannot: the sheet stays built but is not drawn.
  floor.group.visible = CFG.hub?.enabled === false;
  for (const wall of walls) placeWall(wall);
  for (const prop of props) {
    if (prop.fallen) {
      // Tipped onto its side: the whole length lies on the floor and blocks as one low box.
      const piece = place({ ...prop, rotZ: Math.PI / 2, y: 0.73 }, { cover: true });
      if (piece) {
        piece.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(piece);
        colliders.push({ kind: 'pillar', minX: box.min.x, maxX: box.max.x, minZ: box.min.z, maxZ: box.max.z });
      }
      continue;
    }
    place(prop, { cover: true });
    if (prop.name === 'pillar_broken' && templates.pillar_broken) {
      const shaft = upperBox(templates.pillar_broken, PILLAR_SHAFT);
      colliders.push({ kind: 'pillar', ...worldBox(shaft, prop.x, prop.z, prop.rotY ?? 0) });
    }
  }
  for (const piece of nature) place(piece, { castShadow: false, cover: true });

  // Phase 6: the summit, the rock under it, the grass's flowers, the trees and bushes, the rocks and the
  // path. The hub builds into this room's group — the room is rebuilt in place — and its collision joins
  // the room's own. It is joined again on every hub rebuild: a snapshot taken once kept the boxes of trees a
  // slider had since moved, standing as walls nobody could see.
  const roomBoxes = colliders.slice();
  const changeListeners = [];
  const hub = createHub();
  group.add(hub.group);
  function joinHub(hubBoxes) {
    colliders.length = 0;
    colliders.push(...roomBoxes, ...hubBoxes);
    for (const listener of changeListeners) listener();
  }
  joinHub(hub.boxes);
  hub.onChange(joinHub);

  const collision = {
    name: 'kit',
    boxes: colliders,
    // No box. The summit is open to walk: the portal stands to the north, and the rest of the ground is held
    // by the summit's own edge — the body is turned back at the lip, wherever the lip happens to be on that
    // bearing, and can go right up to it and look down.
    bounds: {
      // Half a metre in from the outline: on the lip's roll, past where the turf starts to fall, so the body
      // can look straight down. It was 1.3 m, which stopped it on open, level-looking turf.
      edge: (theta) => hub.edgeRadius(theta) - 0.55,
    },
    floor: { minX: -halfWidth, maxX: halfWidth, minZ: -halfDepth, maxZ: halfDepth },
    spawn: CFG.players[0]?.spawn ?? { x: 0, z: 1 },
  };

  return {
    group,
    floor,
    collision,
    colliders,
    hub,
    // `listener()` runs whenever the collision set changes under the room: a hub rebuild moved its trees.
    onChange(listener) {
      changeListeners.push(listener);
    },
    // Called once a frame. There is nothing here to turn or show any more: the walls are one course and
    // the gates are gone. The south wall is never dropped — the see-through cover in render/xray.js is
    // what keeps a body at the back of the room readable when the camera is behind that wall.
    update(dt) {
      hub.update(dt);
    },
  };
}
