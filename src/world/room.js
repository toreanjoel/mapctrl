// Test room blockout: 24 × 16 m floor on a 2 m grid, walls, gate opening, pillars, void.

import * as THREE from 'three';
import { CFG, PALETTE } from '../config.js';
import { box, sphere, group } from '../render/primitives.js';

function createFloor() {
  const room = CFG.room;
  const floor = new THREE.Group();
  const size = room.tile - room.tileGap;
  const columns = room.width / room.tile;
  const rows = room.depth / room.tile;

  for (let x = 0; x < columns; x++) {
    for (let z = 0; z < rows; z++) {
      const worn = (x * 7 + z * 13) % 5 === 0;
      floor.add(
        box(
          [size, room.floorThickness, size],
          worn ? PALETTE.room.floorWorn : PALETTE.room.floor,
          {
            outline: false,
            castShadow: false,
            position: [
              -room.width / 2 + room.tile / 2 + x * room.tile,
              -room.floorThickness / 2,
              -room.depth / 2 + room.tile / 2 + z * room.tile,
            ],
          },
        ),
      );
    }
  }

  floor.add(
    box(
      [room.width, 0.1, room.depth],
      PALETTE.room.seam,
      { outline: false, castShadow: false, position: [0, -room.floorThickness - 0.04, 0], receiveShadow: true },
    ),
  );

  return floor;
}

function createNorthWall() {
  const room = CFG.room;
  const wall = new THREE.Group();
  const height = room.wallHeight.north;
  const segment = (room.width - room.archWidth) / 2;
  const offset = room.archWidth / 2 + segment / 2;

  for (const side of [-1, 1]) {
    wall.add(
      box(
        [segment, height, room.wallThickness],
        PALETTE.room.wall,
        { position: [side * offset, height / 2, -room.depth / 2 - room.wallThickness / 2] },
      ),
    );
    wall.add(
      box(
        [0.3, height, 0.4],
        PALETTE.brass,
        { position: [side * (room.archWidth / 2 - 0.15), height / 2, -room.depth / 2 + 0.2] },
      ),
    );
  }

  wall.add(
    box(
      [room.archWidth + 0.6, 0.6, 0.5],
      PALETTE.room.wallCap,
      { position: [0, height - 0.3, -room.depth / 2 + 0.25] },
    ),
  );

  return wall;
}

function createSideWall(side) {  const room = CFG.room;
  const height = side < 0 ? room.wallHeight.west : room.wallHeight.east;
  const wall = new THREE.Group();
  const x = side * (room.width / 2 + room.wallThickness / 2);

  wall.add(box([room.wallThickness, height, room.depth], PALETTE.room.wall, { position: [x, height / 2, 0] }));
  wall.add(
    box(
      [room.wallThickness + 0.16, 0.14, room.depth],
      PALETTE.room.wallCap,
      { position: [x, height + 0.07, 0] },
    ),
  );

  return wall;
}

// The south wall: the one that closes the blockout. It spans the whole width, stands taller than the
// side walls, and its cap is the line the sky meets, so the arena reads as a room and not as a floor with
// an open edge.
function createSouthWall() {
  const room = CFG.room;
  const wall = new THREE.Group();
  const height = room.wallHeight.south;
  if (!height) return wall;

  wall.add(
    box(
      [room.width, height, room.wallThickness],
      PALETTE.room.wall,
      { position: [0, height / 2, room.depth / 2 + room.wallThickness / 2] },
    ),
  );
  wall.add(
    box(
      [room.width + 0.3, 0.36, room.wallThickness + 0.3],
      PALETTE.room.wallCap,
      { position: [0, height + 0.18, room.depth / 2 + room.wallThickness / 2] },
    ),
  );
  return wall;
}

function createLedge() {
  const room = CFG.room;
  const ledge = new THREE.Group();

  ledge.add(
    box(
      [room.width, 0.05, 0.5],
      PALETTE.room.seam,
      { outline: false, castShadow: false, position: [0, 0.005, room.depth / 2 - 0.3] },
    ),
  );

  const voidPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 400),
    new THREE.MeshBasicMaterial({ color: PALETTE.room.void }),
  );
  voidPlane.rotation.x = -Math.PI / 2;
  voidPlane.position.set(0, -4, 40);
  ledge.add(voidPlane);

  return ledge;
}

function createPillars() {
  const room = CFG.room;
  const pillars = new THREE.Group();
  const size = room.pillarSize;

  for (const spot of room.pillars) {
    const pillar = group([spot.x, 0, spot.z]);
    pillar.add(box([size, room.pillarHeight, size], PALETTE.room.wall, { position: [0, room.pillarHeight / 2, 0] }));
    pillar.add(box([size + 0.06, 0.12, size + 0.06], PALETTE.brass, { position: [0, room.pillarHeight - 0.42, 0] }));
    pillar.add(
      box(
        [size + 0.04, 0.28, size + 0.04],
        PALETTE.room.wallCap,
        { position: [0.02, room.pillarHeight + 0.02, -0.01], rotation: [0.03, 0.18, 0.05] },
      ),
    );
    pillar.add(
      sphere(0.16, PALETTE.room.moss, { position: [0.4, 0.06, 0.36], scale: [1.6, 0.4, 1.4], outline: false }),
    );
    pillars.add(pillar);
  }

  return pillars;
}

export function createRoom() {
  const room = new THREE.Group();
  room.add(createFloor());
  room.add(createNorthWall());
  room.add(createSideWall(-1));
  room.add(createSideWall(1));
  room.add(createSouthWall());
  room.add(createLedge());
  room.add(createPillars());
  return room;
}
