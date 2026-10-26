import * as THREE from 'three';
import { mulberry32, makeNoise2D, computeConvexity } from './util.js';

/*
 * The rock underside of a floating island, sculpted as one solid.
 *
 * Stylised rock is usually sculpted with planar cuts: big flat faces, crisp edges and deep
 * crevices, with a clear big / medium / small hierarchy. This does the same in code:
 *
 *   1. A hidden core: an upside-down mountain, lopsided and off-centre.
 *   2. Many rock chunks, each a convex block cut by ~12 planes (front ridges, chamfered
 *      corners, ledge undersides, or a pyramid point). Big flat blocks just under the soil,
 *      taller and more vertical lower down, long spikes converging on one dominant tip,
 *      and small chips filling the crevices.
 *   3. Everything is fused as a signed distance field and meshed as ONE surface (surface
 *      nets), so chunks really merge into the mass, with no floating or intersecting pieces.
 *   4. Ambient occlusion is baked per vertex from the distance field, so crevices between
 *      chunks go dark. Convexity is baked too, for worn light edges in the shader.
 */

const tmpV = new THREE.Vector3();

export function buildIslandRock({
  edgeAt, top, depth, radius, seed = 4, voxel = 0.32, lod = 0, detail = 1,
}) {
  const S = radius / 26;
  const far = lod === 1;
  const rng = mulberry32((seed * 9137 + 41) >>> 0);
  const R = (a, b) => a + (b - a) * rng();
  const nA = makeNoise2D(seed + 11);
  const nS1 = makeNoise2D(seed + 21), nS2 = makeNoise2D(seed + 22), nS3 = makeNoise2D(seed + 23);

  // ---- soil: a blanket over the rock ---------------------------------------------------
  // Earth on a cliff top is not a separate layer: it drapes over the rock, settles into the
  // gaps and thins out downward. So the soil is grown from the rock's own surface: thick
  // under the turf, thinning with depth, with ragged tongues running down into crevices.
  // Rock that sticks out further than the blanket pokes through it.
  const soilTop = -0.55 * S;          // hidden inside the turf
  const soilBottomAt = (a, x, z) => {
    const band = 0.05 + 2.1 * Math.pow(nS1(a * 2.6, 0.3), 1.3);                  // broad thick / thin stretches
    const tongue = Math.pow(nS2(a * 11, 1.7), 2.2) * 5.0;          // runs of earth down crevices
    const lumps = (nS3(x * 0.7, z * 0.7) - 0.5) * 0.6;
    return -2.4 * S - (band + tongue + lumps) * S;
  };
  /** Blanket thickness at a point (0 below the soil's bottom edge). */
  const soilThickness = (a, x, y, z) => {
    const yB = soilBottomAt(a, x, z);
    const fade = THREE.MathUtils.smoothstep(y, yB, yB + 1.6 * S);
    const clump = 0.75 + 0.5 * nS3(x * 0.45 + y * 0.3, z * 0.45);
    // thick right under the turf, so it covers the rock there completely
    const topBoost = 1 + 1.2 * THREE.MathUtils.smoothstep(y, -3.2 * S, -1.6 * S);
    return 1.0 * S * clump * fade * topBoost;
  };

  const bottom = -depth;
  const H = top - bottom;

  // ---- 1. core: inverted mountain -------------------------------------------------------
  const coreEnd = 0.8; // core reaches 80% of the depth; the tip spikes finish it
  const lobe = [R(0, 6.28), R(0, 6.28), R(0, 6.28), R(0, 6.28)];
  const drift = new THREE.Vector2(R(-1, 1), R(-1, 1)).normalize().multiplyScalar(radius * 0.12);
  const tAt = (y) => THREE.MathUtils.clamp((top - y) / H, 0, 1);
  const centerAt = (y) => { const k = Math.pow(tAt(y), 1.5); return [drift.x * k, drift.y * k]; };
  const profile = (t) => {
    // slight bulge just under the soil, then a steep, slightly concave taper
    const u = Math.min(1, t / coreEnd);
    const bulge = 0.04 * Math.sin(Math.min(1, t / 0.18) * Math.PI);
    return Math.max(0, 0.9 * (0.3 * Math.sqrt(Math.max(0, 1 - u * u)) + 0.7 * Math.pow(1 - u, 1.25)) + bulge);
  };
  const lobes = (a, t) => 1 + Math.min(1, t * 1.6) * (0.26 * Math.sin(2 * a + lobe[0]) + 0.16 * Math.sin(3 * a + lobe[1]) + 0.09 * Math.sin(5 * a + lobe[2]));
  /** Radius of the core at angle a, height y. */
  const coreRadius = (a, y) => {
    const t = tAt(y);
    return edgeAt(a) * profile(t) * lobes(a, t);
  };

  // ---- 2. chunks ----------------------------------------------------------------------
  const chunks = [];
  const U = new THREE.Vector3(), O = new THREE.Vector3(), Sd = new THREE.Vector3();
  const local = (nu, no, ns) => new THREE.Vector3().addScaledVector(U, nu).addScaledVector(O, no).addScaledVector(Sd, ns).normalize();

  /**
   * One convex chunk. c = centre, axis = long axis (pointing down), out = facing direction.
   * w = width (across), h = length (along axis), th = thickness (in/out).
   * style 'block' ends in a flat (tilted) underside, 'spike' ends in a pyramid point.
   */
  function addChunk(c, axis, out, w, h, th, style) {
    U.copy(axis).normalize();
    O.copy(out).addScaledVector(U, -out.dot(U)).normalize();
    Sd.crossVectors(U, O).normalize();
    const planes = [];
    const add = (n, d) => planes.push({ n: [n.x, n.y, n.z], d: d + n.dot(c) });
    const support = (n) => Math.abs(n.dot(U)) * h / 2 + Math.abs(n.dot(O)) * th / 2 + Math.abs(n.dot(Sd)) * w / 2;
    // front: two or three faces meeting in vertical ridges, tilted a little up or down
    const nFront = rng() < 0.45 ? 3 : 2;
    const tilt = R(-0.12, 0.28);
    for (let k = 0; k < nFront; k++) {
      const b = nFront === 2 ? (k ? 1 : -1) * R(0.3, 0.75) : (k - 1) * R(0.5, 0.85);
      add(local(tilt, Math.cos(b), Math.sin(b)), th / 2 * R(0.85, 1.05));
    }
    add(local(0, -1, 0), th / 2);                                        // back (buried)
    add(local(R(-0.25, 0.25), R(-0.2, 0.35), 1), w / 2 * R(0.9, 1.05));     // sides
    add(local(R(-0.25, 0.25), R(-0.2, 0.35), -1), w / 2 * R(0.9, 1.05));
    add(local(-1, R(-0.35, 0.15), R(-0.3, 0.3)), h / 2 * R(0.9, 1.0));       // top end
    if (style === 'spike') {
      // pyramid point: three faces meeting at the tip
      const tip = c.clone().addScaledVector(U, h / 2).addScaledVector(O, R(-0.15, 0.3) * th).addScaledVector(Sd, R(-0.2, 0.2) * w);
      const g = R(0.95, 1.2), rot = R(0, 6.28);
      for (let k = 0; k < 3; k++) {
        const a = rot + (k / 3) * Math.PI * 2 + R(-0.3, 0.3);
        const n = local(Math.cos(g), Math.sin(g) * Math.cos(a), Math.sin(g) * Math.sin(a));
        planes.push({ n: [n.x, n.y, n.z], d: n.dot(tip) });
      }
    } else {
      add(local(1, R(-0.15, 0.55), R(-0.35, 0.35)), h / 2 * R(0.85, 1.0)); // ledge underside
    }
    // chamfers: knock off corners so blocks never read as boxes
    const nCham = 2 + Math.floor(rng() * 3);
    for (let k = 0; k < nCham; k++) {
      const n = local(R(-1, 1), R(0.2, 1), R(-1, 1));
      add(n, support(n) * R(0.68, 0.84));
    }
    const ext = Math.hypot(w, h, th) / 2 + 0.2;
    chunks.push({ planes, min: [c.x - ext, c.y - ext, c.z - ext], max: [c.x + ext, c.y + ext, c.z + ext] });
  }

  // helpers to place chunks on the core surface
  const tipPoint = new THREE.Vector3(...(() => { const [cx, cz] = centerAt(bottom); return [cx + R(-0.06, 0.06) * radius, bottom, cz + R(-0.06, 0.06) * radius]; })());
  const surfacePoint = (a, y) => {
    const [cx, cz] = centerAt(y), r = coreRadius(a, y);
    return new THREE.Vector3(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r);
  };
  const surfaceFrame = (a, y) => {
    // outward normal and down-slope tangent of the core at (a, y)
    const p = surfacePoint(a, y), py = surfacePoint(a, y - 0.5), pa = surfacePoint(a + 0.02, y);
    const down = py.clone().sub(p).normalize();
    const n = new THREE.Vector3().crossVectors(pa.clone().sub(p), down).normalize().negate();
    if (n.x * Math.cos(a) + n.z * Math.sin(a) < 0) n.negate();
    return { p, down, n };
  };

  const chunkScale = S * (far ? 1.25 : 1);
  // rows from the soil line down; chunk size and shape change with depth
  let y = top - 1.2 * S;
  let row = 0;
  while (y > bottom + H * 0.22) {
    const t = tAt(y);
    const big = THREE.MathUtils.lerp(1, 0.62, t);
    const h = THREE.MathUtils.lerp(3.6, 9.5, Math.pow(t, 0.8)) * chunkScale;
    const w = THREE.MathUtils.lerp(6.0, 3.6, t) * chunkScale * big / 0.85;
    const circ = Math.PI * 2 * radius * Math.max(profile(t), 0.08);
    const n = Math.max(3, Math.round(circ / (w * 0.95)));
    const a0 = R(0, 6.28) + row * 0.5;
    for (let k = 0; k < n; k++) {
      if (rng() < 0.08) continue; // the odd gap shows a deep crevice
      // big / medium / small: a few huge slabs, mostly medium blocks, some small ones
      const roll = rng();
      const sz = roll < 0.16 ? R(1.7, 2.3) : roll < 0.78 ? R(0.85, 1.15) : R(0.5, 0.7);
      const a = a0 + ((k + R(-0.35, 0.35)) / n) * Math.PI * 2;
      const yy = y + R(-0.3, 0.3) * h;
      const { p, down, n: nrm } = surfaceFrame(a, yy);
      // long axis: follow the slope near the top, aim at the tip lower down
      const toTip = tipPoint.clone().sub(p).normalize();
      const axis = down.clone().lerp(toTip, THREE.MathUtils.smoothstep(t, 0.25, 0.75)).normalize();
      const th = R(2.8, 4.4) * chunkScale * big * Math.sqrt(sz);
      const hh = h * R(0.8, 1.25) * sz, ww = w * R(0.75, 1.2) * Math.sqrt(sz);
      const proud = th * R(0.1, 0.45) * (t < 0.06 ? 0.3 : 1) * (sz > 1.5 ? 1.25 : 1);
      const c = p.clone().addScaledVector(nrm, proud - th / 2).addScaledVector(axis, hh * 0.15);
      // never poke up through the soil
      const reachUp = hh / 2 * Math.abs(axis.y) + th / 2;
      if (c.y + reachUp > top + 0.2 * S) c.y = top + 0.2 * S - reachUp;
      const style = rng() < THREE.MathUtils.smoothstep(t, 0.3, 0.75) ? 'spike' : 'block';
      addChunk(c, axis, nrm, ww, hh, th, style);
    }
    y -= h * R(0.5, 0.65);
    row++;
  }

  // buttresses: 3-5 large masses that push out of the taper and break the silhouette
  {
    const nB = far ? 3 : 3 + Math.floor(rng() * 3);
    const a0 = R(0, 6.28);
    for (let k = 0; k < nB; k++) {
      const a = a0 + (k / nB) * Math.PI * 2 + R(-0.4, 0.4);
      const t = R(0.2, 0.5);
      const yy = top - t * H;
      const { p, down, n: nrm } = surfaceFrame(a, yy);
      const hh = R(11, 17) * S, ww = R(6, 9) * S, th = R(5, 7) * S;
      const axis = down.clone().lerp(tipPoint.clone().sub(p).normalize(), 0.5).normalize();
      const c = p.clone().addScaledVector(nrm, R(0.5, 1.6) * S).addScaledVector(axis, hh * 0.1);
      addChunk(c, axis, nrm, ww, hh, th, rng() < 0.6 ? 'spike' : 'block');
      // a medium block or two clustered on each buttress
      for (let m = 0; m < 2; m++) {
        const off = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(R(-1, 1) * ww * 0.6);
        const c2 = c.clone().add(off).addScaledVector(nrm, th * R(0.15, 0.35)).addScaledVector(axis, R(-0.3, 0.3) * hh);
        const s2 = R(0.35, 0.55);
        addChunk(c2, axis, nrm, ww * s2, hh * s2, th * s2, rng() < 0.5 ? 'spike' : 'block');
      }
    }
  }

  // the tip: one dominant spike and a few shorter ones around it
  {
    const mainH = H * 0.42;
    const yTop = bottom + mainH;
    const [cx, cz] = centerAt(yTop);
    const axis = tipPoint.clone().sub(new THREE.Vector3(cx, yTop, cz)).normalize();
    const c = tipPoint.clone().addScaledVector(axis, -mainH / 2);
    const out = new THREE.Vector3(R(-1, 1), 0, R(-1, 1)).normalize();
    addChunk(c, axis, out, mainH * 0.3, mainH, mainH * 0.26, 'spike');
    const nSec = far ? 2 : 4;
    for (let k = 0; k < nSec; k++) {
      const a = R(0, 6.28);
      const hh = mainH * R(0.45, 0.75);
      const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const tp = tipPoint.clone().addScaledVector(dir, R(0.12, 0.22) * radius).setY(bottom + H * R(0.1, 0.24));
      const ax = new THREE.Vector3(0, -1, 0).addScaledVector(dir, R(0.15, 0.35)).normalize();
      addChunk(tp.clone().addScaledVector(ax, -hh / 2), ax, dir, hh * 0.32, hh, hh * 0.28, 'spike');
    }
  }

  // small chips in the crevices: the "small" in big / medium / small
  if (!far) {
    const nChips = Math.round(90 * detail);
    for (let k = 0; k < nChips; k++) {
      const yy = top - R(0.04, 0.7) * H;
      const a = R(0, 6.28);
      const { p, down, n: nrm } = surfaceFrame(a, yy);
      const s = R(1.0, 2.4) * S;
      const c = p.clone().addScaledVector(nrm, s * R(0.15, 0.5)); // seated in the surface
      if (c.y + s > top) continue;
      addChunk(c, down, nrm, s * R(0.9, 1.5), s * R(1.0, 2.0), s * R(0.8, 1.1), rng() < 0.4 ? 'spike' : 'block');
    }
  }

  // ---- 3. distance field on a grid ------------------------------------------------------
  const vx = voxel * S * (far ? 2.2 : 1);
  let maxR = 0;
  for (let k = 0; k < 64; k++) maxR = Math.max(maxR, edgeAt((k / 64) * Math.PI * 2));
  const pad = 2 * vx;
  const minB = [-maxR * 1.12 - pad, bottom - 3 * S - pad, -maxR * 1.12 - pad];
  const maxB = [maxR * 1.12 + pad, 0.3 * S + pad, maxR * 1.12 + pad];
  const nx = Math.ceil((maxB[0] - minB[0]) / vx) + 1, ny = Math.ceil((maxB[1] - minB[1]) / vx) + 1, nz = Math.ceil((maxB[2] - minB[2]) / vx) + 1;
  const F = new Float32Array(nx * ny * nz);
  const IDX = (i, j, k) => i + nx * (j + ny * k);
  // core: radius looked up from a (height x angle) table instead of trig per voxel
  const NA = 512;
  const radTab = new Float32Array(ny * NA), cxTab = new Float32Array(ny), czTab = new Float32Array(ny);
  for (let j = 0; j < ny; j++) {
    const yy = minB[1] + j * vx;
    const [cx, cz] = centerAt(yy);
    cxTab[j] = cx; czTab[j] = cz;
    for (let q = 0; q < NA; q++) radTab[j * NA + q] = coreRadius((q / NA) * Math.PI * 2, yy);
  }
  const capY = top + 0.35 * S;
  for (let k = 0; k < nz; k++) {
    const z = minB[2] + k * vx;
    for (let i = 0; i < nx; i++) {
      const x = minB[0] + i * vx;
      for (let j = 0; j < ny; j++) {
        const yy = minB[1] + j * vx;
        const dx = x - cxTab[j], dz = z - czTab[j];
        const r = Math.sqrt(dx * dx + dz * dz);
        let af = (Math.atan2(dz, dx) / (Math.PI * 2)) * NA; if (af < 0) af += NA;
        const q0 = Math.floor(af) % NA, q1 = (q0 + 1) % NA, f = af - Math.floor(af);
        const rad = radTab[j * NA + q0] * (1 - f) + radTab[j * NA + q1] * f;
        F[IDX(i, j, k)] = Math.max((r - rad) * 0.75, yy - capY);
      }
    }
  }
  // chunks: only visit the voxels inside each chunk's bounds
  for (const ch of chunks) {
    const i0 = Math.max(0, Math.floor((ch.min[0] - minB[0]) / vx)), i1 = Math.min(nx - 1, Math.ceil((ch.max[0] - minB[0]) / vx));
    const j0 = Math.max(0, Math.floor((ch.min[1] - minB[1]) / vx)), j1 = Math.min(ny - 1, Math.ceil((ch.max[1] - minB[1]) / vx));
    const k0 = Math.max(0, Math.floor((ch.min[2] - minB[2]) / vx)), k1 = Math.min(nz - 1, Math.ceil((ch.max[2] - minB[2]) / vx));
    const P = ch.planes, np = P.length;
    const pn = new Float32Array(np * 4);
    P.forEach((p, q) => { pn[q * 4] = p.n[0]; pn[q * 4 + 1] = p.n[1]; pn[q * 4 + 2] = p.n[2]; pn[q * 4 + 3] = p.d; });
    for (let k = k0; k <= k1; k++) {
      const z = minB[2] + k * vx;
      for (let j = j0; j <= j1; j++) {
        const yy = minB[1] + j * vx;
        let id = IDX(i0, j, k);
        for (let i = i0; i <= i1; i++, id++) {
          const x = minB[0] + i * vx;
          const cur = F[id];
          let d = yy - capY; // cap every chunk below the soil line too
          if (d >= cur) continue;
          let q = 0;
          for (; q < np * 4; q += 4) {
            const v = pn[q] * x + pn[q + 1] * yy + pn[q + 2] * z - pn[q + 3];
            if (v > d) { d = v; if (d >= cur) break; } // can no longer beat what's there
          }
          if (d < cur) F[id] = d;
        }
      }
    }
  }
  // gentle large-scale surface noise, so planes are not dead flat over many metres
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const id = IDX(i, j, k);
    if (Math.abs(F[id]) < 3 * vx) F[id] += (nA((minB[0] + i * vx) * 0.35 + (minB[1] + j * vx) * 0.11, (minB[2] + k * vx) * 0.35) - 0.5) * 0.18 * S;
  }

  // soil blanket: dilate the rock surface by the local soil thickness (keep a copy of the
  // rock-only field in this band so each vertex can tell soil from rock afterwards)
  const sj0 = Math.max(0, Math.floor((-8 * S - minB[1]) / vx)), sj1 = Math.min(ny - 1, Math.ceil((soilTop + 0.6 * S - minB[1]) / vx));
  const bandH = sj1 - sj0 + 1;
  const rockBand = new Float32Array(nx * nz * bandH).fill(10);
  {
    for (let k = 0; k < nz; k++) {
      const z = minB[2] + k * vx;
      for (let i = 0; i < nx; i++) {
        const x = minB[0] + i * vx;
        const r = Math.hypot(x, z);
        if (r < maxR * 0.6 - 4 * S) continue; // well inside: hidden under the turf anyway
        const a = Math.atan2(z, x), e = edgeAt(a);
        for (let j = sj0; j <= sj1; j++) {
          const id = IDX(i, j, k), y = minB[1] + j * vx;
          // near the top the rock stays inside the rim, so the earth is outermost there and the
          // rock emerges from under it lower down, but never reaches past the rim
          const rimClip = r - Math.min(e - 0.45 * S, e - 1.0 * S + Math.max(0, -2.4 * S - y) * 0.5) - (nS2(a * 7, 3.1) - 0.5) * 0.5 * S;
          const fr = Math.max(F[id], rimClip);
          F[id] = fr;
          rockBand[i + nx * ((j - sj0) + bandH * k)] = fr;
          const t = soilThickness(a, x, y, z);
          if (t <= 0) continue;
          // soil face: bulges out just under the turf lip, then slopes back in to the rock
          const below = Math.max(0, -1.2 * S - y);
          const tuck = Math.max(0, y + 1.4 * S) * 2.2; // above this, stay inside the turf lip
          const lip = e + 0.3 * S - below * 0.28 - tuck + (nS1(a * 17, y * 0.9 / S) - 0.5) * 0.4 * S;
          const d = Math.max(fr - t, y - soilTop, (r - lip) * 0.9);
          if (d < fr) F[id] = d;
        }
      }
    }
  }
  const sampleRock = (x, y, z) => {
    const fx = (x - minB[0]) / vx, fy = (y - minB[1]) / vx - sj0, fz = (z - minB[2]) / vx;
    const i = Math.round(fx), j = Math.round(fy), k = Math.round(fz);
    if (i < 0 || k < 0 || i >= nx || k >= nz || j < 0 || j >= bandH) return 0; // outside band: rock
    return rockBand[i + nx * (j + bandH * k)];
  };

  const sample = (x, y, z) => {
    const fx = (x - minB[0]) / vx, fy = (y - minB[1]) / vx, fz = (z - minB[2]) / vx;
    const i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz);
    if (i < 0 || j < 0 || k < 0 || i >= nx - 1 || j >= ny - 1 || k >= nz - 1) return 10;
    const u = fx - i, v = fy - j, w = fz - k;
    const c = (a, b, t) => a + (b - a) * t;
    const id = IDX(i, j, k), sx = 1, sy = nx, sz = nx * ny;
    return c(
      c(c(F[id], F[id + sx], u), c(F[id + sy], F[id + sy + sx], u), v),
      c(c(F[id + sz], F[id + sz + sx], u), c(F[id + sz + sy], F[id + sz + sy + sx], u), v), w);
  };
  const grad = (x, y, z, out) => {
    const e = vx * 0.5;
    out.set(sample(x + e, y, z) - sample(x - e, y, z), sample(x, y + e, z) - sample(x, y - e, z), sample(x, y, z + e) - sample(x, y, z - e));
    const l = out.length();
    return l > 1e-8 ? out.multiplyScalar(1 / l) : out.set(0, 1, 0);
  };

  // ---- 4. surface nets ----------------------------------------------------------------
  const vertIndex = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [];
  const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const CORNER = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const cv = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let neg = 0;
    for (let c = 0; c < 8; c++) {
      const v = F[IDX(i + CORNER[c][0], j + CORNER[c][1], k + CORNER[c][2])];
      cv[c] = v; if (v < 0) neg++;
    }
    if (neg === 0 || neg === 8) continue;
    let sx = 0, sy = 0, sz = 0, cnt = 0;
    for (const [a, b] of EDGES) {
      const va = cv[a], vb = cv[b];
      if ((va < 0) === (vb < 0)) continue;
      const t = va / (va - vb);
      sx += CORNER[a][0] + (CORNER[b][0] - CORNER[a][0]) * t;
      sy += CORNER[a][1] + (CORNER[b][1] - CORNER[a][1]) * t;
      sz += CORNER[a][2] + (CORNER[b][2] - CORNER[a][2]) * t;
      cnt++;
    }
    vertIndex[IDX(i, j, k)] = pos.length / 3;
    pos.push(minB[0] + (i + sx / cnt) * vx, minB[1] + (j + sy / cnt) * vx, minB[2] + (k + sz / cnt) * vx);
  }
  const idx = [];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v0 = F[IDX(i, j, k)];
    // x edge
    const vxp = F[IDX(i + 1, j, k)];
    if ((v0 < 0) !== (vxp < 0)) quad(vertIndex[IDX(i, j - 1, k - 1)], vertIndex[IDX(i, j, k - 1)], vertIndex[IDX(i, j, k)], vertIndex[IDX(i, j - 1, k)], v0 < 0);
    const vyp = F[IDX(i, j + 1, k)];
    if ((v0 < 0) !== (vyp < 0)) quad(vertIndex[IDX(i - 1, j, k - 1)], vertIndex[IDX(i - 1, j, k)], vertIndex[IDX(i, j, k)], vertIndex[IDX(i, j, k - 1)], v0 < 0);
    const vzp = F[IDX(i, j, k + 1)];
    if ((v0 < 0) !== (vzp < 0)) quad(vertIndex[IDX(i - 1, j - 1, k)], vertIndex[IDX(i, j - 1, k)], vertIndex[IDX(i, j, k)], vertIndex[IDX(i - 1, j, k)], v0 < 0);
  }

  // ---- 5. project to the surface, normals, occlusion -------------------------------------
  const nVert = pos.length / 3;
  const P = new Float32Array(pos), N = new Float32Array(nVert * 3), AO = new Float32Array(nVert);
  const g = new THREE.Vector3();
  const aoStep = 0.7 * S;
  for (let v = 0; v < nVert; v++) {
    let x = P[v * 3], y2 = P[v * 3 + 1], z = P[v * 3 + 2];
    for (let it = 0; it < 2; it++) {
      const d = sample(x, y2, z);
      grad(x, y2, z, g);
      x -= g.x * d; y2 -= g.y * d; z -= g.z * d;
    }
    P[v * 3] = x; P[v * 3 + 1] = y2; P[v * 3 + 2] = z;
    grad(x, y2, z, g);
    N[v * 3] = g.x; N[v * 3 + 1] = g.y; N[v * 3 + 2] = g.z;
    // distance-field AO: how much nearby rock closes in along the normal
    let occ = 0, wsum = 0;
    for (let s = 1; s <= 5; s++) {
      const dist = aoStep * s * s * 0.6;
      const d = sample(x + g.x * dist, y2 + g.y * dist, z + g.z * dist);
      const wgt = 1 / s;
      occ += wgt * Math.max(0, (dist - d) / dist);
      wsum += wgt;
    }
    AO[v] = THREE.MathUtils.clamp(1 - (occ / wsum) * 1.6, 0.18, 1);
  }

  // orient every triangle to face out of the rock (agree with the field gradient)
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2];
    const e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
    const fx = e1y * e2z - e1z * e2y, fy = e1z * e2x - e1x * e2z, fz = e1x * e2y - e1y * e2x;
    const gx = N[a] + N[b] + N[c], gy = N[a + 1] + N[b + 1] + N[c + 1], gz = N[a + 2] + N[b + 2] + N[c + 2];
    if (fx * gx + fy * gy + fz * gz < 0) { const tmp = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = tmp; }
  }

  // keep only the main rock: any piece not connected to it is dropped, so nothing floats
  const parent = new Int32Array(nVert).map((_, i) => i);
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  for (let t = 0; t < idx.length; t += 3) {
    const a = find(idx[t]), b = find(idx[t + 1]), c = find(idx[t + 2]);
    parent[b] = a; parent[find(c)] = a;
  }
  const triCount = new Map();
  for (let t = 0; t < idx.length; t += 3) { const r = find(idx[t]); triCount.set(r, (triCount.get(r) || 0) + 1); }
  let mainRoot = -1, best = -1;
  for (const [r, c] of triCount) if (c > best) { best = c; mainRoot = r; }
  const remap = new Int32Array(nVert).fill(-1);
  const keptIdx = [];
  let nKept = 0;
  for (let t = 0; t < idx.length; t += 3) {
    if (find(idx[t]) !== mainRoot) continue;
    for (let q = 0; q < 3; q++) {
      const v = idx[t + q];
      if (remap[v] < 0) remap[v] = nKept++;
      keptIdx.push(remap[v]);
    }
  }
  const P2 = new Float32Array(nKept * 3), N2 = new Float32Array(nKept * 3), AO2 = new Float32Array(nKept), SOIL = new Float32Array(nKept);
  for (let v = 0; v < nVert; v++) {
    const r = remap[v];
    if (r < 0) continue;
    P2[r * 3] = P[v * 3]; P2[r * 3 + 1] = P[v * 3 + 1]; P2[r * 3 + 2] = P[v * 3 + 2];
    N2[r * 3] = N[v * 3]; N2[r * 3 + 1] = N[v * 3 + 1]; N2[r * 3 + 2] = N[v * 3 + 2];
    AO2[r] = AO[v];
    // soil where the surface sits out beyond the rock; a soft band where rock emerges
    const above = sampleRock(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
    SOIL[r] = THREE.MathUtils.smoothstep(above, 0.06 * S, 0.32 * S);
  }
  // drop the caps hidden under the turf (everything high up and well inside the rim)
  {
    const out = [];
    for (let t = 0; t < keptIdx.length; t += 3) {
      const a = keptIdx[t] * 3, b = keptIdx[t + 1] * 3, c = keptIdx[t + 2] * 3;
      const cx = (P2[a] + P2[b] + P2[c]) / 3, cy = (P2[a + 1] + P2[b + 1] + P2[c + 1]) / 3, cz = (P2[a + 2] + P2[b + 2] + P2[c + 2]) / 3;
      const hidden = cy > soilTop - 0.25 * S || (cy > capY - 0.25 * S && Math.hypot(cx, cz) < edgeAt(Math.atan2(cz, cx)) - 3.6 * S);
      if (!hidden) out.push(keptIdx[t], keptIdx[t + 1], keptIdx[t + 2]);
    }
    keptIdx.length = 0;
    for (const v of out) keptIdx.push(v);
  }
  const dropped = triCount.size - 1;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P2, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(N2, 3));
  geo.setAttribute('ao', new THREE.BufferAttribute(AO2, 1));
  geo.setAttribute('soil', new THREE.BufferAttribute(SOIL, 1));
  geo.setIndex(nKept > 65535 ? new THREE.Uint32BufferAttribute(keptIdx, 1) : new THREE.Uint16BufferAttribute(keptIdx, 1));
  computeConvexity(geo, 0.9);
  geo.computeBoundingSphere();

  return {
    geometry: geo,
    chunks: chunks.length,
    droppedPieces: dropped,
    grid: [nx, ny, nz],
    /** Outer radius of the rock at angle a, height y (for placing mist around it). */
    radiusAt: (a, yy) => coreRadius(a, yy) + 3.5 * S,
    /** Height of the soil's bottom edge at angle a (roots hang from here). */
    soilBottomAt: (a) => { const e = edgeAt(a); return soilBottomAt(a, Math.cos(a) * e, Math.sin(a) * e); },
  };
}
