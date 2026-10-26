import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, makeNoise2D, extendMaterial, smoothstep } from './util.js';
import { labCreateRockMaterial } from './rock.js';
import { buildIslandRock } from './islandRock.js';

/*
 * A floating island, top to bottom:
 *
 *   turf      grass surface that rolls over a rounded lip at the edge
 *   soil      a band of earth under the turf, with roots hanging out of it
 *   rock      one sculpted solid (islandRock.js): big plane-cut blocks just under the soil,
 *             taller and more vertical lower down, long spikes converging on one dominant
 *             tip, small chips in the crevices, all fused into a single mesh with baked
 *             crevice occlusion
 *
 * The rock uses the shared triplanar rock material (world space), so the island can be
 * built at any size.
 */

export const ISLAND_DEFAULTS = {
  seed: 4,
  radius: 26,        // average radius of the top
  depth: 44,         // top surface to the lowest spire tip
  wobble: 1,         // how irregular the outline is
  voxel: 0.32,       // rock mesh resolution in metres (at radius 26); smaller = finer
  roots: 46,         // hanging roots (0 to disable)
  lod: 0,            // 0 = hero, 1 = distant (lighter)
  turfColor: '#4f6127',
  turfColorWarm: '#6a6431',
  soilColor: '#46332a',
  rootColor: '#8a6c55',
  rockPalette: 'slate',
};

export function createFloatingIsland(options = {}) {
  const o = { ...ISLAND_DEFAULTS, ...options };
  const rng = mulberry32((o.seed * 4421 + 7) >>> 0);
  const R = (a, b) => a + (b - a) * rng();
  const nA = makeNoise2D(o.seed + 1), nB = makeNoise2D(o.seed + 2), nC = makeNoise2D(o.seed + 3);
  const far = o.lod === 1;
  const S = o.radius / 26; // scale factor relative to the reference island

  // ---- outline and top surface ------------------------------------------------
  const ph = [R(0, 6.28), R(0, 6.28), R(0, 6.28), R(0, 6.28)];
  const edgeAt = (a) => o.radius * (1 + o.wobble * (0.085 * Math.sin(3 * a + ph[0]) + 0.055 * Math.sin(5 * a + ph[1]) + 0.03 * Math.sin(9 * a + ph[2]) + 0.014 * Math.sin(17 * a + ph[3])));
  const topNoise = (x, z) => (nA(x * 0.08 / S, z * 0.08 / S) - 0.5) * 0.4 * S + (nB(x * 0.25, z * 0.25) - 0.5) * 0.08;
  const roll = 1.4 * S; // width of the rounded roll-off at the rim
  const surfaceAt = (x, z) => {
    const a = Math.atan2(z, x), r = Math.hypot(x, z), e = edgeAt(a);
    const k = smoothstep(e - roll, e, r);
    return topNoise(x, z) - k * k * 0.45 * S;
  };
  /** Top surface height, or null outside the island (minus `margin`). */
  const heightAt = (x, z, margin = 0.15) => {
    const a = Math.atan2(z, x);
    if (Math.hypot(x, z) > edgeAt(a) - margin) return null;
    return surfaceAt(x, z);
  };

  const group = new THREE.Group();
  group.name = 'floatingIsland';

  // ---- turf + lip + soil (one vertex-coloured mesh) -------------------------------
  const SEG = far ? 120 : 360;
  const topRings = far ? 10 : 34;
  // lip/soil profile below the rim: [outward offset, y] in metres (scaled)
  const LIP = [
    [0.18, -0.08], [0.34, -0.26], [0.4, -0.5], [0.34, -0.74], [0.18, -0.92], // rounded turf lip
    [-0.05, -1.08], [-0.3, -1.15], // tucks back into the soil (the soil is part of the rock solid)
  ].map(([d, y]) => [d * S * 1.1, y * S * 1.1]);
  const turf = { pos: [], col: [], idx: [] };
  const cTurf = new THREE.Color(o.turfColor), cWarm = new THREE.Color(o.turfColorWarm), cSoil = new THREE.Color(o.soilColor);
  const cMossLip = new THREE.Color('#3d4f22'), tmp = new THREE.Color();
  const cClay = new THREE.Color('#6b5241'), cHumus = new THREE.Color('#2a1f19');
  const rowsTop = [];
  for (let i = 0; i <= topRings; i++) rowsTop.push(Math.pow(i / topRings, 0.75));
  const nRows = rowsTop.length + LIP.length;
  for (let row = 0; row < nRows; row++) {
    for (let j = 0; j <= SEG; j++) {
      const a = (j / SEG) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), e = edgeAt(a);
      let x, y, z;
      if (row < rowsTop.length) {
        const r = rowsTop[row] * e;
        x = ca * r; z = sa * r; y = surfaceAt(x, z);
        tmp.copy(cTurf).lerp(cWarm, nC(x * 0.1, z * 0.1) * 0.8);
      } else {
        const li = row - rowsTop.length;
        const [d, dy] = LIP[li];
        const t = li / (LIP.length - 1);
        // the soil band thickens and thins along the edge; the turf hangs further in places
        const thick = 0.55 + 0.9 * nA(a * 3.3 + 2, 0.5);
        const hang = 0.6 + 0.8 * nB(a * 5.1, 1.7);
        const lump = (nB(a * 9, li * 0.7) - 0.5) * 0.35 * S + (t > 0.4 ? (nA(a * 14, li * 1.3) - 0.5) * 0.4 * S : 0);
        const r = e + d * (t < 0.45 ? hang : 1) + lump;
        x = ca * r; z = sa * r;
        y = surfaceAt(ca * (e - 0.01), sa * (e - 0.01)) + (t < 0.45 ? dy * (0.8 + 0.4 * hang) : LIP[4][1] * (0.8 + 0.4 * hang) + (dy - LIP[4][1]) * thick);
        if (t < 0.55) tmp.copy(cTurf).lerp(cMossLip, t / 0.55);
        else {
          tmp.copy(cMossLip).lerp(cSoil, Math.min(1, (t - 0.4) / 0.25));
          // streaks of lighter clay and darker humus
          const st = nC(a * 40, li * 0.4);
          tmp.lerp(st > 0.55 ? cClay : cHumus, Math.abs(st - 0.55) * 1.2);
        }
        tmp.multiplyScalar(0.85 + nA(a * 20, li) * 0.3);
      }
      turf.pos.push(x, y, z);
      turf.col.push(tmp.r, tmp.g, tmp.b);
    }
  }
  for (let row = 0; row < nRows - 1; row++) {
    for (let j = 0; j < SEG; j++) {
      const a = row * (SEG + 1) + j, b = a + SEG + 1;
      turf.idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const turfGeo = new THREE.BufferGeometry();
  turfGeo.setAttribute('position', new THREE.Float32BufferAttribute(turf.pos, 3));
  turfGeo.setAttribute('color', new THREE.Float32BufferAttribute(turf.col, 3));
  turfGeo.setIndex(turf.idx);
  weldSeam(turfGeo, nRows, SEG);
  turfGeo.computeVertexNormals();
  const turfMat = extendMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), ...(o.mods || []));
  const turfMesh = new THREE.Mesh(turfGeo, turfMat);
  turfMesh.name = 'turf';
  turfMesh.receiveShadow = true;
  turfMesh.castShadow = true;
  group.add(turfMesh);

  // ---- rock underside: one sculpted solid (see islandRock.js) -----------------------
  const top = -1.88 * S; // rock starts inside the soil
  const rockData = buildIslandRock({ edgeAt, top, depth: o.depth, radius: o.radius, seed: o.seed, lod: o.lod, voxel: o.voxel ?? 0.32 });
  const rockGeo = rockData.geometry;
  const rockMat = o.rockMaterial || labCreateRockMaterial({ palette: o.rockPalette, gradTop: 0, gradBottom: -o.depth, bakedAO: true, mods: o.mods || [] });
  const rockMesh = new THREE.Mesh(rockGeo, rockMat);
  rockMesh.name = 'islandRock';
  rockMesh.castShadow = rockMesh.receiveShadow = true;
  group.add(rockMesh);
  const pv = new THREE.Vector3();

  // ---- hanging roots ---------------------------------------------------------------
  let rootMesh = null;
  const nRoots = far ? Math.round(o.roots * 0.3) : o.roots;
  if (nRoots > 0 && o.rootMaterial) {
    const geos = [];
    const cRoot = new THREE.Color(o.rootColor);
    for (let k = 0; k < nRoots; k++) {
      const a = R(0, Math.PI * 2), e = edgeAt(a);
      const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const side = new THREE.Vector3(-out.z, 0, out.x);
      // start inside the thick soil just under the turf; they hang out through its face/underside
      const y0 = R(-1.5, -2.3) * S;
      const p0 = out.clone().multiplyScalar(e - R(0.05, 0.5) * S).setY(y0);
      const len = R(1.2, 5.5) * S * (rng() < 0.2 ? 1.5 : 1);
      const curl = rng() < 0.3; // some roots curl back into the rock
      const pts = [p0];
      let p = p0.clone();
      const steps = 6;
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        p = p.clone()
          .addScaledVector(out, (t < 0.2 ? 0.18 : curl ? -0.25 : 0.0) * S)
          .addScaledVector(side, (nB(k * 3.1, s * 0.9) - 0.5) * 0.9 * S)
          .add(new THREE.Vector3(0, -len / steps, 0));
        pts.push(p);
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const radius = R(0.06, 0.15) * S * (len > 4 * S ? 1.3 : 1);
      const tubSeg = 18, radSeg = 5;
      const g = new THREE.TubeGeometry(curve, tubSeg, radius, radSeg, false);
      const pos = g.attributes.position, uv = g.attributes.uv;
      const cols = new Float32Array(pos.count * 3), wind = new Float32Array(pos.count * 4);
      const phase = rng();
      for (let i = 0; i <= tubSeg; i++) {
        const u = i / tubSeg, c = curve.getPointAt(u), taper = 1 - 0.8 * u;
        for (let j = 0; j <= radSeg; j++) {
          const vi = i * (radSeg + 1) + j;
          pv.fromBufferAttribute(pos, vi).sub(c).multiplyScalar(taper).add(c);
          pos.setXYZ(vi, pv.x, pv.y, pv.z);
          uv.setXY(vi, j / radSeg, (u * len) / (0.35 * S));
          tmp.copy(cRoot).multiplyScalar(0.75 + 0.35 * u);
          cols[vi * 3] = tmp.r; cols[vi * 3 + 1] = tmp.g; cols[vi * 3 + 2] = tmp.b;
          wind[vi * 4] = 0; wind[vi * 4 + 1] = phase; wind[vi * 4 + 2] = u * u * 0.6; wind[vi * 4 + 3] = 0;
        }
      }
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      g.setAttribute('windData', new THREE.BufferAttribute(wind, 4));
      g.computeVertexNormals();
      geos.push(g);
    }
    const rootGeo = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    rootMesh = new THREE.Mesh(rootGeo, o.rootMaterial.bark);
    rootMesh.customDepthMaterial = o.rootMaterial.barkDepth;
    rootMesh.castShadow = true;
    rootMesh.name = 'roots';
    group.add(rootMesh);
  }

  return {
    group, turf: turfMesh, rock: rockMesh, roots: rootMesh, rockMaterial: rockMat,
    heightAt, edgeAt, surfaceAt,
    options: o,
    /** Radius of the underside at a given height (for placing mist around it). */
    bodyRadiusAt: (a, y) => rockData.radiusAt(a, y),
    stats: { rockTris: rockGeo.index.count / 3, turfTris: turf.idx.length / 3, chunks: rockData.chunks, droppedPieces: rockData.droppedPieces },
    dispose() { turfGeo.dispose(); rockGeo.dispose(); rootMesh?.geometry.dispose(); },
  };
}

/** Point the last column of each ring at the first, so the seam shares vertices. */
function weldSeam(geo, rings, seg) {
  const idx = geo.index.array;
  const remap = (i) => {
    const ring = Math.floor(i / (seg + 1)), j = i % (seg + 1);
    return ring < rings && j === seg ? ring * (seg + 1) : i;
  };
  const out = new Uint32Array(idx.length);
  for (let i = 0; i < idx.length; i++) out[i] = remap(idx[i]);
  geo.setIndex(new THREE.BufferAttribute(out, 1));
  return geo;
}
