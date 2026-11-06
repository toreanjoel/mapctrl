import * as THREE from 'three';
import { NOISE_GLSL } from '../vfx/shaders.js';

const V3 = (c) => new THREE.Vector3(c[0], c[1], c[2]);
const UV_VERT = /* glsl */ `varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
function kill(mesh) {
  mesh.removeFromParent();
  mesh.geometry.dispose();
  mesh.material.dispose();
}

// ─── Ground decals ──────────────────────────────────────────────────────────
// Everything that marks the floor: scorch, wet, sludge, frost, ripples, swirl, flash.
// Each is irregular (noise-warped) and unique per seed. Colours are linear HDR.
const DECAL_FRAG = /* glsl */ `
uniform float uAge, uLife, uSeed, uTime;
uniform vec3 uA, uB, uC;
varying vec2 vUv; varying vec3 vW;
${NOISE_GLSL}
#ifdef LOWQ
#define FBM vnoise
#else
#define FBM fbm
#endif
float wob0(float ang, float s) { return (vnoise(vec2(ang * 7.0 + s, s)) - 0.5) * 0.06; }
// soft, irregular footprint: 1 in the middle, feathering to 0 well inside the quad
float blot(vec2 p, float d, float r, float feather, float rough) {
  float e = d + (FBM(p * 1.8 + uSeed) - 0.5) * rough;
  return 1.0 - smoothstep(r - feather, r, e);
}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float d = length(p), t = uAge / uLife, ang = atan(p.y, p.x);
  float fadeOut = 1.0 - smoothstep(0.6, 1.0, t);
  // large-scale mottling, so no mark is an even fill
  float mott = FBM(p * 2.6 + uSeed * 1.7);
  vec3 col = vec3(0.0); float a = 0.0;
#if TYPE == 0
  // SCORCH: the floor darkens and soots in a soft blot; while it's hot, a warm
  // glow breathes in the middle and a few fine embers wink out. No lines.
  float m = blot(p, d, 0.85, 0.55, 0.5);
  float soot = m * (0.45 + 0.35 * mott);
  float heat = exp(-uAge * 1.1) * blot(p, d, 0.55, 0.45, 0.4) * (0.6 + 0.4 * mott);
  float speck = smoothstep(0.82, 0.95, vnoise(p * 34.0 + uSeed)) * exp(-uAge * 0.7) * m;
  speck *= 0.6 + 0.4 * sin(uTime * 3.0 + vnoise(p * 9.0) * 12.0);
  col = mix(uA, uB, clamp(heat * 0.9 + speck, 0.0, 1.0));
  a = max(soot, heat * 0.7 + speck * 0.8) * fadeOut;
#elif TYPE == 1
  // WET: slightly darker, slightly glossy patch with soft edges
  float m = blot(p, d, 0.85, 0.6, 0.55);
  a = m * (0.22 + 0.12 * mott) * (1.0 - smoothstep(0.45, 1.0, t));
  col = mix(uA, uB, smoothstep(0.62, 0.9, mott) * 0.25);
#elif TYPE == 2
  // SLUDGE: a thick, dark, glossy pool. A soft lighter body toward the middle and a
  // slow moving sheen; it draws back in at the end. Bubbles are particles, not paint.
  float shrink = 1.0 - smoothstep(0.7, 1.0, t) * 0.7;
  float m = blot(p / shrink, d / shrink, 0.75, 0.3, 0.45);
  float body = smoothstep(0.0, 1.0, m);
  float sheen = smoothstep(0.62, 0.9, FBM(p * 2.2 + vec2(uTime * 0.07, -uTime * 0.05) + uSeed)) * body;
  col = mix(uA, uB, 0.3 + 0.3 * smoothstep(0.2, 1.0, m)) * (0.85 + 0.3 * mott) + uB * sheen * 0.45;
  a = body * 0.85 * (1.0 - smoothstep(0.9, 1.0, t));
#elif TYPE == 3
  // FROST: a soft rime that creeps out and lightens the floor, with fine sparkle
  float grow = smoothstep(0.0, 0.3, t);
  float m = blot(p, d, 0.25 + 0.65 * grow, 0.45, 0.6);
  float grain = vnoise(p * 22.0 + uSeed) * 0.5 + vnoise(p * 47.0 + uSeed) * 0.5;
  float glint = smoothstep(0.9, 0.97, vnoise(p * 60.0 + uSeed * 3.0)) * (0.5 + 0.5 * sin(uTime * 4.0 + grain * 20.0));
  col = mix(uA, uB, 0.35 + 0.45 * grain) + uB * glint * 0.6;
  a = m * (0.32 + 0.22 * mott + glint * 0.4) * fadeOut;
#elif TYPE == 4
  // RIPPLES: a few faint rings that run out, broken up and widening as they fade
  float r = 0.0;
  for (int i = 0; i < 3; i++) {
    float k = clamp(t * 1.4 - float(i) * 0.22, 0.0, 1.0);
    float rad = k * 0.92;
    r += (1.0 - smoothstep(0.0, 0.02 + 0.05 * k, abs(d + (mott - 0.5) * 0.1 - rad))) * (1.0 - k) * (1.0 - k) * step(0.001, k);
  }
  r *= 0.45 + 0.55 * smoothstep(0.25, 0.7, FBM(vec2(ang * 3.0, t * 2.0) + uSeed));
  col = uB; a = r * 0.32;
#elif TYPE == 5
  // SWIRL: dust dragged round in a faint spiral
  float sw = sin(ang * 3.0 - d * 10.0 + uTime * 5.0 + (mott - 0.5) * 3.0);
  float brk = smoothstep(0.35, 0.75, FBM(vec2(ang * 2.0 - uTime * 1.5, d * 4.0) + uSeed));
  a = smoothstep(0.6, 1.0, sw) * brk * (1.0 - smoothstep(0.3, 1.0, d)) * smoothstep(0.08, 0.3, d) * 0.14 * fadeOut * smoothstep(0.0, 0.1, t);
  col = uB;
#elif TYPE == 7
  // BLAST: a soft wave of ground fire that runs outward and burns off
  float k = 1.0 - pow(1.0 - min(1.0, t * 1.6), 2.0);
  float rad = k * 0.8;
  float n = FBM(vec2(ang * 2.5, d * 4.0 - uTime * 1.2) + uSeed);
  float band = 1.0 - smoothstep(0.0, 0.12 + 0.16 * k, abs(d - rad + (n - 0.5) * 0.2));
  float f = band * smoothstep(0.25, 0.75, n + band * 0.2) * (1.0 - smoothstep(0.35, 1.0, t));
  a = clamp(f, 0.0, 1.0) * 0.8;
  col = mix(uA, uB, smoothstep(0.0, 0.8, f));
  col = mix(col, uC, smoothstep(0.7, 1.2, f) * 0.6);
#elif TYPE == 8
  // SHOCK: one thin ring that runs out fast and fades, broken along its length
  float k = 1.0 - pow(1.0 - t, 3.0);
  float rad = k * 0.94;
  float brk = smoothstep(0.3, 0.65, FBM(vec2(ang * 5.0 + uSeed, t * 3.0)));
  float ring = (1.0 - smoothstep(0.0, 0.008 + 0.02 * t, abs(d - rad + wob0(ang, uSeed)))) * (1.0 - t) * (1.0 - t) * brk;
  float halo = (1.0 - smoothstep(0.0, 0.1, abs(d - rad))) * (1.0 - t) * 0.08 * brk;
  a = clamp(ring + halo, 0.0, 1.0);
  col = mix(uB, uC, ring);
#else
  // FLASH: a quick irregular pool of light on the floor
  float e = d + (mott - 0.5) * 0.4;
  a = (1.0 - smoothstep(0.0, 0.95, e)) * pow(1.0 - t, 2.0) * 0.8;
  col = mix(uB, uC, 1.0 - smoothstep(0.0, 0.4, e));
#endif
  if (a < 0.003) discard;
  gl_FragColor = vec4(col, a);
}`;
const TYPES = { scorch: 0, wet: 1, sludge: 2, frost: 3, ripple: 4, swirl: 5, flash: 6, blast: 7, shock: 8 };
const ADDITIVE = { ripple: 1, swirl: 1, flash: 1, blast: 1, shock: 1 };
let decalOrder = 0;

export function decal(fx, type, pos, { size = 2, life = 4, a = [0, 0, 0], b = [1, 1, 1], c = [1, 1, 1], rot = Math.random() * 6.28 } = {}) {
  const u = { uAge: { value: 0 }, uLife: { value: life }, uSeed: { value: Math.random() * 50 }, uTime: { value: 0 }, uA: { value: V3(a) }, uB: { value: V3(b) }, uC: { value: V3(c) } };
  const geo = new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2);
  const o = decalOrder++ % 400;
  const defines = { TYPE: TYPES[type] };
  if (fx.quality === 'low') defines.LOWQ = '';
  const mat = new THREE.ShaderMaterial({
    vertexShader: UV_VERT, fragmentShader: DECAL_FRAG, uniforms: u, defines,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 - o * 0.01, polygonOffsetUnits: -4 - o * 0.02,
    blending: ADDITIVE[type] ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(pos.x, 0.01 + (o % 20) * 0.0005, pos.z);
  mesh.rotation.y = rot;
  mesh.renderOrder = ADDITIVE[type] ? 6 : 4;
  fx.scene.add(mesh);
  fx.add({
    update(dt, time) {
      u.uAge.value += dt;
      u.uTime.value = time;
      if (u.uAge.value < life) return true;
      kill(mesh);
      return false;
    },
    dispose: () => kill(mesh),
  });
  return mesh;
}

// ─── Lightning bolt ─────────────────────────────────────────────────────────
// A camera-facing ribbon along a jagged polyline: thin white core, coloured glow.
const BOLT_VERT = /* glsl */ `attribute float aW; varying vec2 vUv; varying float vW; void main() { vUv = uv; vW = aW; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
const BOLT_FRAG = /* glsl */ `
uniform vec3 uCore, uGlow; uniform float uI;
varying vec2 vUv; varying float vW;
void main() {
  float y = abs(vUv.y * 2.0 - 1.0);
  float core = 1.0 - smoothstep(0.08, 0.22, y);
  float glow = pow(1.0 - y, 2.5) * 0.5;
  vec3 col = uCore * core + uGlow * glow;
  float a = max(core, glow) * uI * vW;
  if (a < 0.003) discard;
  gl_FragColor = vec4(col, a);
}`;

/** Midpoint-displaced jagged line between two points. */
export function jagged(a, b, { depth = 5, rough = 0.35 } = {}) {
  let pts = [a.clone(), b.clone()];
  let amp = a.distanceTo(b) * rough;
  const dir = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let k = 0; k < depth; k++) {
    const next = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i], q = pts[i + 1], m = p.clone().lerp(q, 0.5);
      dir.subVectors(q, p).normalize();
      side.crossVectors(dir, Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : up).normalize();
      const side2 = new THREE.Vector3().crossVectors(dir, side);
      m.addScaledVector(side, (Math.random() - 0.5) * amp).addScaledVector(side2, (Math.random() - 0.5) * amp);
      next.push(m, q);
    }
    pts = next;
    amp *= 0.5;
  }
  return pts;
}

export class Bolt {
  constructor(fx, { core = [8, 8, 10], glow = [1.5, 2.5, 8], width = 0.12, max = 160 } = {}) {
    this.fx = fx;
    this.width = width;
    this.max = max;
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(max * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.uv = new THREE.BufferAttribute(new Float32Array(max * 4), 2).setUsage(THREE.DynamicDrawUsage);
    this.w = new THREE.BufferAttribute(new Float32Array(max * 2), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('uv', this.uv);
    g.setAttribute('aW', this.w);
    const idx = [];
    for (let i = 0; i < max - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    g.setIndex(idx);
    g.setDrawRange(0, 0);
    this.u = { uCore: { value: V3(core) }, uGlow: { value: V3(glow) }, uI: { value: 1 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: BOLT_VERT, fragmentShader: BOLT_FRAG, uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 30;
    fx.scene.add(this.mesh);
  }
  /** Lay the ribbon along one or more polylines (branches thinner). */
  set(lines) {
    const P = this.pos.array, U = this.uv.array, W = this.w.array, cam = this.fx.camera.position;
    let v = 0;
    const t = new THREE.Vector3(), view = new THREE.Vector3(), side = new THREE.Vector3();
    const ranges = [];
    for (const { pts, width = 1 } of lines) {
      if (v + pts.length > this.max) break;
      const start = v;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
        t.subVectors(b, a).normalize();
        view.subVectors(cam, p).normalize();
        side.crossVectors(t, view).normalize();
        const k = i / (pts.length - 1), taper = Math.min(1, k * 6) * (1 - k * 0.6);
        const w = this.width * width * (0.35 + 0.65 * taper);
        P.set([p.x + side.x * w, p.y + side.y * w, p.z + side.z * w, p.x - side.x * w, p.y - side.y * w, p.z - side.z * w], v * 6);
        U.set([k, 0, k, 1], v * 4);
        W.set([width, width], v * 2);
        v++;
      }
      ranges.push([start, v]);
    }
    // break the strip between lines by collapsing the joining quads
    for (let r = 1; r < ranges.length; r++) {
      const j = ranges[r][0];
      W[j * 2] = W[j * 2 + 1] = 0;
      W[(j - 1) * 2] = W[(j - 1) * 2 + 1] = 0;
    }
    this.pos.needsUpdate = this.uv.needsUpdate = this.w.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, v > 1 ? (v - 1) * 6 : 0);
  }
  dispose() {
    kill(this.mesh);
  }
}

/** A forked strike: main bolt from `from` to `to` plus a few short branches. */
export function strikeLines(from, to, { branches = 3, rough = 0.32 } = {}) {
  const main = jagged(from, to, { depth: 5, rough });
  const lines = [{ pts: main, width: 1 }];
  for (let i = 0; i < branches; i++) {
    const at = main[Math.floor((0.2 + Math.random() * 0.6) * main.length)];
    const dir = to.clone().sub(from).normalize().add(new THREE.Vector3((Math.random() - 0.5) * 1.6, -Math.random() * 0.3, (Math.random() - 0.5) * 1.6)).normalize();
    const end = at.clone().addScaledVector(dir, from.distanceTo(to) * (0.15 + Math.random() * 0.2));
    lines.push({ pts: jagged(at, end, { depth: 4, rough: 0.4 }), width: 0.45 });
  }
  return lines;
}

// ─── Ice crystals ───────────────────────────────────────────────────────────
// Faceted hexagonal spikes: flat facets, bright rim, inner glow rising from the base.
const CRYSTAL_VERT = /* glsl */ `varying vec3 vW; varying float vY; void main() { vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vY = position.y; gl_Position = projectionMatrix * viewMatrix * w; }`;
const CRYSTAL_FRAG = /* glsl */ `
uniform vec3 uCore, uMain, uDeep; uniform float uI;
varying vec3 vW; varying float vY;
void main() {
  vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
  vec3 V = normalize(cameraPosition - vW);
  float facet = 0.5 + 0.5 * dot(N, normalize(vec3(-0.5, 0.7, 0.4)));
  float fres = pow(1.0 - abs(dot(N, V)), 3.0);
  vec3 col = mix(uDeep, uMain, facet) + uCore * (fres * 0.8 + smoothstep(0.6, 1.0, vY) * 0.3);
  col += uMain * (1.0 - smoothstep(0.0, 0.3, vY)) * 0.15;
  gl_FragColor = vec4(col * uI, 0.9);
}`;
let crystalGeo = null;
function getCrystalGeo() {
  if (crystalGeo) return crystalGeo;
  const g = new THREE.CylinderGeometry(0.0, 1, 1, 6, 1, true);
  g.translate(0, 0.5, 0);
  crystalGeo = g.toNonIndexed();
  return crystalGeo;
}
export class Crystals {
  constructor(fx, { core, main, deep, max = 64 }) {
    this.fx = fx;
    this.u = { uCore: { value: V3(core) }, uMain: { value: V3(main) }, uDeep: { value: V3(deep) }, uI: { value: 1 } };
    this.mesh = new THREE.InstancedMesh(getCrystalGeo(), new THREE.ShaderMaterial({ vertexShader: CRYSTAL_VERT, fragmentShader: CRYSTAL_FRAG, uniforms: this.u, transparent: true }), max);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 15;
    this.items = [];
    this.o = new THREE.Object3D();
    this.o.rotation.order = 'ZXY'; // spin around the spike's own axis first, then lean
    fx.scene.add(this.mesh);
  }
  /** Grow a crystal: position, height, radius, lean, delay. */
  grow(p, { h = 1, r = 0.15, lean = 0.3, tilt = null, delay = 0 } = {}) {
    if (this.items.length >= this.mesh.instanceMatrix.count) return null;
    // tilt: [x, z] lean direction (e.g. outward from a nova); otherwise random lean
    const lx = tilt ? tilt[1] * lean : (Math.random() - 0.5) * lean, lz = tilt ? -tilt[0] * lean : (Math.random() - 0.5) * lean;
    const c = { p: p.clone(), h, r, yaw: Math.random() * 6.28, lx, lz, age: -delay, k: 0, gone: false };
    this.items.push(c);
    return c;
  }
  /** World position of a crystal's middle, for shatter shards. */
  middle(c) {
    return c.p.clone().add(new THREE.Vector3(0, c.h * 0.45, 0));
  }
  update(dt) {
    if (this.dead) return false;
    let n = 0;
    for (const c of this.items) {
      c.age += dt;
      if (c.age < 0 || c.gone) continue;
      const g = Math.min(1, c.age / 0.12);
      c.k = g < 1 ? 1 - Math.pow(1 - g, 3) * (1 - g * 0.2) : 1 + Math.sin(Math.min(1, (c.age - 0.12) / 0.15) * Math.PI) * 0.06;
      this.o.position.copy(c.p);
      this.o.rotation.set(c.lx, c.yaw, c.lz);
      this.o.scale.set(c.r * (0.6 + 0.4 * c.k), c.h * c.k, c.r * (0.6 + 0.4 * c.k));
      this.o.updateMatrix();
      this.mesh.setMatrixAt(n++, this.o.matrix);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    return true;
  }
  dispose() {
    this.dead = true;
    this.mesh.removeFromParent();
    this.mesh.material.dispose();
  }
}

// ─── Ground ribbon (flowing water) ──────────────────────────────────────────
const RIBBON_VERT = /* glsl */ `attribute vec2 aS; varying vec2 vUv; varying vec2 vS; varying vec3 vW; void main() { vUv = uv; vS = aS; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const RIBBON_FRAG = /* glsl */ `
uniform vec3 uCore, uMain, uDeep; uniform float uTime, uSeed;
varying vec2 vUv; varying vec2 vS; varying vec3 vW;
${NOISE_GLSL}
void main() {
  float age = vUv.x, v = vUv.y * 2.0 - 1.0;
  // vS = distance from the head and from the tail (world units): both ends round off
  float ends = min(smoothstep(0.0, 0.9, vS.x), smoothstep(0.0, 0.7, vS.y));
  float width = (1.0 - age * 0.55) * (0.15 + 0.85 * sqrt(ends));
  float n = fbm(vec2(vUv.y * 5.0 + uSeed, age * 6.0 - uTime * 3.5));
  float wn = fbm(vW.xz * 2.2 + uSeed - vec2(uTime * 0.6, 0.0));
  float edge = abs(v) / max(width, 0.01) + (n - 0.5) * 0.45 + (wn - 0.5) * 0.5;
  float a = 1.0 - smoothstep(0.45, 1.0, edge);
  // water: a translucent deep body, flowing streaks, and foam that breaks up along the edges
  float streak = smoothstep(0.5, 0.85, fbm(vec2(vUv.y * 9.0 + uSeed * 2.0, age * 3.0 - uTime * 4.5)));
  float churn = fbm(vW.xz * 4.0 + vec2(uTime * 1.6, -uTime * 0.7) + uSeed);
  float foam = smoothstep(0.3, 0.85, edge) * a * smoothstep(0.35, 0.7, churn);
  foam = max(foam, smoothstep(0.72, 0.9, churn) * a * 0.6);
  vec3 col = mix(uDeep, uMain, 0.25 + 0.5 * n) + uCore * (streak * 0.22 + foam * 0.55);
  a = a * (0.5 + 0.2 * n) + foam * 0.35;
  a *= (1.0 - smoothstep(0.45, 1.0, age)) * 0.8;
  if (a < 0.003) discard;
  gl_FragColor = vec4(col, a);
}`;
export class GroundRibbon {
  constructor(fx, { core, main, deep, width = 1.1, life = 1.2, max = 200 }) {
    this.fx = fx;
    this.width = width;
    this.life = life;
    this.max = max;
    this.samples = [];
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(max * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.uvA = new THREE.BufferAttribute(new Float32Array(max * 4), 2).setUsage(THREE.DynamicDrawUsage);
    this.sA = new THREE.BufferAttribute(new Float32Array(max * 4), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('uv', this.uvA);
    g.setAttribute('aS', this.sA);
    const idx = [];
    for (let i = 0; i < max - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    g.setIndex(idx);
    g.setDrawRange(0, 0);
    this.u = { uCore: { value: V3(core) }, uMain: { value: V3(main) }, uDeep: { value: V3(deep) }, uTime: { value: 0 }, uSeed: { value: Math.random() * 20 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: RIBBON_VERT, fragmentShader: RIBBON_FRAG, uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
    fx.scene.add(this.mesh);
    this.done = false;
    fx.add(this);
  }
  push(p, dir) {
    const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize().multiplyScalar(this.width / 2);
    this.samples.unshift({ a: p.clone().add(side).setY(0.04), b: p.clone().sub(side).setY(0.04), t: this.fx.time });
    if (this.samples.length > this.max) this.samples.length = this.max;
  }
  update(dt, time) {
    this.u.uTime.value = time;
    while (this.samples.length && time - this.samples[this.samples.length - 1].t > this.life) this.samples.pop();
    const n = this.samples.length, P = this.pos.array, U = this.uvA.array, SA = this.sA.array;
    let total = 0;
    const along = [];
    for (let i = 0; i < n; i++) {
      if (i) {
        const s = this.samples[i], q = this.samples[i - 1];
        total += Math.hypot((s.a.x + s.b.x - q.a.x - q.b.x) / 2, (s.a.z + s.b.z - q.a.z - q.b.z) / 2);
      }
      along.push(total);
    }
    // while the stroke is still being drawn the head stays open; once released it rounds off
    const headOpen = this.done ? 0 : 0.9;
    for (let i = 0; i < n; i++) {
      const s = this.samples[i], age = Math.min(1, (time - s.t) / this.life);
      P.set([s.a.x, s.a.y, s.a.z, s.b.x, s.b.y, s.b.z], i * 6);
      U.set([age, 0, age, 1], i * 4);
      const h = along[i] + headOpen, t = total - along[i];
      SA.set([h, t, h, t], i * 4);
    }
    this.pos.needsUpdate = this.uvA.needsUpdate = this.sA.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, n > 1 ? (n - 1) * 6 : 0);
    if (this.done && !n) {
      kill(this.mesh);
      return false;
    }
    return true;
  }
  dispose() {
    kill(this.mesh);
  }
}
