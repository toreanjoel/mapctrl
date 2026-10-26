import * as THREE from 'three';
import { mulberry32, makeNoise2D, extendMaterial, noFaceFlip } from './util.js';
import { grassWind } from './wind.js';
import { grassLight } from './lighting.js';

/*
 * Grass is instanced tufts: each instance is a small clump of curved, tapered blades
 * that lean outward, so a tuft looks full from any direction (no thin edge-on blades).
 * Base colour comes from the instance (greens with warm/cool patches); orange and
 * golden accent blades are picked per blade in the shader, so the ratio is a live uniform.
 */
export const GRASS_PALETTE = {
  greens: [['#7a9a38', 4], ['#8aab40', 5], ['#9cb84a', 4], ['#afc455', 3], ['#c2c962', 2], ['#93b043', 3]],
  // daisy, buttercup, violet, cornflower, marigold, pink
  flowers: [['#f4f1e8', 4], ['#f5cf3f', 4], ['#9a7fd6', 2], ['#7fa6e8', 1], ['#f0893a', 1.5], ['#ee9ac0', 1]],
};

export const grassUniforms = {
  uOrangeRatio: { value: 0.14 },
  uGoldenRatio: { value: 0.08 },
  uOrange0: { value: new THREE.Color('#d8742a') },
  uOrange1: { value: new THREE.Color('#e88f34') },
  uOrange2: { value: new THREE.Color('#c45626') },
  uGolden0: { value: new THREE.Color('#c99c38') },
  uGolden1: { value: new THREE.Color('#dcb850') },
};

export const GRASS_DEFAULTS = {
  seed: 21,
  bounds: { minX: -20, maxX: 20, minZ: -20, maxZ: 20 },
  density: 40,          // blades per square unit (tufts hold ~7 blades each)
  bladesPerTuft: 7,
  bladeHeight: 0.48,
  bladeWidth: 0.07,
  orangeRatio: 0.14,
  goldenRatio: 0.08,
  flowerDensity: 2.5,   // flowers per square unit
  heightFn: () => 0,    // (x, z) => ground y, or null for "no grass here"
  materialMods: [],
};

/** Per-blade accent colours. Use after grassWind (it supplies the hash/noise helpers). */
export const grassTint = {
  key: 'grassTint',
  apply(shader) {
    Object.assign(shader.uniforms, grassUniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float bladeRand;
        uniform float uOrangeRatio, uGoldenRatio;
        uniform vec3 uOrange0, uOrange1, uOrange2, uGolden0, uGolden1;`
      )
      .replace(
        '#include <color_vertex>',
        /* glsl */ `#include <color_vertex>
        #ifdef USE_INSTANCING
          vec2 gI = instanceMatrix[ 3 ].xz;
        #else
          vec2 gI = vec2( 0.0 );
        #endif
        if ( bladeRand < -1.5 ) vColor.rgb = color.rgb;   // flower stems and leaves stay green
        if ( bladeRand >= 0.0 ) {
          float r = fract( bladeRand * 7.13 + wHash( gI * 1.7 ) * 3.1 );
          float warm = wNoise( gI * 0.08 );
          float oR = uOrangeRatio * ( 0.6 + warm * 0.8 );
          if ( r < oR ) {
            float k = fract( r * 53.1 );
            vec3 oc = k < 0.4 ? uOrange0 : ( k < 0.75 ? uOrange1 : uOrange2 );
            vColor.rgb = color.rgb * oc;
          } else if ( r < oR + uGoldenRatio * ( 0.5 + warm ) ) {
            vColor.rgb = color.rgb * mix( uGolden0, uGolden1, fract( r * 31.7 ) );
          }
        }`
      );
  },
};

/** A tuft of blades, built in metres. Origin at the root, up is +Y. */
function tuftGeometry({ blades = 7, height = 0.55, width = 0.07, seed = 1 } = {}) {
  const rng = mulberry32(seed);
  const pos = [], uv = [], col = [], nor = [], rnd = [], idx = [];
  const segs = 4;
  const up = new THREE.Vector3(0, 1, 0);
  const c = new THREE.Vector3(), c2 = new THREE.Vector3(), tan = new THREE.Vector3(), wAx = new THREE.Vector3(), fN = new THREE.Vector3(), n = new THREE.Vector3();
  for (let b = 0; b < blades; b++) {
    const a = (b / blades) * Math.PI * 2 + rng() * 0.8;
    const rOff = 0.02 + rng() * 0.08;
    const base = new THREE.Vector3(Math.cos(a) * rOff, 0, Math.sin(a) * rOff);
    const lean = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const leanAmt = 0.15 + rng() * 0.45;
    const hb = height * (0.55 + rng() * 0.45);
    const wb = width * (0.75 + rng() * 0.5);
    const facing = a + Math.PI / 2 + (rng() - 0.5) * 1.2;
    const twist = (rng() - 0.5) * 1.4;
    const tone = 0.85 + rng() * 0.25;
    const br = rng();
    const center = (t, out) => out.copy(base).addScaledVector(lean, leanAmt * hb * Math.pow(t, 1.7)).addScaledVector(up, hb * t * (1 - 0.18 * leanAmt * t));
    const first = pos.length / 3;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      center(t, c);
      center(Math.min(1, t + 0.02), c2); tan.subVectors(c2, center(Math.max(0, t - 0.02), n)).normalize();
      const ang = facing + twist * t;
      wAx.set(Math.cos(ang), 0, Math.sin(ang));
      wAx.addScaledVector(tan, -wAx.dot(tan)).normalize();
      fN.crossVectors(wAx, tan).normalize();
      if (fN.y < 0) fN.negate();
      n.copy(fN).multiplyScalar(0.45).addScaledVector(up, 0.55).normalize();
      const shade = (0.38 + 0.67 * Math.pow(t, 0.8)) * tone;
      if (i < segs) {
        const w = wb * Math.pow(1 - t, 0.75) * (0.8 + 0.2 * Math.min(1, t * 5)) * 0.5;
        pos.push(c.x - wAx.x * w, c.y - wAx.y * w, c.z - wAx.z * w, c.x + wAx.x * w, c.y + wAx.y * w, c.z + wAx.z * w);
        uv.push(0, t, 1, t);
        col.push(shade, shade, shade, shade, shade, shade);
        nor.push(n.x, n.y, n.z, n.x, n.y, n.z);
        rnd.push(br, br);
      } else {
        pos.push(c.x, c.y, c.z); uv.push(0.5, 1);
        col.push(shade * 1.05, shade * 1.05, shade * 1.05);
        nor.push(n.x, n.y, n.z); rnd.push(br);
      }
    }
    for (let i = 0; i < segs - 1; i++) {
      const v = first + i * 2;
      idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    }
    const last = first + (segs - 1) * 2;
    idx.push(last, last + 1, first + segs * 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('bladeRand', new THREE.Float32BufferAttribute(rnd, 1));
  g.setIndex(idx);
  return g;
}

/**
 * Flower: a thin stem with two small leaves, eight cupped petals and a raised centre.
 * Built with the head at local y = 1; instances scale x/z for head size and y for height.
 * bladeRand: -2 = stem/leaves (keep their own green), -1 = head (takes the instance colour).
 * uv.y follows height so the flower bends with the grass.
 */
function labFlowerGeometry() {
  const pos = [], uv = [], col = [], nor = [], rnd = [], idx = [];
  const add = (x, y, z, u, v, c, n, r) => { pos.push(x, y, z); uv.push(u, v); col.push(...c); nor.push(...n); rnd.push(r); return pos.length / 3 - 1; };
  const green = [0.36, 0.5, 0.2], leafG = [0.3, 0.45, 0.16];
  // stem: two crossed strips
  for (const [ax, az] of [[1, 0], [0, 1]]) {
    const w = 0.08, a = [];
    for (let k = 0; k <= 3; k++) {
      const t = k / 3, y = t * 0.98;
      a.push(add(-ax * w, y, -az * w, 0, t, green, [az, 0.3, ax], -2), add(ax * w, y, az * w, 1, t, green, [az, 0.3, ax], -2));
    }
    for (let k = 0; k < 3; k++) idx.push(a[k * 2], a[k * 2 + 1], a[k * 2 + 2], a[k * 2 + 1], a[k * 2 + 3], a[k * 2 + 2]);
  }
  // two leaves on the stem
  for (const [yy, ang] of [[0.3, 0.4], [0.5, 3.6]]) {
    const dx = Math.cos(ang), dz = Math.sin(ang), L = 1.6, W = 0.42;
    const b = add(0, yy, 0, 0.5, yy, leafG, [0, 1, 0], -2);
    const l = add(dx * L * 0.5 - dz * W, yy + 0.06, dz * L * 0.5 + dx * W, 0.5, yy, leafG, [0, 1, 0], -2);
    const tip = add(dx * L, yy - 0.05, dz * L, 0.5, yy, leafG, [0, 1, 0], -2); // tip droops
    const r = add(dx * L * 0.5 + dz * W, yy + 0.06, dz * L * 0.5 - dx * W, 0.5, yy, leafG, [0, 1, 0], -2);
    idx.push(b, l, tip, b, tip, r);
  }
  // petals
  const petals = 8, white = [1, 1, 1];
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2;
    const P = (rr, da) => [Math.cos(a + da) * rr, 1 + 0.08 * rr * rr, Math.sin(a + da) * rr];
    const b = add(...P(0.18, 0), 0.5, 1, [0.9, 0.9, 0.9], [0, 1, 0], -1);
    const l = add(...P(0.6, -0.34), 0.5, 1, white, [0, 1, 0], -1);
    const tip = add(...P(1.0, 0), 0.5, 1, white, [0, 1, 0], -1);
    const r = add(...P(0.6, 0.34), 0.5, 1, white, [0, 1, 0], -1);
    idx.push(b, l, tip, b, tip, r);
  }
  // centre disc
  const centre = [1, 0.78, 0.22];
  const c0 = add(0, 1.07, 0, 0.5, 1, centre, [0, 1, 0], -1);
  const seg = 8, first = pos.length / 3;
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    add(Math.cos(a) * 0.3, 1.04, Math.sin(a) * 0.3, 0.5, 1, centre.map((v) => v * 0.85), [0, 1, 0], -1);
    if (i > 0) idx.push(c0, first + i, first + i - 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('bladeRand', new THREE.Float32BufferAttribute(rnd, 1));
  g.setIndex(idx);
  return g;
}

const weighted = (list, rng) => {
  const total = list.reduce((a, [, w]) => a + w, 0);
  let x = rng() * total;
  for (const [c, w] of list) { if ((x -= w) <= 0) return c; }
  return list[0][0];
};

export function createGrassMaterial(mods = []) {
  return extendMaterial(
    new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 }),
    grassWind, grassTint, noFaceFlip, grassLight, ...mods
  );
}

/**
 * Instanced grass field with orange accent blades and wildflowers.
 * Returns { group, blades, flowers, setOrangeRatio(r), dispose() }.
 */
export function createGrass(options = {}) {
  const o = { ...GRASS_DEFAULTS, ...options };
  const { minX, maxX, minZ, maxZ } = o.bounds;
  const rng = mulberry32(o.seed);
  const clump = makeNoise2D(o.seed + 1), tall = makeNoise2D(o.seed + 2), hue = makeNoise2D(o.seed + 3);
  const area = (maxX - minX) * (maxZ - minZ);
  grassUniforms.uOrangeRatio.value = o.orangeRatio;
  grassUniforms.uGoldenRatio.value = o.goldenRatio;

  const spots = [];
  const n = Math.round((area * o.density) / o.bladesPerTuft);
  for (let i = 0; i < n; i++) {
    const x = minX + rng() * (maxX - minX), z = minZ + rng() * (maxZ - minZ);
    const c = clump(x * 0.35, z * 0.35);
    if (rng() > 0.62 + 0.6 * c) continue; // clumpy, with thinner patches
    const y = o.heightFn(x, z);
    if (y === null || y === undefined) continue;
    spots.push([x, y, z]);
  }

  const material = o.material || createGrassMaterial(o.materialMods);
  const geo = tuftGeometry({ blades: o.bladesPerTuft, height: o.bladeHeight, width: o.bladeWidth, seed: o.seed });
  const blades = new THREE.InstancedMesh(geo, material, Math.max(1, spots.length));
  blades.count = spots.length;
  blades.name = 'grass';
  blades.receiveShadow = true;

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const tmp = new THREE.Color();
  const greens = (o.greens || GRASS_PALETTE.greens).map(([c, w]) => [new THREE.Color(c), w]);
  const dry = new THREE.Color('#c8bb78');
  spots.forEach(([x, y, z], i) => {
    const th = tall(x * 0.12, z * 0.12);
    const k = 0.8 + rng() * 0.4;
    e.set((rng() - 0.5) * 0.25, rng() * Math.PI * 2, (rng() - 0.5) * 0.25, 'YXZ');
    q.setFromEuler(e);
    m.compose(p.set(x, y - 0.02, z), q, s.set(k, k * (0.6 + th * 0.85), k));
    blades.setMatrixAt(i, m);
    tmp.copy(weighted(greens, rng)).lerp(dry, Math.max(0, hue(x * 0.08, z * 0.08) - 0.55) * 0.9);
    blades.setColorAt(i, tmp.multiplyScalar(0.88 + rng() * 0.24));
  });
  if (spots.length) { blades.instanceMatrix.needsUpdate = true; blades.instanceColor.needsUpdate = true; }
  blades.computeBoundingSphere();

  // flowers
  const fCount = Math.round(area * o.flowerDensity);
  const fSpots = [];
  for (let i = 0; i < fCount; i++) {
    const x = minX + rng() * (maxX - minX), z = minZ + rng() * (maxZ - minZ);
    if (clump(x * 0.2 + 5, z * 0.2) < 0.3) continue; // flowers grow in drifts
    const y = o.heightFn(x, z);
    if (y === null || y === undefined) continue;
    fSpots.push([x, y, z]);
  }
  const flowers = new THREE.InstancedMesh(labFlowerGeometry(), material, Math.max(1, fSpots.length));
  flowers.name = 'flowers';
  flowers.receiveShadow = true;
  flowers.count = fSpots.length;
  const fpal = (o.flowers || GRASS_PALETTE.flowers).map(([c, w]) => [new THREE.Color(c), w]);
  fSpots.forEach(([x, y, z], i) => {
    const size = 0.06 + rng() * 0.05;
    const hgt = o.bladeHeight * (0.6 + rng() * 0.65);
    e.set(rng() * 0.4 - 0.2, rng() * Math.PI * 2, rng() * 0.4 - 0.2, 'YXZ');
    q.setFromEuler(e);
    m.compose(p.set(x, y, z), q, s.set(size, hgt, size));
    flowers.setMatrixAt(i, m);
    flowers.setColorAt(i, tmp.copy(weighted(fpal, rng)));
  });
  if (fSpots.length) { flowers.instanceMatrix.needsUpdate = true; flowers.instanceColor.needsUpdate = true; }
  flowers.computeBoundingSphere();

  const group = new THREE.Group();
  group.name = 'grassField';
  group.add(blades, flowers);
  return {
    group, blades, flowers, material,
    count: spots.length * o.bladesPerTuft,
    setOrangeRatio(v) { grassUniforms.uOrangeRatio.value = v; },
    dispose() { blades.geometry.dispose(); flowers.geometry.dispose(); blades.dispose(); flowers.dispose(); },
  };
}

/**
 * Grass that hangs over an edge (an island lip, a cliff top, a ledge). Tufts sit just
 * inside the edge and lean outward and down, so the turf looks like it drapes over.
 *   edgeAt(angle)  radius of the edge at that angle (around the origin of `center`)
 *   surfaceAt(x,z) ground height there
 */
export function createEdgeGrass({ edgeAt, surfaceAt, center = new THREE.Vector3(), count = 900, material, seed = 5, bladeHeight = 0.5, bladesPerTuft = 6, greens: greensIn }) {
  const rng = mulberry32(seed);
  const geo = tuftGeometry({ blades: bladesPerTuft, height: bladeHeight, width: 0.07, seed: seed + 1 });
  const mesh = new THREE.InstancedMesh(geo, material || createGrassMaterial(), count);
  mesh.name = 'edgeGrass';
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), qa = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), axis = new THREE.Vector3();
  const greens = (greensIn || GRASS_PALETTE.greens).map(([c, w]) => [new THREE.Color(c), w]);
  const tmp = new THREE.Color();
  const patch = makeNoise2D(seed + 9);
  let placed = 0;
  for (let tries = 0; tries < count * 3 && placed < count; tries++) {
    const a = rng() * Math.PI * 2, e = edgeAt(a);
    // drape comes and goes along the edge instead of a uniform fringe
    if (rng() > smoothstepJS(0.3, 0.65, patch(a * 4.5, 0.5))) continue;
    const i = placed++;
    // rooted on the outer shoulder of the lip, so the blades hang clear of it
    const r = e + 0.12 + rng() * 0.18;
    const x = center.x + Math.cos(a) * r, z = center.z + Math.sin(a) * r;
    const xi = center.x + Math.cos(a) * (e - 0.02), zi = center.z + Math.sin(a) * (e - 0.02);
    p.set(x, center.y + surfaceAt(xi - center.x, zi - center.z) - 0.12 - rng() * 0.12, z);
    // lean outward over the lip: rotate about the tangent
    axis.set(-Math.sin(a), 0, Math.cos(a));
    const lean = 1.25 + rng() * 0.9; // ~70..125 degrees: over the edge and hanging down
    q.setFromAxisAngle(axis, -lean);
    qa.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rng() * 6.28);
    q.multiply(qa);
    const k = 0.8 + rng() * 0.6;
    m.compose(p, q, s.set(k, k * (1.1 + rng() * 0.8), k));
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, tmp.copy(weighted(greens, rng)).multiplyScalar(0.8 + rng() * 0.25));
  }
  mesh.count = placed;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}
const smoothstepJS = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Apply a colour scheme's accent blades (palettes.js) to every grass material. */
export function setGrassScheme(g) {
  const [o0, o1, o2] = g.orange, [g0, g1] = g.golden;
  grassUniforms.uOrange0.value.set(o0); grassUniforms.uOrange1.value.set(o1); grassUniforms.uOrange2.value.set(o2);
  grassUniforms.uGolden0.value.set(g0); grassUniforms.uGolden1.value.set(g1);
  grassUniforms.uOrangeRatio.value = g.orangeRatio;
}
