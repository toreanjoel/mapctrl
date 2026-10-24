// Where every kit piece stands: the three walls, the props and the nature outside. The floor is its own
// mesh in floor.js — one flush surface, not a piece per cell.
//
// Positions are metres in the room's own frame (the floor spans ±width/2 by ±depth/2). A wall entry
// gives the run along the wall and the edge it faces; the builder drops it flush against that edge
// using the piece's measured depth, so a 2.6 m panel and a 2.68 m trim line up on the room side.

import { CFG } from '../config.js';

const WALL_TRIM = 6;
const WALL_PANEL = 2;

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
  const { width, depth, archWidth } = CFG.room;
  const halfWidth = width / 2;
  const halfDepth = depth / 2;

  // The arch's own piece is archWidth across, and the wall either side of it is filled from the arch's
  // shoulder to the corner with the kit's pieces: one 6 m trim, then two 2 m panels. 2 + 6 + 2 + 2 is
  // the 12 m from the middle to the corner, so nothing is cut and nothing is scaled. There is no gate
  // opening any more: the wall runs the whole way round at one height.
  const shoulder = archWidth / 2;
  const walls = [{ name: 'gate_arch', run: 0, face: 'north' }];
  for (const side of [-1, 1]) {
    walls.push({ name: 'wall_trim', run: side * (shoulder + WALL_TRIM / 2), face: 'north' });
    walls.push({ name: 'wall_panel', run: side * (shoulder + WALL_TRIM + WALL_PANEL / 2), face: 'north' });
    walls.push({ name: 'wall_panel', run: side * (shoulder + WALL_TRIM + WALL_PANEL * 1.5), face: 'north' });

    // The side walls: two 6 m trims reaching in from each end, and two 2 m panels filling the middle.
    const face = side < 0 ? 'west' : 'east';
    walls.push({ name: 'wall_trim', run: side * (halfDepth - WALL_TRIM / 2), face, rotY: Math.PI / 2 });
    walls.push({ name: 'wall_trim', run: -side * (halfDepth - WALL_TRIM / 2), face, rotY: Math.PI / 2 });
    walls.push({ name: 'wall_panel', run: 1, face, rotY: Math.PI / 2 });
    walls.push({ name: 'wall_panel', run: -1, face, rotY: Math.PI / 2 });
  }

  // South: the wall that closes the room, four 6 m trims — the same piece as every other wall.
  const pieces = Math.max(1, Math.round(width / WALL_TRIM));
  const run = width / pieces;
  for (let i = 0; i < pieces; i += 1) {
    walls.push({ name: 'wall_trim', run: -halfWidth + run / 2 + i * run, face: 'south', rotY: Math.PI });
  }

  const props = [];  for (const pillar of CFG.room.pillars) props.push({ name: 'pillar_broken', ...pillar });
  for (const brazier of CFG.room.braziers) props.push({ name: 'brazier', x: brazier.x, z: brazier.z });
  // A banner on each side of the arch, hung on the wall face and turned into the room.
  for (const side of [-1, 1]) props.push({ name: 'banner', x: side * 3.2, z: -halfDepth - 0.02, rotY: Math.PI });

  // Nature lives outside the walls only, hugging them: the tree over the north-west corner, the dead
  // tree, log, boulders and reeds behind the north-east, a bush off the east wall. Nothing is placed
  // south of the ledge, where the void starts.
  const nature = [
    { name: 'tree', x: -14.6, z: -10.6, rotY: 0.6 },
    { name: 'tree_dead', x: 8, z: -11.2, rotY: -0.4 },
    { name: 'log', x: 12.2, z: -11, rotY: 0.3 },
    { name: 'boulders', x: 15, z: -10.4, rotY: 1.1 },
    { name: 'reeds', x: 14.4, z: -6.6, rotY: 0 },
    { name: 'bush', x: 14.6, z: -2, rotY: 0.3 },
    { name: 'rubble', x: -6, z: -10.2, rotY: 0.2 },
  ];

  return { walls, props, nature };
}
