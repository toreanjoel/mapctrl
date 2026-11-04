import * as THREE from 'three';
import { NOISE_GLSL } from './shaders.js';

// Shaped meshes do the heavy lifting in stylized VFX: the silhouette comes from
// geometry + a hard erosion threshold, color from three flat bands.

const AA = /* glsl */ `float aaStep(float edge, float x) { float w = fwidth(x) * 0.75; return smoothstep(edge - w, edge + w, x); }`;
const UV_VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

function mat(fragmentShader, uniforms, vertexShader = UV_VERT, extra = {}) {
  return new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...extra });
}
function bandUniforms(pal) {
  return { uCore: { value: new THREE.Color(pal.hex.core) }, uMain: { value: new THREE.Color(pal.hex.main) }, uDeep: { value: new THREE.Color(pal.hex.deep) } };
}
function dispose(obj) {
  obj.removeFromParent();
  obj.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
  });
}

// ─── Slash arc ───────────────────────────────────────────────────────────────
// Ring-segment mesh (u along the arc, v inner→outer). The visible crescent is
// carved in the shader: a head races along u, a tail chases it, thickness is
// a crescent profile hugging the outer rim, and stretched noise erodes it into
// speed streaks as it dies.

export function arcGeometry(span, rIn, rOut, seg = 96, rows = 6) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, a = -span / 2 + t * span;
    for (let j = 0; j <= rows; j++) {
      const r = rIn + (rOut - rIn) * (j / rows);
      pos.push(Math.sin(a) * r, 0, Math.cos(a) * r);
      uv.push(t, j / rows);
    }
  }
  const w = rows + 1;
  for (let i = 0; i < seg; i++) for (let j = 0; j < rows; j++) {
    const a = i * w + j, b = a + w;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const SLASH_FRAG = /* glsl */ `
uniform float uT, uDir, uSeed, uWidth, uSweep;
uniform vec3 uCore, uMain, uDeep;
varying vec2 vUv;
${NOISE_GLSL}
${AA}
void main() {
  float u = uDir > 0.0 ? vUv.x : 1.0 - vUv.x;
  float v = vUv.y;
  float head = 1.0 - pow(1.0 - clamp(uT / uSweep, 0.0, 1.0), 3.0);
  float tail = pow(clamp((uT - uSweep * 0.35) / (1.0 - uSweep * 0.35), 0.0, 1.0), 1.4);
  float span = max(head - tail, 1e-3);
  float l = (u - tail) / span;
  if (l < 0.0 || l > 1.0) discard;
  float thick = pow(l, 0.75) * (1.0 - pow(l, 10.0));
  thick *= uWidth * mix(1.0, 0.45, smoothstep(0.35, 1.0, uT));
  float edge = 1.0 - thick * 0.95;
  float n = fbm(vec2(u * 10.0 - uT * 2.5 + uSeed, v * 3.0));
  float rim = edge + (n - 0.5) * 0.12 * smoothstep(0.25, 0.9, uT);
  float a = aaStep(rim, v);
  float erode = smoothstep(0.4, 1.0, uT);
  a *= aaStep(erode * 0.85, n + (1.0 - l) * 0.2 * erode);
  float k = clamp((v - rim) / max(1.0 - rim, 1e-3), 0.0, 1.0);
  vec3 col = mix(uDeep, uMain, smoothstep(0.0, 0.55, k));
  col = mix(col, uCore, smoothstep(0.5 - smoothstep(0.85, 1.0, l) * 0.25, 1.0, k));
  float alpha = mix(0.65, 1.0, smoothstep(0.0, 0.5, k));
  gl_FragColor = vec4(col, a * alpha);
  #include <colorspace_fragment>
}`;

export function slashArc(pal, { span = 2.4, radius = 1.9, inner = 0.42, width = 1, dir = 1, sweep = 0.3, core = false } = {}) {
  const u = {
    uT: { value: 0 }, uDir: { value: dir }, uSeed: { value: Math.random() * 20 }, uWidth: { value: width }, uSweep: { value: sweep },
    ...bandUniforms(pal),
  };
  if (core) u.uMain.value.copy(u.uCore.value), u.uDeep.value.set(pal.hex.main);
  const mesh = new THREE.Mesh(arcGeometry(span, radius * inner, radius), mat(SLASH_FRAG, u));
  mesh.renderOrder = 20;
  mesh.frustumCulled = false;
  return { mesh, u, dispose: () => dispose(mesh) };
}

// ─── Energy shell ────────────────────────────────────────────────────────────
// A lathe mesh with upward-scrolling noise and a height-biased hard threshold:
// that's the anime aura (tongues of energy). A cylinder version is a power-up pillar.

const SHELL_VERT = /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const SHELL_FRAG = /* glsl */ `
uniform float uTime, uI, uSpeed, uErode, uTongues, uSeed;
uniform vec3 uCore, uMain, uDeep;
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
${NOISE_GLSL}
${AA}
void main() {
  float u = vUv.x, v = vUv.y;
  float n1 = fbm(vec2(u * uTongues + uSeed, v * 1.6 - uTime * uSpeed));
  float n2 = fbm(vec2(u * uTongues * 2.1 + 3.0 + uSeed, v * 2.6 - uTime * uSpeed * 1.5));
  float f = n1 * 0.65 + n2 * 0.35;
  float h = (f - 0.5) * 2.6;
  float s = h + 0.5 - v * 1.3 - uErode - (1.0 - smoothstep(0.0, 0.08, v)) * 0.3;
  float a = aaStep(0.0, s);
  vec3 col = uDeep;
  col = mix(col, uMain, aaStep(0.1, s));
  col = mix(col, uCore, aaStep(0.45, s));
  // See-through center: energy reads at the silhouette, the body stays visible.
  float fres = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  a *= smoothstep(0.08, 0.45, fres) * uI;
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;

export function auraGeometry() {
  const pts = [[0.4, 0], [0.6, 0.3], [0.68, 0.85], [0.6, 1.45], [0.38, 2.05], [0.08, 2.55]].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(24), 48);
}

export function energyShell(pal, geometry, { speed = 1.6, tongues = 7, erode = 0 } = {}) {
  const u = {
    uTime: { value: 0 }, uI: { value: 1 }, uSpeed: { value: speed }, uErode: { value: erode }, uTongues: { value: tongues }, uSeed: { value: Math.random() * 30 },
    ...bandUniforms(pal),
  };
  const mesh = new THREE.Mesh(geometry, mat(SHELL_FRAG, u, SHELL_VERT));
  mesh.renderOrder = 18;
  mesh.frustumCulled = false;
  return { mesh, u, dispose: () => dispose(mesh) };
}

// ─── Ground ring ─────────────────────────────────────────────────────────────
// Flat ring with an AA hard edge, optional dashes, a bright inner line and
// noise erosion. Shockwaves, charge circles, aura footprints.

const RING_FRAG = /* glsl */ `
#define PI 3.14159265
uniform float uR, uW, uDash, uRot, uErode, uI, uSeed;
uniform vec3 uCore, uMain, uDeep;
varying vec2 vUv;
${NOISE_GLSL}
${AA}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float d = length(p);
  float th = atan(p.y, p.x);
  float band = abs(d - uR);
  float a = 1.0 - aaStep(uW, band);
  if (uDash > 0.0) {
    float s = fract((th + uRot) / (2.0 * PI) * uDash);
    a *= 1.0 - aaStep(0.32, abs(s - 0.5));
  }
  float n = fbm(vec2(cos(th), sin(th)) * 2.5 + uSeed + d * 3.0);
  a *= aaStep(uErode, n + 0.15);
  vec3 col = mix(uDeep, uMain, 1.0 - aaStep(uW * 0.75, band));
  col = mix(col, uCore, 1.0 - aaStep(uW * 0.3, band));
  gl_FragColor = vec4(col, a * uI);
  #include <colorspace_fragment>
}`;

export function groundRing(pal, size = 10) {
  const u = {
    uR: { value: 0.5 }, uW: { value: 0.02 }, uDash: { value: 0 }, uRot: { value: 0 }, uErode: { value: 0 }, uI: { value: 1 }, uSeed: { value: Math.random() * 10 },
    ...bandUniforms(pal),
  };
  const geo = new THREE.PlaneGeometry(size, size);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat(RING_FRAG, u, UV_VERT, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  mesh.renderOrder = 6;
  mesh.frustumCulled = false;
  // uR / uW are in normalized units of size/2; helpers below take meters.
  const half = size / 2;
  return {
    mesh, u,
    set(rMeters, wMeters) { u.uR.value = rMeters / half; u.uW.value = wMeters / half; },
    dispose: () => dispose(mesh),
  };
}

// ─── Ribbon ──────────────────────────────────────────────────────────────────
// A vertical sheet that records where an anchor has been. For a dash it's the
// "body smear" of anime motion; on a weapon bone it's a weapon trail.

const RIBBON_FRAG = /* glsl */ `
uniform float uSeed;
uniform vec3 uCore, uMain, uDeep;
varying vec2 vUv;
${NOISE_GLSL}
${AA}
void main() {
  float age = vUv.x;
  float v = vUv.y * 2.0 - 1.0;
  float half_ = pow(1.0 - age, 0.8);
  float d = abs(v) / max(half_, 1e-3);
  float a = 1.0 - aaStep(1.0, d);
  float n = vnoise(vec2(age * 5.0 + uSeed, v * 7.0));
  a *= aaStep(age * 1.1, n * 0.9 + 0.12);
  vec3 col = mix(uDeep, uMain, 1.0 - aaStep(0.75, d));
  col = mix(col, uCore, 1.0 - aaStep(0.28, d));
  gl_FragColor = vec4(col, a * 0.92);
  #include <colorspace_fragment>
}`;

export class Ribbon {
  constructor(pal, { h0 = 0.25, h1 = 1.55, life = 0.22, max = 64 } = {}) {
    this.h0 = h0; this.h1 = h1; this.life = life; this.max = max;
    this.samples = [];
    this.u = { uSeed: { value: Math.random() * 10 }, ...bandUniforms(pal) };
    const g = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(new Float32Array(max * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.uvAttr = new THREE.BufferAttribute(new Float32Array(max * 2 * 2), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.posAttr);
    g.setAttribute('uv', this.uvAttr);
    const idx = [];
    for (let i = 0; i < max - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    g.setIndex(idx);
    g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, mat(RIBBON_FRAG, this.u));
    this.mesh.renderOrder = 15;
    this.mesh.frustumCulled = false;
  }
  /** Call every frame while the anchor moves; pass time in seconds. */
  push(p, time) {
    const last = this.samples[0];
    if (!last || last.p.distanceToSquared(p) > 0.0004) this.samples.unshift({ p: p.clone(), t: time });
    if (this.samples.length > this.max) this.samples.length = this.max;
  }
  /** Returns false once fully faded. */
  update(time) {
    while (this.samples.length && time - this.samples[this.samples.length - 1].t > this.life) this.samples.pop();
    const n = this.samples.length;
    const P = this.posAttr.array, U = this.uvAttr.array;
    for (let i = 0; i < n; i++) {
      const s = this.samples[i];
      const age = Math.min(1, (time - s.t) / this.life);
      P.set([s.p.x, s.p.y + this.h0, s.p.z, s.p.x, s.p.y + this.h1, s.p.z], i * 6);
      U.set([age, 0, age, 1], i * 4);
    }
    this.posAttr.needsUpdate = this.uvAttr.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, n > 1 ? (n - 1) * 6 : 0);
    return n > 0;
  }
  dispose() {
    dispose(this.mesh);
  }
}
