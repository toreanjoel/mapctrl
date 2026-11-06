import * as THREE from 'three';
import { NOISE_GLSL } from './shaders.js';
import { STYLE, STYLE_GLSL } from './style.js';

// Shaped meshes do the heavy lifting in stylized VFX: the silhouette comes from
// geometry + a hard erosion threshold, color from three flat bands.

const AA = /* glsl */ `float aaStep(float edge, float x) { float w = fwidth(x) * 0.75; return smoothstep(edge - w, edge + w, x); }`;
const UV_VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

function mat(fragmentShader, uniforms, vertexShader = UV_VERT, extra = {}) {
  return new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...extra });
}
function bandUniforms(pal) {
  return { ...STYLE, uCore: { value: new THREE.Color(pal.hex.core) }, uMain: { value: new THREE.Color(pal.hex.main) }, uDeep: { value: new THREE.Color(pal.hex.deep) } };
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
${STYLE_GLSL}
uniform float uT, uDir, uSeed, uWidth, uSweep;
uniform vec3 uCore, uMain, uDeep;
varying vec2 vUv;
${NOISE_GLSL}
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
  { float Lg = dot(col, vec3(0.299, 0.587, 0.114)); col *= 1.0 + (uGlow - 1.0) * smoothstep(0.62, 0.95, Lg); }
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
varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vWP;
void main() {
  vUv = uv;
  vWP = (modelMatrix * vec4(position, 1.0)).xyz;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const SHELL_FRAG = /* glsl */ `
${STYLE_GLSL}
uniform float uTime, uI, uSpeed, uErode, uTongues, uSeed, uFres, uTall;
uniform vec3 uCore, uMain, uDeep;
varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vWP;
${NOISE_GLSL}
void main() {
  float u = vUv.x, v = vUv.y;
  // tongues lean round the shell as they rise (curl) and scroll upward (flow)
  float uc = u + v * uCurl * 0.35 + sin(v * 6.0 - uTime * 3.0 * uFlow + u * 12.0) * 0.015 * uCurl;
  float T = uTime * uSpeed * uFlow;
  float n1 = fbm(vec2(uc * uTongues * uNoiseScale + uSeed, v * 1.6 * uNoiseScale - T));
  float n2 = fbm(vec2(uc * uTongues * 2.1 * uNoiseScale + 3.0 + uSeed, v * 2.6 * uNoiseScale - T * 1.5));
  float f = n1 * 0.65 + n2 * 0.35;
  float h = (f - 0.5) * 2.6 * uNoise;
  // explicit tongues round the shell: pointed peaks of random height that sway and lean
  float cellT = uc * uTongues * uNoiseScale + uSeed;
  float idT = floor(cellT), fT = fract(cellT) + sin(uTime * 4.0 * uFlow + idT * 2.3) * 0.07;
  float peak = pow(max(0.0, 1.0 - abs(fT - 0.5) * 2.0), 1.3 + hash11(idT * 5.1));
  float lift = peak * (0.45 + 0.55 * hash11(idT * 1.7 + 3.0)) * 1.1 * uTongue;
  float s = h * 0.6 + lift + 0.35 - v * 1.3 / max(uTall, 0.05) - uErode - (1.0 - smoothstep(0.0, 0.08, v)) * 0.3;
  float a = aaStep(0.0, s);
  vec3 col = uDeep;
  col = mix(col, uMain, aaStep(0.1, s));
  col = mix(col, uCore, aaStep(0.45, s));
  // See-through center (aura): energy reads at the silhouette. uFres = 0 makes it solid (fire columns, crowns).
  float fres = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  a *= mix(1.0, smoothstep(0.08, 0.45, fres), uFres) * uI;
  a *= smoothstep(3.5, 7.5, length(cameraPosition - vWP)); // nothing tall fills a top-down camera
  { float Lg = dot(col, vec3(0.299, 0.587, 0.114)); col *= 1.0 + (uGlow - 1.0) * smoothstep(0.62, 0.95, Lg); }
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;

export function auraGeometry() {
  const pts = [[0.4, 0], [0.6, 0.3], [0.68, 0.85], [0.6, 1.45], [0.38, 2.05], [0.08, 2.55]].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(24), 48);
}

export function energyShell(pal, geometry, { speed = 1.6, tongues = 7, erode = 0, fresnel = 1 } = {}) {
  const u = {
    uTime: { value: 0 }, uI: { value: 1 }, uSpeed: { value: speed }, uErode: { value: erode }, uTongues: { value: tongues }, uSeed: { value: Math.random() * 30 }, uFres: { value: fresnel }, uTall: { value: 1 },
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
${STYLE_GLSL}
#define PI 3.14159265
uniform float uR, uW, uDash, uRot, uErode, uI, uSeed;
uniform vec3 uCore, uMain, uDeep;
varying vec2 vUv;
${NOISE_GLSL}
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
${STYLE_GLSL}
uniform float uSeed;
uniform vec3 uCore, uMain, uDeep;
varying vec2 vUv;
${NOISE_GLSL}
void main() {
  float age = vUv.x;
  float v = vUv.y * 2.0 - 1.0;
  float half_ = pow(1.0 - age, 0.8) * smoothstep(0.0, 0.07, age); // pointed head and tail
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

// ─── Cel bolt ────────────────────────────────────────────────────────────────
// Camera-facing jagged ribbons with a hard white core and a hard coloured edge.
// set(lines) takes [{ pts: [Vector3...], width }]; call it again to re-randomise.

const BOLT_VERT = /* glsl */ `
attribute vec3 aDir; attribute float aSide; attribute float aW;
varying float vS;
void main() {
  vS = aSide;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec2 d = (modelViewMatrix * vec4(aDir, 0.0)).xy;
  d = length(d) > 1e-5 ? normalize(d) : vec2(1.0, 0.0);
  mv.xy += vec2(-d.y, d.x) * aSide * aW;
  gl_Position = projectionMatrix * mv;
}`;
const BOLT_FRAG = /* glsl */ `
${STYLE_GLSL}
uniform vec3 uCore, uMain, uDeep; uniform float uI;
varying float vS;
void main() {
  float d = abs(vS);
  float a = 1.0 - smoothstep(0.55, 1.0, d);
  vec3 col = mix(uDeep, uMain, 1.0 - aaStep(0.72, d));
  col = mix(col, uCore, 1.0 - aaStep(0.4, d));
  { float Lg = dot(col, vec3(0.299, 0.587, 0.114)); col *= 1.0 + (uGlow - 1.0) * smoothstep(0.62, 0.95, Lg); }
  if (a * uI < 0.01) discard;
  gl_FragColor = vec4(col, a * uI);
  #include <colorspace_fragment>
}`;

export function jaggedPath(a, b, { depth = 4, rough = 0.35 } = {}) {
  let pts = [a.clone(), b.clone()];
  let amp = a.distanceTo(b) * rough;
  for (let d = 0; d < depth; d++) {
    const next = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const m = pts[i].clone().lerp(pts[i + 1], 0.5);
      m.x += (Math.random() - 0.5) * amp;
      m.y += (Math.random() - 0.5) * amp * 0.6;
      m.z += (Math.random() - 0.5) * amp;
      next.push(m, pts[i + 1]);
    }
    pts = next;
    amp *= 0.5;
  }
  return pts;
}

export class CelBolt {
  constructor(pal, scene) {
    this.u = { uI: { value: 1 }, ...bandUniforms(pal) };
    this.geo = new THREE.BufferGeometry();
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ vertexShader: BOLT_VERT, fragmentShader: BOLT_FRAG, uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.renderOrder = 34;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }
  set(lines) {
    const pos = [], dir = [], side = [], w = [], idx = [];
    let base = 0;
    for (const L of lines) {
      const P = L.pts, n = P.length;
      for (let i = 0; i < n; i++) {
        const d = P[Math.min(n - 1, i + 1)].clone().sub(P[Math.max(0, i - 1)]);
        const t = i / (n - 1);
        const taper = L.taper === false ? 1 : Math.sin(Math.PI * Math.min(1, 0.15 + 0.85 * t));
        // every bolt ends in points: the width runs to zero over the last few percent at both ends
        const cap = Math.sqrt(Math.min(1, Math.min(t, 1 - t) / 0.07));
        for (const sd of [-1, 1]) {
          pos.push(P[i].x, P[i].y, P[i].z);
          dir.push(d.x, d.y, d.z);
          side.push(sd);
          w.push(L.width * (0.35 + 0.65 * taper) * cap);
        }
        if (i < n - 1) {
          const a = base + i * 2;
          idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
      base += n * 2;
    }
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.geo.setAttribute('aDir', new THREE.Float32BufferAttribute(dir, 3));
    this.geo.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
    this.geo.setAttribute('aW', new THREE.Float32BufferAttribute(w, 1));
    this.geo.setIndex(idx);
  }
  dispose() {
    dispose(this.mesh);
  }
}

// ─── Cel crystals ────────────────────────────────────────────────────────────
// Faceted ice: flat-shaded facets in three hard bands, a white edge where facets
// turn away from the camera. Grow fast, hold, then the caller shatters them.

const CRY_VERT = /* glsl */ `varying vec3 vW; void main() { vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const CRY_FRAG = /* glsl */ `
${STYLE_GLSL}
uniform vec3 uCore, uMain, uDeep; uniform float uI;
varying vec3 vW;
void main() {
  vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
  vec3 V = normalize(cameraPosition - vW);
  float L = dot(N, normalize(vec3(-0.4, 0.8, 0.45)));
  float fres = 1.0 - abs(dot(N, V));
  vec3 col = mix(uDeep, uMain, step(0.05, L));
  col = mix(col, uCore, step(0.55, L));
  col = mix(col, uCore, step(0.72, fres));
  { float Lg = dot(col, vec3(0.299, 0.587, 0.114)); col *= 1.0 + (uGlow - 1.0) * smoothstep(0.62, 0.95, Lg); }
  gl_FragColor = vec4(col, 0.95 * uI);
  #include <colorspace_fragment>
}`;

export class CelCrystals {
  constructor(pal, scene, max = 24, { box = false } = {}) {
    this.u = { uI: { value: 1 }, ...bandUniforms(pal) };
    // a spike (a 5-sided taper) or, with `box`, a cut block: ice that reads as carved stone instead of thorns.
    // Same shader either way — the flat faces are what the step() shading in CRY_FRAG wants.
    const g = (box ? new THREE.BoxGeometry(2, 1, 1) : new THREE.CylinderGeometry(0, 1, 1, 5, 1, false)).translate(0, 0.5, 0).toNonIndexed();
    this.box = box;
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ vertexShader: CRY_VERT, fragmentShader: CRY_FRAG, uniforms: this.u, transparent: true }), max);
    this.mesh.count = 0;
    this.mesh.renderOrder = 16;
    this.mesh.frustumCulled = false;
    this.items = [];
    this.o = new THREE.Object3D();
    this.o.rotation.order = 'ZXY';
    scene.add(this.mesh);
  }
  add(p, { h = 1, r = 0.15, w = null, d = null, tilt = [0, 0], lean = 0.3, delay = 0 } = {}) {
    // `w`/`d` are the half width and depth of a block (a box is not square from every side); a spike ignores them
    this.items.push({ p: p.clone(), h, r, w: w ?? r, d: d ?? r, lx: tilt[1] * lean, lz: -tilt[0] * lean, yaw: Math.random() * 6.28, age: -delay });
  }
  /** grow k from 0 to 1 */
  update(dt) {
    let n = 0;
    for (const c of this.items) {
      c.age += dt;
      if (c.age < 0) continue;
      const k = Math.min(1, c.age / 0.09);
      const e = 1 - Math.pow(1 - k, 3);
      this.o.position.copy(c.p);
      this.o.rotation.set(c.lx, c.yaw, c.lz);
      const wide = 0.7 + 0.3 * e, tall = c.h * e * (1 + 0.08 * Math.sin(Math.min(1, c.age / 0.2) * Math.PI));
      this.o.scale.set((this.box ? c.w : c.r) * wide, tall, (this.box ? c.d : c.r) * wide);
      this.o.updateMatrix();
      this.mesh.setMatrixAt(n++, this.o.matrix);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

// ─── Tongue shapes ───────────────────────────────────────────────────────────
// The aura's tongue shader as standalone effects: a shell column/crown (fire pillar,
// water crown, slime boil, whirl) and a camera-facing flame card (walls, hit flares).

export function columnGeometry(r0 = 1, r1 = 0.55, h = 1, seg = 40) {
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    pts.push(new THREE.Vector2(r0 + (r1 - r0) * Math.pow(t, 0.8), t * h));
  }
  return new THREE.LatheGeometry(pts, seg);
}

const CARD_VERT = /* glsl */ `
uniform float uW, uH, uU0, uUw;
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
// the shell fragment shader this vertex is paired with reads the world position to fade a sheet that rises into
// a top-down camera; without it the program fails to link and the flame draws nothing at all
varying vec3 vWP;
void main() {
  vec3 c = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec3 toC = cameraPosition - c; toC.y = 0.0;
  toC = length(toC) > 1e-4 ? normalize(toC) : vec3(0.0, 0.0, 1.0);
  vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), toC));
  vec3 wp = c + r * position.x * uW + vec3(0.0, 1.0, 0.0) * position.y * uH;
  vUv = vec2(uU0 + uv.x * uUw, uv.y);
  vN = toC; vV = normalize(cameraPosition - wp);
  vWP = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

/** A camera-facing sheet of tongues, bottom at its position. */
export function flameCard(pal, { width = 1, height = 1, u0 = 0, tongues = 3, speed = 2.2 } = {}) {
  const shell = energyShell(pal, new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), { speed, tongues, fresnel: 0 });
  const u = shell.u;
  Object.assign(u, { uW: { value: width }, uH: { value: height }, uU0: { value: u0 }, uUw: { value: width } });
  shell.mesh.material.vertexShader = CARD_VERT;
  shell.mesh.material.side = THREE.DoubleSide;
  shell.mesh.material.needsUpdate = true;
  return shell;
}
