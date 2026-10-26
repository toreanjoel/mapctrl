// Task 11: the path from the camera side up to the gate, and the gathering floor in front of it.
//
// Irregular, slightly squarish set stones with worn, domed tops, dark mortar gaps between them and the odd
// crack. The route is the walkway's: walkwaySpan() is what the blade layer, the pavement query and collision
// already read, so the stones land exactly where the room expects them. The edges are ragged — stones stick
// out or drop short, and the grass grows right up to the ones that do — never a clean ribbon.
//
// No symbols anywhere on the floor: the stones are stone, and the fallen leaves lying on them come from the
// trees.

import * as THREE from 'three';
import { CFG } from '../../config.js';
import { walkwaySpan } from '../kitLayout.js';
import { SEED } from './seed.js';
import { COLORS, shade, toonVertex, triangleCount } from './look.js';

// One set stone: a truncated pyramid, so its top is domed and its edges are worn rather than cut.
function stone(piece, { x, z, sx, sz, y = 0.0, colour, bevel = 0.12 }) {
  const h = 0.075;
  const bottom = [
    [-sx / 2, 0, -sz / 2], [sx / 2, 0, -sz / 2], [sx / 2, 0, sz / 2], [-sx / 2, 0, sz / 2],
  ];
  const top = [
    [-sx / 2 + bevel, h, -sz / 2 + bevel], [sx / 2 - bevel, h, -sz / 2 + bevel],
    [sx / 2 - bevel, h, sz / 2 - bevel], [-sx / 2 + bevel, h, sz / 2 - bevel],
  ];
  const base = piece.position.length / 3;
  for (const corner of bottom) {
    piece.position.push(x + corner[0], y + corner[1], z + corner[2]);
    piece.color.push(colour.r * 0.72, colour.g * 0.72, colour.b * 0.72);
    piece.normal.push(0, -1, 0);
  }
  for (const corner of top) {
    piece.position.push(x + corner[0], y + corner[1], z + corner[2]);
    piece.color.push(colour.r, colour.g, colour.b);
    piece.normal.push(0, 1, 0);
  }
  piece.index.push(base + 4, base + 5, base + 6, base + 4, base + 6, base + 7);
  for (let i = 0; i < 4; i += 1) {
    const a = base + i;
    const b = base + ((i + 1) % 4);
    const c = base + 4 + ((i + 1) % 4);
    const d = base + 4 + i;
    piece.index.push(a, b, c, a, c, d);
  }
}

export function createPath({ groundY = 0 } = {}) {
  const cfg = CFG.hub?.path ?? {};
  const rand = SEED.random(cfg.seed ?? 6607);
  const span = walkwaySpan();
  const width = Math.min(span.maxX - span.minX, Number(cfg.width ?? 4.2));
  const centreX = (span.minX + span.maxX) / 2;
  const size = Math.max(0.25, Number(cfg.stone ?? 0.72));
  const gap = Math.max(0, Number(cfg.gap ?? 0.055));
  const apron = Math.max(0, Number(cfg.apron ?? 8));
  const halfDepth = CFG.room.depth / 2;

  const piece = { position: [], normal: [], color: [], index: [] };
  const flag = shade(COLORS().flag ?? '#8A6E5C');
  const flagWarm = shade(COLORS().flagWarm ?? '#C59572');
  const mortar = shade(COLORS().mortar ?? '#2C2E30');

  // Rows of stones from the camera side to the gate. Every row is laid across the walkway and each stone is
  // its own width, so the joints never line up.
  let z = halfDepth - 0.3;
  let row = 0;
  let rowCount = 0;
  while (z > -halfDepth + 0.2) {
    const deep = size * rand.between(0.78, 1.18);
    // The gathering floor: wider in front of the gate, and made of the same stones.
    const inApron = z < -halfDepth + apron;
    const rowWidth = inApron ? width + (apron - (z + halfDepth)) * 0.9 : width;
    let x = centreX - rowWidth / 2 + rand.signed(0.12);
    while (x < centreX + rowWidth / 2) {
      const wide = size * rand.between(0.72, 1.3);
      const ragged = SEED.noise2(x * 1.7, z * 1.7, 33);
      // The ragged edge: a stone on the outside of the run sometimes drops short or reaches out.
      const trim = ragged > 0.78 ? rand.between(-0.16, 0.2) : 0;
      const sx = Math.max(0.18, wide - gap - trim);
      const tone = flag.clone().lerp(flagWarm, rand.between(0.15, 0.85));
      tone.lerp(mortar, rand.chance(0.18) ? 0.25 : 0.02);
      tone.multiplyScalar(0.9 + rand.between(0, 0.18));
      stone(piece, {
        x: x + sx / 2,
        z: z - deep / 2,
        sx,
        sz: Math.max(0.16, deep - gap),
        y: groundY + 0.004 + rand.between(0, 0.004),
        colour: tone,
        bevel: Math.min(0.14, sx * 0.18),
      });
      x += sx + gap;
    }
    z -= deep + gap;
    row += 1;
    rowCount += 1;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(piece.position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(piece.normal, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(piece.color, 3));
  geometry.setIndex(piece.index);
  geometry.computeBoundingSphere();

  const mesh = new THREE.Mesh(geometry, toonVertex({ name: 'hub-path', flat: true }));
  mesh.name = 'hub-path';
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  const group = new THREE.Group();
  group.name = 'hub-path';
  group.add(mesh);

  return {
    group,
    mesh,
    // The paved footprint, so the blade layer and the flowers keep off it.
    footprint: {
      minX: centreX - width / 2 - 0.2,
      maxX: centreX + width / 2 + 0.2,
      minZ: -halfDepth,
      maxZ: halfDepth,
      apron,
      apronMinX: centreX - (width + apron * 0.9) / 2,
      apronMaxX: centreX + (width + apron * 0.9) / 2,
    },
    stats: {
      triangles: triangleCount(geometry),
      drawCalls: 1,
      rows: rowCount,
      stones: geometry.index.count / 30,
      width,
      apron,
    },
  };
}
