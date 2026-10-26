import * as THREE from 'three';
import { mulberry32, extendMaterial, noFaceFlip, alphaMipFix, smoothstep } from './util.js';
import { treeWind } from './wind.js';
import { leafLight, foliageUniforms } from './lighting.js';
import { makeLeafAtlas, makeBarkTextures } from './textures.js';

const V3 = THREE.Vector3;
const UP = new V3(0, 1, 0);

/*
 * Palettes. `leaves` is [colour, weight]. `shadow` is the hue leaves fall toward
 * inside the canopy (hue-shifted, not just darker: that's most of the painterly look),
 * `highlight` tints some outer sun-facing cards.
 */
export const TREE_PALETTES = {
  crimson: {
    leaves: [['#7a1320', 2], ['#a11b22', 3], ['#bf2a25', 3], ['#d6432a', 2], ['#e8702e', 1]],
    alt: ['#e2672b', '#f09a38', '#f2c050', '#8c1630'],
    shadow: '#2c0b1f', highlight: '#ff9b52', bark: '#ae8a6c', barkDark: '#4d3a2e',
  },
  ember: {
    leaves: [['#a8261d', 2], ['#cc4421', 3], ['#e46a28', 3], ['#f09a36', 2], ['#f4c35a', 1]],
    alt: ['#f4c35a', '#9e2219', '#f7d77a', '#e0552a'],
    shadow: '#3a1212', highlight: '#ffd57e', bark: '#a2836b', barkDark: '#4b382c',
  },
  amber: {
    leaves: [['#b8641c', 2], ['#d68a25', 3], ['#e7a832', 3], ['#f0c34a', 2], ['#c94e1f', 1]],
    alt: ['#c94e1f', '#f6d670', '#9aa040', '#e9832a'],
    shadow: '#3b2112', highlight: '#fff0a0', bark: '#a38a72', barkDark: '#4c3b2e',
  },
  dusk: {
    leaves: [['#5a2668', 2], ['#7a3384', 3], ['#a04888', 3], ['#c8628e', 2], ['#e08aa0', 1]],
    alt: ['#e890a8', '#3f2a72', '#f0b0c0', '#c04a7a'],
    shadow: '#170c2a', highlight: '#ffb3c6', bark: '#8c7c88', barkDark: '#3b3139',
  },
  // bush palettes (work for trees too)
  evergreen: {
    leaves: [['#2c5426', 2], ['#386a2c', 3], ['#467d31', 3], ['#5a9036', 2], ['#73a33c', 1]],
    alt: ['#93b544', '#b8c050', '#24461f', '#d0a63c'],
    shadow: '#0c2016', highlight: '#e6ef98', bark: '#8a735f', barkDark: '#3c2f25',
  },
  barberry: {
    leaves: [['#5c1424', 2], ['#7a1c2c', 3], ['#932535', 3], ['#a83a3c', 2], ['#c0583e', 1]],
    alt: ['#d8783a', '#e8a040', '#4a1020', '#b03048'],
    shadow: '#1d0814', highlight: '#ff9a70', bark: '#806452', barkDark: '#36281f',
  },
  summer: {
    leaves: [['#2d5523', 2], ['#3d6c28', 3], ['#52822e', 3], ['#6c9734', 2], ['#8fae42', 1]],
    alt: ['#a9bb4a', '#c9a23a', '#25451e', '#d0c060'],
    shadow: '#0d2219', highlight: '#e2e88a', bark: '#9b836f', barkDark: '#45362b',
  },
};

export const TREE_DEFAULTS = {
  seed: 7,
  palette: 'crimson',
  leafShape: 'maple',  // 'maple' | 'oval'
  trunkHeight: 3.6,    // ground to fork
  trunkRadius: 0.42,
  flare: 1.0,          // root flare at the base
  lean: 0.12,
  forkStart: 0.6,      // where on the trunk limbs start (0..1)
  limbs: 5,
  limbLength: 3.3,
  limbAngle: 50,       // degrees away from the trunk
  subBranches: 3,      // per limb
  subLength: 0.55,     // fraction of limb length
  gnarl: 0.35,         // wobble/twist of branches
  clusterSize: 1.7,    // radius of each leaf clump volume
  leafDensity: 1.25,
  cardSize: 0.95,
  barkScale: 1.3,      // world units per bark texture repeat (around the trunk)
  radialSegments: 12,
  lod: 0,              // 0 = hero, 1 = far (fewer, bigger cards), 2 = distant forest (~270 tris)
  clusterStart: 0.5,   // how far along each limb the leaf clumps start (0 = from its base)
  windSize: null,      // height used to scale wind sway; null = the plant's own height
};

/*
 * Leaf cards always turn to face the camera (and the light, in the shadow pass), so a
 * canopy never shows card edges or gaps from any angle. Their roll is locked to
 * screen-up with a small fixed tilt per card (`leafSpin`), so the sprig's stem hangs
 * toward the branch below and the cards never rotate as the camera orbits.
 * Each card keeps its authored corners in `position` as a static fallback;
 * `leafCenter`, `leafCorner` and `leafSpin` drive the billboard.
 * Set leafBillboardUniforms.uBillboard to 0 to see the static cards.
 */
export const leafBillboardUniforms = { uBillboard: { value: 1 } };
export const leafBillboard = {
  key: 'leafBillboard',
  apply(shader) {
    Object.assign(shader.uniforms, leafBillboardUniforms, { uSunDir: foliageUniforms.uSunDir });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 leafCenter;\nattribute vec2 leafCorner;\nattribute float leafSpin;\nuniform float uBillboard;\nuniform vec3 uSunDir;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = mix( transformed, leafCenter, uBillboard );')
      .replace(
        '#include <project_vertex>',
        /* glsl */ `
        vec4 mvPosition = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
          float bbScale = length( ( modelMatrix * instanceMatrix )[ 0 ].xyz );
        #else
          float bbScale = length( modelMatrix[ 0 ].xyz );
        #endif
        mvPosition = modelViewMatrix * mvPosition;
        // Roll is fixed per card relative to screen-up (world-up as the camera sees it),
        // so orbiting or yawing the camera never spins the cards. The sprig's stem stays
        // pointing down toward the branch below it, tilted a little per card.
        float ang = ( leafSpin - 0.5 ) * 1.0;
        float lc = cos( ang ), ls = sin( ang );
        vec2 lOff = mat2( lc, ls, -ls, lc ) * leafCorner;
        mvPosition.xy += lOff * bbScale * uBillboard;
        gl_Position = projectionMatrix * mvPosition;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        #if defined( USE_SHADOWMAP )
          // cards face the camera here but the light in the shadow pass; lift the lookup
          // toward the light so the two orientations don't self-shadow in stripes
          worldPosition = inverse( viewMatrix ) * mvPosition;
          worldPosition.xyz += uSunDir * 0.6 * uBillboard;
        #endif`
      );
  },
};

/*
 * Per-leaf colour: the leaf normal map's alpha marks some leaves in each clump to take
 * the card's second palette colour (`leafAlt`), so clumps hold red, orange and gold leaves.
 */
export const leafVariation = {
  key: 'leafVariation',
  apply(shader) {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 leafAlt;\nvarying vec3 vLeafAlt;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvLeafAlt = leafAlt;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLeafAlt;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        #if defined( USE_MAP ) && defined( USE_NORMALMAP )
        {
          float leafVar = texture2D( normalMap, vNormalMapUv ).a;
          vec3 leafTex = texture2D( map, vMapUv ).rgb;
          diffuseColor.rgb = mix( diffuseColor.rgb, vLeafAlt * leafTex, leafVar );
        }
        #endif`
      );
  },
};

const texCache = {};
function getTextures(shape) {
  if (!texCache[shape]) texCache[shape] = { atlas: makeLeafAtlas({ shape }), bark: makeBarkTextures() };
  return texCache[shape];
}

/**
 * Bark + leaf materials with wind, translucency and shadow-casting depth materials.
 * Share one set across every tree. `mods` are extra shader patches appended to the
 * visible materials (the demo uses this for its height fog).
 */
export function createTreeMaterials({ leafShape = 'maple', mods = [] } = {}) {
  const { atlas, bark } = getTextures(leafShape);
  const barkMat = extendMaterial(
    new THREE.MeshStandardMaterial({
      map: bark.map, normalMap: bark.normalMap, normalScale: new THREE.Vector2(1.4, 1.4),
      vertexColors: true, roughness: 0.92,
    }),
    treeWind, ...mods
  );
  const leafMat = extendMaterial(
    // Lambert: no specular, so backlit leaves stay saturated instead of washing pink
    new THREE.MeshLambertMaterial({
      map: atlas.map, normalMap: atlas.normalMap, normalScale: new THREE.Vector2(0.9, 0.9), vertexColors: true,
      alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide,
    }),
    treeWind, leafBillboard, leafVariation, noFaceFlip, alphaMipFix, leafLight, ...mods
  );
  const leafDepth = extendMaterial(
    new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: atlas.map, alphaTest: 0.5, side: THREE.DoubleSide }),
    treeWind, leafBillboard, alphaMipFix
  );
  const barkDepth = extendMaterial(
    new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }),
    treeWind
  );
  return { bark: barkMat, leaves: leafMat, leafDepth, barkDepth };
}

/**
 * Build one stylised tree.
 * Returns { group, trunk, leaves, trunkGeometry, leafGeometry, canopy, clusters, options }.
 * The geometries can be reused in InstancedMesh for forests; wind supports instancing.
 */
export function createTree(options = {}) {
  const o = { ...TREE_DEFAULTS, ...options };
  const pal = typeof o.palette === 'string' ? TREE_PALETTES[o.palette] || TREE_PALETTES.crimson : o.palette;
  const far = o.lod >= 1;
  const vfar = o.lod >= 2; // forest in the distance: a trunk, a few limbs and a handful of big cards
  const rng = mulberry32((o.seed * 9973 + 17) >>> 0);
  const R = (a, b) => a + (b - a) * rng();

  const randUnit = () => {
    const z = R(-1, 1), a = R(0, Math.PI * 2), s = Math.sqrt(1 - z * z);
    return new V3(s * Math.cos(a), z, s * Math.sin(a));
  };
  const perpBasis = (d) => {
    const ref = Math.abs(d.y) < 0.9 ? UP : new V3(1, 0, 0);
    const u = new V3().crossVectors(d, ref).normalize();
    const v = new V3().crossVectors(d, u).normalize();
    return [u, v];
  };
  const rotateAway = (d, angle, az) => {
    const [u, v] = perpBasis(d);
    return d.clone().multiplyScalar(Math.cos(angle))
      .addScaledVector(u, Math.sin(angle) * Math.cos(az))
      .addScaledVector(v, Math.sin(angle) * Math.sin(az))
      .normalize();
  };

  const LEVEL = [
    { seg: 0.4, taper: 0.42, up: 0.25, droop: 0.0, radial: vfar ? 4 : far ? 6 : o.radialSegments, zGain: 0 },
    { seg: 0.38, taper: 0.72, up: 0.45, droop: 0.35, radial: vfar ? 3 : far ? 5 : 7, zGain: 0.55 },
    { seg: 0.34, taper: 0.8, up: 0.3, droop: 0.5, radial: far ? 4 : 5, zGain: 0.45 },
  ];

  const branches = [];
  const clusters = [];

  function grow(start, dir, length, radius, level, phase, zBase) {
    const L = LEVEL[level];
    const segs = Math.max(far ? 2 : 3, Math.round(length / (L.seg * (far ? 2.4 : 1))));
    const pts = [start.clone()], ts = [0];
    const d = dir.clone(), p = start.clone();
    let prevT = 0;
    for (let i = 1; i <= segs; i++) {
      const t = Math.pow(i / segs, 1.25); // denser rings near the base
      const frac = t - prevT; prevT = t;
      d.addScaledVector(randUnit(), o.gnarl * 0.3);
      d.lerp(UP, L.up * frac * 1.4);
      d.y -= L.droop * t * t * frac * 1.5;
      d.normalize();
      p.addScaledVector(d, length * frac);
      pts.push(p.clone()); ts.push(t);
    }
    const radii = ts.map((t) => radius * Math.max(0.1, 1 - L.taper * Math.pow(t, 0.85)));
    const b = { pts, ts, radii, level, phase, zBase, zGain: L.zGain, length };
    branches.push(b);
    return b;
  }
  const seek = (b, t) => {
    let i = 1;
    while (i < b.ts.length - 1 && b.ts[i] < t) i++;
    const k = (t - b.ts[i - 1]) / Math.max(1e-6, b.ts[i] - b.ts[i - 1]);
    return [i, Math.min(1, Math.max(0, k))];
  };
  const pointAt = (b, t) => { const [i, k] = seek(b, t); return b.pts[i - 1].clone().lerp(b.pts[i], k); };
  const radiusAt = (b, t) => { const [i, k] = seek(b, t); return THREE.MathUtils.lerp(b.radii[i - 1], b.radii[i], k); };
  const dirAt = (b, t) => { const [i] = seek(b, t); return b.pts[i].clone().sub(b.pts[i - 1]).normalize(); };
  const zAt = (b, t) => b.zBase + b.zGain * t;

  /*
   * Leaf clumps are strung along the outer part of each branch, overlapping, and
   * growing toward the tip. The branch runs through every clump, so the canopy reads
   * as foliage growing off the wood instead of puffs floating near it.
   */
  function chainClusters(b, tStart, sizeMul, phase) {
    const csz = o.clusterSize;
    const n = Math.max(1, Math.round((b.length * (1 - tStart)) / (csz * 0.85)));
    for (let k = 0; k <= n; k++) {
      const f = k / n;
      const t = tStart + (1 - tStart) * f;
      const r = csz * sizeMul * THREE.MathUtils.lerp(0.62, 1.1, f) * R(0.88, 1.1);
      const onBranch = pointAt(b, t);
      clusters.push({ c: onBranch.clone().addScaledVector(UP, r * 0.28), anchor: onBranch, r, phase, z: zAt(b, t) });
    }
  }

  // ---- skeleton -------------------------------------------------------------
  const trunkDir = new V3(R(-1, 1) * o.lean, 1, R(-1, 1) * o.lean).normalize();
  const trunk = grow(new V3(0, -0.6, 0), trunkDir, o.trunkHeight + 0.6, o.trunkRadius, 0, 0, 0);
  const cs = o.clusterSize;
  const az0 = R(0, Math.PI * 2);
  const nLimbs = Math.max(1, Math.round(o.limbs));

  for (let i = 0; i < nLimbs; i++) {
    const leader = i === nLimbs - 1;
    const t = leader ? 1 : THREE.MathUtils.lerp(o.forkStart, 0.97, (i + R(0, 0.6)) / nLimbs);
    const az = az0 + i * 2.39996 + R(-0.3, 0.3);
    const highness = (t - o.forkStart) / Math.max(0.01, 1 - o.forkStart);
    const ang = leader ? R(0.05, 0.22) : THREE.MathUtils.degToRad(o.limbAngle + R(-10, 10)) * (1 - 0.3 * highness);
    const d = rotateAway(dirAt(trunk, t), ang, az);
    const len = o.limbLength * (leader ? 0.72 : R(0.85, 1.15));
    const r0 = radiusAt(trunk, t) * (leader ? 0.72 : R(0.55, 0.68));
    const start = pointAt(trunk, t).addScaledVector(d, -r0 * 0.6);
    const limb = grow(start, d, len, r0, 1, rng(), 0);

    const nSub = vfar ? 0 : far ? Math.max(1, o.subBranches - 1) : Math.max(0, Math.round(o.subBranches + (rng() < 0.5 ? 1 : 0) - 0.5));
    for (let j = 0; j < nSub; j++) {
      const tt = THREE.MathUtils.lerp(0.35, 0.88, (j + R(0, 0.7)) / Math.max(1, nSub));
      const d2 = rotateAway(dirAt(limb, tt), THREE.MathUtils.degToRad(R(32, 58)), R(0, Math.PI * 2)).lerp(UP, 0.2).normalize();
      const len2 = len * o.subLength * R(0.75, 1.2) * (1 - 0.35 * tt);
      const r2 = radiusAt(limb, tt) * R(0.5, 0.65);
      const sub = grow(pointAt(limb, tt).addScaledVector(d2, -r2 * 0.5), d2, len2, r2, 2, limb.phase, zAt(limb, tt));
      chainClusters(sub, Math.min(0.35, o.clusterStart), 0.9, limb.phase);
    }
    chainClusters(limb, leader ? Math.min(0.3, o.clusterStart) : o.clusterStart, leader ? 1.25 : 1.1, limb.phase);
  }

  // ---- canopy metrics ---------------------------------------------------------
  const cc = new V3(); let wsum = 0, top = -Infinity, bottom = Infinity;
  for (const c of clusters) {
    const w = c.r ** 3; cc.addScaledVector(c.c, w); wsum += w;
    top = Math.max(top, c.c.y + c.r * 0.85); bottom = Math.min(bottom, c.c.y - c.r);
  }
  cc.divideScalar(wsum);
  const ext = new V3(0.01, 0.01, 0.01);
  for (const c of clusters) {
    ext.x = Math.max(ext.x, Math.abs(c.c.x - cc.x) + c.r);
    ext.y = Math.max(ext.y, Math.abs(c.c.y - cc.y) + c.r);
    ext.z = Math.max(ext.z, Math.abs(c.c.z - cc.z) + c.r);
  }
  // small plants sway less in absolute terms: scale the wind weights by size
  const sizeK = THREE.MathUtils.clamp((o.windSize ?? top) / 8.5, 0.12, 1.4);
  const bendK = Math.sqrt(sizeK);
  const mainSway = (y) => Math.pow(Math.min(1, Math.max(0, y / top)), 1.7) * sizeK;

  // ---- wood -------------------------------------------------------------------
  const bark = new THREE.Color(pal.bark), barkDark = new THREE.Color(pal.barkDark), moss_c = new THREE.Color(pal.moss || '#56662f');
  const W = { pos: [], nor: [], uv: [], col: [], wind: [], idx: [] };
  const tmpC = new THREE.Color();

  for (const b of branches) {
    if (far && b.level === 2) continue; // twigs are hidden by leaves at distance
    const L = LEVEL[b.level], rs = L.radial, n = b.pts.length;
    const base = W.pos.length / 3;
    const T = b.pts.map((p, i) => new V3().subVectors(b.pts[Math.min(n - 1, i + 1)], b.pts[Math.max(0, i - 1)]).normalize());
    let N = perpBasis(T[0])[0];
    let s = 0;
    const uRep = Math.max(1, Math.round((2 * Math.PI * b.radii[0]) / o.barkScale));
    const rootPhase = R(0, 6.28);
    for (let i = 0; i < n; i++) {
      if (i > 0) {
        s += b.pts[i].distanceTo(b.pts[i - 1]);
        N = N.clone().addScaledVector(T[i], -N.dot(T[i])).normalize();
      }
      const B = new V3().crossVectors(T[i], N).normalize();
      const p = b.pts[i], t = b.ts[i];
      const sway = mainSway(p.y), z = zAt(b, t);
      for (let j = 0; j <= rs; j++) {
        const th = (j / rs) * Math.PI * 2;
        const dir = N.clone().multiplyScalar(Math.cos(th)).addScaledVector(B, Math.sin(th));
        let r = b.radii[i];
        if (b.level === 0) {
          const fl = o.flare * Math.exp(-Math.max(p.y, 0) * 2.6);
          r *= 1 + fl * (0.85 + 0.45 * Math.sin(5 * th + rootPhase) + 0.2 * Math.sin(3 * th + rootPhase * 2));
        }
        r *= 1 + o.gnarl * 0.08 * Math.sin(th * 3 + s * 2.3 + b.phase * 10);
        const v = p.clone().addScaledVector(dir, r);
        W.pos.push(v.x, v.y, v.z);
        W.nor.push(dir.x, dir.y, dir.z);
        W.uv.push((j / rs) * uRep, s / (o.barkScale * 2));
        const ao = smoothstep(-0.5, 1.8, v.y) * (dir.y < 0 ? 1 + dir.y * 0.35 : 1);
        tmpC.copy(barkDark).lerp(bark, 0.25 + 0.75 * ao);
        // moss creeps up the root flare and onto the upper side of low limbs
        const moss = smoothstep(1.6, -0.2, v.y) * Math.max(0, dir.y + 0.45) * 0.75;
        if (moss > 0) tmpC.lerp(moss_c, Math.min(0.7, moss));
        W.col.push(tmpC.r, tmpC.g, tmpC.b);
        W.wind.push(sway, b.phase, z * bendK, 0);
      }
    }
    for (let i = 0; i < n - 1; i++) {
      for (let j = 0; j < rs; j++) {
        const a = base + i * (rs + 1) + j, c = a + rs + 1;
        W.idx.push(a, a + 1, c, a + 1, c + 1, c);
      }
    }
    // pointed tip
    const last = b.pts[n - 1], tipP = last.clone().addScaledVector(T[n - 1], b.radii[n - 1] * 2.5);
    const tipI = W.pos.length / 3;
    W.pos.push(tipP.x, tipP.y, tipP.z); W.nor.push(T[n - 1].x, T[n - 1].y, T[n - 1].z);
    W.uv.push(0.5, (s + b.radii[n - 1] * 2.5) / (o.barkScale * 2));
    tmpC.copy(bark); W.col.push(tmpC.r, tmpC.g, tmpC.b);
    W.wind.push(mainSway(tipP.y), b.phase, zAt(b, 1) * bendK, 0);
    const ring = base + (n - 1) * (rs + 1);
    for (let j = 0; j < rs; j++) W.idx.push(ring + j, ring + j + 1, tipI);
  }

  // ---- leaves -----------------------------------------------------------------
  const shadow = new THREE.Color(pal.shadow), hi = new THREE.Color(pal.highlight);
  const cols = pal.leaves.map(([c, w]) => [new THREE.Color(c), w]);
  const totalW = cols.reduce((a, [, w]) => a + w, 0);
  const pick = () => { let x = rng() * totalW; for (const [c, w] of cols) { if ((x -= w) <= 0) return c; } return cols[0][0]; };
  const Lf = { pos: [], nor: [], uv: [], col: [], wind: [], idx: [], center: [], corner: [], alt: [], spin: [] };
  const dropPoints = [];
  const alts = (pal.alt || pal.leaves.map(([c]) => c)).map((c) => new THREE.Color(c));
  const span = Math.max(0.01, top - bottom);

  for (const cl of clusters) {
    const clusterColor = pick();
    // cards needed to fill a clump scale with (clump size / card size)^2
    const count = Math.max(2, Math.round(o.leafDensity * 3.5 * (cl.r / (o.cardSize * 0.63)) ** 2 * (vfar ? 0.16 : far ? 0.3 : 1)));
    for (let k = 0; k < count; k++) {
      const dir = randUnit();
      const rr = cl.r * (0.25 + 0.65 * Math.pow(rng(), 0.6));
      const p = cl.c.clone().add(new V3(dir.x * rr, dir.y * rr * 0.8, dir.z * rr));
      const outC = p.clone().sub(cl.c).normalize();
      const outT = new V3((p.x - cc.x) / ext.x, (p.y - cc.y) / ext.y, (p.z - cc.z) / ext.z).normalize();
      const nrm = outT.clone().multiplyScalar(0.55).addScaledVector(outC, 0.45).addScaledVector(UP, 0.3).normalize();

      const f = outC.clone().multiplyScalar(0.85).addScaledVector(randUnit(), 0.55).normalize();
      let up = outC.clone().addScaledVector(UP, 0.6);
      up.addScaledVector(f, -up.dot(f));
      if (up.lengthSq() < 1e-4) up = perpBasis(f)[0];
      up.normalize().applyAxisAngle(f, R(-0.7, 0.7));
      const right = new V3().crossVectors(up, f).normalize();
      const h = (o.cardSize * R(0.75, 1.25) * (vfar ? 2.6 : far ? 2.1 : 1)) / 2;

      const base = Lf.pos.length / 3;
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      const u0 = Math.floor(rng() * 4) * 0.25;
      const inner = rr / cl.r;
      if (inner > 0.6) dropPoints.push(p.clone()); // outer leaves are where falling leaves come from
      const vert = (p.y - bottom) / span;
      const ao = Math.min(1, Math.max(0, 0.15 + 0.5 * inner + 0.4 * vert));
      const c = shadow.clone().lerp(rng() < 0.75 ? clusterColor : pick(), Math.pow(ao, 0.75));
      if (ao > 0.8 && rng() < 0.25) c.lerp(hi, 0.18);
      const tone = R(0.88, 1.1);
      c.multiplyScalar(tone);
      const ca = shadow.clone().lerp(alts[Math.floor(rng() * alts.length)], Math.pow(ao, 0.75)).multiplyScalar(tone);
      const sway = mainSway(cl.c.y), flutter = R(0.6, 1.2);
      const spin = rng();
      for (const [cx, cy] of corners) {
        const v = p.clone().addScaledVector(right, cx * h).addScaledVector(up, cy * h);
        Lf.pos.push(v.x, v.y, v.z);
        Lf.center.push(p.x, p.y, p.z);
        Lf.corner.push(cx * h, cy * h);
        Lf.spin.push(spin);
        Lf.nor.push(nrm.x, nrm.y, nrm.z);
        Lf.uv.push(u0 + (cx > 0 ? 0.25 : 0), cy > 0 ? 1 : 0);
        Lf.alt.push(ca.r, ca.g, ca.b);
        Lf.col.push(c.r, c.g, c.b);
        Lf.wind.push(sway, cl.phase, (cl.z + 0.15) * bendK, flutter);
      }
      Lf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }

  const build = (A) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(A.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(A.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(A.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(A.col, 3));
    g.setAttribute('windData', new THREE.Float32BufferAttribute(A.wind, 4));
    // engine-agnostic copy of the wind data: uv1 = (sway, phase), uv2 = (bend, flutter)
    const u1 = [], u2 = [];
    for (let i = 0; i < A.wind.length; i += 4) { u1.push(A.wind[i], A.wind[i + 1]); u2.push(A.wind[i + 2], A.wind[i + 3]); }
    g.setAttribute('uv1', new THREE.Float32BufferAttribute(u1, 2));
    g.setAttribute('uv2', new THREE.Float32BufferAttribute(u2, 2));
    if (A.alt) g.setAttribute('leafAlt', new THREE.Float32BufferAttribute(A.alt, 3));
    if (A.center) {
      // camera-facing leaf cards: card centre + view-space corner offset (see leafBillboard)
      g.setAttribute('leafCenter', new THREE.Float32BufferAttribute(A.center, 3));
      g.setAttribute('leafCorner', new THREE.Float32BufferAttribute(A.corner, 2));
      g.setAttribute('leafSpin', new THREE.Float32BufferAttribute(A.spin, 1));
    }
    g.setIndex(A.idx);
    g.computeBoundingSphere();
    g.boundingSphere.radius += 0.5; // room for sway
    return g;
  };

  const trunkGeometry = build(W);
  const leafGeometry = build(Lf);
  const mats = o.materials || createTreeMaterials({ leafShape: o.leafShape });

  const trunkMesh = new THREE.Mesh(trunkGeometry, mats.bark);
  trunkMesh.customDepthMaterial = mats.barkDepth;
  trunkMesh.castShadow = trunkMesh.receiveShadow = true;
  trunkMesh.name = 'trunk';
  const leafMesh = new THREE.Mesh(leafGeometry, mats.leaves);
  leafMesh.customDepthMaterial = mats.leafDepth;
  leafMesh.castShadow = leafMesh.receiveShadow = true;
  leafMesh.name = 'leaves';

  const group = new THREE.Group();
  group.name = 'tree';
  group.add(trunkMesh, leafMesh);
  const canopy = { center: cc, extents: ext, top, bottom };
  group.userData = { canopy, clusters, options: { ...o, materials: undefined } };

  return {
    group, trunk: trunkMesh, leaves: leafMesh, trunkGeometry, leafGeometry,
    canopy, clusters, options: o, dropPoints,
    stats: { trunkTris: W.idx.length / 3, leafCards: Lf.idx.length / 6 },
    dispose() { trunkGeometry.dispose(); leafGeometry.dispose(); },
  };
}
