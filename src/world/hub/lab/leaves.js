import * as THREE from 'three';
import { mulberry32, extendMaterial, noFaceFlip, alphaMipFix } from './util.js';
import { windUniforms, sampleGust } from './wind.js';
import { makeSingleLeafTexture } from './textures.js';
import { TREE_PALETTES } from './tree.js';

function leafMaterial(shape, mods) {
  return extendMaterial(
    new THREE.MeshStandardMaterial({
      map: makeSingleLeafTexture({ shape }), alphaTest: 0.5, alphaToCoverage: true,
      side: THREE.DoubleSide, roughness: 0.9,
    }),
    noFaceFlip, alphaMipFix, ...mods
  );
}

const paletteColors = (palette) => {
  const pal = typeof palette === 'string' ? TREE_PALETTES[palette] : palette;
  return pal.leaves.map(([c]) => new THREE.Color(c));
};

/**
 * Leaves scattered on the ground, concentrated under each tree. This is what ties
 * the canopy colour to the ground.
 * trees: [{ x, z, radius }]
 */
export function createLeafLitter({
  trees, heightFn, count = 900, scatter = 0.25, area = 22, palette = 'crimson',
  leafShape = 'maple', size = 0.22, seed = 4, materialMods = [], brightness = 0.75,
}) {
  const rng = mulberry32(seed);
  const colors = paletteColors(palette);
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), leafMaterial(leafShape, materialMods), count);
  mesh.name = 'leafLitter';
  mesh.receiveShadow = true;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const c = new THREE.Color();
  let n = 0;
  for (let tries = 0; tries < count * 3 && n < count; tries++) {
    let x, z;
    if (rng() < scatter || !trees.length) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * area;
      x = Math.cos(a) * r; z = Math.sin(a) * r;
    } else {
      const t = trees[Math.floor(rng() * trees.length)];
      const a = rng() * Math.PI * 2, r = Math.abs((rng() + rng() + rng() - 1.5) / 1.5) * t.radius * 1.5;
      x = t.x + Math.cos(a) * r; z = t.z + Math.sin(a) * r;
    }
    const y = heightFn(x, z);
    if (y === null || y === undefined) continue;
    e.set(-Math.PI / 2 + (rng() - 0.5) * 0.6, rng() * Math.PI * 2, (rng() - 0.5) * 0.6, 'YXZ');
    q.setFromEuler(e);
    const sz = size * (0.7 + rng() * 0.6);
    m.compose(p.set(x, y + 0.02 + rng() * 0.03, z), q, s.set(sz, sz, sz)); // lying on the soil
    mesh.setMatrixAt(n, m);
    mesh.setColorAt(n, c.copy(colors[Math.floor(rng() * colors.length)]).multiplyScalar(brightness * (0.73 + rng() * 0.53)));
    n++;
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}

/**
 * Leaves that let go of the canopy, ride the shared wind (including its gusts) down to
 * the ground, settle flat, get pushed along the ground by gusts, then shrink away after
 * `lifetime` seconds and grow back on the tree.
 *
 * sources: array of world-space Vector3 points on the outside of the canopy
 *          (use tree.dropPoints transformed by the tree's matrixWorld).
 * Call update(dt) each frame.
 */
export class FallingLeaves {
  constructor({
    sources, heightFn, count = 90, palette = 'crimson', leafShape = 'maple',
    size = 0.2, lifetime = 8, killY = -40, seed = 8, materialMods = [],
  }) {
    this.rng = mulberry32(seed);
    this.sources = sources;
    this.heightFn = heightFn;
    this.killY = killY;
    this.size = size;
    this.lifetime = lifetime;
    const pal = typeof palette === 'string' ? TREE_PALETTES[palette] : palette;
    this.colors = [...pal.leaves.map(([c]) => c), ...(pal.alt || [])].map((c) => new THREE.Color(c));
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), leafMaterial(leafShape, materialMods), count);
    this.mesh.name = 'fallingLeaves';
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.leaves = [];
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.s = new THREE.Vector3();
    this.zero = new THREE.Matrix4().makeScale(0, 0, 0);
    this.yaw = new THREE.Quaternion();
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const l = {
        p: new THREE.Vector3(), v: new THREE.Vector3(), rot: new THREE.Vector3(), spin: new THREE.Vector3(),
        qFrom: new THREE.Quaternion(), qTo: new THREE.Quaternion(), state: 0, timer: 0, phase: 0, sz: 0,
      };
      this.reset(l, this.rng() * 10); // stagger so they don't all let go at once
      this.leaves.push(l);
      this.mesh.setColorAt(i, c.copy(this.colors[Math.floor(this.rng() * this.colors.length)]).multiplyScalar(0.8 + this.rng() * 0.3));
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  setSources(sources) { this.sources = sources; for (const l of this.leaves) this.reset(l, this.rng() * 6); }

  /** Wait `delay` seconds hidden, then let go from a real leaf position on the canopy. */
  reset(l, delay = 0) {
    l.state = 0; l.timer = delay;
  }

  release(l) {
    const r = this.rng;
    if (!this.sources.length) { l.timer = 1; return; }
    const src = this.sources[Math.floor(r() * this.sources.length)];
    l.p.copy(src);
    l.v.set(0, -0.2, 0);
    l.rot.set(r() * 6.28, r() * 6.28, r() * 6.28);
    l.spin.set(r() * 4 - 2, r() * 4 - 2, r() * 4 - 2);
    l.phase = r() * 6.28;
    l.sz = this.size * (0.75 + r() * 0.5);
    l.state = 1; l.timer = 0;
  }

  update(dt) {
    dt = Math.min(dt, 0.05);
    const wu = windUniforms;
    const wd = wu.uWindDir.value, wl = Math.hypot(wd.x, wd.y) || 1;
    const dx = wd.x / wl, dz = wd.y / wl;
    const ws = wu.uWindStrength.value, gs = wu.uGustStrength.value, time = wu.uTime.value;
    const { m, q, e, s } = this;
    this.leaves.forEach((l, i) => {
      if (l.state === 0) {
        // hidden, waiting to let go
        l.timer -= dt;
        if (l.timer <= 0) this.release(l);
        else { this.mesh.setMatrixAt(i, this.zero); return; }
      }
      const gust = sampleGust(l.p.x, l.p.z);
      const air = ws * (0.35 + gust * gs * 1.1); // wind speed felt here, m/s scale
      if (l.state === 1) {
        // falling: drag pulls velocity toward the wind, gravity toward a slow terminal speed,
        // plus a side-to-side glide
        const glide = Math.sin(time * 2.1 + l.phase);
        const tx = dx * air * 0.9 - dz * glide * 0.55;
        const tz = dz * air * 0.9 + dx * glide * 0.55;
        const ty = -(1.0 + 0.35 * Math.sin(time * 3.1 + l.phase)) + gust * ws * 0.2;
        const k = 1 - Math.exp(-2.5 * dt);
        l.v.x += (tx - l.v.x) * k; l.v.z += (tz - l.v.z) * k; l.v.y += (ty - l.v.y) * k;
        l.p.addScaledVector(l.v, dt);
        l.rot.addScaledVector(l.spin, dt * (0.7 + air * 0.4));
        e.set(l.rot.x, l.rot.y, l.rot.z, 'XYZ');
        q.setFromEuler(e);
        const g = this.heightFn(l.p.x, l.p.z);
        if (l.p.y < this.killY) this.reset(l, this.rng() * 3);
        else if (g !== null && g !== undefined && l.p.y <= g + 0.03) {
          // touchdown: settle flat on the ground
          l.state = 2; l.timer = 0;
          l.p.y = g + 0.03;
          l.qFrom.copy(q);
          e.set(-Math.PI / 2 + (this.rng() - 0.5) * 0.35, this.rng() * 6.28, (this.rng() - 0.5) * 0.35, 'YXZ');
          l.qTo.setFromEuler(e);
          l.v.set(l.v.x * 0.4, 0, l.v.z * 0.4);
        }
      } else if (l.state === 2) {
        // on the ground: flop flat, then gusts push it along (it can blow off the cliff)
        l.timer += dt;
        const k = Math.min(1, l.timer / 0.4);
        q.slerpQuaternions(l.qFrom, l.qTo, 1 - Math.pow(1 - k, 3));
        const push = Math.max(0, gust * gs * ws - 0.35) * 1.4;
        const fr = 1 - Math.exp(-4 * dt);
        l.v.x += (dx * push - l.v.x) * fr; l.v.z += (dz * push - l.v.z) * fr;
        l.p.x += l.v.x * dt; l.p.z += l.v.z * dt;
        if (push > 0.05) { // skittering: it turns as it slides
          this.yaw.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, push * dt * 2.5);
          l.qTo.premultiply(this.yaw);
        }
        const g = this.heightFn(l.p.x, l.p.z);
        if (g === null || g === undefined) { l.state = 1; l.v.y = 0; } // blown off an edge
        else l.p.y = g + 0.03;
        const left = this.lifetime - l.timer;
        if (left <= 0) { this.reset(l, this.rng() * 4); this.mesh.setMatrixAt(i, this.zero); return; }
        const fade = left < 1 ? left : 1;
        const sz = l.sz * fade;
        m.compose(l.p, q, s.set(sz, sz, sz));
        this.mesh.setMatrixAt(i, m);
        return;
      }
      m.compose(l.p, q, s.set(l.sz, l.sz, l.sz));
      this.mesh.setMatrixAt(i, m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
