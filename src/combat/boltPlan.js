// The bolt's numbers, without three.js: where it leaves the hand, how far a charge pushes it, and what
// a shot at a given power carries. combat/bolts.js builds the meshes and flies them; this is the part a
// node check can run — .nullrouter/tools/bolt-check.mjs.

import { CFG } from '../config.js';

// How far a bolt's power pushes one of its numbers: a tapped shot fires at `charge.min`, a full one at 1.
export function boltPower(power) {
  const min = Number(CFG.combat.charge?.min);
  const low = Number.isFinite(min) ? Math.min(1, Math.max(0, min)) : 0.28;
  const value = Number(power);
  return Number.isFinite(value) ? Math.min(1, Math.max(low, value)) : low;
}

// Where the bolt leaves the body, in metres along the facing: `muzzle` in config, off the right hand.
// `side` is measured to the body's right, so a shot fired north leaves to the east of the spine.
export function muzzlePoint(position, facing, muzzle = CFG.bolt.muzzle) {
  const sin = Math.sin(facing);
  const cos = Math.cos(facing);
  return {
    x: (position.x ?? 0) + sin * muzzle.forward + cos * muzzle.side,
    y: (position.y ?? 0) + muzzle.height,
    z: (position.z ?? 0) + cos * muzzle.forward - sin * muzzle.side,
  };
}

// A bolt's own values at a given power, so the page and the check agree on what the charge buys. Speed
// moves least of the four — a shot is fast whatever the charge — and damage most.
export function boltStats(power) {
  const p = boltPower(power);
  const cfg = CFG.bolt;
  return {
    power: p,
    speed: Number(cfg.speed) * (0.75 + 0.25 * p),
    size: Number(cfg.size) * (0.72 + 0.55 * p),
    damage: Number(cfg.damage) * p,
    light: Number(cfg.light) * (0.35 + 0.65 * p),
    radius: Number(cfg.radius) * (0.7 + 0.45 * p),
    life: Number(cfg.life),
    // How far it can travel before it expires: the check uses this to prove a shot reaches the dummies.
    reach: Number(cfg.speed) * (0.75 + 0.25 * p) * Number(cfg.life),
  };
}

// Whether a point is inside a wall box, with the bolt's own radius as margin.
export function pointInBox(point, box, margin = 0) {
  return (
    point.x > box.minX - margin &&
    point.x < box.maxX + margin &&
    point.z > box.minZ - margin &&
    point.z < box.maxZ + margin
  );
}

// Which face of a wall box a point inside it came through: the one it is least deep behind, as a unit
// normal pointing back out into the room. A bolt's sparks are thrown off this face.
export function wallNormal(point, box) {
  const faces = [
    { depth: point.x - box.minX, x: -1, z: 0 },
    { depth: box.maxX - point.x, x: 1, z: 0 },
    { depth: point.z - box.minZ, x: 0, z: -1 },
    { depth: box.maxZ - point.z, x: 0, z: 1 },
  ];
  let best = faces[0];
  for (const face of faces) if (face.depth < best.depth) best = face;
  return { x: best.x, z: best.z };
}

// The first thing along a bolt's line that it would stop on, walked in steps: a wall box, or a body. It
// is the same walk the page does every frame, run here from the muzzle so a check can prove the line is
// clear — or not — without a browser.
export function firstContact(start, facing, reach, boxes = [], bodies = [], step = 0.1) {
  const sin = Math.sin(facing);
  const cos = Math.cos(facing);
  for (let travelled = 0; travelled <= reach; travelled += step) {
    const point = { x: start.x + sin * travelled, y: start.y, z: start.z + cos * travelled };
    for (const box of boxes) if (pointInBox(point, box, 0.3)) return { kind: 'wall', travelled, point };
    for (const body of bodies) {
      const dx = point.x - body.x;
      const dz = point.z - body.z;
      const radius = 0.3 + (body.radius ?? 0.35);
      if (dx * dx + dz * dz <= radius * radius) return { kind: 'body', target: body, travelled, point };
    }
  }
  return null;
}
