// Where the ground smoke is allowed to lie: the summit's outline, as radii round the centre.
//
// The atmosphere pass marches the smoke as a slab in world space, and a slab has no edge: past the lip it
// went on lying at y = 0 over the void. The hub writes its outline here whenever it builds, and the pass
// fades the smoke out a little inside it, so the bank stays on the platform. Nothing here knows about the
// hub or the pass; it is the table between them.

export const SMOKE_EDGE_SAMPLES = 48;

export const smokeEdge = {
  radii: new Float32Array(SMOKE_EDGE_SAMPLES),
  // 0 until something writes an outline: with no edge the smoke lies wherever the stir grid has mass.
  on: 0,
};

// `radiusAt(theta)` is the outline's radius at a bearing, 0 = +x, pi/2 = +z.
export function setSmokeEdge(radiusAt) {
  for (let i = 0; i < SMOKE_EDGE_SAMPLES; i += 1) {
    smokeEdge.radii[i] = radiusAt((i / SMOKE_EDGE_SAMPLES) * Math.PI * 2);
  }
  smokeEdge.on = 1;
}
