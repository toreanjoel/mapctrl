// The floor's shape as plain numbers: the two grass rectangles, the cobble walkway between them, and
// the cut edge under the void.
//
// No three.js here on purpose. floor.js turns this into one geometry, and .nullrouter/tools/floor-check
// reads it in node, so the rule that keeps the grid out — every rectangle coplanar at y = 0, with its uv
// taken straight from world metres so the texture runs across cell borders instead of restarting at
// each one — is checked without a browser.

import { CFG } from '../config.js';
import { walkwaySpan } from './kitLayout.js';

export const FLOOR_SKIRT = 0.16;

// A rectangle seen from above, corners counter-clockwise when looked at down -y: x0 < x1, z0 < z1.
function rect(x0, z0, x1, z1) {
  return { x0, z0, x1, z1 };
}

export function floorPlan(metres = CFG.floor.metres) {
  const halfWidth = CFG.room.width / 2;
  const halfDepth = CFG.room.depth / 2;
  const lane = walkwaySpan();
  const span = Math.max(0.5, Number(metres) || 2);
  return {
    metres: span,
    halfWidth,
    halfDepth,
    lane,
    // Grass west of the walkway, the walkway, then grass east of it. They share their edges exactly:
    // nothing overlaps, so nothing z-fights, and nothing is missing, so there is no seam to see.
    grass: [rect(-halfWidth, -halfDepth, lane.minX, halfDepth), rect(lane.maxX, -halfDepth, halfWidth, halfDepth)],
    walkway: rect(lane.minX, -halfDepth, lane.maxX, halfDepth),
    // The south edge, where the floor falls away into the void: a vertical face of the same texture.
    skirt: { y0: 0, y1: -FLOOR_SKIRT, z: halfDepth, x0: -halfWidth, x1: halfWidth },
    y: 0,
  };
}
