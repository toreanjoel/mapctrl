// Where every kit piece stands: the 12 × 8 floor, the three walls, the props and the nature outside.
//
// Positions are metres in the room's own frame (the floor spans ±width/2 by ±depth/2). A wall entry
// gives the run along the wall and the edge it faces; the builder drops it flush against that edge
// using the piece's measured depth, so a 2.6 m panel and a 2.68 m trim line up on the room side.

import { CFG } from '../config.js';

const WALL_TRIM = 6;
const WALL_PANEL = 2;

// Which edge material a floor cell gets. The fighting area is slate; the outer ring carries grass,
// dirt and moss at the wall bases and the void edge, with a cobble lane from the gate to the ledge and
// gravel along the north wall. The pattern is fixed by the cell, so the floor is the same every load.
function tileName(column, row, columns, rows) {
  // A cobble lane runs from the gate to the void edge down the middle of the room.
  if (column === Math.floor(columns / 2) - 1 || column === Math.floor(columns / 2)) return 'tile_cobble';
  const edgeX = column === 0 || column === columns - 1;
  const edgeZ = row === 0 || row === rows - 1;
  if (!edgeX && !edgeZ) return 'tile_slate';

  const hash = (column * 7 + row * 13) % 6;
  if (row === 0) return hash < 2 ? 'tile_gravel' : 'tile_grass';
  if (row === rows - 1) {
    // The void edge: bare earth breaking up into grass.
    if (hash < 2) return 'tile_mud';
    return hash < 4 ? 'tile_dirt' : 'tile_grass';
  }
  if (edgeX) return hash < 3 ? 'tile_moss' : 'tile_grass';
  return hash < 2 ? 'tile_grass' : 'tile_slate';
}

export function kitLayout() {
  const { width, depth, tile, gateWidth } = CFG.room;
  const halfWidth = width / 2;
  const halfDepth = depth / 2;
  const columns = Math.round(width / tile);
  const rows = Math.round(depth / tile);

  const floor = [];
  for (let column = 0; column < columns; column += 1) {
    for (let row = 0; row < rows; row += 1) {
      floor.push({
        name: tileName(column, row, columns, rows),
        x: -halfWidth + tile / 2 + column * tile,
        z: -halfDepth + tile / 2 + row * tile,
      });
    }
  }

  const walls = [];
  // North: gate_arch centred on the 4 m gate, a 6 m trim run each side, 2 m panels filling to the
  // corners. East and west: a trim run in each corner and the two panels between them.
  walls.push({ name: 'gate_arch', run: 0, face: 'north' });
  for (const side of [-1, 1]) {
    walls.push({ name: 'wall_trim', run: side * (gateWidth / 2 + WALL_TRIM / 2), face: 'north' });
    walls.push({ name: 'wall_panel', run: side * (gateWidth / 2 + WALL_TRIM + WALL_PANEL / 2), face: 'north' });
    walls.push({ name: 'wall_panel', run: side * halfWidth - side * WALL_PANEL / 2, face: 'north' });

    const face = side < 0 ? 'west' : 'east';
    walls.push({ name: 'wall_trim', run: side * (halfDepth - WALL_TRIM / 2), face, rotY: Math.PI / 2 });
    walls.push({ name: 'wall_trim', run: -side * (halfDepth - WALL_TRIM / 2), face, rotY: Math.PI / 2 });
    walls.push({ name: 'wall_panel', run: 1, face, rotY: Math.PI / 2 });
    walls.push({ name: 'wall_panel', run: -1, face, rotY: Math.PI / 2 });
  }

  const props = [];
  for (const pillar of CFG.room.pillars) props.push({ name: 'pillar_broken', ...pillar });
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

  return { floor, walls, props, nature };
}
