// The shrine's stone, block by block, painted the way the reference sheet paints it (Autumnal Shrine Island
// Asset Showcase.png, "Environment kit" and "Props"): chunky, chipped, roughly square blocks in a cool slate
// grey-blue, lighter where a face looks up, darker on the sides, with a thin warm gold glint along the lower
// edges and the joints — the under-light that makes every piece on the sheet read as painted rather than
// lit. The colour is in the vertices, sampled off the sheet's own pixels, so it holds under any light.
//
// Every builder returns one merged mesh (plus a brass mesh where a piece has trim), origin at the base
// centre, length along +x, front facing +z.

import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { stoneBlockGeometry } from './lab/stone.js';
import { mulberry32 } from './lab/util.js';
import { toonRamp } from '../../render/toon.js';
import { xrayMaterial } from '../../render/xray.js';

// Sampled off the sheet: the block faces, the lit tops, the shadowed sides and the gold edge glint.
const SLATE = {
  faces: ['#3E4458', '#454B5F', '#3A4053', '#4A4F62', '#41465A'],
  top: '#6B7389',
  side: '#262B39',
  gold: '#B98A48',
  moss: '#4E5C33',
};

let slateMaterial = null;
let brassMaterial = null;

// The one material every painted block shares: toon-shaded vertex colour, dithered where it covers the hero.
export function slateStoneMaterial() {
  if (!slateMaterial) {
    slateMaterial = xrayMaterial(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp() }));
    slateMaterial.name = 'slate-stone';
  }
  return slateMaterial;
}

export function slateBrassMaterial() {
  if (!brassMaterial) {
    brassMaterial = xrayMaterial(new THREE.MeshToonMaterial({ color: '#C8964E', emissive: '#4A3214', gradientMap: toonRamp() }));
    brassMaterial.name = 'slate-brass';
  }
  return brassMaterial;
}

const tmpColour = new THREE.Color();

// Paints a block's vertices from its normals: the face tone, lifted toward the lit top where it looks up,
// shadowed on the sides that face away from the camera, gold along the lower bevel (and on some blocks along
// the upper one), and a little moss on the tops of a few. `gold` scales the glint; 0 turns it off.
export function paintSlate(geometry, rng, { gold = 1, moss = 0.15, tone = null } = {}) {
  if (!geometry.attributes.normal) geometry.computeVertexNormals();
  const n = geometry.attributes.normal;
  const count = geometry.attributes.position.count;
  const colour = new Float32Array(count * 3);
  const base = new THREE.Color(tone ?? SLATE.faces[Math.floor(rng() * SLATE.faces.length)]).multiplyScalar(0.92 + rng() * 0.16);
  const top = new THREE.Color(SLATE.top);
  const side = new THREE.Color(SLATE.side);
  const glint = new THREE.Color(SLATE.gold);
  const mossy = new THREE.Color(SLATE.moss);
  const upperGlint = rng() < 0.35;
  const hasMoss = rng() < moss;
  for (let i = 0; i < count; i += 1) {
    const ny = n.getY(i);
    const nz = n.getZ(i);
    const nx = n.getX(i);
    tmpColour.copy(base);
    if (ny > 0.75) tmpColour.lerp(hasMoss ? mossy : top, hasMoss ? 0.75 : 0.55);
    else if (ny > 0.25) tmpColour.lerp(upperGlint ? glint : top, upperGlint ? 0.5 * gold : 0.4);
    else if (ny < -0.25) tmpColour.lerp(glint, 0.7 * gold);
    // The back and the left fall into the shade, as the sheet's light comes from the front right.
    const away = Math.max(0, -nz * 0.6 - nx * 0.4);
    tmpColour.lerp(side, Math.min(0.75, away));
    colour.set([tmpColour.r, tmpColour.g, tmpColour.b], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  return geometry;
}

// One painted block, placed. Rotations are small knocks so no course is ruler-straight.
export function slateBlock(w, h, d, x, y, z, rng, opts = {}) {
  const g = stoneBlockGeometry(w, h, d, rng, { bevel: opts.bevel ?? Math.min(0.09, Math.min(w, h, d) * 0.16), chips: opts.chips ?? true });
  if (opts.rx) g.rotateX(opts.rx);
  if (opts.rz) g.rotateZ(opts.rz);
  g.rotateY(opts.ry ?? (rng() - 0.5) * 0.03);
  g.translate(x, y, z);
  return paintSlate(g, rng, opts);
}

// Merges painted blocks into one mesh in the slate material.
export function slateMesh(parts, name) {
  for (const g of parts) if (g.attributes.uv) g.deleteAttribute('uv');
  const geometry = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry, slateStoneMaterial());
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// A wall of chunky blocks. `step` raises one end by a course or two, as the sheet's wall steps up toward
// its banner; `ruin` lets the top break down unevenly and drops blocks at the foot.
export function slateWallParts({ length = 4, height = 3, thickness = 1, seed = 1, step = 0.4, ruin = 0 } = {}) {
  const rng = mulberry32((seed * 6151 + 7) >>> 0);
  const R = (a, b) => a + (b - a) * rng();
  const parts = [];
  // Where the wall stands taller: the last `step` share of its length.
  const stepAt = length / 2 - length * step;
  const topAt = (x) => {
    let t = height - (step > 0 && x < stepAt ? R(0.55, 0.75) : 0);
    if (ruin) t -= ruin * height * (0.25 + 0.6 * Math.abs(Math.sin(x * 1.3 + seed)));
    return Math.max(0.6, t);
  };
  let y = 0;
  let row = 0;
  while (y < height - 0.1) {
    const ch = R(0.55, 0.75);
    let x = -length / 2 - (row % 2 ? R(0.2, 0.45) : 0);
    while (x < length / 2 - 0.05) {
      const x0 = Math.max(x, -length / 2);
      const x1 = Math.min(x + R(0.6, 1.05), length / 2);
      x = x1;
      const bw = x1 - x0;
      if (bw < 0.25) continue;
      const cx = (x0 + x1) / 2;
      const top = topAt(cx);
      if (y + ch * 0.55 > top) continue;
      const h = Math.min(ch, top - y + 0.08);
      // A few blocks stand proud of the face or sit back from it.
      const dz = rng() < 0.15 ? R(0.04, 0.1) : rng() < 0.1 ? -0.06 : 0;
      parts.push(slateBlock(bw - 0.04, h - 0.04, thickness * R(0.92, 1), cx, y + h / 2, dz, rng));
    }
    y += ch;
    row += 1;
  }
  // Fallen blocks at a ruin's foot.
  if (ruin) {
    const fallen = 2 + Math.floor(rng() * 3);
    for (let k = 0; k < fallen; k += 1) {
      const s = R(0.4, 0.7);
      parts.push(slateBlock(s * R(1, 1.4), s, s * R(0.9, 1.2), R(-length / 2, length / 2), s * 0.42, (rng() < 0.5 ? 1 : -1) * (thickness / 2 + R(0.35, 1.1)), rng, { rx: R(-0.3, 0.3), rz: R(-0.3, 0.3), ry: R(0, 3) }));
    }
  }
  return parts;
}

// A square pillar: a wider plinth, stacked blocks, a cap. Brass bands under the cap and over the plinth.
export function slatePillarParts({ width = 1, height = 3, seed = 2, cap = true } = {}) {
  const rng = mulberry32((seed * 3301 + 9) >>> 0);
  const R = (a, b) => a + (b - a) * rng();
  const parts = [];
  const brass = [];
  const plinth = 0.4;
  parts.push(slateBlock(width + 0.3, plinth, width + 0.3, 0, plinth / 2, 0, rng, { gold: 1.3 }));
  const capH = cap ? 0.38 : 0;
  let y = plinth;
  while (y < height - capH - 0.1) {
    const h = Math.min(R(0.55, 0.8), height - capH - y);
    parts.push(slateBlock(width, h - 0.03, width, R(-0.02, 0.02), y + h / 2, R(-0.02, 0.02), rng));
    y += h;
  }
  if (cap) {
    parts.push(slateBlock(width + 0.22, capH, width + 0.22, 0, y + capH / 2, 0, rng, { gold: 1.2 }));
    const band = new THREE.BoxGeometry(width + 0.05, 0.06, width + 0.05);
    band.translate(0, y - 0.02, 0);
    brass.push(band);
    y += capH;
  }
  const band = new THREE.BoxGeometry(width + 0.34, 0.05, width + 0.34);
  band.translate(0, plinth + 0.01, 0);
  brass.push(band);
  return { parts, brass, topY: y };
}

// A tapered obelisk on a two-step plinth with a pointed head: the sheet's marker stone.
export function slateObeliskParts({ width = 0.5, height = 1.2, seed = 4 } = {}) {
  const rng = mulberry32((seed * 911 + 3) >>> 0);
  const parts = [];
  parts.push(slateBlock(width * 1.55, height * 0.12, width * 1.35, 0, height * 0.06, 0, rng, { gold: 1.4 }));
  parts.push(slateBlock(width * 1.2, height * 0.1, width * 1.05, 0, height * 0.17, 0, rng, { gold: 1.2 }));
  const shaftH = height * 0.62;
  const shaft = new THREE.CylinderGeometry(width * 0.36, width * 0.5, shaftH, 4, 1);
  shaft.rotateY(Math.PI / 4);
  shaft.scale(1, 1, 0.72);
  shaft.translate(0, height * 0.22 + shaftH / 2, 0);
  shaft.deleteAttribute('uv');
  parts.push(paintSlate(mergeVertices(shaft.toNonIndexed(), 1e-4), rng, { gold: 0.6 }));
  const tip = new THREE.ConeGeometry(width * 0.36, height * 0.16, 4, 1);
  tip.rotateY(Math.PI / 4);
  tip.scale(1, 1, 0.72);
  tip.translate(0, height * 0.22 + shaftH + height * 0.08, 0);
  tip.deleteAttribute('uv');
  parts.push(paintSlate(tip, rng, { gold: 0.4 }));
  return parts;
}

// The sheet's lit brazier: a stepped pedestal — base, a shaft with a sunk panel on its face, a cap — and a
// round stone bowl with a brass rim. Returns the parts and the height of the coals.
export function slateBrazierParts({ seed = 6 } = {}) {
  const rng = mulberry32((seed * 577 + 1) >>> 0);
  const parts = [];
  const brass = [];
  parts.push(slateBlock(0.82, 0.22, 0.82, 0, 0.11, 0, rng, { gold: 1.4 }));
  parts.push(slateBlock(0.62, 0.62, 0.62, 0, 0.22 + 0.31, 0, rng, { chips: false }));
  // The sunk panel: a thin darker block set into each face.
  for (const [x, z, ry] of [[0, 0.3, 0], [0.3, 0, Math.PI / 2], [-0.3, 0, Math.PI / 2], [0, -0.3, 0]]) {
    const p = new THREE.BoxGeometry(0.36, 0.38, 0.03);
    p.rotateY(ry);
    p.translate(x, 0.53, z);
    paintSlate(p, rng, { gold: 0.2, tone: '#2E3343' });
    parts.push(p);
  }
  parts.push(slateBlock(0.78, 0.16, 0.78, 0, 0.84 + 0.08, 0, rng, { gold: 1.3 }));
  const bowlY = 1.0;
  const profile = [[0.0, 0], [0.18, 0], [0.22, 0.05], [0.4, 0.14], [0.44, 0.26], [0.4, 0.28], [0.36, 0.2], [0.0, 0.18]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const bowl = new THREE.LatheGeometry(profile, 14);
  bowl.translate(0, bowlY, 0);
  bowl.deleteAttribute('uv');
  parts.push(paintSlate(bowl, rng, { gold: 0.8 }));
  const rim = new THREE.TorusGeometry(0.42, 0.025, 6, 20);
  rim.rotateX(Math.PI / 2);
  rim.translate(0, bowlY + 0.27, 0);
  brass.push(rim);
  return { parts, brass, coalsY: bowlY + 0.2 };
}

// The arch gate: piers of stacked blocks, a ring of chunky voussoirs standing proud of the face with a
// keystone, blocks filling over the arch to a broken, stepped crown, and a brass band round the opening.
export function slateGateParts({ opening = 4.6, crown = 6.8, depth = 2.4, pierW = 2.2, height = 8.6, seed = 5 } = {}) {
  const rng = mulberry32((seed * 9157 + 1) >>> 0);
  const R = (a, b) => a + (b - a) * rng();
  const parts = [];
  const brass = [];
  const r = opening / 2;
  const springY = crown - r;
  const ringT = 1.0;
  // Piers.
  for (const sx of [-1, 1]) {
    let y = 0;
    let row = 0;
    const pierTop = height - R(0.2, 0.9);
    while (y < pierTop - 0.1) {
      const h = Math.min(R(0.6, 0.85), pierTop - y);
      const split = row % 2 ? R(0.4, 0.6) : 1;
      const x0 = sx * r;
      const x1 = sx * (r + pierW);
      const xa = Math.min(x0, x1);
      const width = Math.abs(x1 - x0);
      if (split < 1) {
        const w1 = width * split;
        parts.push(slateBlock(w1 - 0.04, h - 0.04, depth, xa + w1 / 2, y + h / 2, 0, rng));
        parts.push(slateBlock(width - w1 - 0.04, h - 0.04, depth, xa + w1 + (width - w1) / 2, y + h / 2, 0, rng));
      } else {
        parts.push(slateBlock(width - 0.04, h - 0.04, depth, xa + width / 2, y + h / 2, 0, rng));
      }
      y += h;
      row += 1;
    }
  }
  // Voussoirs: chunky sectors, each a little proud of the face, the keystone the proudest.
  const n = 9;
  for (let i = 0; i < n; i += 1) {
    const a0 = Math.PI - (i / n) * Math.PI;
    const a1 = Math.PI - ((i + 1) / n) * Math.PI;
    const key = i === (n - 1) / 2;
    const outer = r + ringT + (key ? 0.35 : R(-0.1, 0.15));
    const shape = new THREE.Shape();
    const steps = 4;
    for (let k = 0; k <= steps; k += 1) {
      const a = a0 + (a1 - a0) * (k / steps);
      const p = [Math.cos(a) * outer, Math.sin(a) * outer];
      if (k) shape.lineTo(...p);
      else shape.moveTo(...p);
    }
    for (let k = steps; k >= 0; k -= 1) {
      const a = a0 + (a1 - a0) * (k / steps);
      shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const d = depth + (key ? 0.3 : R(0.05, 0.2));
    let g = new THREE.ExtrudeGeometry(shape, { depth: d - 0.12, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 1, curveSegments: 4 });
    g.translate(0, springY, -(d - 0.12) / 2);
    g.deleteAttribute('uv');
    g = mergeVertices(g, 1e-4);
    g.computeVertexNormals();
    parts.push(paintSlate(g, rng));
  }
  // Fill over the arch, block by block, up to a broken crown that steps down toward the ends.
  const outer = r + ringT + 0.05;
  let y = springY;
  let row = 0;
  while (y < height - 0.2) {
    const h = R(0.55, 0.75);
    let x = -r - pierW * 0.15 + (row % 2 ? -0.3 : 0);
    while (x < r + pierW * 0.15) {
      const bw = R(0.7, 1.1);
      const cx = x + bw / 2;
      x += bw;
      const archTop = Math.abs(cx) < outer ? springY + Math.sqrt(outer * outer - cx * cx) : springY;
      const crownAt = height - Math.abs(cx) * 0.25 - (rng() < 0.25 ? h : 0);
      if (y < archTop - 0.1 || y + h > crownAt) continue;
      parts.push(slateBlock(bw - 0.04, h - 0.04, depth * R(0.9, 0.98), cx, y + h / 2, 0, rng));
    }
    y += h;
    row += 1;
  }
  // The brass band round the opening, on the front face.
  const band = new THREE.Shape();
  const bw = 0.14;
  const m = 28;
  band.moveTo(-r - bw, 0);
  band.lineTo(-r - bw, springY);
  for (let k = 0; k <= m; k += 1) {
    const a = Math.PI - (k / m) * Math.PI;
    band.lineTo(Math.cos(a) * (r + bw), springY + Math.sin(a) * (r + bw));
  }
  band.lineTo(r + bw, 0);
  band.lineTo(r, 0);
  for (let k = m; k >= 0; k -= 1) {
    const a = Math.PI - (k / m) * Math.PI;
    band.lineTo(Math.cos(a) * r, springY + Math.sin(a) * r);
  }
  band.lineTo(-r, 0);
  band.closePath();
  const bandGeometry = new THREE.ExtrudeGeometry(band, { depth: 0.06, bevelEnabled: false, curveSegments: 28 });
  bandGeometry.translate(0, 0, depth / 2 + 0.02);
  bandGeometry.deleteAttribute('uv');
  brass.push(bandGeometry);
  return { parts, brass };
}

// The brass parts of a piece, merged into one mesh.
export function slateBrassMesh(brass, name) {
  if (!brass.length) return null;
  const flat = brass.map((g) => {
    if (g.attributes.uv) g.deleteAttribute('uv');
    return g.index ? g.toNonIndexed() : g;
  });
  const geometry = mergeGeometries(flat, false);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, slateBrassMaterial());
  mesh.name = name;
  mesh.castShadow = true;
  return mesh;
}
