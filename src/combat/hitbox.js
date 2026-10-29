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

// A straight strip out of the front of the body, `radius` m long and `width` m wide: a thrust, not a sweep.
export function hitsLine(origin, facing, box, target) {
  const dx = target.position.x - origin.x;
  const dz = target.position.z - origin.z;
  const ahead = dx * Math.sin(facing) + dz * Math.cos(facing);
  const side = dx * Math.cos(facing) - dz * Math.sin(facing);
  if (ahead < -target.radius * 0.5 || ahead > box.radius + target.radius) return false;
  return Math.abs(side) <= Number(box.width ?? 1) * 0.5 + target.radius;
}

// The test a hitbox asks for: `shape: 'line'` the strip, anything else the arc.
export function hitsBox(origin, facing, box, target) {
  return box.shape === 'line' ? hitsLine(origin, facing, box, target) : hitsArc(origin, facing, box, target);
}
