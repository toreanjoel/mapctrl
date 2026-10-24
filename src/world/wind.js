// Where the wind is broken.
//
// The blade layer used to let the wind blow through everything: a wall, a tree, a fallen log made no
// difference to the grass on its lee side. This module turns a world's collision set into blockers and
// answers, for any point on the ground, how much of the wind that point is shielded from.
//
// A blocker is a capsule — a segment with a radius — so one shape covers both a wall (a long segment, a
// thin radius) and a tree (a segment of no length, the width of its trunk). Each kind carries how much of
// the wind it takes out and how long its lee is in metres: stone stops all of it for seven metres back, a
// log stops a third and only for a metre or so. That is the difference between "the wind does not pass a
// wall" and "the grass round a log still moves a little". A circle's lee follows its own size, so a big
// boulder shelters further back than a small one.
//
// The lee is only downwind, and it fades in from the sides rather than ending on a line, so the grass at
// the edge of a shadow still moves. On the windward face the grass is in open wind and moves as before.
//
// Nothing here imports three.js: grass.js bakes the answer into the blade attributes in the page, and
// .nullrouter/tools/wind-check.mjs asks the same questions in node.

import { CFG } from '../config.js';
import { smoothstep } from '../core/math.js';

// kind → how much of the wind it takes out (0..1), and how long its lee is in metres. Anything
// unlabelled — a training dummy, a piece the kit grows later — gets `prop`.
const BREAK = {
  wall: { stop: 1, lee: 7 },
  portal: { stop: 0.95, lee: 5.5 },
  pillar: { stop: 0.6, lee: 2.4 },
  tree: { stop: 0.65, lee: 5 },
  tree_dead: { stop: 0.55, lee: 4 },
  bush: { stop: 0.45, lee: 2 },
  log: { stop: 0.5, lee: 2.4 },
  boulders: { stop: 0.45, lee: 2 },
  reeds: { stop: 0.3, lee: 1.2 },
  rubble: { stop: 0.3, lee: 1 },
  prop: { stop: 0.5, lee: 2.2 },
};
const DEFAULT_BREAK = BREAK.prop;

// How far a blocker's lee can reach from any part of it: its own length, plus the lee, plus its width.
// The grid is sized off the largest of these so a point never has to look past the ring of cells round it.
function spreadOf(blocker) {
  return blocker.half + blocker.lee + blocker.r;
}

// The wind's direction as a unit vector. One direction, so the bake and the shader cannot disagree about
// which way it blows and a blade behind a wall stays still however the field is laid out.
export function windDirection() {
  const degrees = Number(CFG.wind?.dir) || 0;
  const radians = (degrees * Math.PI) / 180;
  return { x: Math.cos(radians), z: Math.sin(radians) };
}

// One box, as a capsule along its longer side. Both the room's colliders and the portal's stone are
// axis-aligned boxes, so the longer side is already an axis.
function boxBlocker(box) {
  const centreX = (box.minX + box.maxX) / 2;
  const centreZ = (box.minZ + box.maxZ) / 2;
  const halfX = Math.abs(box.maxX - box.minX) / 2;
  const halfZ = Math.abs(box.maxZ - box.minZ) / 2;
  const alongX = halfX >= halfZ;
  const short = Math.min(halfX, halfZ);
  const long = Math.max(halfX, halfZ);
  const profile = BREAK[box.kind] ?? DEFAULT_BREAK;
  return {
    kind: box.kind ?? 'prop',
    x: centreX,
    z: centreZ,
    ax: alongX ? 1 : 0,
    az: alongX ? 0 : 1,
    half: Math.max(0, long - short),
    r: Math.max(0.05, short),
    stop: profile.stop,
    lee: profile.lee,
  };
}

// One circle — a tree, a bush, a stone — as a capsule of no length. Its lee is its profile's, scaled to
// the piece's own size: a 2 m boulder shelters twice as far back as a 1 m one, within limits.
function circleBlocker(circle) {
  const profile = BREAK[circle.kind] ?? DEFAULT_BREAK;
  const radius = Math.max(0.05, circle.r);
  const size = Math.max(0.6, Math.min(2, radius));
  return {
    kind: circle.kind ?? 'prop',
    x: circle.x,
    z: circle.z,
    ax: 0,
    az: 0,
    half: 0,
    r: radius,
    stop: profile.stop,
    lee: profile.lee * size,
  };
}

// A world's collision set, as blockers. `boxes` are the resolver's axis-aligned boxes (walls, pillars,
// the arch's stone, the slab across the gate lane); `circles` are its round props (trees, bushes, stones,
// the dummies). Anything unlabelled is treated as a prop, so a new piece is sheltered before it is named.
export function windBlockers({ boxes = [], circles = [] } = {}) {
  const list = [];
  for (const box of boxes) {
    if (!box) continue;
    if (box.maxX <= box.minX || box.maxZ <= box.minZ) continue;
    list.push(boxBlocker(box));
  }
  for (const circle of circles) {
    if (!circle || !(circle.r > 0)) continue;
    list.push(circleBlocker(circle));
  }
  return list;
}

// How much of the wind is taken out at a point, 0 (open ground) to 1 (nothing moves). The blockers are
// bucketed into squares of ground so a point only tests the handful near it: 30,000 blades against every
// wall and prop would otherwise be tens of thousands of tests every time the blades are planted.
export function createWindShadow(blockers = []) {
  const dir = windDirection();
  const scale = Math.max(0, Math.min(1, CFG.wind?.breakScale ?? 0.92));

  let widest = 1;
  for (const blocker of blockers) widest = Math.max(widest, spreadOf(blocker));
  const cell = Math.max(2, widest);
  const ring = 1;

  const grid = new Map();
  function put(key, index) {
    let bucket = grid.get(key);
    if (!bucket) {
      bucket = [];
      grid.set(key, bucket);
    }
    bucket.push(index);
  }

  blockers.forEach((blocker, index) => {
    // Every cell the blocker's own length plus its lee touches, so a point downwind of it finds it.
    const spread = spreadOf(blocker);
    const ax = blocker.x - blocker.ax * blocker.half;
    const az = blocker.z - blocker.az * blocker.half;
    const bx = blocker.x + blocker.ax * blocker.half;
    const bz = blocker.z + blocker.az * blocker.half;
    const minX = Math.min(ax, bx) - spread;
    const maxX = Math.max(ax, bx) + spread;
    const minZ = Math.min(az, bz) - spread;
    const maxZ = Math.max(az, bz) + spread;
    for (let cx = Math.floor(minX / cell); cx <= Math.floor(maxX / cell); cx += 1) {
      for (let cz = Math.floor(minZ / cell); cz <= Math.floor(maxZ / cell); cz += 1) {
        put(`${cx}|${cz}`, index);
      }
    }
  });

  // The nearest point on a blocker's segment to a point, and the two distances that decide the lee.
  function nearest(blocker, x, z) {
    const dx = x - blocker.x;
    const dz = z - blocker.z;
    const along = Math.max(-blocker.half, Math.min(blocker.half, dx * blocker.ax + dz * blocker.az));
    return { x: blocker.x + blocker.ax * along, z: blocker.z + blocker.az * along };
  }

  function at(x, z) {
    if (!blockers.length) return 0;
    const cellX = Math.floor(x / cell);
    const cellZ = Math.floor(z / cell);
    let shade = 0;
    for (let cx = cellX - ring; cx <= cellX + ring; cx += 1) {
      for (let cz = cellZ - ring; cz <= cellZ + ring; cz += 1) {
        const bucket = grid.get(`${cx}|${cz}`);
        if (!bucket) continue;
        for (const index of bucket) {
          const blocker = blockers[index];
          const closest = nearest(blocker, x, z);
          const lx = x - closest.x;
          const lz = z - closest.z;
          // Both measures are taken against the wind, not against the blocker: how far downstream of it
          // this blade stands, and how far off the wind's own line. Measuring the second one as a plain
          // distance to the blocker would read a blade ten metres behind a wall as ten metres to one side.
          const downwind = lx * dir.x + lz * dir.z;
          const lateral = Math.abs(lz * dir.x - lx * dir.z);
          // Only the lee side is sheltered: on the far side the wind has not met the blocker yet.
          if (downwind <= 0 && lateral > blocker.r) continue;
          // The wind thins out towards the sides of the shadow, which is what lets the grass round a log
          // still move: the edge is a band, not a cut. Close to the line the blades are held; a metre or
          // two off the line they are half-lively; beyond the band they are untouched.
          const inner = blocker.r * 0.6;
          const outer = blocker.r + blocker.lee * 0.45;
          const edge = smoothstep(inner, outer, lateral);
          // And it reattaches downwind, so a wall leaves a strip of calm rather than a dead corridor
          // running on across the field.
          const recover = smoothstep(blocker.r * 0.25, blocker.lee, downwind);
          const value = blocker.stop * (1 - edge) * (1 - recover);
          if (value > shade) shade = value;
        }
      }
    }
    return Math.min(1, shade) * scale;
  }

  // A whole field at once, into a Float32Array the blade layer hands to the GPU as an instanced attribute.
  function bake(xs, zs, out) {
    for (let i = 0; i < xs.length; i += 1) out[i] = at(xs[i], zs[i]);
    return out;
  }

  return {
    at,
    bake,
    dir,
    cell,
    count: blockers.length,
    // The longest lee any one blocker casts, for the check and the console line.
    reach: widest,
    // The share of a set of points that is sheltered at all, for the log line.
    share(xs, zs) {
      let sheltered = 0;
      let total = 0;
      for (let i = 0; i < xs.length; i += 1) {
        total += 1;
        if (at(xs[i], zs[i]) > 0.15) sheltered += 1;
      }
      return total ? sheltered / total : 0;
    },
  };
}

// The kinds a set of blockers is made of, so a console line can say what is breaking the wind.
export function blockerKinds(blockers = []) {
  const counts = new Map();
  for (const blocker of blockers) counts.set(blocker.kind, (counts.get(blocker.kind) ?? 0) + 1);
  return counts;
}
