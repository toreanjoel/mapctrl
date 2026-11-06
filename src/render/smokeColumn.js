// smokeColumn.js: a standing column of the room's own volumetric smoke — the tornado's funnel. Plain numbers, no
// three.js: a special writes it every frame (kit.vfx.stir.column, room.js) and the atmosphere pass marches it with
// the same noise the ground smoke is made of, so the funnel is one smooth body of smoke, not a pile of puffs.
//
//   on       0..1, how much of it there is (0: the pass skips it)
//   foot, mid, top   [x, z] of the spine at the floor, a control point halfway, and the top (a curve: it sways)
//   H        metres tall;  r0 / r1  the radius at the foot and at the top;  lift  metres of floor left bare under it
//   spin     radians a second the smoke turns at the foot (slower going up);  color [r, g, b];  density per metre
const column = { on: 0, foot: [0, 0], mid: [0, 0], top: [0, 0], H: 4, r0: 0.3, r1: 1.2, lift: 0, spin: 4, color: [0.75, 0.62, 0.45], density: 3 };

export function smokeColumn() {
  return column;
}

export function setSmokeColumn(o = {}) {
  for (const k of Object.keys(column)) if (o[k] !== undefined) column[k] = o[k];
  column.on = Math.max(0, Math.min(1, Number(column.on) || 0));
  column.at = now();
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
// How much column to draw now: a special that stops writing (cleared, the room reset) leaves none behind.
export function smokeColumnOn() {
  return column.on > 0 && now() - (column.at ?? 0) < 600 ? column.on : 0;
}

// The circle (cx, cz, radius) every part of the column sits inside, for the pass's ray test.
export function smokeColumnBox() {
  const { foot, mid, top, r0, r1 } = column;
  const cx = (foot[0] + mid[0] + top[0]) / 3, cz = (foot[1] + mid[1] + top[1]) / 3;
  const off = Math.max(...[foot, mid, top].map(([x, z]) => Math.hypot(x - cx, z - cz)));
  return [cx, cz, off + Math.max(r0, r1) * 1.9 + 0.2];
}
