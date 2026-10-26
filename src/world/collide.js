// Keeps a round body inside the live room, out of its walls and pillars and off its props, and drops it
// off the south edge into the void.
//
// The live room hands in its own set: the kit room's boxes are measured from the placed pieces, the
// placeholder's are built from CFG.room. Switching rooms switches the set, so nothing of the other
// room's sizes can survive into the one being played.

import { CFG } from '../config.js';

const GRAVITY = 22;
const VOID_FLOOR = -8;

let active = null;
const falls = new WeakMap();

// The blockout's collision: the pillars, and a box of walls. The south edge used to be the open ledge
// over the void; the room is closed there now, so a body is held inside all four walls.
export function placeholderCollision() {
  const room = CFG.room;
  const half = room.pillarSize / 2;
  return {
    name: 'placeholder',
    boxes: room.pillars.map((pillar) => ({
      kind: 'pillar',
      minX: pillar.x - half,
      maxX: pillar.x + half,
      minZ: pillar.z - half,
      maxZ: pillar.z + half,
    })),
    bounds: { x: room.width / 2, north: -room.depth / 2, south: room.depth / 2 },
    floor: { minX: -room.width / 2, maxX: room.width / 2, minZ: -room.depth / 2, maxZ: room.depth / 2 },
    spawn: CFG.players[0]?.spawn ?? { x: 0, z: 1 },
  };
}

export function setRoomCollision(set) {
  active = set ?? null;
}

export function roomCollision() {
  if (!active) active = placeholderCollision();
  return active;
}

function pushOutOfBox(position, radius, box) {
  const minX = box.minX - radius;
  const maxX = box.maxX + radius;
  const minZ = box.minZ - radius;
  const maxZ = box.maxZ + radius;
  if (position.x <= minX || position.x >= maxX || position.z <= minZ || position.z >= maxZ) return;

  const pushX = position.x < (minX + maxX) / 2 ? minX - position.x : maxX - position.x;
  const pushZ = position.z < (minZ + maxZ) / 2 ? minZ - position.z : maxZ - position.z;

  if (Math.abs(pushX) < Math.abs(pushZ)) position.x += pushX;
  else position.z += pushZ;
}

// A body whose centre has crossed the south edge has no floor under it: it falls, and comes back at the
// spawn point once it is well below the ledge.
function fallThroughVoid(position, set) {
  const edge = set.voidEdge;
  if (!edge) return;
  if (position.z <= edge.z) {
    if (falls.has(position)) {
      position.y = 0;
      falls.delete(position);
    }
    return;
  }

  const now = performance.now();
  let fall = falls.get(position);
  if (!fall) {
    fall = { velocity: 0, at: now };
    falls.set(position, fall);
  }
  const dt = Math.min(0.05, Math.max(0.001, (now - fall.at) / 1000));
  fall.at = now;
  fall.velocity += GRAVITY * dt;
  position.y -= fall.velocity * dt;

  if (position.y < VOID_FLOOR) {
    position.set(set.spawn.x, 0, set.spawn.z);
    falls.delete(position);
  }
}

export function resolveCollision(position, radius, obstacles = []) {
  const set = roomCollision();

  if (set.bounds) {
    // A room is held by a rectangle, a circle, or an irregular edge — the summit's own outline, so a body
    // can walk anywhere on the top and is stopped at the lip rather than at a wall.
    if (typeof set.bounds.edge === 'function') {
      const distance = Math.hypot(position.x, position.z);
      const limit = Math.max(0.5, set.bounds.edge(Math.atan2(position.z, position.x)) - radius);
      if (distance > limit && distance > 1e-4) {
        position.x *= limit / distance;
        position.z *= limit / distance;
      }
    }
    if (set.bounds.radius) {
      const limit = set.bounds.radius - radius;
      const distance = Math.hypot(position.x, position.z);
      if (distance > limit) {
        position.x *= limit / distance;
        position.z *= limit / distance;
      }
    }
    if (typeof set.bounds.x === 'number') {
      const limitX = set.bounds.x - radius;
      position.x = Math.max(-limitX, Math.min(limitX, position.x));
    }
    if (typeof set.bounds.north === 'number') {
      position.z = Math.max(set.bounds.north + radius, position.z);
    }
    if (typeof set.bounds.south === 'number') {
      position.z = Math.min(set.bounds.south - radius, position.z);
    }
  }

  for (const box of set.boxes) pushOutOfBox(position, radius, box);

  for (const obstacle of obstacles) {
    const dx = position.x - obstacle.x;
    const dz = position.z - obstacle.z;
    const reach = radius + obstacle.r;
    const distance = Math.hypot(dx, dz);
    if (distance >= reach || distance === 0) continue;
    position.x += (dx / distance) * (reach - distance);
    position.z += (dz / distance) * (reach - distance);
  }

  // A set with a ground function puts the feet on it. The room's has none, so its bodies stay at zero
  // and the void still takes them; a set with a ground function walks its bodies over hills.
  if (set.ground) position.y = set.ground(position.x, position.z);

  fallThroughVoid(position, set);
}
