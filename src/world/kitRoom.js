// Builds the kit room out of the loaded templates: floor, walls, props, nature, and the collision set
// that goes with them.
//
// Every piece keeps its modelled size — nothing here scales a clone. Wall boxes and the pillars' shafts
// come from the pieces' own geometry, so the gate lane and the walk over a pillar's debris both stay
// open. The set is the whole of the kit room's collision: nothing of the placeholder's sizes survives.

import * as THREE from 'three';
import { CFG, PALETTE } from '../config.js';
import { toonMaterial } from '../render/toon.js';
import { clearance, localBox, upperBox, worldBox } from './measure.js';
import { kitLayout } from './kitLayout.js';

// Vertices below this height decide where the gate arch is solid: its posts stop a body, its lane has
// nothing under the lintel.
const ARCH_CLEAR_HEIGHT = 1.7;
// The broken pillar's debris spreads out below this; only what stands above it blocks.
const PILLAR_SHAFT = 0.8;

export function createKitRoom(templates) {
  const group = new THREE.Group();
  group.name = 'kit-room';

  const { width, depth } = CFG.room;
  const halfWidth = width / 2;
  const halfDepth = depth / 2;
  const { floor, walls, props, nature } = kitLayout();
  const colliders = [];
  const missing = new Set();

  function place(entry, { castShadow = true } = {}) {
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
    } else if (entry.face === 'east') {
      x = halfWidth - shape.minX;
      z = entry.run;
    } else {
      x = -halfWidth - shape.maxX;
      z = entry.run;
    }

    if (!place({ ...entry, x, z })) return;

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

  for (const tile of floor) place(tile, { castShadow: false });
  for (const wall of walls) placeWall(wall);
  for (const prop of props) {
    if (prop.fallen) {
      // Tipped onto its side: the whole length lies on the floor and blocks as one low box.
      const piece = place({ ...prop, rotZ: Math.PI / 2, y: 0.73 });
      if (piece) {
        piece.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(piece);
        colliders.push({ kind: 'pillar', minX: box.min.x, maxX: box.max.x, minZ: box.min.z, maxZ: box.max.z });
      }
      continue;
    }
    place(prop);
    if (prop.name === 'pillar_broken' && templates.pillar_broken) {
      const shaft = upperBox(templates.pillar_broken, PILLAR_SHAFT);
      colliders.push({ kind: 'pillar', ...worldBox(shaft, prop.x, prop.z, prop.rotY ?? 0) });
    }
  }
  for (const piece of nature) place(piece, { castShadow: false });

  // The ground the nature stands on, north of the ledge and out past the walls. It stops at the south
  // edge, where the floor falls away into the void.
  // Level with the floor's underside, not its surface: the tiles' own bottoms reach -0.02, so a plane
  // any higher would flicker through them.
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(80, 38), toonMaterial(PALETTE.room.apron));
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(0, -0.05, -11);
  apron.receiveShadow = true;
  group.add(apron);

  const voidPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 400),
    new THREE.MeshBasicMaterial({ color: PALETTE.room.void }),
  );
  voidPlane.rotation.x = -Math.PI / 2;
  voidPlane.position.set(0, -4, 40);
  group.add(voidPlane);

  const collision = {
    name: 'kit',
    boxes: colliders,
    // The apron has an edge as well: past it the body would walk on nothing, so it is held short of
    // the ground plane's rim. The south side stays open — that is the void.
    bounds: { x: 39, north: -29 },
    floor: { minX: -halfWidth, maxX: halfWidth, minZ: -halfDepth, maxZ: halfDepth },
    voidEdge: { z: halfDepth },
    spawn: CFG.players[0]?.spawn ?? { x: 0, z: 1 },
  };

  return { group, collision, colliders };
}
