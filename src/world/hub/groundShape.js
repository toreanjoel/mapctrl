// The summit's height field, as arithmetic: no three.js, so the page, the blade sampler and the node
// checks all ask the same question and get the same answer.
//
// The top is the courtyard's ground: gently uneven away from the buildings, dead level under the walls,
// the gate and the path, and rolling over a rounded turf lip at the edge before the cliff takes it. Past
// the lip `heightAt` returns null, which is how every other generator knows where the summit stops.

import { CFG } from '../../config.js';
import { SEED } from './seed.js';
import { levelWeight } from './layout.js';

function settings() {
  const hub = CFG.hub?.ground ?? {};
  return {
    seed: Number(hub.seed ?? 6317),
    radius: Number(hub.radius ?? 27),
    // How far the ground rises and falls away from the room, in metres either side of zero.
    undulation: Number(hub.undulation ?? 0.34),
    // How far the lip rolls over before the edge: the drop over the last band.
    lip: Number(hub.lip ?? 0.9),
    // Where the lip starts, as a share of the outline radius.
    lipStart: Number(hub.lipStart ?? 0.86),
    irregular: Number(hub.irregular ?? 0.13),
  };
}

// The outline's radius at an angle, in metres. Three seeded harmonics make it irregular without ever
// reading as a circle or a smooth curve: 0 = +x, pi/2 = +z.
//
// The noise is read round a circle, not along theta: theta itself is not periodic, so the mesh (built from
// 0 to 2pi) and every caller using atan2 (-pi to pi) got two different outlines over the whole north half —
// turf missing over the cliff there, and the edge collider standing out over open air or inside the turf.
export function edgeRadius(theta, config = settings()) {
  const s = config.seed;
  const cx = Math.cos(theta);
  const sz = Math.sin(theta);
  const ring = (k, ox, oy) => SEED.noise2(cx * k + ox, sz * k + oy, s) * 2 - 1;
  const a = ring(0.5, 11.3, 0.5);
  const b = ring(1.7, 4.1, 9.5);
  const c = ring(4.3, 21.7, 3.3);
  const wobble = a * 0.55 + b * 0.28 + c * 0.17;
  return config.radius * (1 + wobble * config.irregular);
}

// How far a point stands outside the room's own rectangle, in metres (0 inside it).
export function outsideRoom(x, z) {
  const halfWidth = CFG.room.width / 2;
  const halfDepth = CFG.room.depth / 2;
  const dx = Math.max(0, Math.abs(x) - halfWidth);
  const dz = Math.max(0, Math.abs(z) - halfDepth);
  return Math.hypot(dx, dz);
}

// The height of the summit's top at (x, z), or null past the edge.
export function heightAt(x, z, config = settings()) {
  const distance = Math.hypot(x, z);
  const theta = Math.atan2(z, x);
  const radius = edgeRadius(theta, config);
  const e = distance / radius;
  if (e >= 1) return null;

  // Held dead level under the stones, the shrine and every kit piece that stands at zero; everywhere else the
  // summit rolls by a few tens of centimetres in broad swells, which is what reads from a high camera.
  const level = 1 - levelWeight(x, z);

  const swell = (SEED.fbm(x * 0.075 + 1.3, z * 0.075 - 2.2, config.seed + 5, 3) * 2 - 1) * config.undulation;
  const base = (SEED.fbm(x * 0.16, z * 0.16, config.seed + 17, 3) * 2 - 1) * config.undulation * 0.45;
  // Drier, warmer patches sit a few centimetres proud of the rest; the turf reads as ground, not a plane.
  const patch = (SEED.fbm(x * 0.5 + 4.2, z * 0.5 - 1.7, config.seed + 71, 2) - 0.5) * 0.09;

  // The lip: the last band rolls over and away, so the edge is a rounded drop and not a cut.
  const lipT = SEED.smoothstep(config.lipStart, 1, e);
  const roll = -config.lip * SEED.mix(lipT, lipT * lipT, 0.6);

  // Under the room the floor mesh owns the surface, so the summit answers exactly zero there: a prop, a
  // blade root and the floor all share one datum and nothing has to be nudged to sit on it.
  return (swell + base + patch) * level + roll;
}

// Where the summit's ground plane sits under the room: the floor's height, so props on the lip and
// props on the tiles share one datum.
export const ROOM_GROUND = 0;

// The lip's own height, used to hang the cliff from: the lowest the turf rolls to.
export function lipHeight(x, z, config = settings()) {
  const value = heightAt(x, z, config);
  return value ?? -config.lip;
}

// A point on the outline, at an angle and a share of the radius. Rings of these build the ground mesh
// and hang the cliff.
export function outlinePoint(theta, t = 1, config = settings()) {
  const radius = edgeRadius(theta, config) * t;
  return { x: Math.cos(theta) * radius, z: Math.sin(theta) * radius, radius };
}

// Past the edge, so the grass and the props stay on the summit: a soft margin inside the lip.
export function onSummit(x, z, margin = 0.4) {
  const distance = Math.hypot(x, z);
  const radius = edgeRadius(Math.atan2(z, x));
  return distance < radius - margin;
}
