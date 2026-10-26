// Where the blade layer grows, and how its blades are laid out.
//
// Two regions: the grass cells inside the room, minus the props standing on them, and the apron outside
// the walls. Both are sampled at the same blades per square metre, so the count in CFG splits between
// them by area rather than by a hand-set number. Which cell is grass comes from tileName, the same
// function the floor is built from, so the cobble walkway can never grow blades.
//
// The sampler is seeded, so the same count gives the same field every load and every rebuild.

import { CFG, portalFootprint } from '../config.js';
import { tileName } from './kitLayout.js';
import { heightAt } from './hub/groundShape.js';
import { hubClearings } from './hub/placement.js';
import { pavedAt, grassHeightAt } from './hub/layout.js';

// The apron plane is centred now — it runs out to the same rim north and south — so its edges come from
// CFG.room.apron, and the sample stays just inside them so no blade hangs over the rim.
function apronBounds() {
  // Phase 6: the apron is the summit's own top, so the sample runs out to the lip's furthest point and
  // every blade past the edge is dropped by heightAt below.
  const radius = Number(CFG.hub?.ground?.radius ?? 27) * (1 + Number(CFG.hub?.ground?.irregular ?? 0.13));
  return { minX: -radius, maxX: radius, minZ: -radius, maxZ: radius };
}
// The tiles' plate sits at y = 0 and the apron a touch lower, so a blade's root is not buried.
const TILE_ROOT = 0.005;
const APRON_ROOT = -0.045;
// Props that stand on the floor and keep a clear patch: a standing pillar is 1.45 m across at its base,
// a brazier 1.07 m, and the fallen pillar lies the length of its own 2 m.
const PILLAR_RADIUS = 0.85;
const FALLEN_RADIUS = 1.6;
const BRAZIER_RADIUS = 0.7;

// mulberry32: a small seeded generator, so the field is reproducible.
function seeded(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The props' footprints, as discs: close enough for a clear patch around each, and cheap to test.
export function propHoles() {
  const holes = [];
  for (const pillar of CFG.room.pillars ?? []) {
    holes.push({ x: pillar.x, z: pillar.z, r: pillar.fallen ? FALLEN_RADIUS : PILLAR_RADIUS });
  }
  for (const brazier of CFG.room.braziers ?? []) {
    holes.push({ x: brazier.x, z: brazier.z, r: BRAZIER_RADIUS });
  }
  // The hub's own pieces — the hero trees, the bushes and the boulders — keep their patches bare too,
  // through the same list the blade sampler reads, so a blade never stands through a trunk.
  if (CFG.hub?.enabled !== false) holes.push(...hubClearings());
  return holes;
}

// The room's floor grid and the cells of it that take blades, plus the areas the count splits by.
export function grassRegions() {
  const { width, depth, tile } = CFG.room;
  const columns = Math.round(width / tile);
  const rows = Math.round(depth / tile);
  const halfWidth = width / 2;
  const halfDepth = depth / 2;

  const cells = [];
  let cobble = 0;
  for (let column = 0; column < columns; column += 1) {
    for (let row = 0; row < rows; row += 1) {
      if (tileName(column, row, columns, rows) !== 'tile_grass') {
        cobble += 1;
        continue;
      }
      cells.push({
        column,
        row,
        x: -halfWidth + tile / 2 + column * tile,
        z: -halfDepth + tile / 2 + row * tile,
      });
    }
  }

  const insideArea = cells.length * tile * tile;
  const apron = apronBounds();
  const outsideArea = (apron.maxX - apron.minX) * (apron.maxZ - apron.minZ) - width * depth;

  return {
    columns,
    rows,
    tile,
    halfWidth,
    halfDepth,
    cells,
    cobble,
    apron,
    holes: propHoles(),
    insideArea,
    outsideArea,
  };
}

function inHole(holes, x, z) {
  for (const hole of holes) {
    const dx = x - hole.x;
    const dz = z - hole.z;
    if (dx * dx + dz * dz < hole.r * hole.r) return true;
  }
  return false;
}

function inRoom(region, x, z) {
  return Math.abs(x) <= region.halfWidth && Math.abs(z) <= region.halfDepth;
}

// The cell a point stands on, named the same way the floor names it.
function cellNameAt(region, x, z) {
  const column = Math.floor((x + region.halfWidth) / region.tile);
  const row = Math.floor((z + region.halfDepth) / region.tile);
  if (column < 0 || row < 0 || column >= region.columns || row >= region.rows) return null;
  return tileName(column, row, region.columns, region.rows);
}

// A blade's place: where it roots, which way it turns, and its width and height jitter.
export function sampleBlades(count, seed = 0x9e3779b9) {
  const region = grassRegions();
  const random = seeded(seed);
  const target = Math.max(1, Math.round(count));
  const share = region.insideArea / (region.insideArea + region.outsideArea);
  const insideTarget = Math.round(target * share);
  const outsideTarget = target - insideTarget;

  const x = new Float32Array(target);
  const y = new Float32Array(target);
  const z = new Float32Array(target);
  const spin = new Float32Array(target);
  const jitter = new Float32Array(target * 2);

  let placed = 0;
  let inside = 0;
  let outside = 0;

  // With the hub: one field over the whole summit, the room included — the flat floor and its straight lane
  // are not drawn, the curving paving is. A blade is never on the stones (the ragged test lets it reach in
  // over their edge) and grows cropped beside them, ordinary in the open and long toward the lip.
  if (CFG.hub?.enabled !== false) {
    let tries = 0;
    const budget = target * 60 + 200;
    while (placed < target && tries < budget) {
      tries += 1;
      const px = region.apron.minX + random() * (region.apron.maxX - region.apron.minX);
      const pz = region.apron.minZ + random() * (region.apron.maxZ - region.apron.minZ);
      const ground = heightAt(px, pz);
      if (ground === null) continue;
      if (pavedAt(px, pz)) continue;
      if (inHole(region.holes, px, pz)) continue;
      x[placed] = px;
      z[placed] = pz;
      y[placed] = ground + 0.01;
      spin[placed] = random() * Math.PI * 2;
      jitter[placed * 2] = 0.7 + random() * 0.6;
      jitter[placed * 2 + 1] = (0.55 + random() * 0.7) * grassHeightAt(px, pz);
      if (inRoom(region, px, pz)) inside += 1;
      else outside += 1;
      placed += 1;
    }
  }

  // Without it: the room's grass cells, then the apron round them.
  // Inside: a grass cell picked at random, then a point in it, then the props' clear patches removed.
  let tries = 0;
  const insideBudget = CFG.hub?.enabled !== false ? 0 : insideTarget * 200 + 200;
  while (inside < insideTarget && tries < insideBudget) {
    tries += 1;
    const cell = region.cells[Math.floor(random() * region.cells.length)];
    const px = cell.x + (random() - 0.5) * region.tile;
    const pz = cell.z + (random() - 0.5) * region.tile;
    if (inHole(region.holes, px, pz)) continue;
    x[placed] = px;
    z[placed] = pz;
    y[placed] = TILE_ROOT;
    spin[placed] = random() * Math.PI * 2;
    jitter[placed * 2] = 0.7 + random() * 0.6;
    jitter[placed * 2 + 1] = 0.55 + random() * 0.7;
    inside += 1;
    placed += 1;
  }

  // Outside: anywhere on the apron that is not over the floor, the nature pieces included.
  tries = 0;
  const outsideBudget = CFG.hub?.enabled !== false ? 0 : outsideTarget * 200 + 200;
  while (outside < outsideTarget && tries < outsideBudget) {
    tries += 1;
    const px = region.apron.minX + random() * (region.apron.maxX - region.apron.minX);
    const pz = region.apron.minZ + random() * (region.apron.maxZ - region.apron.minZ);
    if (inRoom(region, px, pz)) continue;
    // The summit's own surface: no blade past the lip, and every root on the ground it grows from.
    const ground = heightAt(px, pz);
    if (ground === null) continue;
    x[placed] = px;
    z[placed] = pz;
    y[placed] = ground + 0.01;
    spin[placed] = random() * Math.PI * 2;
    jitter[placed * 2] = 0.7 + random() * 0.6;
    jitter[placed * 2 + 1] = 0.55 + random() * 0.7;
    outside += 1;
    placed += 1;
  }

  // The same predicates again, over what was placed: a bug in the sampler shows up as a count here
  // rather than as a blade standing on cobble.
  let onCobble = 0;
  let inProp = 0;
  for (let i = 0; i < placed; i += 1) {
    const px = x[i];
    const pz = z[i];
    if (CFG.hub?.enabled !== false) {
      if (pavedAt(px, pz)) onCobble += 1;
      if (inHole(region.holes, px, pz)) inProp += 1;
    } else if (inRoom(region, px, pz)) {
      if (cellNameAt(region, px, pz) !== 'tile_grass') onCobble += 1;
      if (inHole(region.holes, px, pz)) inProp += 1;
    }
  }

  const area = region.insideArea + region.outsideArea;
  return {
    count: placed,
    requested: target,
    x: x.subarray(0, placed),
    y: y.subarray(0, placed),
    z: z.subarray(0, placed),
    spin: spin.subarray(0, placed),
    jitter: jitter.subarray(0, placed * 2),
    inside,
    outside,
    onCobble,
    inProp,
    density: placed / area,
    cells: region.cells.length,
    cobbleCells: region.cobble,
    area,
  };
}
