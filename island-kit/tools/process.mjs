// Turns Tripo exports in ../raw/<name>.glb into spec assets in ../glb/<name>.glb (+ <name>_far.glb).
//
//   node process.mjs                 every raw file that has a row in assets.mjs
//   node process.mjs brazier_lit ... only these
//
// Per asset: one mesh under one root node named after the file, uniform scale to fit the
// spec box (proportions are the model's), origin at the spec's base point, front +Z,
// triangles under the ceiling, base colour only (no metal/roughness), texture at 1024²
// (2048² where the spec says).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import {
  dedup, flatten, join, weld, simplify, prune, textureCompress, getBounds, transformMesh,
} from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { ASSETS } from './assets.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const RAW = path.join(here, '../raw');
const OUT = path.join(here, '../glb');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
await MeshoptSimplifier.ready;

const triCount = (doc) => doc.getRoot().listMeshes().reduce((n, m) =>
  n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0);

// Mat4 (column-major) for scale s about the origin, then translate t, rotate first by ry radians.
function matrix(s, t, ry) {
  const c = Math.cos(ry) * s, n = Math.sin(ry) * s;
  return [c, 0, -n, 0, 0, s, 0, 0, n, 0, c, 0, t[0], t[1], t[2], 1];
}

// The footprint's long axis, as an angle off +x: Tripo turns a model to the camera of the image it was made
// from, so a wall made from a three-quarter view stands at 30–45 degrees. Turning by this lays the long side
// on x and the face on z.
function footprintAngle(root) {
  let n = 0, mx = 0, mz = 0;
  const pts = [];
  for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) {
    const pos = p.getAttribute('POSITION');
    for (let i = 0; i < pos.getCount(); i += 1) {
      const v = pos.getElement(i, []);
      pts.push(v[0], v[2]);
      mx += v[0]; mz += v[2]; n += 1;
    }
  }
  mx /= n; mz /= n;
  let cxx = 0, czz = 0, cxz = 0;
  for (let i = 0; i < pts.length; i += 2) {
    const dx = pts[i] - mx, dz = pts[i + 1] - mz;
    cxx += dx * dx; czz += dz * dz; cxz += dx * dz;
  }
  return 0.5 * Math.atan2(2 * cxz, cxx - czz);
}

// Per-channel mean and spread of the object's own stone pixels in an RGB buffer: background (close to the
// corner colour), near-black and strongly saturated pixels (banner red, portal blue, fire) are left out, so a
// sheet crop and a model texture are compared on their stone alone.
function stoneStats(data, channels, corner) {
  const sum = [0, 0, 0], sq = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < data.length; i += channels) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    if (channels === 4 && data[i + 3] < 128) continue;
    if (corner && Math.abs(r - corner[0]) + Math.abs(g - corner[1]) + Math.abs(b - corner[2]) < 30) continue;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    if (max < 18) continue;
    if (max > 0 && (max - min) / max > 0.42) continue;
    sum[0] += r; sum[1] += g; sum[2] += b;
    sq[0] += r * r; sq[1] += g * g; sq[2] += b * b;
    n += 1;
  }
  const mean = sum.map((v) => v / Math.max(1, n));
  const sd = sq.map((v, k) => Math.sqrt(Math.max(1, v / Math.max(1, n) - mean[k] * mean[k])));
  return { mean, sd, n };
}

// Moves a texture's colours onto the reference crop's (Reinhard-style transfer on the stone statistics), so a
// model that Tripo painted a shade too blue or too warm lands on the sheet's own palette.
async function matchToReference(buffer, refFile, strength) {
  const ref = await sharp(refFile).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const corner = [ref.data[0], ref.data[1], ref.data[2]];
  const want = stoneStats(ref.data, 3, corner);
  const img = await sharp(Buffer.from(buffer)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const have = stoneStats(img.data, 4, null);
  const out = Buffer.from(img.data);
  for (let i = 0; i < out.length; i += 4) {
    for (let k = 0; k < 3; k += 1) {
      const v = (img.data[i + k] - have.mean[k]) / have.sd[k] * want.sd[k] + want.mean[k];
      out[i + k] = Math.max(0, Math.min(255, Math.round(img.data[i + k] + (v - img.data[i + k]) * strength)));
    }
  }
  return sharp(out, { raw: { width: img.info.width, height: img.info.height, channels: 4 } }).png().toBuffer();
}

// Drops triangles whose three vertices all sit above yCut.
function clipAbove(prim, yCut) {
  const pos = prim.getAttribute('POSITION');
  const idx = prim.getIndices();
  const keep = [];
  const a = idx.getArray();
  for (let i = 0; i < a.length; i += 3) {
    const hi = [a[i], a[i + 1], a[i + 2]].every(v => pos.getElement(v, [])[1] > yCut);
    if (!hi) keep.push(a[i], a[i + 1], a[i + 2]);
  }
  idx.setArray(new Uint32Array(keep));
}

async function reduce(doc, ceiling) {
  for (let ratio = Math.min(1, ceiling / triCount(doc)), i = 0; triCount(doc) > ceiling && i < 8; i++) {
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.02 * (i + 1), lockBorder: false }));
    ratio *= 0.85;
  }
}

async function build(name, spec, ceiling) {
  const doc = await io.read(path.join(RAW, `${name}.glb`));
  const root = doc.getRoot();
  await doc.transform(dedup(), flatten(), join({ keepNamed: false }), weld());

  // Bake node transforms into the vertices, then drop every node but one.
  const scene = root.listScenes()[0];
  const meshes = root.listMeshes();
  if (meshes.length !== 1) console.warn(`  ${name}: ${meshes.length} meshes after join (materials differ)`);
  for (const node of root.listNodes()) {
    const mesh = node.getMesh();
    if (mesh) transformMesh(mesh, node.getWorldMatrix());
    node.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
  }
  for (const node of root.listNodes()) if (!node.getMesh()) node.dispose();
  const nodes = root.listNodes();
  const rootNode = nodes[0].setName(name);
  for (const extra of nodes.slice(1)) { rootNode.addChild(extra); extra.setName(`${name}_part`); }
  for (const child of scene.listChildren()) if (child !== rootNode) scene.removeChild(child);
  if (!scene.listChildren().includes(rootNode)) scene.addChild(rootNode);
  scene.setName(name);

  // Optional flame clip, measured on the raw height.
  if (spec.clipAbove) {
    const b = getBounds(scene);
    const yCut = b.min[1] + (b.max[1] - b.min[1]) * spec.clipAbove;
    for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) clipAbove(p, yCut);
    await doc.transform(prune());
  }

  // Turn, fit inside the spec box, then move the base point to the origin.
  const ry = (spec.align ? footprintAngle(root) : 0) + (spec.rotY ?? 0) * Math.PI / 180;
  for (const mesh of root.listMeshes()) transformMesh(mesh, matrix(1, [0, 0, 0], ry));
  let b = getBounds(scene);
  const dims = b.max.map((v, i) => v - b.min[i]);
  const s = Math.min(...spec.size.map((want, i) => want / dims[i]));
  const cx = (b.min[0] + b.max[0]) / 2, cz = (b.min[2] + b.max[2]) / 2;
  const y0 = spec.base === 'bottom' ? b.min[1] : b.max[1];
  const z0 = spec.base === 'rim' ? b.max[2] : cz;
  const t = [-cx * s, -y0 * s - (spec.sink ?? 0), -z0 * s];
  for (const mesh of root.listMeshes()) transformMesh(mesh, matrix(s, t, 0));

  await reduce(doc, ceiling);

  // Base colour only; the toon shader ignores PBR.
  for (const m of root.listMaterials()) {
    m.setMetallicRoughnessTexture(null).setOcclusionTexture(null).setEmissiveTexture(null)
      .setMetallicFactor(0).setRoughnessFactor(1).setName(name);
  }
  const tex = spec.tex ?? 1024;
  await doc.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'png', resize: [tex, tex] }));
  // The stone's colours matched to its own crop of the reference sheet (island-kit/ref/<matchRef>.png).
  if (spec.matchRef) {
    const refFile = path.join(here, '../ref', `${spec.matchRef}.png`);
    for (const t of root.listTextures()) {
      const out = await matchToReference(t.getImage(), refFile, spec.matchStrength ?? 0.85);
      t.setImage(new Uint8Array(out)).setMimeType('image/png');
    }
  }
  // A colour correction toward the reference sheet, where Tripo's texture drifted (e.g. too saturated).
  if (spec.grade) {
    for (const t of root.listTextures()) {
      const out = await sharp(Buffer.from(t.getImage())).modulate(spec.grade).png().toBuffer();
      t.setImage(new Uint8Array(out)).setMimeType('image/png');
    }
  }

  b = getBounds(scene);
  return { doc, tris: triCount(doc), size: b.max.map((v, i) => +(v - b.min[i]).toFixed(2)), min: b.min.map(v => +v.toFixed(2)), scale: +s.toFixed(3) };
}

const want = process.argv.slice(2);
const names = want.length ? want : fs.readdirSync(RAW).filter(f => f.endsWith('.glb')).map(f => f.slice(0, -4));
fs.mkdirSync(OUT, { recursive: true });

for (const name of names) {
  const spec = ASSETS[name];
  if (!spec) { console.warn(`skip ${name}: no row in assets.mjs`); continue; }
  if (!fs.existsSync(path.join(RAW, `${name}.glb`))) { console.warn(`skip ${name}: no raw file`); continue; }
  const main = await build(name, spec, spec.tris);
  await io.write(path.join(OUT, `${name}.glb`), main.doc);
  const ok = main.tris <= spec.tris ? 'ok' : 'OVER';
  console.log(`${name}: ${main.tris}/${spec.tris} tris ${ok}, size ${main.size.join(' × ')} m (spec ${spec.size.join(' × ')}), min y ${main.min[1]}, scale ×${main.scale}`);
  if (spec.far) {
    const far = await build(name, spec, spec.far);
    for (const n of far.doc.getRoot().listNodes()) if (n.getName() === name) n.setName(`${name}_far`);
    far.doc.getRoot().listScenes()[0].setName(`${name}_far`);
    await io.write(path.join(OUT, `${name}_far.glb`), far.doc);
    console.log(`  ${name}_far: ${far.tris}/${spec.far} tris ${far.tris <= spec.far ? 'ok' : 'OVER'}`);
  }
}
