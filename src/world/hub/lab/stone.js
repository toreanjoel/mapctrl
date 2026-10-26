import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, extendMaterial, computeConvexity, makeNoise2D } from './util.js';
import { labCreateRockMaterial } from './rock.js';

/*
 * Modular stone architecture in the style of both reference scenes: big chunky blocks with
 * soft bevels and the odd chipped corner, laid in courses, brass trim, heavy caps.
 *
 *   createStoneMaterial(scheme)  stone (the rock shader: world-space texture, worn edges,
 *                                crevice dirt, moss or leaves on ledges) with per-block tones
 *   createTrimMaterial(scheme)   brass trim
 *   createWall(opts)             wall segment: 'clean', 'crenellated' or 'ruined'
 *   createPillar(opts)           square pillar with cap, for braziers, corners, gate posts
 *   createArchGate(opts)         two piers, a voussoir arch with keystone, caps, brass frame
 *
 * Every piece is one merged stone mesh (+ one trim mesh), sized in metres, origin at the
 * base centre, length along +x and facing +z. Scale or rotate the returned group freely.
 */

export function createStoneMaterial(scheme, mods = []) {
  const m = labCreateRockMaterial({
    palette: scheme.stone, vertexColors: true, gradTop: 7, gradBottom: -1.5,
    textureScale: 0.42, edge: 1.1, cavity: 0.55, strata: 0.04, streaks: 0.22,
    moss: 0.7, mossStart: 0.72, normalStrength: 0.8, mods,
  });
  m.name = 'stone';
  return m;
}

export function createTrimMaterial(scheme, mods = []) {
  const c = new THREE.Color(scheme.trim);
  const m = extendMaterial(new THREE.MeshStandardMaterial({
    color: c, metalness: 0.55, roughness: 0.38, emissive: c.clone().multiplyScalar(0.1),
  }), ...mods);
  m.name = 'trim';
  m.setColor = (hex) => { m.color.set(hex); m.emissive.set(hex).multiplyScalar(0.1); };
  return m;
}

// ---- blocks -----------------------------------------------------------------------------

const nz = makeNoise2D(77);

/** One stone block: rounded box, slightly irregular, maybe a chipped corner. */
export function stoneBlockGeometry(w, h, d, rng, { bevel = 0.07, chips = true } = {}) {
  const r = Math.min(bevel, Math.min(w, h, d) * 0.22);
  let g = new RoundedBoxGeometry(w, h, d, 2, r);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g, 1e-4);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const seed = rng() * 100;
  // chipped corners: dent the area around 0-2 corners
  const dents = [];
  if (chips) {
    const nd = rng() < 0.55 ? (rng() < 0.4 ? 2 : 1) : 0;
    for (let k = 0; k < nd; k++) {
      dents.push({ c: new THREE.Vector3((rng() < 0.5 ? -1 : 1) * w / 2, (rng() < 0.5 ? -1 : 1) * h / 2, (rng() < 0.5 ? -1 : 1) * d / 2), r: Math.min(w, h, d) * (0.25 + rng() * 0.3) });
    }
  }
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // gentle lumpiness on the faces
    const k = (nz(v.x * 2.1 + seed, v.y * 2.3 + v.z * 1.7) - 0.5) * 0.035 * Math.min(w, h, d);
    v.x += Math.sign(v.x) * k; v.y += Math.sign(v.y) * k * 0.6; v.z += Math.sign(v.z) * k;
    for (const dn of dents) {
      const dist = v.distanceTo(dn.c);
      if (dist < dn.r) {
        const f = 1 - dist / dn.r;
        v.addScaledVector(dn.c.clone().normalize(), -f * f * dn.r * 0.45);
      }
    }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** Place a block geometry and give it a tone (vertex colour). */
function placed(g, x, y, z, rotY, tone) {
  g.rotateY(rotY);
  g.translate(x, y, z);
  const n = g.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = tone.r; col[i * 3 + 1] = tone.g; col[i * 3 + 2] = tone.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function toneFor(scheme, rng) {
  const t = scheme.stoneTones || ['#ffffff'];
  return new THREE.Color(t[Math.floor(rng() * t.length)]).multiplyScalar(0.82 + rng() * 0.3);
}

function finish(pieces) {
  const g = mergeGeometries(pieces, false);
  pieces.forEach((p) => p.dispose());
  computeConvexity(g, 1.2);
  g.computeBoundingSphere();
  return g;
}

function meshes(group, stoneGeo, trimGeo, mats, name) {
  const s = new THREE.Mesh(stoneGeo, mats.stone);
  s.castShadow = s.receiveShadow = true;
  s.name = name;
  group.add(s);
  if (trimGeo) {
    const t = new THREE.Mesh(trimGeo, mats.trim);
    t.castShadow = true; t.receiveShadow = true;
    t.name = name + 'Trim';
    group.add(t);
  }
  group.name = name;
  return group;
}

// ---- wall ---------------------------------------------------------------------------------

/**
 * Wall segment. style: 'clean' (cap + trim), 'crenellated' (merlons on top), 'ruined'
 * (ragged top, missing blocks, fallen blocks at the foot).
 */
export function createWall({
  length = 8, height = 2.6, thickness = 1.1, style = 'clean', trim = true, seed = 1,
  scheme, materials,
} = {}) {
  const rng = mulberry32((seed * 7717 + 3) >>> 0);
  const R = (a, b) => a + (b - a) * rng();
  const pieces = [], trimPieces = [];
  const capH = style === 'ruined' ? 0 : 0.34;
  const bodyH = height - capH;
  const ruinNoise = makeNoise2D(seed + 31);
  const topAt = (x) => style !== 'ruined' ? bodyH
    : bodyH * (0.35 + 0.65 * Math.pow(ruinNoise(x * 0.35 + 3, 0.5), 1.4));
  let y = 0, row = 0;
  while (y < bodyH - 0.05) {
    const ch = Math.min(R(0.42, 0.62), bodyH - y);
    let x = -length / 2 + (row % 2 ? -R(0.2, 0.5) : 0);
    while (x < length / 2) {
      const x0 = Math.max(x, -length / 2), x1 = Math.min(x + R(0.75, 1.45), length / 2);
      const bw = x1 - x0;
      x = x1;
      if (bw < 0.2) continue;
      const cx = (x0 + x1) / 2;
      if (y + ch > topAt(cx) + 0.05) continue;                         // ruined top
      if (style === 'ruined' && row > 0 && rng() < 0.06) continue;      // missing block
      const g = stoneBlockGeometry(bw - 0.03, ch - 0.03, thickness * R(0.94, 1.0), rng);
      g.rotateZ(R(-0.012, 0.012));
      pieces.push(placed(g, cx, y + ch / 2, R(-0.03, 0.03), R(-0.015, 0.015), toneFor(scheme, rng)));
    }
    y += ch; row++;
  }
  if (style !== 'ruined') {
    // trim strip, then a course of wide cap slabs that overhang a little
    if (trim) {
      const tg = new THREE.BoxGeometry(length, 0.07, thickness + 0.05);
      tg.translate(0, bodyH + 0.035, 0);
      trimPieces.push(tg);
    }
    let x = -length / 2;
    while (x < length / 2 - 0.1) {
      const sw = Math.min(R(1.3, 2.1), length / 2 - x);
      const g = stoneBlockGeometry(sw - 0.03, capH - 0.02, thickness + 0.16, rng, { bevel: 0.06 });
      pieces.push(placed(g, x + sw / 2, bodyH + 0.07 + capH / 2, 0, 0, toneFor(scheme, rng)));
      x += sw;
    }
    if (style === 'crenellated') {
      // merlons: stacks of chunky blocks with gaps between (crenels)
      const top = bodyH + 0.07 + capH;
      const step = 1.9;
      for (let mx = -length / 2 + 0.55; mx < length / 2 - 0.4; mx += step) {
        const mw = R(0.85, 1.05), stack = rng() < 0.3 ? 1 : 2;
        let yy = top;
        for (let k = 0; k < stack; k++) {
          const mh = R(0.42, 0.55);
          const g = stoneBlockGeometry(mw * (1 - k * 0.08), mh, thickness * R(0.8, 0.95), rng);
          pieces.push(placed(g, mx + mw / 2 + R(-0.05, 0.05), yy + mh / 2, R(-0.04, 0.04), R(-0.06, 0.06), toneFor(scheme, rng)));
          yy += mh;
        }
      }
    }
  } else {
    // fallen blocks at the foot of a ruin
    const nf = 2 + Math.floor(rng() * 4);
    for (let k = 0; k < nf; k++) {
      const s = R(0.4, 0.75);
      const g = stoneBlockGeometry(s * R(1, 1.6), s, s * R(0.9, 1.3), rng);
      g.rotateX(R(-0.3, 0.3)); g.rotateZ(R(-0.3, 0.3));
      pieces.push(placed(g, R(-length / 2, length / 2), s * 0.4, (rng() < 0.5 ? 1 : -1) * (thickness / 2 + R(0.3, 1.2)), R(0, 6.28), toneFor(scheme, rng)));
    }
  }
  const group = new THREE.Group();
  meshes(group, finish(pieces), trimPieces.length ? mergeGeometries(trimPieces) : null, materials, 'wall');
  group.userData = { length, height, thickness, style, topY: style === 'ruined' ? null : bodyH + 0.07 + capH };
  return group;
}

// ---- pillar ---------------------------------------------------------------------------

export function createPillar({ width = 1.3, height = 3.2, trim = true, cap = true, seed = 2, scheme, materials } = {}) {
  const rng = mulberry32((seed * 3301 + 9) >>> 0);
  const R = (a, b) => a + (b - a) * rng();
  const pieces = [], trimPieces = [];
  const capH = cap ? 0.42 : 0;
  // plinth
  const plH = 0.35;
  pieces.push(placed(stoneBlockGeometry(width + 0.25, plH, width + 0.25, rng), 0, plH / 2, 0, 0, toneFor(scheme, rng)));
  let y = plH;
  const bodyTop = height - capH;
  while (y < bodyTop - 0.05) {
    const ch = Math.min(R(0.5, 0.75), bodyTop - y);
    pieces.push(placed(stoneBlockGeometry(width - 0.02, ch - 0.03, width - 0.02, rng), R(-0.02, 0.02), y + ch / 2, R(-0.02, 0.02), R(-0.03, 0.03), toneFor(scheme, rng)));
    y += ch;
  }
  if (cap) {
    if (trim) { const tg = new THREE.BoxGeometry(width + 0.06, 0.07, width + 0.06); tg.translate(0, bodyTop + 0.035, 0); trimPieces.push(tg); }
    pieces.push(placed(stoneBlockGeometry(width + 0.28, capH, width + 0.28, rng, { bevel: 0.06 }), 0, bodyTop + 0.07 + capH / 2, 0, 0, toneFor(scheme, rng)));
  }
  const group = new THREE.Group();
  meshes(group, finish(pieces), trimPieces.length ? mergeGeometries(trimPieces) : null, materials, 'pillar');
  group.userData = { topY: bodyTop + (cap ? 0.07 + capH : 0), width };
  return group;
}

// ---- arch gate --------------------------------------------------------------------------

/** Annular-sector block (a voussoir), extruded with a small bevel, centred in depth. */
function voussoirGeometry(r0, r1, a0, a1, depth) {
  const s = new THREE.Shape();
  const n = 6;
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * (i / n); const p = [Math.cos(a) * r1, Math.sin(a) * r1]; i ? s.lineTo(...p) : s.moveTo(...p); }
  for (let i = n; i >= 0; i--) { const a = a0 + (a1 - a0) * (i / n); s.lineTo(Math.cos(a) * r0, Math.sin(a) * r0); }
  s.closePath();
  const bev = 0.05;
  let g = new THREE.ExtrudeGeometry(s, { depth: depth - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev * 0.8, bevelSegments: 2, curveSegments: 4 });
  g.translate(0, 0, -(depth - bev * 2) / 2);
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-4);
  g.computeVertexNormals();
  return g;
}

/**
 * Arch gate. opening = clear width, springY = height where the arch starts, depth = through
 * the wall. Returns a group with userData: { opening, springY, radius, depth, height,
 * pierFaces: [{ x, z }] for banners/torches, portal: { width, height, y } }.
 */
export function createArchGate({
  opening = 4.2, springY = 3.0, depth = 2.0, pierW = 2.0, height = 6.6, trim = true, seed = 5,
  scheme, materials,
} = {}) {
  const rng = mulberry32((seed * 9157 + 1) >>> 0);
  const R = (a, b) => a + (b - a) * rng();
  const pieces = [], trimPieces = [];
  const r = opening / 2, archT = 0.95;
  const pierX = r + pierW / 2;
  // piers: big blocks, two per course, cap blocks above the arch line
  for (const sx of [-1, 1]) {
    let y = 0, row = 0;
    const capStart = height - 1.25;
    while (y < capStart - 0.05) {
      const ch = Math.min(R(0.55, 0.8), capStart - y);
      const split = row % 2 ? R(0.4, 0.6) : 0;
      if (split) {
        const w1 = pierW * split, w2 = pierW - w1;
        pieces.push(placed(stoneBlockGeometry(w1 - 0.03, ch - 0.03, depth, rng), sx * pierX - pierW / 2 + w1 / 2, y + ch / 2, 0, 0, toneFor(scheme, rng)));
        pieces.push(placed(stoneBlockGeometry(w2 - 0.03, ch - 0.03, depth, rng), sx * pierX + pierW / 2 - w2 / 2, y + ch / 2, 0, 0, toneFor(scheme, rng)));
      } else {
        pieces.push(placed(stoneBlockGeometry(pierW - 0.03, ch - 0.03, depth, rng), sx * pierX, y + ch / 2, 0, 0, toneFor(scheme, rng)));
      }
      y += ch; row++;
    }
    // heavy cap: a slab and a big block on top, like the reference
    if (trim) { const tg = new THREE.BoxGeometry(pierW + 0.06, 0.07, depth + 0.06); tg.translate(sx * pierX, capStart + 0.035, 0); trimPieces.push(tg); }
    pieces.push(placed(stoneBlockGeometry(pierW + 0.3, 0.38, depth + 0.3, rng), sx * pierX, capStart + 0.07 + 0.19, 0, 0, toneFor(scheme, rng)));
    pieces.push(placed(stoneBlockGeometry(pierW * 0.92, 0.85, depth * 0.92, rng), sx * pierX + R(-0.05, 0.05), capStart + 0.45 + 0.42, 0, R(-0.05, 0.05), toneFor(scheme, rng)));
  }
  // voussoirs: odd count so there is a keystone at the top
  const nV = 11;
  for (let i = 0; i < nV; i++) {
    const a0 = Math.PI - (i / nV) * Math.PI, a1 = Math.PI - ((i + 1) / nV) * Math.PI;
    const key = i === (nV - 1) / 2;
    const g = voussoirGeometry(r, r + archT + (key ? 0.3 : R(-0.05, 0.08)), a1 + 0.012, a0 - 0.012, depth * (key ? 1.04 : 1));
    g.translate(0, springY, 0);
    pieces.push(placed(g, 0, 0, 0, 0, toneFor(scheme, rng)));
  }
  // fill above the arch, between the piers, where it clears the voussoirs
  const outer = r + archT + 0.05;
  let y = springY;
  const fillTop = height - 1.25 + 0.07 + 0.38;
  while (y < fillTop - 0.1) {
    const ch = Math.min(R(0.5, 0.7), fillTop - y);
    let x = -r, row = 0;
    while (x < r - 0.05) {
      const bw = Math.min(R(0.8, 1.4), r - x);
      const xa = x, xb = x + bw;
      const xn = Math.min(Math.abs(xa), Math.abs(xb)) * (xa < 0 && xb > 0 ? 0 : 1);
      const archTop = xn < outer ? springY + Math.sqrt(outer * outer - xn * xn) : springY;
      if (y >= archTop) pieces.push(placed(stoneBlockGeometry(bw - 0.03, ch - 0.03, depth * 0.96, rng), (xa + xb) / 2, y + ch / 2, 0, 0, toneFor(scheme, rng)));
      x = xb; row++;
    }
    y += ch;
  }
  // brass frame: around the inner curve and down the jambs, front and back faces
  if (trim) {
    for (const zf of [1, -1]) {
      const s = new THREE.Shape();
      const bw = 0.13, n = 32;
      for (let i = 0; i <= n; i++) { const a = Math.PI - (i / n) * Math.PI; const p = [Math.cos(a) * (r + bw), Math.sin(a) * (r + bw)]; i ? s.lineTo(...p) : s.moveTo(...p); }
      for (let i = n; i >= 0; i--) { const a = Math.PI - (i / n) * Math.PI; s.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false, curveSegments: 32 });
      g.deleteAttribute('uv');
      g.translate(0, springY, zf > 0 ? depth / 2 + 0.005 : -depth / 2 - 0.055);
      trimPieces.push(g);
      for (const sx of [-1, 1]) {
        const j = new THREE.BoxGeometry(bw, springY, 0.05);
        j.translate(sx * (r + bw / 2), springY / 2, zf * (depth / 2 + 0.03));
        trimPieces.push(j);
      }
    }
  }
  const group = new THREE.Group();
  const trimGeo = trimPieces.length ? mergeGeometries(trimPieces.map((g) => { if (g.attributes.uv) g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; }), false) : null;
  trimGeo?.computeVertexNormals();
  meshes(group, finish(pieces), trimGeo, materials, 'archGate');
  group.userData = {
    opening, springY, radius: r, depth, height,
    pierFaces: [-1, 1].map((sx) => ({ x: sx * pierX, z: depth / 2 })),
    portal: { width: opening, height: springY + r, y: 0 },
  };
  return group;
}

// ---- large ruins for the background -----------------------------------------------------
// Built at a "block scale" of ~1 m and meant to be scaled up (the stone texture is in world
// space, so it stays consistent). At distance they read as the aqueduct and spires that rise
// out of the gorge fog in the battle reference.

/**
 * Aqueduct: tall piers joined by round arches, with a deck on top. `broken` lists span
 * indices whose arch and deck have collapsed (the piers are left as stumps).
 */
export function createAqueduct({ spans = 6, spanW = 7, pierW = 2.2, pierH = 16, deckH = 2.2, depth = 2.4, broken = [], seed = 21, scheme, materials } = {}) {
  const rng = mulberry32((seed * 5113 + 7) >>> 0);
  const R = (a, b) => a + (b - a) * rng();
  const pieces = [];
  const L = spans * (spanW + pierW) + pierW;
  const r = spanW / 2;
  const springY = pierH - r;
  const isBroken = (i) => broken.includes(i);
  for (let p = 0; p <= spans; p++) {
    const x = -L / 2 + pierW / 2 + p * (spanW + pierW);
    // a pier next to two collapsed spans is shorter and ragged
    const stump = (p === 0 || isBroken(p - 1)) && (p === spans || isBroken(p));
    const h = stump ? pierH * R(0.35, 0.7) : pierH + deckH;
    let y = 0;
    while (y < h - 0.1) {
      const ch = Math.min(R(0.9, 1.3), h - y);
      if (stump && y > h - 2.5 && rng() < 0.4) { y += ch; continue; }
      pieces.push(placed(stoneBlockGeometry(pierW * R(0.97, 1.0), ch - 0.05, depth, rng, { bevel: 0.1 }), x + R(-0.04, 0.04), y + ch / 2, 0, 0, toneFor(scheme, rng)));
      y += ch;
    }
  }
  for (let i = 0; i < spans; i++) {
    if (isBroken(i)) continue;
    const cx = -L / 2 + pierW + i * (spanW + pierW) + spanW / 2;
    const nV = 9;
    for (let k = 0; k < nV; k++) {
      const a0 = Math.PI - (k / nV) * Math.PI, a1 = Math.PI - ((k + 1) / nV) * Math.PI;
      const g = voussoirGeometry(r, r + 1.0, a1 + 0.015, a0 - 0.015, depth);
      g.translate(cx, springY, 0);
      pieces.push(placed(g, 0, 0, 0, 0, toneFor(scheme, rng)));
    }
    // spandrel fill above the arch
    for (let y = springY; y < pierH - 0.1; y += 1.1) {
      for (let x = -r; x < r - 0.1; x += 1.4) {
        const xn = Math.min(Math.abs(x), Math.abs(x + 1.4)) * (x < 0 && x + 1.4 > 0 ? 0 : 1);
        if (y >= springY + Math.sqrt(Math.max(0, (r + 1.05) ** 2 - xn * xn))) {
          pieces.push(placed(stoneBlockGeometry(1.35, Math.min(1.05, pierH - y), depth * 0.96, rng, { bevel: 0.08 }), cx + x + 0.7, y + Math.min(1.05, pierH - y) / 2, 0, 0, toneFor(scheme, rng)));
        }
      }
    }
    // deck (water channel walls) along this span
    let x = cx - spanW / 2 - pierW / 2;
    while (x < cx + spanW / 2 + pierW / 2 - 0.2) {
      const bw = Math.min(R(1.4, 2.2), cx + spanW / 2 + pierW / 2 - x);
      pieces.push(placed(stoneBlockGeometry(bw - 0.05, deckH, depth + 0.3, rng, { bevel: 0.1 }), x + bw / 2, pierH + deckH / 2, 0, 0, toneFor(scheme, rng)));
      x += bw;
    }
  }
  const group = new THREE.Group();
  meshes(group, finish(pieces), null, materials, 'aqueduct');
  group.userData = { length: L, height: pierH + deckH };
  return group;
}

/** Ruined square tower: courses of blocks tapering slightly, broken ragged top. */
export function createRuinTower({ width = 4, height = 22, seed = 31, roof = false, scheme, materials } = {}) {
  const rng = mulberry32((seed * 2311 + 5) >>> 0);
  const R = (a, b) => a + (b - a) * rng();
  const pieces = [];
  const brk = makeNoise2D(seed + 5);
  let y = 0;
  while (y < height) {
    const t = y / height;
    const w = width * (1 - 0.12 * t);
    const ch = R(0.9, 1.2);
    // four faces, each a row of blocks; the top edge is broken on some faces
    for (let f = 0; f < 4; f++) {
      const topF = height * (0.78 + 0.22 * brk(f * 3.1, 0.5));
      if (y > topF) continue;
      const n = Math.max(2, Math.round(w / R(1.2, 1.6)));
      for (let k = 0; k < n; k++) {
        if (y > topF - 2 && rng() < 0.35) continue;
        const bw = w / n;
        const off = -w / 2 + bw * (k + 0.5) + ((Math.floor(y) % 2) ? bw * 0.25 : 0);
        if (Math.abs(off) > w / 2) continue;
        const g = stoneBlockGeometry(bw - 0.05, ch - 0.05, 0.9, rng, { bevel: 0.09 });
        const ang = (f * Math.PI) / 2;
        const px = Math.cos(ang) * (w / 2 - 0.45) - Math.sin(ang) * off, pz = Math.sin(ang) * (w / 2 - 0.45) + Math.cos(ang) * off;
        pieces.push(placed(g, px, y + ch / 2, pz, -ang + Math.PI / 2, toneFor(scheme, rng)));
      }
    }
    // dark windows: skip nothing, the fog reads them as solid; add a cornice every ~7 m
    if (y > 2 && Math.floor(y / 7) !== Math.floor((y + ch) / 7) && y < height * 0.75) {
      pieces.push(placed(stoneBlockGeometry(w + 0.5, 0.45, w + 0.5, rng, { bevel: 0.08 }), 0, y + ch, 0, 0, toneFor(scheme, rng)));
    }
    y += ch;
  }
  if (roof) {
    const cone = new THREE.ConeGeometry(width * 0.62, height * 0.35, 4, 1);
    cone.rotateY(Math.PI / 4);
    cone.translate(0, height + height * 0.175, 0);
    cone.deleteAttribute('uv');
    pieces.push(placed(cone.index ? cone : cone, 0, 0, 0, 0, toneFor(scheme, rng)));
  }
  const group = new THREE.Group();
  meshes(group, finish(pieces), null, materials, 'ruinTower');
  group.userData = { height };
  return group;
}
