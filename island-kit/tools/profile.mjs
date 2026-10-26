// Prints a gate model's opening as the portal's CFG.portal.model.opening (kit units = metres / scale), for a
// model placed at `k` times its size with the portal's `scale`.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const [file, kArg, scaleArg] = process.argv.slice(2);
const k = Number(kArg), scale = Number(scaleArg);
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(file);
const tris = [];
for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
  const pos = p.getAttribute('POSITION'); const idx = p.getIndices().getArray();
  for (let i = 0; i < idx.length; i += 3) tris.push([0, 1, 2].map((j) => pos.getElement(idx[i + j], []).map((v) => v * k)));
}
const gapAt = (y) => {
  const xs = [];
  for (const t of tris) {
    const ys = t.map((v) => v[1]);
    if (Math.min(...ys) > y || Math.max(...ys) < y) continue;
    // where the triangle crosses y, along its edges
    for (let a = 0; a < 3; a++) {
      const p = t[a], q = t[(a + 1) % 3];
      if ((p[1] - y) * (q[1] - y) <= 0 && p[1] !== q[1]) xs.push(p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]));
    }
  }
  xs.sort((a, b) => a - b);
  let best = null;
  for (let i = 1; i < xs.length; i++) if (xs[i - 1] < 0.3 && xs[i] > -0.3 && (!best || xs[i] - xs[i - 1] > best[1] - best[0])) best = [xs[i - 1], xs[i]];
  return best;
};
const base = gapAt(1.0);
const centre = (base[0] + base[1]) / 2;
const half = (base[1] - base[0]) / 2;
let crown = 0;
const rows = [];
for (let y = 1.0; y < 12; y += 0.05) {
  const g = gapAt(y);
  if (!g || g[1] - g[0] < 0.25) { crown = y; break; }
  rows.push({ y, l: g[0] - centre, r: g[1] - centre });
}
// The springline: where the opening first narrows by 4% of its width.
const spring = (rows.find((r) => r.r - r.l < half * 2 * 0.96) ?? rows[rows.length - 1]).y;
const profile = [];
const arc = rows.filter((r) => r.y >= spring - 0.3);
const step = Math.max(1, Math.floor(arc.length / 12));
for (let i = 0; i < arc.length; i += step) profile.push([arc[i].l, arc[i].y]);
profile.push([0, crown]);
for (let i = arc.length - 1; i >= 0; i -= step) profile.push([arc[i].r, arc[i].y]);
const u = (v) => +(v / scale).toFixed(3);
console.log(JSON.stringify({ centreX: +centre.toFixed(3), x: 0, half: u(half), spring: u(spring), crown: u(crown), profile: profile.map(([x, y]) => [u(x), u(y)]) }));
