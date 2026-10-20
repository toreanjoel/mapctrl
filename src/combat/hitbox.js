// Arc and circle hit tests on the floor plane; no rendering, no three.js.

import { angleDelta } from '../core/math.js';

const DEG = Math.PI / 180;

export function hitsArc(origin, facing, box, target) {
  const dx = target.position.x - origin.x;
  const dz = target.position.z - origin.z;
  const distance = Math.hypot(dx, dz);
  if (distance > box.radius + target.radius) return false;
  if (box.arc >= 360) return true;
  if (distance <= target.radius + 0.3) return true;
  return Math.abs(angleDelta(facing, Math.atan2(dx, dz))) <= box.arc * DEG * 0.5;
}
