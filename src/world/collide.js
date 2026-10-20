// Keeps a round body inside the room, inside the ledge, out of pillars and props.

import { CFG } from '../config.js';

export function resolveCollision(position, radius, obstacles = []) {
  const room = CFG.room;
  const limitX = room.width / 2 - radius;
  const limitZ = room.depth / 2 - radius;

  position.x = Math.max(-limitX, Math.min(limitX, position.x));
  position.z = Math.max(-limitZ, Math.min(limitZ, position.z));

  const half = room.pillarSize / 2 + radius;

  for (const pillar of room.pillars) {
    const dx = position.x - pillar.x;
    const dz = position.z - pillar.z;
    if (Math.abs(dx) >= half || Math.abs(dz) >= half) continue;

    const pushX = half - Math.abs(dx);
    const pushZ = half - Math.abs(dz);

    if (pushX < pushZ) position.x += Math.sign(dx || 1) * pushX;
    else position.z += Math.sign(dz || 1) * pushZ;
  }

  for (const obstacle of obstacles) {
    const dx = position.x - obstacle.x;
    const dz = position.z - obstacle.z;
    const reach = radius + obstacle.r;
    const distance = Math.hypot(dx, dz);
    if (distance >= reach || distance === 0) continue;
    position.x += (dx / distance) * (reach - distance);
    position.z += (dz / distance) * (reach - distance);
  }
}
