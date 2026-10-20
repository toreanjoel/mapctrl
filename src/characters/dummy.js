// Training dummy placeholder: stone base, wooden post, bone wrap, brass plate, iron variant.

import { PALETTE } from '../config.js';
import { box, cylinder, group, sphere } from '../render/primitives.js';

export function buildDummy({ armored = false } = {}) {
  const D = PALETTE.dummy;
  const pivot = group();
  const body = group();
  pivot.add(body);

  body.add(cylinder(0.44, 0.5, 0.16, D.stone, { position: [0, 0.08, 0] }));
  body.add(cylinder(0.12, 0.15, 1.05, D.wood, { position: [0, 0.66, 0] }));

  if (armored) {
    body.add(cylinder(0.24, 0.26, 0.56, D.iron, { position: [0, 1.06, 0] }));
    body.add(box([0.56, 0.18, 0.34], D.iron, { position: [0, 1.26, 0] }));
    body.add(cylinder(0.17, 0.18, 0.26, D.iron, { position: [0, 1.5, 0] }));
    body.add(box([0.36, 0.05, 0.06], PALETTE.room.void, { position: [0, 1.52, 0.16], outline: false }));
    body.add(box([0.06, 0.16, 0.32], D.trim, { position: [0, 1.68, 0] }));
  } else {
    body.add(cylinder(0.21, 0.24, 0.58, D.cloth, { position: [0, 1.05, 0] }));
    body.add(box([0.86, 0.1, 0.1], D.wood, { position: [0, 1.24, 0] }));
    body.add(sphere(0.14, D.cloth, { position: [0, 1.52, 0] }));
    body.add(box([0.2, 0.06, 0.2], D.wood, { position: [0, 1.64, 0] }));
  }

  body.add(
    cylinder(0.15, 0.15, 0.05, D.trim, {
      position: [0, 1.1, armored ? 0.24 : 0.22],
      rotation: [Math.PI / 2, 0, 0],
    }),
  );

  return { group: pivot, height: 1.7 };
}
