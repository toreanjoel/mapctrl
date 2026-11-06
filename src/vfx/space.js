// The effects' own space. The kit was made on a flat floor at y = 0; a game with terrain sets SPACE.y to the
// ground under the action each frame, the whole effects group is drawn raised by it (VFX.update), and every
// read of a body's world position goes through fx() so it lands in that raised space. Heights the kit writes
// (setY(0.6), "0.6 above the floor") then mean what they meant on the flat floor.
export const SPACE = { y: 0 };
/** World → effect space, in place. */
export const fx = (v) => { v.y -= SPACE.y; return v; };
