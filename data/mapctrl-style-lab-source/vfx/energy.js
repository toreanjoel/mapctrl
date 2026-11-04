import * as THREE from 'three';
import { NOISE_GLSL } from './shaders.js';

// Energy that lives ON things: a light border around a character, a glow
// along a blade, and the trail the blade leaves behind.

const AA = /* glsl */ `float aaStep(float edge, float x) { float w = fwidth(x) * 0.75; return smoothstep(edge - w, edge + w, x); }`;
const bands = (pal) => ({ uCore: { value: new THREE.Color(pal.hex.core) }, uMain: { value: new THREE.Color(pal.hex.main) }, uDeep: { value: new THREE.Color(pal.hex.deep) } });
export function setBands(u, pal, core = 'core', main = 'main', deep = 'deep') {
  u.uCore.value.set(pal.hex[core]);
  u.uMain.value.set(pal.hex[main]);
  u.uDeep.value.set(pal.hex[deep]);
}

// ─── Rim aura ────────────────────────────────────────────────────────────────
// Two passes on the character's own geometry (works on SkinnedMesh too):
//   halo  – back faces pushed out along normals: a soft glowing border around the
//           silhouette. Upper parts lean against the movement direction, so the
//           aura streams behind you like it's caught in the wind.
//   rim   – front faces, no push: a thin light line on the body's edge.

const RIM_VERT = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
uniform float uThick, uTime, uLean, uBaseY, uHeight;
uniform vec3 uVel;
varying vec3 vNw;
varying vec3 vWp;
varying float vH;
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 wp = modelMatrix * vec4(transformed, 1.0);
  vec3 wn = normalize((modelMatrix * vec4(objectNormal, 0.0)).xyz);
  float h = clamp((wp.y - uBaseY) / uHeight, 0.0, 1.0);
  float wob = sin(uTime * 5.0 + wp.y * 6.0 + wp.x * 3.0 + wp.z * 2.0) * 0.5 + 0.5;
#ifdef HALO
  // Outline: constant push along the normal, a slight lag while moving.
  wp.xyz += wn * uThick;
  wp.xyz -= uVel * uLean * h * h;
#endif
  vWp = wp.xyz;
  vNw = wn;
  vH = h;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const RIM_FRAG = /* glsl */ `
uniform float uTime, uI;
uniform vec3 uCore, uMain, uDeep, uVel;
varying vec3 vNw;
varying vec3 vWp;
varying float vH;
${NOISE_GLSL}
void main() {
  vec3 V = normalize(cameraPosition - vWp);
  float fres = 1.0 - abs(dot(normalize(vNw), V));
  vec2 flow = vec2(vWp.x * 2.2 + vWp.z * 1.6, vWp.y * 2.4) - vec2(0.0, uTime * 1.7) + uVel.xz * 0.15;
  float n = fbm(flow);
#ifdef HALO
  // The outline's color IS the shader: three hard bands that flow upward.
  float t = n + vH * 0.35 - 0.15 + sin(uTime * 2.0 + vWp.y * 3.0) * 0.06;
  float w = fwidth(t) * 0.75;
  vec3 col = uDeep;
  col = mix(col, uMain, smoothstep(0.42 - w, 0.42 + w, t));
  col = mix(col, uCore, smoothstep(0.66 - w, 0.66 + w, t));
  gl_FragColor = vec4(col, uI);
#else
  float e = pow(fres, 3.0) * (0.7 + 0.6 * n);
  float a = smoothstep(0.18, 0.7, e);
  vec3 col = mix(uMain, uCore, smoothstep(0.5, 0.9, e));
  gl_FragColor = vec4(col, a * uI);
#endif
  #include <colorspace_fragment>
}`;

export function rimAuraMaterials(pal) {
  const shared = {
    uTime: { value: 0 }, uI: { value: 1 }, uVel: { value: new THREE.Vector3() },
    uLean: { value: 0.02 }, uBaseY: { value: 0 }, uHeight: { value: 1.8 }, uThick: { value: 0.07 },
    ...bands(pal),
  };
  const common = { vertexShader: RIM_VERT, fragmentShader: RIM_FRAG, uniforms: shared, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const halo = new THREE.ShaderMaterial({ ...common, defines: { HALO: '' }, side: THREE.BackSide, blending: THREE.NormalBlending, transparent: false, depthWrite: true });
  const rim = new THREE.ShaderMaterial({ ...common, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  return { halo, rim, u: shared };
}

/** Adds halo + rim children to a mesh (or SkinnedMesh) that share its transform and bones. */
export function attachRim(mesh, mats) {
  const make = (m, order) => {
    const o = mesh.isSkinnedMesh ? new THREE.SkinnedMesh(mesh.geometry, m) : new THREE.Mesh(mesh.geometry, m);
    if (mesh.isSkinnedMesh) o.bind(mesh.skeleton, mesh.bindMatrix);
    o.renderOrder = order;
    o.frustumCulled = false;
    o.userData.vfx = true;
    mesh.add(o);
    return o;
  };
  return [make(mats.halo, 30), make(mats.rim, 31)];
}

// ─── Blade glow ──────────────────────────────────────────────────────────────
// Two crossed planes along the blade: readable from any angle, energy flows to the tip.

const GLOW_VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const GLOW_FRAG = /* glsl */ `
uniform float uTime, uI, uFlare;
uniform vec3 uCore, uMain, uDeep;
varying vec2 vUv;
${NOISE_GLSL}
void main() {
  float x = vUv.x;
  // the centre line ripples along the blade like water running toward the tip
  float wave = sin(x * 15.0 - uTime * 7.0) * 0.16 + sin(x * 27.0 - uTime * 11.0 + 1.3) * 0.07;
  wave *= smoothstep(0.05, 0.4, x);
  float y = abs(vUv.y * 2.0 - 1.0 - wave);
  float w = mix(0.62, 0.22, x) * (0.8 + 0.35 * uFlare);
  float n = fbm(vec2(x * 5.0 - uTime * 2.2, vUv.y * 2.0 + uTime * 0.6));
  float d = y / w + (n - 0.5) * 0.35;
  float a = 1.0 - smoothstep(0.35, 1.0, d);
  a *= smoothstep(0.0, 0.1, x) * (1.0 - smoothstep(0.88, 1.0, x));
  vec3 col = mix(uDeep, uMain, 1.0 - smoothstep(0.3, 0.95, d));
  col = mix(col, uCore, 1.0 - smoothstep(0.0, 0.45, d));
  gl_FragColor = vec4(col, a * uI * 0.9);
  #include <colorspace_fragment>
}`;

export function bladeGlow(pal, { from = 0.15, to = 1.33, width = 0.24 } = {}) {
  const u = { uTime: { value: 0 }, uI: { value: 1 }, uFlare: { value: 0 }, ...bands(pal) };
  const m = new THREE.ShaderMaterial({ vertexShader: GLOW_VERT, fragmentShader: GLOW_FRAG, uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  const len = to - from;
  const g = new THREE.Group();
  for (const rx of [0, Math.PI / 2]) {
    const geo = new THREE.PlaneGeometry(len, width).translate(from + len / 2, 0, 0).rotateX(rx);
    const p = new THREE.Mesh(geo, m);
    p.renderOrder = 32;
    p.frustumCulled = false;
    g.add(p);
  }
  return { group: g, u };
}

// ─── Weapon trail ────────────────────────────────────────────────────────────
// Records the blade segment (base→tip) over time and fills the swept surface.
// The band hugs the tip edge and erodes with age: it reads as the slash itself.

const TRAIL_FRAG = /* glsl */ `
uniform float uSeed;
uniform vec3 uCore, uMain, uDeep;
varying vec2 vUv;
${NOISE_GLSL}
${AA}
void main() {
  float age = vUv.x;
  float v = vUv.y;
  float thick = pow(1.0 - age, 0.6);
  float n = fbm(vec2(age * 7.0 + uSeed, v * 3.0));
  float rim = 1.0 - thick * 0.62 + (n - 0.5) * 0.18 * age;
  float a = aaStep(rim, v);
  a *= aaStep(age * 0.95, n * 0.9 + 0.12);
  float k = clamp((v - rim) / max(1.0 - rim, 1e-3), 0.0, 1.0);
  // colours blend into each other: deep at the inner edge, main through the body, core at the cutting edge
  float hot = 1.0 - smoothstep(0.0, 0.25, age);
  vec3 col = mix(uDeep, uMain, smoothstep(0.0, 0.55, k));
  col = mix(col, uCore, smoothstep(0.45 - hot * 0.25, 1.0, k));
  gl_FragColor = vec4(col, a * mix(0.6, 1.0, smoothstep(0.0, 0.5, k)));
  #include <colorspace_fragment>
}`;

export class WeaponTrail {
  constructor(pal, { life = 0.14, max = 96 } = {}) {
    this.life = life;
    this.max = max;
    this.samples = [];
    this.u = { uSeed: { value: Math.random() * 10 }, ...bands(pal) };
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(max * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.uv = new THREE.BufferAttribute(new Float32Array(max * 4), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('uv', this.uv);
    const idx = [];
    for (let i = 0; i < max - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    g.setIndex(idx);
    g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: GLOW_VERT, fragmentShader: TRAIL_FRAG, uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.renderOrder = 25;
    this.mesh.frustumCulled = false;
  }
  push(base, tip, time) {
    const last = this.samples[0];
    if (last && last.b.distanceToSquared(tip) < 0.0009) return;
    this.samples.unshift({ a: base.clone(), b: tip.clone(), t: time });
    if (this.samples.length > this.max) this.samples.length = this.max;
  }
  update(time) {
    while (this.samples.length && time - this.samples[this.samples.length - 1].t > this.life) this.samples.pop();
    const n = this.samples.length, P = this.pos.array, U = this.uv.array;
    for (let i = 0; i < n; i++) {
      const s = this.samples[i];
      const age = Math.min(1, (time - s.t) / this.life);
      P.set([s.a.x, s.a.y, s.a.z, s.b.x, s.b.y, s.b.z], i * 6);
      U.set([age, 0, age, 1], i * 4);
    }
    this.pos.needsUpdate = this.uv.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, n > 1 ? (n - 1) * 6 : 0);
  }
}

// ─── Soft ground pool ────────────────────────────────────────────────────────
const POOL_FRAG = /* glsl */ `
uniform float uTime, uI;
uniform vec3 uMain, uDeep;
uniform vec2 uStretch;
varying vec2 vUv;
${NOISE_GLSL}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  p -= uStretch * (1.0 - length(p)) * 0.5;
  float n = fbm(p * 2.5 + vec2(uTime * 0.4, -uTime * 0.6));
  float d = length(p) + (n - 0.5) * 0.35;
  float a = 1.0 - smoothstep(0.2, 0.95, d);
  vec3 col = mix(uDeep, uMain, 1.0 - smoothstep(0.1, 0.7, d));
  gl_FragColor = vec4(col, a * uI);
  #include <colorspace_fragment>
}`;

export function groundPool(pal, size = 2.6) {
  const u = { uTime: { value: 0 }, uI: { value: 1 }, uStretch: { value: new THREE.Vector2() }, ...bands(pal) };
  const geo = new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: GLOW_VERT, fragmentShader: POOL_FRAG, uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.renderOrder = 5;
  m.frustumCulled = false;
  return { mesh: m, u };
}
