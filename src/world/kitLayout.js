// Where the kit's surviving props stand, and the walkway's span.
//
// Phase 6 moved the walls, the gate, the path and the nature into src/world/hub/, so this file is down to
// the pillars and the braziers and the two functions the rest of the room reads: walkwaySpan(), which the
// path lays its flagstones on, the blade sampler and collision agree with, and tileName(), which says
// which floor cell is grass.

import { CFG } from '../config.js';

// Which edge material a floor cell would get. The floor itself is one flush surface built in floor.js,
// with a single cobble walkway running from the gate at the north wall down the middle to the void edge.
// The cobble is the only hard surface, and it takes no blades. Both the floor mesh and the blade sampler
// read the walkway's span from here, so the two can never disagree about where the stones are.
export function walkwaySpan() {
  const { width, tile } = CFG.room;
  const columns = Math.round(width / tile);
  const lane = Math.floor(columns / 2) - 1;
  return {
    minX: -width / 2 + lane * tile,
    maxX: -width / 2 + (lane + 2) * tile,
  };
}

// Named per cell, because the blade sampler asks which cell a point stands on.
export function tileName(column, row, columns, rows) {
  const lane = Math.floor(columns / 2) - 1;
  if (column === lane || column === lane + 1) return 'tile_cobble';
  return 'tile_grass';
}

export function kitLayout() {
  // Phase 6: the walls, the gate, the path and every piece of nature are built in src/world/hub/. The kit
  // now supplies three pieces only — the pillars, the braziers and nothing else: the banners hang on the
  // new gate and the new walls, not on the kit's arch. What is left here is where those props stand, and
  // the walkway's span, which the path, the blading and collision all read.
  const walls = [];
  const props = [];
  for (const pillar of CFG.room.pillars) props.push({ name: 'pillar_broken', ...pillar });
  // With the hub built, its own pedestal braziers stand at these spots (hub/shrine.js); the kit's piece is
  // only the placeholder room's.
  if (CFG.hub?.enabled === false) for (const brazier of CFG.room.braziers) props.push({ name: 'brazier', x: brazier.x, z: brazier.z });
  const nature = [];
  return { walls, props, nature };
}
