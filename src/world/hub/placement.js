// Where the hub's pieces stand. Pure arithmetic — no three.js — so the page and the node checks read the
// same spots, and the blade layer can keep its bare patches under them without importing a mesh builder.

import { CFG } from '../../config.js';
import { SEED } from './seed.js';
import { heightAt, edgeRadius } from './groundShape.js';
import {
  pavedAt, pavedDepth, levelWeight, pathRoute, shrine, shrineWalls, landmark, slabSpots, markerSpots, statueSpot, bannerPosts,
  obeliskSpots, rubbleSpots, kitPropSpots, altarSpot,
} from './layout.js';

// The trees, as the reference's top-down guide has them: big crimson crowns ringing the rim, heaviest in
// the back corners either side of the curtain and down the west side, with one gold tree east of the door.
// The count slider takes them in this order, so the frame trees come first.
const TREES = [
  { x: -13.6, z: -16.4, scale: 1.35 },
  { x: 11.6, z: -17.8, scale: 1.3 },
  { x: 16.6, z: -12.2, scale: 1.05, tone: 'gold' },
  { x: -21.0, z: -6.4, scale: 1.2 },
  { x: -19.4, z: 9.4, scale: 1.3 },
  { x: 17.8, z: -4.8, scale: 1.2 },
  { x: 15.2, z: 9.8, scale: 1.15 },
  { x: -17.4, z: 1.6, scale: 1.0 },
  { x: -8.4, z: -20.2, scale: 0.85 },
  { x: -9.2, z: 18.8, scale: 0.9 },
];

export function treeSpots() {
  const count = Math.max(0, Math.round(CFG.hub?.trees?.count ?? TREES.length));
  return TREES.slice(0, count)
    .map((spot) => ({ tone: 'crimson', ...spot, y: heightAt(spot.x, spot.z) }))
    .filter((spot) => spot.y !== null);
}

// The ground round the training dummies: kept clear so a swing at them is not lost in a bush.
function nearDummies(x, z) {
  return (CFG.dummies?.spots ?? []).some((d) => Math.hypot(x - d.x, z - d.z) < 2.2);
}

// Somewhere a plant or a rock can go: on the summit, off the stones, clear of every trunk and every piece the
// ground is levelled for.
function free(x, z, pad, trees) {
  if (heightAt(x, z) === null) return false;
  if (pavedAt(x, z, pad)) return false;
  if (nearDummies(x, z)) return false;
  if (levelWeight(x, z) > 0.7 && pavedDepth(x, z) < -1.5) return false;
  for (const tree of trees) if (Math.hypot(x - tree.x, z - tree.z) < 1.3 * tree.scale) return false;
  for (const m of markerSpots()) if (Math.hypot(x - m.x, z - m.z) < 0.8) return false;
  for (const p of kitPropSpots()) if (Math.hypot(x - p.x, z - p.z) < p.size + 0.6) return false;
  for (const p of rubbleSpots()) if (Math.hypot(x - p.x, z - p.z) < 1.4 * p.size) return false;
  // The deck's shrine: nothing grows in front of the piece the deck is read on, nor in the open ring it keeps.
  const altar = altarSpot();
  if (altar.enabled && Math.hypot(x - altar.x, z - altar.z) < altar.radius + altar.clearance) return false;
  return true;
}

// A bush's colour, as the reference mixes them: mostly crimson, some gold, a few dark green.
function bushTone(rand) {
  const roll = rand.between(0, 1);
  return roll < 0.7 ? 'red' : roll < 0.86 ? 'gold' : 'green';
}

// Bushes in clumps: at the tree feet, along both shoulders of the path, and round the rim between the trees.
// Each clump is one big bush and one to four smaller ones round it. Never a row.
export function bushSpots() {
  const cfg = CFG.hub?.bushes ?? {};
  const rand = SEED.random((cfg.seed ?? 8807) + 401);
  const count = Math.max(0, Math.round(cfg.count ?? 40));
  const trees = treeSpots();
  const route = pathRoute();
  const s = shrine();
  const centres = [];
  for (const tree of trees) {
    const a = rand.between(0, Math.PI * 2);
    centres.push({ x: tree.x + Math.cos(a) * 2.6 * tree.scale, z: tree.z + Math.sin(a) * 2.6 * tree.scale });
  }
  // The path's shoulders, every ~5 m, alternating, a little out past the markers.
  for (let i = 6, k = 0; i < route.length - 8; i += 12, k += 1) {
    const p = route[i];
    const q = route[i + 1];
    const tl = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    const side = k % 2 ? 1 : -1;
    const off = s.pathWidth / 2 + rand.between(3.0, 4.6);
    centres.push({ x: p.x + (-(q.z - p.z) / tl) * off * side, z: p.z + ((q.x - p.x) / tl) * off * side });
  }
  // Round the rim, between the trees.
  let guard = 0;
  while (centres.length < Math.ceil(count / 3) + 6 && guard < 400) {
    guard += 1;
    const a = rand.between(0, Math.PI * 2);
    const r = edgeRadius(a) - rand.between(2.4, 5.5);
    centres.push({ x: Math.cos(a) * r, z: Math.sin(a) * r });
  }
  const tones = centres.map(() => bushTone(rand));
  const spots = [];
  guard = 0;
  let c = 0;
  while (spots.length < count && guard < count * 60) {
    guard += 1;
    const cluster = c % centres.length;
    const centre = centres[cluster];
    const first = !spots.some((spot) => spot.cluster === cluster);
    const a = rand.between(0, Math.PI * 2);
    const r = first ? rand.between(0, 0.6) : rand.between(1.0, 2.1);
    const x = centre.x + Math.cos(a) * r;
    const z = centre.z + Math.sin(a) * r;
    if (!free(x, z, 0.9, trees)) {
      if (guard % 12 === 0) c += 1;
      continue;
    }
    if (spots.some((spot) => Math.hypot(spot.x - x, spot.z - z) < 1.0)) continue;
    // A clump is mostly one colour; now and then one of another sits in it.
    const tone = rand.chance(0.2) ? bushTone(rand) : tones[cluster];
    spots.push({ x, z, y: heightAt(x, z), scale: first ? rand.between(1.05, 1.35) : rand.between(0.6, 1.0), cluster, tone });
    const inCluster = spots.filter((spot) => spot.cluster === cluster).length;
    if (inCluster >= 2 + (c * 7) % 4) c += 1;
  }
  return spots;
}

// Rocks in groups: nearly all on the rim, the grey boulders the reference sets along the lip, and the odd one
// tucked into a bush clump.
export function rockSpots() {
  const cfg = CFG.hub?.rocks ?? {};
  const rand = SEED.random((cfg.seed ?? 2213) + 733);
  const count = Math.max(0, Math.round(cfg.count ?? 40));
  const trees = treeSpots();
  const bushes = bushSpots();
  const spots = [];
  let guard = 0;
  while (spots.length < count && guard < count * 60 + 60) {
    guard += 1;
    let x;
    let z;
    if (spots.length % 5 !== 4 || !bushes.length) {
      const a = rand.between(0, Math.PI * 2);
      const r = edgeRadius(a) - rand.between(1.8, 4.2);
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
    } else {
      const b = bushes[Math.floor(rand.between(0, bushes.length))];
      const a = rand.between(0, Math.PI * 2);
      x = b.x + Math.cos(a) * rand.between(0.9, 1.8);
      z = b.z + Math.sin(a) * rand.between(0.9, 1.8);
    }
    if (!free(x, z, 0.5, trees)) continue;
    if (spots.some((spot) => Math.hypot(spot.x - x, spot.z - z) < 1.4 * Number(cfg.size ?? 1))) continue;
    spots.push({ x, z, y: heightAt(x, z), size: rand.between(0.7, 1.3), pieces: 1 + Math.floor(rand.between(0, 3)), yaw: rand.between(0, Math.PI * 2) });
  }
  return spots;
}

// The spots that are set by hand rather than generated: the deck's shrine and the training dummies. Their
// numbers are the settings file's, so a drag in the panel (ui/placement.js) changes the world and not just a
// widget — the hub rebuilds on this signature (hub/index.js), because the ground is levelled under a piece and
// the plants keep clear of it, and a shrine that moved without its level footing would stand in a dip.
export function spotSignature() {
  const altar = altarSpot();
  const dummies = (CFG.dummies?.spots ?? []).map((d) => [Number(d.x), Number(d.z)]);
  return JSON.stringify({
    altar: [altar.x, altar.z, altar.yaw, altar.scale, altar.clearance, altar.enabled],
    dummies,
  });
}

// The bare patches the blade layer leaves: a disc under every trunk, bush, boulder, marker and stone piece,
// sized to the piece.
export function hubClearings() {
  const clear = [];
  for (const spot of treeSpots()) clear.push({ x: spot.x, z: spot.z, r: 0.55 * spot.scale });
  for (const spot of bushSpots()) clear.push({ x: spot.x, z: spot.z, r: 0.65 * spot.scale });
  // Well inside the boulder's own foot (about a metre across per unit of size), so the blades grow up
  // against the stone instead of leaving a bare ring round it.
  const rockSize = Number(CFG.hub?.rocks?.size ?? 1);
  for (const spot of rockSpots()) clear.push({ x: spot.x, z: spot.z, r: 0.45 * spot.size * rockSize });
  for (const spot of slabSpots()) clear.push({ x: spot.x, z: spot.z, r: 0.8 * spot.size });
  for (const spot of markerSpots()) clear.push({ x: spot.x, z: spot.z, r: 0.42 * spot.scale });
  for (const post of bannerPosts()) clear.push({ x: post.x, z: post.z, r: post.width * 0.75 });
  for (const post of obeliskSpots()) clear.push({ x: post.x, z: post.z, r: post.width * 0.8 });
  for (const spot of rubbleSpots()) clear.push({ x: spot.x, z: spot.z, r: 0.9 * spot.size });
  for (const prop of kitPropSpots()) clear.push({ x: prop.x, z: prop.z, r: prop.size * 0.55 });
  const statue = statueSpot();
  if (statue.enabled) clear.push({ x: statue.x, z: statue.z, r: 0.38 * statue.scale });
  // The walls' feet, as discs along each wall, and the landmark's base.
  for (const wall of shrineWalls()) {
    const steps = Math.max(1, Math.round(wall.length / 0.8));
    for (let i = 0; i <= steps; i += 1) {
      const t = (i / steps - 0.5) * wall.length;
      clear.push({ x: wall.x + Math.cos(wall.rotY) * t, z: wall.z - Math.sin(wall.rotY) * t, r: 0.75 });
    }
  }
  const mark = landmark();
  if (mark.enabled) clear.push({ x: mark.x, z: mark.z, r: mark.width * 0.75 });
  // The deck's shrine (altar.js) leaves a bare patch only under its plinth — no wider than the stone itself,
  // so the blades stand right up against it rather than a court being swept round a piece that never asked
  // for one. The trees and bushes keep off it through `free()` below.
  const altar = altarSpot();
  if (altar.enabled) clear.push({ x: altar.x, z: altar.z, r: altar.radius });
  return clear;
}
