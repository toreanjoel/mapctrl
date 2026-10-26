import * as THREE from 'three';
import { mulberry32, periodicNoise } from './util.js';

/*
 * All textures are generated at runtime, so the module has no asset dependencies.
 *
 * Leaves: the colour atlas is near-grey (palette colour comes from vertex colours, so one
 * texture serves every palette). A matching normal map gives every leaf a folded midrib,
 * a curled tip and its own tilt, so leaves catch light individually. The normal map's
 * alpha holds a per-leaf "variation" value that the shader uses to swap some leaves to a
 * second palette colour (orange and gold leaves among the reds).
 *
 * Bark: a tileable plated heightfield (tall plates split by deep fissures) turned into a
 * colour map and a normal map, with lichen patches.
 */

// ---------------------------------------------------------------------------
// leaves

// maple outline: [angle from the tip axis in degrees, radius factor]
const MAPLE = [
  [-150, 0.22], [-126, 0.5], [-108, 0.4], [-84, 0.8], [-64, 0.52], [-40, 0.94],
  [-19, 0.58], [0, 1.0], [19, 0.58], [40, 0.94], [64, 0.52], [84, 0.8],
  [108, 0.4], [126, 0.5], [150, 0.22],
];

function maplePoints(len, rnd) {
  const R = len * 0.6, cy = -len * 0.42;
  const base = MAPLE.map(([a, r]) => {
    const rr = R * r * (0.93 + rnd() * 0.14);
    const rad = (a * Math.PI) / 180;
    return [Math.sin(rad) * rr, cy - Math.cos(rad) * rr];
  });
  // serrate: add small teeth between outline points
  const pts = [[0, 0]];
  const all = [[0, 0], ...base, [0, 0]];
  for (let i = 0; i < all.length - 1; i++) {
    const [x0, y0] = all[i], [x1, y1] = all[i + 1];
    if (i > 0) pts.push([x0, y0]);
    if (i === 0 || i === all.length - 2) continue;
    const teeth = 2;
    for (let k = 1; k <= teeth; k++) {
      const t = k / (teeth + 1);
      const mx = x0 + (x1 - x0) * t, my = y0 + (y1 - y0) * t;
      const nx = -(y1 - y0), ny = x1 - x0, nl = Math.hypot(nx, ny) || 1;
      const j = (k % 2 ? 1 : -0.4) * len * 0.025;
      // push outward from the leaf centre
      const sx = Math.sign((mx) * nx + (my - cy) * ny) || 1;
      pts.push([mx + (nx / nl) * j * sx, my + (ny / nl) * j * sx]);
    }
  }
  return pts;
}

function ovalPoints(len) {
  const pts = [];
  const w = len * 0.3;
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const y = -len * t;
    const half = w * Math.sin(Math.PI * Math.pow(t, 0.85));
    pts.push([half, y]);
  }
  for (let i = 20; i >= 0; i--) {
    const t = i / 20;
    pts.push([-w * Math.sin(Math.PI * Math.pow(t, 0.85)), -len * t]);
  }
  return pts;
}

const tracePath = (ctx, pts) => {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
};

const rgb = (r, g, b) => `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
const encN = (n) => rgb((n[0] * 0.5 + 0.5) * 255, (n[1] * 0.5 + 0.5) * 255, (n[2] * 0.5 + 0.5) * 255);
const norm3 = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };

/**
 * Draw one leaf into up to three canvases: colour (A), normal (N) and variation (V).
 * Leaf points toward canvas -y before rotation; `fore` squashes it across (seen at an angle).
 */
function labDrawLeaf({ A, N, V }, L, rnd) {
  const { x, y, rot, len, fore, value, variation, shape, tilt } = L;
  const pts = shape === 'oval' ? ovalPoints(len) : maplePoints(len, rnd);
  const setup = (ctx) => { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(fore, 1); };

  // petiole (leaf stalk) toward the clump centre
  for (const [ctx, col] of [[A, 'rgb(92,82,72)'], [N, encN([0, 0, 1])], [V, 'rgb(0,0,0)']]) {
    if (!ctx) continue;
    setup(ctx);
    ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.2, len * 0.022);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, len * 0.16); ctx.stroke();
    ctx.restore();
  }

  // colour: gradient base -> tip, one half slightly darker (the fold), veins, rim
  setup(A);
  tracePath(A, pts);
  const g = A.createLinearGradient(0, 0, 0, -len);
  const v0 = value * 0.78, v1 = Math.min(255, value * 1.03);
  g.addColorStop(0, rgb(v0, v0, v0)); g.addColorStop(1, rgb(v1, v1, v1));
  A.fillStyle = g; A.fill();
  A.save(); tracePath(A, pts); A.clip();
  A.fillStyle = 'rgba(0,0,0,0.1)'; A.fillRect(0, -len * 1.2, len, len * 1.4);
  A.strokeStyle = 'rgba(255,255,255,0.12)'; A.lineWidth = len * 0.06;
  tracePath(A, pts); A.stroke(); // soft light rim inside the edge
  A.restore();
  A.lineJoin = 'round'; A.lineWidth = Math.max(1, len * 0.018);
  A.strokeStyle = rgb(v0 * 0.8, v0 * 0.8, v0 * 0.8); tracePath(A, pts); A.stroke();
  A.strokeStyle = 'rgba(0,0,0,0.22)'; A.lineWidth = Math.max(1, len * 0.02);
  A.beginPath(); A.moveTo(0, 0); A.lineTo(0, -len * 0.9);
  if (shape !== 'oval') {
    const cy = -len * 0.42;
    for (const a of [-84, -40, 40, 84]) {
      const r = (a * Math.PI) / 180;
      A.moveTo(0, cy); A.lineTo(Math.sin(r) * len * 0.42, cy - Math.cos(r) * len * 0.42);
    }
  } else {
    for (let k = 1; k <= 4; k++) {
      const yy = -len * (0.18 + k * 0.16);
      A.moveTo(0, yy); A.lineTo(len * 0.2, yy - len * 0.1);
      A.moveTo(0, yy); A.lineTo(-len * 0.2, yy - len * 0.1);
    }
  }
  A.stroke();
  A.restore();

  if (N) {
    // texture-space axes for this leaf (v up)
    const cr = Math.cos(rot), sr = Math.sin(rot);
    const X = [cr, -sr], T = [sr, cr];
    const toTex = (nx, nt, nz) => norm3(nx * X[0] + nt * T[0], nx * X[1] + nt * T[1], nz);
    const fold = 0.5, side = tilt + (1 - fore) * 0.8 * Math.sign(tilt || 1);
    setup(N);
    for (const half of [-1, 1]) {
      N.save();
      tracePath(N, pts); N.clip();
      N.beginPath(); N.rect(half < 0 ? -len : 0, -len * 1.3, len, len * 1.6); N.clip();
      const gN = N.createLinearGradient(0, 0, 0, -len);
      const nx = -half * fold + side;
      gN.addColorStop(0, encN(toTex(nx, -0.25, 1)));
      gN.addColorStop(0.55, encN(toTex(nx * 1.1, 0.05, 1)));
      gN.addColorStop(1, encN(toTex(nx * 0.7, 0.45, 1)));
      N.fillStyle = gN;
      N.fillRect(-len, -len * 1.3, len * 2, len * 1.6);
      N.restore();
    }
    // midrib ridge
    N.strokeStyle = encN(toTex(side, 0.1, 1)); N.lineWidth = Math.max(1, len * 0.03);
    N.beginPath(); N.moveTo(0, 0); N.lineTo(0, -len * 0.9); N.stroke();
    N.restore();
  }
  if (V) {
    setup(V);
    tracePath(V, pts);
    const vv = variation * 255;
    V.fillStyle = rgb(vv, vv, vv); V.fill();
    V.restore();
  }
}

/** Twig network inside a clump: a stem entering from below, forking toward the leaves. */
function drawTwigs({ A, N, V }, cx, cy, cell, rnd) {
  const ends = [];
  const root = [cx + (rnd() - 0.5) * cell * 0.1, cy + cell * 0.47];
  const hub = [cx + (rnd() - 0.5) * cell * 0.08, cy + cell * 0.06];
  const forks = 4 + Math.floor(rnd() * 3);
  const segs = [[root, hub, cell * 0.022]];
  for (let i = 0; i < forks; i++) {
    const a = (i / forks) * Math.PI * 2 + rnd() * 0.8;
    const d = cell * (0.16 + rnd() * 0.12);
    const end = [hub[0] + Math.cos(a) * d, hub[1] + Math.sin(a) * d * 0.85];
    segs.push([hub, end, cell * 0.012]);
    ends.push(end);
  }
  for (const [ctx, col] of [[A, 'rgb(58,50,44)'], [N, encN([0, 0, 1])], [V, 'rgb(0,0,0)']]) {
    ctx.lineCap = 'round'; ctx.strokeStyle = col;
    for (const [p0, p1, w] of segs) {
      ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(p0[0], p0[1]);
      ctx.quadraticCurveTo((p0[0] + p1[0]) / 2 + (rnd() - 0.5) * w * 4, (p0[1] + p1[1]) / 2, p1[0], p1[1]);
      ctx.stroke();
    }
  }
  return ends;
}

const canvas2d = (w, h, fill) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  if (fill) { ctx.fillStyle = fill; ctx.fillRect(0, 0, w, h); }
  return ctx;
};

/** Read canvases into a GL-oriented DataTexture (row 0 = bottom). */
function buildTexture(w, h, pixel, srgb) {
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const sy = h - 1 - y;
    for (let x = 0; x < w; x++) pixel((sy * w + x) * 4, (y * w + x) * 4, out);
  }
  const tex = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Four leaf-clump variants side by side (u: 0, .25, .5, .75; each .25 wide).
 * Returns { map, normalMap }. normalMap.a = per-leaf colour variation.
 */
export function makeLeafAtlas({ shape = 'maple', cell = 512, variants = 4, seed = 3 } = {}) {
  const rnd = mulberry32(seed);
  const w = cell * variants, h = cell;
  const A = canvas2d(w, h), N = canvas2d(w, h, encN([0, 0, 1])), V = canvas2d(w, h, 'rgb(0,0,0)');
  const ctxs = { A, N, V };
  for (let v = 0; v < variants; v++) {
    for (const c of [A, N, V]) { c.save(); c.beginPath(); c.rect(v * cell, 0, cell, cell); c.clip(); }
    const cx = v * cell + cell / 2, cy = cell / 2;
    const ends = drawTwigs(ctxs, cx, cy, cell, rnd);
    const leaves = [];
    const count = 30 + Math.floor(rnd() * 8);
    for (let k = 0; k < count; k++) {
      // leaves sit near the twig ends, plus some filling the middle
      const near = ends[Math.floor(rnd() * ends.length)];
      const useEnd = rnd() < 0.6;
      const ang = rnd() * Math.PI * 2;
      const dist = cell * 0.3 * Math.sqrt(rnd());
      const px = useEnd ? near[0] + (rnd() - 0.5) * cell * 0.12 : cx + Math.cos(ang) * dist;
      const py = useEnd ? near[1] + (rnd() - 0.5) * cell * 0.12 : cy + Math.sin(ang) * dist;
      const outA = Math.atan2(py - cy, px - cx);
      const len = cell * (0.13 + rnd() * 0.11);
      const rot = rnd() < 0.25 ? rnd() * Math.PI * 2 : outA + Math.PI / 2 + (rnd() - 0.5) * 1.5;
      const r = rnd();
      leaves.push({
        x: px, y: py, rot, len, shape,
        fore: rnd() < 0.4 ? 0.35 + rnd() * 0.45 : 0.85 + rnd() * 0.15,
        tilt: (rnd() - 0.5) * 0.6,
        value: 175 + rnd() * 80,
        variation: r < 0.74 ? rnd() * 0.1 : r < 0.94 ? 0.45 + rnd() * 0.35 : 1,
        depth: Math.hypot(px - cx, py - cy),
      });
    }
    // far-from-centre leaves first; inner ones overlap them, darker ones underneath
    leaves.sort((a, b) => (b.depth - a.depth) * 0.02 + (a.value - b.value) * 0.01 + (rnd() - 0.5) * 0.6);
    for (const L of leaves) labDrawLeaf(ctxs, L, rnd);
    for (const c of [A, N, V]) c.restore();
  }
  const a = A.getImageData(0, 0, w, h).data, n = N.getImageData(0, 0, w, h).data, vv = V.getImageData(0, 0, w, h).data;
  const map = buildTexture(w, h, (si, di, out) => {
    const al = a[si + 3];
    if (al === 0) { out[di] = out[di + 1] = out[di + 2] = 180; out[di + 3] = 0; return; }
    out[di] = a[si]; out[di + 1] = a[si + 1]; out[di + 2] = a[si + 2]; out[di + 3] = al;
  }, true);
  const normalMap = buildTexture(w, h, (si, di, out) => {
    out[di] = n[si]; out[di + 1] = n[si + 1]; out[di + 2] = n[si + 2]; out[di + 3] = vv[si];
  }, false);
  return { map, normalMap, variants };
}

/** One leaf, for falling leaves and ground litter. */
export function makeSingleLeafTexture({ shape = 'maple', size = 128, seed = 9 } = {}) {
  const rnd = mulberry32(seed);
  const A = canvas2d(size, size);
  labDrawLeaf({ A }, { x: size / 2, y: size * 0.8, rot: 0, len: size * 0.74, fore: 1, tilt: 0, value: 235, variation: 0, shape }, rnd);
  const a = A.getImageData(0, 0, size, size).data;
  return buildTexture(size, size, (si, di, out) => {
    const al = a[si + 3];
    if (al === 0) { out[di] = out[di + 1] = out[di + 2] = 180; out[di + 3] = 0; return; }
    out[di] = a[si]; out[di + 1] = a[si + 1]; out[di + 2] = a[si + 2]; out[di + 3] = al;
  }, true);
}

// ---------------------------------------------------------------------------
// bark

/**
 * Tileable plated bark. Returns { map, normalMap }.
 * Width wraps around the branch, height runs along it (texture is 1:2).
 */
export function makeBarkTextures({ width = 512, height = 1024, seed = 5 } = {}) {
  const periodic = periodicNoise;
  // long, interlacing plates: cellular (F2 - F1) noise on a tall grid, domain-warped
  const rnd = mulberry32(seed);
  const CX = 14, CY = 5;
  const cw = width / CX, ch = height / CY;
  const pts = [];
  for (let jj = 0; jj < CY; jj++) for (let ii = 0; ii < CX; ii++) {
    pts.push({ x: (ii + 0.1 + rnd() * 0.8) * cw, y: (jj + rnd()) * ch, tone: rnd(), lift: rnd() });
  }
  const warp = periodic(4, 5, seed + 3), warp2 = periodic(9, 11, seed + 4);
  const fibre = periodic(110, 6, seed + 7), grain = periodic(160, 320, seed + 9), tone = periodic(5, 4, seed + 8);
  const H = new Float32Array(width * height), TONE = new Float32Array(width * height);
  const ys = 0.09; // squash vertical distance -> long plates
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const u = x / width, v = y / height;
      const wx = x + (warp(u, v) - 0.5) * cw * 1.6 + (warp2(u, v) - 0.5) * cw * 0.6;
      const gi = Math.floor(wx / cw), gj = Math.floor(y / ch);
      let f1 = 1e9, f2 = 1e9, best = pts[0], b1x = 0, b1y = 0, b2x = 0, b2y = 0;
      for (let dj = -3; dj <= 3; dj++) for (let di = -2; di <= 2; di++) {
        const ci = gi + di, cj = gj + dj;
        const ii = ((ci % CX) + CX) % CX, jj = ((cj % CY) + CY) % CY;
        const p = pts[jj * CX + ii];
        const dx = p.x + (ci - ii) * cw - wx;
        const dy = (p.y + (cj - jj) * ch - y) * ys;
        const d = Math.hypot(dx, dy);
        if (d < f1) { f2 = f1; b2x = b1x; b2y = b1y; f1 = d; b1x = dx; b1y = dy; best = p; }
        else if (d < f2) { f2 = d; b2x = dx; b2y = dy; }
      }
      // true pixel distance to the boundary between the two nearest plates, so fissures
      // keep an even width whatever their direction (no smudges at plate ends)
      const ex = b2x - b1x, ey = b2y - b1y, el = Math.hypot(ex, ey) || 1;
      const dBis = (f2 * f2 - f1 * f1) / (2 * el);
      const edge = dBis / Math.hypot(ex / el, (ey / el) * ys);
      let plate = Math.min(1, Math.max(0, (edge - 1.4) / 5));
      plate = plate * plate * (3 - 2 * plate);
      const round = Math.min(1, edge / 16);
      const k = y * width + x;
      H[k] = plate * (0.62 + 0.25 * round + 0.13 * best.lift) + (fibre(u, v) - 0.5) * 0.14 * plate + (grain(u, v) - 0.5) * 0.06;
      TONE[k] = best.tone * 0.6 + tone(u, v) * 0.4;
    }
  }
  const lichenA = periodic(6, 6, seed + 10), lichenB = periodic(24, 30, seed + 11);
  const map = new Uint8Array(width * height * 4), nrm = new Uint8Array(width * height * 4);
  const at = (x, y) => H[((y + height) % height) * width + ((x + width) % width)];
  const strength = 3.0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const k = y * width + x, h = H[k];
      // colour
      const base = 145 + TONE[k] * 70;
      let v = 45 + (base - 45) * Math.min(1, h * 1.15) ;
      let r = v, g = v * 0.96, b = v * 0.9;
      const L = lichenA(x / width, y / height) * 0.7 + lichenB(x / width, y / height) * 0.3;
      const spots = Math.max(0, (L - 0.62) * 4) * Math.min(1, h * 1.5);
      if (spots > 0) {
        const s = Math.min(1, spots) * 0.75;
        r += (175 - r) * s; g += (182 - g) * s; b += (160 - b) * s;
      }
      // texture rows are GL-oriented already (row 0 = v 0)
      const o = k * 4;
      map[o] = r; map[o + 1] = g; map[o + 2] = b; map[o + 3] = 255;
      // normal from height (wrapping)
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const n = norm3(-dx, -dy, 1);
      nrm[o] = (n[0] * 0.5 + 0.5) * 255; nrm[o + 1] = (n[1] * 0.5 + 0.5) * 255; nrm[o + 2] = (n[2] * 0.5 + 0.5) * 255; nrm[o + 3] = 255;
    }
  }
  const mk = (data, srgb) => {
    const t = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };
  return { map: mk(map, true), normalMap: mk(nrm, false) };
}

// ---------------------------------------------------------------------------
// rock

/**
 * Tileable rock surface for triplanar use: a network of fine fractures over chipped,
 * faceted micro-planes, with pits. Returns { map, normalMap }; map is near-grey so the
 * rock shader can colour it, and map.a holds the height (used for cavity tinting).
 */
export function makeRockTextures({ size = 512, seed = 21 } = {}) {
  const rnd = mulberry32(seed);
  const C = 7, cw = size / C;
  const pts = [];
  for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) pts.push({ x: (i + 0.1 + rnd() * 0.8) * cw, y: (j + 0.1 + rnd() * 0.8) * cw, t: rnd(), a: rnd() * 6.28, b: rnd() * 0.5 });
  const big = periodicNoise(4, 4, seed + 1), mid = periodicNoise(12, 12, seed + 2), fine = periodicNoise(64, 64, seed + 3), pit = periodicNoise(40, 40, seed + 4);
  const H = new Float32Array(size * size), T = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const wx = x + (mid(u, v) - 0.5) * cw * 0.5, wy = y + (mid(v + 0.37, u + 0.11) - 0.5) * cw * 0.5;
      const gi = Math.floor(wx / cw), gj = Math.floor(wy / cw);
      let f1 = 1e9, f2 = 1e9, best = pts[0];
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ci = gi + di, cj = gj + dj, ii = ((ci % C) + C) % C, jj = ((cj % C) + C) % C;
        const p = pts[jj * C + ii];
        const d = Math.hypot(p.x + (ci - ii) * cw - wx, p.y + (cj - jj) * cw - wy);
        if (d < f1) { f2 = f1; f1 = d; best = p; } else if (d < f2) f2 = d;
      }
      const edge = (f2 - f1) / 2;
      // only some cell borders are open fractures; the rest are faint seams
      const open = Math.min(1, Math.max(0, (big(u * 0.5 + best.t, v) - 0.42) * 5));
      const crack = 1 - (1 - Math.min(1, Math.max(0, (edge - 0.5) / 3))) * (0.25 + 0.75 * open);
      // each chip is a slightly tilted plane: gives faceted, chiselled micro-relief
      const plane = (Math.cos(best.a) * (wx - best.x) + Math.sin(best.a) * (wy - best.y)) / cw * best.b;
      const pits = Math.max(0, 0.62 - pit(u, v)) * 1.6;
      const k = y * size + x;
      H[k] = 0.3 * crack + 0.3 * big(u, v) + 0.22 * plane + 0.1 * fine(u, v) + 0.08 * mid(u, v) - pits * 0.2;
      T[k] = best.t;
    }
  }
  const map = new Uint8Array(size * size * 4), nrm = new Uint8Array(size * size * 4);
  const at = (x, y) => H[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const k = y * size + x, o = k * 4, h = H[k];
      const v = 120 + 95 * Math.min(1, Math.max(0, h)) + (T[k] - 0.5) * 26;
      map[o] = map[o + 1] = map[o + 2] = Math.max(0, Math.min(255, v));
      map[o + 3] = Math.max(0, Math.min(255, h * 255));
      const dx = (at(x + 1, y) - at(x - 1, y)) * 3.2, dy = (at(x, y + 1) - at(x, y - 1)) * 3.2;
      const n = norm3(-dx, -dy, 1);
      nrm[o] = (n[0] * 0.5 + 0.5) * 255; nrm[o + 1] = (n[1] * 0.5 + 0.5) * 255; nrm[o + 2] = (n[2] * 0.5 + 0.5) * 255; nrm[o + 3] = 255;
    }
  }
  const mk = (data, srgb) => {
    const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };
  return { map: mk(map, true), normalMap: mk(nrm, false) };
}

/** Soft cloud puff (white, alpha carries the shape). Used for valley mist. */
export function makePuffTexture({ size = 256, seed = 11 } = {}) {
  const rnd = mulberry32(seed);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2, d = rnd() * size * 0.22;
    const x = size / 2 + Math.cos(a) * d, y = size / 2 + Math.sin(a) * d * 0.7;
    const r = size * (0.12 + rnd() * 0.18);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.22)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  return new THREE.CanvasTexture(canvas);
}
