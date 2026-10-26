// The training ground, and the portal standing in its north wall.
//
// There used to be a second world behind that portal — a battleground of hills with wood scattered over
// it, sampled the moment a body crossed. It is gone. The portal goes nowhere for now: the arch still
// stands in the gate, its surface still flows, and its stone still collides, but there is no crossing to
// make and nothing to press.
//
// What is left is the one world the page has always stood in, so this module has shrunk to three jobs:
// stand the arch in the gate, keep its stone in the room's collision set, and hand the blade layer the
// room's own ground.
//
// The stone is added to the room's set rather than written into it, so rooms.js never learns a portal
// exists; and the set is rebuilt every time the room selects one, because the kit arrives after
// everything else and replaces the blockout's boxes wholesale.

import { CFG } from '../config.js';
import { createPortal } from './portal.js';
import { setRoomCollision } from './collide.js';
import { sampleBlades } from './grassPatch.js';
import { windBlockers } from './wind.js';
import { useHubWind } from './hub/windlink.js';
import { heightAt } from './hub/groundShape.js';

export function createWorlds({ scene, rooms, grass, dummies }) {
  const portal = createPortal({
    x: CFG.portal.x,
    z: CFG.portal.z,
    rotY: 0,
    label: 'portal',
    ground: 0,
  });
  scene.add(portal.group);

  // What the blade layer samples: the room's grass cells and the apron outside its walls. It is handed in
  // as a region so grass.js never reads a collision set — the lee behind the walls is baked here. It reads
  // the live set, which is rebuilt whenever a gate turns, so an open gate lets the wind through the doorway.
  const ROOM_REGION = {
    name: 'training',
    settings: () => CFG.grass,
    sample: (count) => sampleBlades(count),
    blockers: () =>
      windBlockers({
        boxes: roomCollision().boxes,
        circles: dummies.colliders,
      }),
  };

  // The room's set plus the arch standing in it. A new object each time, so the room's own set is never
  // changed behind its back.
  function roomCollision() {
    const base = rooms.collision;
    return { ...base, boxes: [...base.boxes, ...portal.boxes] };
  }

  // The set is rebuilt when the room selects one, because the kit arrives after everything else and
  // replaces the blockout's boxes wholesale. The lee behind the walls is rebaked with it.
  function refreshCollision() {
    setRoomCollision(roomCollision());
    grass.rebake();
  }

  rooms.onSelect(() => {
    // The door arrives with the kit, after the portal is already standing. One piece: the room's own gate
    // arch, scaled, so the surface sits in the stone the room is built from.
    const piece = rooms.templates?.gate_arch;
    if (piece) portal.useDoor(piece);
    // After the door: its stone is what the set is extended with.
    refreshCollision();
  });

  setRoomCollision(roomCollision());
  grass.use(ROOM_REGION);
  // The hub's materials — the trees, the bushes, the cards, the banners, the petals, the smoke — read the
  // blade layer's own gust field. One field, handed over once, so a gust that rolls across the grass rolls
  // through the trees in the same instant.
  useHubWind(grass);

  return {
    portal,
    // Called once a frame: the surface keeps flowing. It is cheap, and it means the water is never caught
    // mid-step on the frame a body looks at it.
    update(dt) {
      portal.update(dt);
    },
    // What the hero's collision resolver pushes against. The dummies are the room's only furniture.
    obstacles() {
      return dummies.colliders;
    },
    // The feet on the ground: the summit's own surface, rolling where it rolls and level on the stones.
    // Without the hub it is the one flat floor at zero.
    groundAt(x, z) {
      if (CFG.hub?.enabled === false) return 0;
      return heightAt(x, z) ?? 0;
    },
  };
}
