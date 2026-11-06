import * as THREE from 'three';
import { NOISE_GLSL } from './shaders.js';
import { STYLE, STYLE_GLSL } from './style.js';
import { flipbooks } from './flipbooks.js';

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
// Records the blade segment (base→tip) over time and fills the swept surface with
// a smooth curve through the samples. The band hugs the tip edge and erodes with
// age: it reads as the slash itself. Each element carves its own crescent:
//   0 energy (default)  1 fire: flame tongues lick off the cutting edge
//   2 lightning: jagged bolts run along a thin white crescent
//   3 water: layered streaks with a foam edge   4 wind: a thin whirl line
//   5 ice: a faceted crescent with a sawtooth edge   6 poison: thick, drips off the inner edge
// The geometry reaches `over` past the tip (v runs 0 → 1 + over) so tongues and
// teeth can stand above the cutting edge.

const TRAIL_FRAG = /* glsl */ `
${STYLE_GLSL}
varying float vTail;
uniform float uSeed, uTime, uOver, uEdge, uEdgeW;
uniform vec3 uCore, uMain, uDeep;
uniform sampler2D uFire;
uniform vec4 uFGrid;   // cols, rows, frames
uniform vec2 uFFrame;  // frame size in texels
varying vec2 vUv;
${NOISE_GLSL}
float sStep(float e, float x, float w) { float aw = max(w, fwidth(x) * 0.75); return smoothstep(e - aw, e + aw, x); }
// one flame of the trail: cell coordinate along the swing, v across it → (density, heat)
vec2 trailFire(float cc, float v, float base, float span, float layer) {
  float id = floor(cc), f = fract(cc);
  float hT = 0.6 + 0.4 * hash11(id * 1.7 + layer * 13.0);
  float vy = (v - base) / max(span * hT, 1e-3);
  if (vy < 0.0 || vy > 1.0) return vec2(0.0);
  float fi = mod(floor(uTime * 26.0 * uFlow + hash11(id * 3.1 + layer * 7.0) * uFGrid.z), uFGrid.z);
  vec2 uv = vec2(0.5 + (f - 0.5) * 0.8, vy * 0.92 + 0.04);
  if (hash11(id * 9.7 + layer) > 0.5) uv.x = 1.0 - uv.x;
  uv = clamp(uv, 0.5 / uFFrame, 1.0 - 0.5 / uFFrame);
  vec2 cell = vec2(mod(fi, uFGrid.x), floor(fi / uFGrid.x));
  vec4 t = texture2D(uFire, (cell + uv) / uFGrid.xy);
  return vec2(t.r * 1.15, t.g);
}
void main() {
  float age = vUv.x;
  float v = vUv.y;
  float thick = pow(1.0 - age, 0.6);
  float rim = 1.0 - thick * 0.62;
  vec3 col; float a;
#if EL == 1
  // FIRE: the crescent is a row of simulated flames (the looping fire flipbook) rooted on
  // the inner rim. Their hot bases merge into the bright band; their tips tear off past the
  // cutting edge, lean back along the swing (curl) and burn away as the trail ages.
  // Two overlapping rows so the flames never leave gaps; each flame has its own height and phase.
  float T = uTime * uFlow, NS = uNoiseScale;
  float n = fbm(vec2(age * 5.0 * NS - T * 2.0 + uSeed, v * 2.0 * NS));
  float base = rim - 0.06 + (n - 0.5) * 0.12 * uNoise;
  float span = 1.0 + uOver * (0.35 + 0.65 * thick) * uTongue - base;
  float up = max(v - base, 0.0);
  float ageC = age + up * uCurl * 0.3 + sin(up * 8.0 - T * 5.0 + age * 18.0) * 0.012 * uCurl;
  vec2 fa = trailFire(ageC * 9.0 * NS + uSeed, v, base, span, 0.0);
  vec2 fb = trailFire(ageC * 9.0 * NS + uSeed + 0.5, v, base, span * 0.85, 1.0);
  float d = max(fa.x, fb.x), heat = max(fa.y, fb.y);
  float hot = 1.0 - smoothstep(0.0, 0.4, age);
  // a continuous hot edge right behind the blade, so the cut itself reads
  float edge = (1.0 - smoothstep(0.0, 0.12 + 0.1 * thick, abs(v - 0.94))) * hot;
  d = max(d, edge * 0.9);
  heat = max(heat + hot * 0.25, edge);
  float sw = mix(0.015, 0.12, uSoft);
  float er = fbm(vec2(age * 8.0 * NS + uSeed, v * 4.0 * NS - T * 1.5));
  float thr = 0.12 + age * 0.55 + (er - 0.5) * 0.2 * uNoise;
  a = sStep(thr, d, sw) * sStep(base - 0.05, v, 0.05);
  col = mix(uDeep, uMain, sStep(0.28, heat, sw));
  col = mix(col, uCore, sStep(0.6, heat, sw));
  col = mix(uDeep * 0.5, col, sStep(0.1, heat, sw));
#elif EL == 7
  // DARK: black flame. The same simulated flames as fire, with the map inverted: the thick
  // heart is near-black violet, the thin edges glow violet, and only the cutting edge right
  // behind the blade carries a pale lilac line. Wisps tear off past the edge and lean back.
  float T = uTime * uFlow, NS = uNoiseScale;
  float n = fbm(vec2(age * 5.0 * NS - T * 2.0 + uSeed, v * 2.0 * NS));
  float base = rim - 0.04 + (n - 0.5) * 0.12 * uNoise;
  float span = 1.0 + uOver * (0.35 + 0.65 * thick) * uTongue - base;
  float up = max(v - base, 0.0);
  float ageC = age + up * uCurl * 0.35 + sin(up * 7.0 - T * 4.0 + age * 16.0) * 0.015 * uCurl;
  vec2 fa = trailFire(ageC * 8.0 * NS + uSeed, v, base, span, 0.0);
  vec2 fb = trailFire(ageC * 8.0 * NS + uSeed + 0.5, v, base, span * 0.8, 1.0);
  float d = max(fa.x, fb.x);
  float hot = 1.0 - smoothstep(0.0, 0.35, age);
  float edge = (1.0 - smoothstep(0.0, 0.08 + 0.08 * thick, abs(v - 0.95))) * hot;
  d = max(d, edge * 0.9);
  float sw = mix(0.015, 0.12, uSoft);
  float er = fbm(vec2(age * 8.0 * NS + uSeed, v * 4.0 * NS - T * 1.5));
  float thr = 0.12 + age * 0.5 + (er - 0.5) * 0.2 * uNoise;
  a = sStep(thr, d, sw) * sStep(base - 0.05, v, 0.05);
  float rimGlow = 1.0 - sStep(thr + 0.16, d, sw * 2.0); // the thin parts, just inside the outline
  col = mix(uDeep * 0.2, uMain, rimGlow);
  col = mix(col, uCore, edge);
#elif EL == 2
  // LIGHTNING
  float rimL = 1.0 - thick * 0.5;
  float n = fbm(vec2(age * 8.0 + uSeed, v * 3.0));
  float body = aaStep(rimL + (n - 0.5) * 0.08, v) * (1.0 - aaStep(1.0, v));
  body *= aaStep(age * 0.95, n * 0.9 + 0.12);
  float k = clamp((v - rimL) / max(1.0 - rimL, 1e-3), 0.0, 1.0);
  col = mix(uDeep, uMain, aaStep(0.3, k));
  col = mix(col, uCore, aaStep(0.62, k));
  a = body * 0.92;
  float frame = floor(uTime * 18.0);
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float on = step(0.3, hash11(frame * 1.7 + fi * 11.0 + uSeed));
    float y = 1.0 - (0.12 + 0.55 * hash11(fi * 7.3 + uSeed)) * thick
      + (vnoise(vec2(age * 26.0 + fi * 13.0, frame + fi)) - 0.5) * 0.26 * thick
      + (vnoise(vec2(age * 70.0 + fi * 5.0, frame)) - 0.5) * 0.07;
    float d = abs(v - y) / max(thick, 0.15);
    float line = (1.0 - aaStep(0.035, d)) * on * (1.0 - aaStep(0.8, age));
    float halo = (1.0 - aaStep(0.09, d)) * on * (1.0 - aaStep(0.7, age));
    col = mix(col, uMain, halo * (1.0 - body));
    col = mix(col, uCore, line);
    a = max(a, max(line, halo * 0.85));
  }
#elif EL == 3
  // WATER: a few curving strands that swirl along the swing, each broken into
  // pieces, with a white highlight line; a broken foam line on the cutting edge
  float k = clamp((v - rim) / max(1.0 - rim, 1e-3), 0.0, 1.0);
  float inb = aaStep(rim, v) * (1.0 - aaStep(1.0, v));
  float w = fbm(vec2(age * 2.5 + uSeed, k * 1.5 - uTime * 0.6));
  float sc = k * 2.6 + (w - 0.5) * 1.8 + age * 1.1;
  float id = floor(sc), f = fract(sc);
  float d = abs(f - 0.5);
  float seg = vnoise(vec2(age * 5.0 - uTime * 1.5 + id * 7.3 + uSeed, id * 1.7));
  float wid = (0.24 + 0.12 * hash11(id + uSeed)) * (1.0 - age * 0.55);
  float strand = (1.0 - aaStep(wid, d)) * aaStep(0.32 + age * 0.45, seg);
  float hi = (1.0 - aaStep(wid * 0.1, abs(d - wid * 0.45))) * strand * step(0.4, hash11(id * 3.7 + uSeed));
  float foamN = vnoise(vec2(age * 14.0 + uSeed, uTime * 3.0));
  float foam = aaStep(0.9, k) * aaStep(0.3 + age * 0.5, foamN);
  col = mix(uDeep, uMain, 1.0 - aaStep(wid * 0.75, d));
  col = mix(col, uCore, max(hi, foam));
  a = inb * max(strand, foam) * aaStep(age * 0.98, fbm(vec2(age * 4.0 + uSeed, v * 6.0)) * 0.9 + 0.12);
#elif EL == 4
  // WIND
  float n = vnoise(vec2(age * 6.0 + uSeed, v * 4.0));
  float w1 = 0.05 + 0.06 * thick, w2 = 0.025 + 0.03 * thick;
  float l1 = 1.0 - aaStep(w1, abs(v - (1.0 - 0.06 * thick)));
  float l2 = 1.0 - aaStep(w2, abs(v - (1.0 - 0.38 * thick) - (n - 0.5) * 0.05));
  float keep = aaStep(age * 1.05, n * 0.9 + 0.12);
  col = mix(uMain, uCore, l1);
  a = max(l1, l2 * 0.85) * keep * (1.0 - aaStep(1.0, v + 0.0));
#elif EL == 5
  // ICE: a cold crescent with a sawtooth outer edge, a white cutting line, and long
  // crack-like facets that run along the swing
  float teeth = abs(fract(age * 11.0 * uNoiseScale + uSeed) - 0.5) * 2.0;
  float top = 1.0 + uOver * uTongue * pow(teeth, 1.5) * thick;
  float n = fbm(vec2(age * 7.0 + uSeed, v * 3.0));
  float rimI = rim + (n - 0.5) * 0.1;
  a = aaStep(rimI, v) * (1.0 - aaStep(top, v));
  a *= aaStep(age * 0.95, n * 0.9 + 0.12);
  float k = clamp((v - rimI) / max(1.0 - rimI, 1e-3), 0.0, 1.0);
  float crack = vnoise(vec2(age * 3.0 + uSeed, v * 16.0));
  col = mix(uDeep, uMain, aaStep(0.28, k));
  col = mix(col, uCore, aaStep(0.72, k));
  col = mix(col, uCore, aaStep(0.7, crack) * aaStep(0.3, k));
  col = mix(col, uCore, aaStep(1.0, v));
#elif EL == 6
  // POISON
  float drip = pow(vnoise(vec2(age * 16.0 + uSeed, 0.5)), 3.0) * 0.45 * smoothstep(0.05, 0.6, age);
  float inner = rim - drip;
  float s = (v - inner) / max(1.0 - inner, 1e-3);
  a = aaStep(0.0, s) * (1.0 - aaStep(1.0, v));
  float n = fbm(vec2(age * 7.0 + uSeed, v * 4.0));
  a *= aaStep(age * 0.9, n * 0.9 + 0.12);
  vec2 cell = vec2(age * 14.0, v * 6.0) + uSeed;
  vec2 f = fract(cell) - 0.5;
  float bub = step(0.7, hash11(dot(floor(cell), vec2(1.0, 57.0)))) * (1.0 - aaStep(0.26, length(f)));
  col = mix(uDeep, uMain, aaStep(0.35, s));
  col = mix(col, uCore, aaStep(0.82, s));
  col = mix(col, uCore, bub * 0.8);
#else
  float n = fbm(vec2(age * 7.0 + uSeed, v * 3.0));
  float rimE = 1.0 - thick * 0.3 + (n - 0.5) * 0.12 * age; // a thin solid band on the edge; the sweep fill does the rest
  a = aaStep(rimE, v) * (1.0 - aaStep(1.0, v));
  a *= aaStep(age * 0.95, n * 0.9 + 0.12);
  float k = clamp((v - rimE) / max(1.0 - rimE, 1e-3), 0.0, 1.0);
  // colours blend into each other: deep at the inner edge, main through the body, core at the cutting edge
  float hot = 1.0 - smoothstep(0.0, 0.25, age);
  col = mix(uDeep, uMain, smoothstep(0.0, 0.55, k));
  col = mix(col, uCore, smoothstep(0.45 - hot * 0.25, 1.0, k));
  a *= mix(0.6, 1.0, smoothstep(0.0, 0.5, k));
#endif
#if EL == 0 || EL == 1 || EL == 7
  // SMEAR (look setting): the 2D animation smear from the reference swing sheet. A solid flat
  // ribbon, thick at the blade and thinning toward the tail, with sawtooth teeth on its inner
  // edge that lean back along the swing; the tail tears apart into separate spikes; a darker band
  // along the teeth, a pale line on the cutting edge. Blends over the element's own trail.
  if (uSmear > 0.01) {
    float NS2 = uNoiseScale;
    float cell = age * 7.0 * NS2 + uSeed;
    float id = floor(cell), f = fract(cell);
    float tLen = 0.35 + 0.65 * hash11(id * 3.3 + uSeed);
    float tooth = pow(1.0 - f, 1.6) * tLen;              // sawtooth: sharp edge, leaning back
    float body = pow(max(1.0 - age, 0.0), 0.7);           // thick near the blade, thin at the tail
    float innerS = 1.0 - (0.18 + 0.55 * body) - tooth * (0.25 + 0.35 * body) * uTongue;
    float sA = aaStep(innerS, v) * (1.0 - aaStep(1.0, v));
    // the tail tears into spikes: each tooth survives a little longer at its tip
    sA *= aaStep(age, 0.62 + 0.38 * (1.0 - f) * tLen + (fbm(vec2(age * 6.0 + uSeed, v * 3.0)) - 0.5) * 0.15 * uNoise);
    float kS = clamp((v - innerS) / max(1.0 - innerS, 1e-3), 0.0, 1.0);
    vec3 sc = mix(uDeep, uMain, aaStep(0.22, kS));
    sc = mix(sc, mix(uMain, uCore, 0.7), aaStep(0.88, kS) * (1.0 - smoothstep(0.2, 0.6, age)));
    float m = uSmear * sA;
    col = mix(col, sc, m);
    a = max(a * (1.0 - uSmear * 0.6), m);
  }
#endif
  // the blade's edge: a thin light line in the blade's own colour along the tip, so the cut shows
  // its colour even where the body of the trail is dark or see-through; it thins out as the trail ages
  if (uEdge > 0.0) {
    float top = 1.0 + uOver;
    float w = uEdgeW * (1.0 - 0.6 * age);
    float e = (1.0 - sStep(w, top - v, w * 0.5)) * (1.0 - smoothstep(0.35, 0.95, age)) * uEdge;
    col = mix(col, mix(uMain, uCore, 0.55) * 1.35, e);
    a = max(a, e * 0.95);
  }
  // no block ends: the swing's first samples fade in, so a short swing never shows a straight cut edge
  a *= smoothstep(0.0, 1.0, vTail);
  { float Lg = dot(col, vec3(0.299, 0.587, 0.114)); col *= 1.0 + (uGlow - 1.0) * smoothstep(0.62, 0.95, Lg); }
  if (a < 0.004) discard;
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;

// THE SWEEP: a wide, mostly see-through fan that follows the blade but reaches past it
// (the attack's real area), brighter toward its edge, with one crisp rim and a thin white
// line where the blade is now. This is the reference games' slash (Chosen by Odin): light
// enough that a screen full of attacks stays readable, big enough to read from far away.
const SWEEP_VERT = /* glsl */ `
attribute float aTail;
varying vec2 vUv;
varying float vTail;
void main() { vUv = uv; vTail = aTail; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SWEEP_FRAG = /* glsl */ `
${STYLE_GLSL}
uniform float uSeed, uVFill, uVRim, uVTone, uVRim2, uMergeK;
uniform vec3 uSecMain, uSecCore;
uniform vec3 uCore, uMain, uDeep;
varying vec2 vUv;
varying float vTail;
${NOISE_GLSL}
void main() {
  float age = vUv.x, v = vUv.y;
  float fadeS = pow(max(1.0 - age, 0.0), 1.5);
  float fill = uFill * uVFill * (0.05 + 0.95 * v * v * v) * fadeS * smoothstep(0.0, 0.3, v);
  vec3 col = mix(uDeep, uMain, smoothstep(0.2, 0.95, v)); // saturated, never milky: core is only for the lines
  col = mix(col, uCore, uVTone * v * v * 0.45);           // later hits in a combo run hotter
  float a = fill;
  // crisp rim on the outer edge, eaten from the tail end by noise
  float rw = (0.018 + 0.03 * (1.0 - age)) * uVRim;
  float keep = 1.0 - aaStep(0.8, age + (fbm(vec2(age * 10.0 + uSeed, 0.5)) - 0.5) * 0.35);
  float rim = (1.0 - aaStep(rw, 1.0 - v)) * keep * min(1.0, uFill * 2.8);
  // merged element: the rim and the inner rim carry its colour, so both elements read in one slash
  vec3 rimC = mix(mix(uCore, uMain, smoothstep(0.0, 0.7, age)), mix(uSecCore, uSecMain, smoothstep(0.0, 0.5, age)), uMergeK);
  col = mix(col, rimC, rim);
  a = max(a, rim * 0.95);
  // some swings carry a second, thinner rim inside the first (variety between slices)
  float r2 = (1.0 - aaStep(rw * 0.5, abs(v - 0.8 + 0.04 * age))) * keep * uVRim2 * min(1.0, uFill * 2.8) * (1.0 - smoothstep(0.3, 0.8, age));
  col = mix(col, mix(uMain, uSecMain, uMergeK), r2);
  a = max(a, r2 * 0.8);
  // leading line: where the blade is right now
  float lead = (1.0 - aaStep(0.035, age)) * smoothstep(0.15, 0.6, v) * min(1.0, uFill * 2.8);
  col = mix(col, uCore, lead);
  a = max(a, lead * 0.9);
  { float Lg = dot(col, vec3(0.299, 0.587, 0.114)); col *= 1.0 + (uGlow - 1.0) * smoothstep(0.62, 0.95, Lg); }
  a *= smoothstep(0.0, 1.0, vTail);
  if (a < 0.004) discard;
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;

const ELEMENT_ID = { energy: 0, fire: 1, lightning: 2, water: 3, wind: 4, ice: 5, poison: 6, dark: 7, light: 0, sand: 4 };
const OVER = { fire: 0.9, dark: 0.7, lightning: 0.25, ice: 0.18 };
const SUB = 4; // curve points between two recorded samples

const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _n = new THREE.Vector3(), _w = new THREE.Vector3(), _bw = new THREE.Vector3(), _up = new THREE.Vector3(), _pt = new THREE.Vector3();
function catmull(out, p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return out.set(
    0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
    0.5 * (2 * p1.z + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3),
  );
}

export class WeaponTrail {
  constructor(pal, { life = 0.14, max = 96 } = {}) {
    this.life = life;
    this.max = max;
    this.samples = [];
    this.over = 0;
    const fb = flipbooks().fireLoop;
    this.u = {
      uSeed: { value: Math.random() * 10 }, uTime: { value: 0 }, uOver: { value: 0 }, ...bands(pal), ...STYLE,
      uEdge: { value: 0.8 }, uEdgeW: { value: 0.05 },
      uVFill: { value: 1 }, uVRim: { value: 1 }, uVTone: { value: 0 }, uVRim2: { value: 0 },
      uMergeK: { value: 0 }, uSecMain: { value: new THREE.Color() }, uSecCore: { value: new THREE.Color() },
      uFire: { value: fb.tex }, uFGrid: { value: new THREE.Vector4(fb.cols, fb.rows, fb.frames, 1) }, uFFrame: { value: new THREE.Vector2(fb.fw, fb.fh) },
    };
    const g = new THREE.BufferGeometry();
    const n = max * SUB;
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.uv = new THREE.BufferAttribute(new Float32Array(n * 4), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('uv', this.uv);
    this.tail = new THREE.BufferAttribute(new Float32Array(n * 2), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aTail', this.tail);
    const idx = [];
    for (let i = 0; i < n - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    g.setIndex(idx);
    g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: SWEEP_VERT, fragmentShader: TRAIL_FRAG, uniforms: this.u, defines: { EL: 0 }, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.renderOrder = 25;
    this.mesh.frustumCulled = false;
    // the sweep shares the index buffer and uvs; its positions reach `reach` blade lengths out
    this.reach = 1.8;
    const g2 = new THREE.BufferGeometry();
    this.pos2 = new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.uv2 = new THREE.BufferAttribute(new Float32Array(n * 4), 2).setUsage(THREE.DynamicDrawUsage);
    g2.setAttribute('position', this.pos2);
    g2.setAttribute('uv', this.uv2);
    this.tail2 = new THREE.BufferAttribute(new Float32Array(n * 2), 1).setUsage(THREE.DynamicDrawUsage);
    g2.setAttribute('aTail', this.tail2);
    g2.setIndex(g.getIndex());
    g2.setDrawRange(0, 0);
    this.sweep = new THREE.Mesh(g2, new THREE.ShaderMaterial({ vertexShader: SWEEP_VERT, fragmentShader: SWEEP_FRAG, uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.sweep.renderOrder = 24;
    this.sweep.frustumCulled = false;
    this.mesh.add(this.sweep); // added to the scene with the trail
    this.sweepLife = 1.5;
  }
  /**
   * A new slice: every swing looks a little different (seed, reach, fill, rim, a second rim on
   * some), and a combo escalates — `k` 0 → 1 from the first hit to the finisher.
   */
  vary(k = 0, { heavy = false, rnd = Math.random } = {}) {
    const u = this.u;
    u.uSeed.value = rnd() * 10;
    this.reachMul = (0.86 + 0.28 * rnd()) * (1 + 0.22 * k) * (heavy ? 1.2 : 1);
    // the fill stays see-through however big the hit (≤ ~0.45 at its edge): escalation comes from
    // reach, rim, tone and the hit itself, never from an opaque fan (a heavy spin would read as a disc)
    u.uVFill.value = Math.min(1.25, (0.8 + 0.4 * rnd()) * (1 + 0.3 * k) * (heavy ? 1.1 : 1));
    u.uVRim.value = (0.7 + 0.8 * rnd()) * (1 + 0.5 * k) * (heavy ? 1.4 : 1);
    u.uVTone.value = Math.min(1, k * 0.8 + (heavy ? 0.5 : 0));
    u.uVRim2.value = heavy || rnd() < 0.4 ? 1 : 0;
    this.sweepMul = (0.85 + 0.35 * rnd()) * (heavy ? 1.3 : 1);
  }

  /** 'energy' | 'fire' | 'lightning' | 'water' | 'wind' | 'ice' | 'poison' | 'dark' */
  setElement(el) {
    const id = ELEMENT_ID[el] ?? 0;
    this.over = OVER[el] ?? 0;
    this.u.uOver.value = this.exactReach ? 0 : this.over;
    if (this.mesh.material.defines.EL !== id) {
      this.mesh.material.defines.EL = id;
      this.mesh.material.needsUpdate = true;
    }
  }
  push(base, tip, time) {
    const last = this.samples[0];
    if (last && last.b.distanceToSquared(tip) < 0.0009) return;
    this.samples.unshift({ a: base.clone(), b: tip.clone(), t: time });
    if (this.samples.length > this.max) this.samples.length = this.max;
  }
  update(time) {
    this.u.uTime.value = time;
    const keepFor = this.life * Math.max(1, this.sweepLife * (this.sweepMul ?? 1));
    while (this.samples.length && time - this.samples[this.samples.length - 1].t > keepFor) this.samples.pop();
    const S = this.samples, n = S.length, P = this.pos.array, U = this.uv.array, o = this.exactReach ? 0 : this.over;
    const P2 = this.pos2.array, U2 = this.uv2.array, R = this.reach * (this.exactReach ? 1 : (this.reachMul ?? 1)), sl = this.life * this.sweepLife * (this.sweepMul ?? 1);
    let k = 0, k2 = 0;
    const K = n > 1 ? (n - 1) * SUB + 1 : n, T2 = this.tail2.array;
    const T = this.tail.array, loose = STYLE.uLoose.value, wav = this.wave ?? 1;
    // the sweep never closes into a disc: its fill also ages by the ANGLE swept since the newest
    // point, so a spin (or a slow-mo ult swing) reads as a crescent, never a flat filled circle
    let arc = 0, hasPrev = false;
    const put = (a, b, t) => {
      if (hasPrev) arc += _pt.distanceTo(b);
      _pt.copy(b); hasPrev = true;
      const angK = arc / Math.max(0.25, _n.subVectors(b, a).length()) / (Math.PI * (this.sweepAngle ?? 1.0));
      // the first few points of a swing fade in, so the sweep has no hard straight start edge
      T2[k2 * 2] = T2[k2 * 2 + 1] = Math.min(1, (K - 1 - k2) / (SUB * 4.0));
      // looseness: the tip wanders sideways and up/down along the swing, so no trail is a rigid fan
      if (loose > 0 && wav > 0) {
        _n.subVectors(b, a);
        _w.set(-_n.z, 0, _n.x).normalize();
        const ph = (time - t) * 28 + k2 * 0.35;
        const wob = (Math.sin(ph) * 0.6 + Math.sin(ph * 2.3 + 1.7) * 0.4) * loose * wav * 0.09;
        b = _bw.copy(b).addScaledVector(_w, wob).add(_up.set(0, Math.sin(ph * 1.7 + 0.5) * loose * wav * 0.035, 0));
      }
      // sweep: from the hand out to `reach` blade lengths, lives a little longer than the trail
      const age2 = Math.min(1, Math.max((time - t) / sl, angK));
      P2[k2 * 6] = a.x + (b.x - a.x) * 0.05; P2[k2 * 6 + 1] = a.y + (b.y - a.y) * 0.05; P2[k2 * 6 + 2] = a.z + (b.z - a.z) * 0.05;
      P2[k2 * 6 + 3] = a.x + (b.x - a.x) * R; P2[k2 * 6 + 4] = a.y + (b.y - a.y) * R; P2[k2 * 6 + 5] = a.z + (b.z - a.z) * R;
      U2[k2 * 4] = age2; U2[k2 * 4 + 1] = 0; U2[k2 * 4 + 2] = age2; U2[k2 * 4 + 3] = 1;
      k2++;
      if (time - t > this.life) return;
      T[k * 2] = T[k * 2 + 1] = Math.min(1, (K - 1 - k2 + 1) / (SUB * 3.0));
      const age = Math.min(1, Math.max((time - t) / this.life, angK * 0.6)); // a spin's trail never closes into a ring either
      // the outer edge reaches past the tip by `over` of the blade length
      P[k * 6] = a.x; P[k * 6 + 1] = a.y; P[k * 6 + 2] = a.z;
      P[k * 6 + 3] = b.x + (b.x - a.x) * o; P[k * 6 + 4] = b.y + (b.y - a.y) * o; P[k * 6 + 5] = b.z + (b.z - a.z) * o;
      U[k * 4] = age; U[k * 4 + 1] = 0; U[k * 4 + 2] = age; U[k * 4 + 3] = 1 + o;
      k++;
    };
    for (let i = 0; i < n - 1; i++) {
      const s0 = S[Math.max(0, i - 1)], s1 = S[i], s2 = S[i + 1], s3 = S[Math.min(n - 1, i + 2)];
      for (let j = 0; j < SUB; j++) {
        const t = j / SUB;
        catmull(_p, s0.a, s1.a, s2.a, s3.a, t);
        catmull(_q, s0.b, s1.b, s2.b, s3.b, t);
        put(_p, _q, s1.t + (s2.t - s1.t) * t);
      }
    }
    if (n) put(S[n - 1].a, S[n - 1].b, S[n - 1].t);
    this.pos.needsUpdate = this.uv.needsUpdate = this.tail.needsUpdate = this.pos2.needsUpdate = this.uv2.needsUpdate = this.tail2.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, k > 1 ? (k - 1) * 6 : 0);
    this.sweep.geometry.setDrawRange(0, k2 > 1 ? (k2 - 1) * 6 : 0);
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
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: GLOW_VERT, fragmentShader: POOL_FRAG, uniforms: u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, blending: THREE.AdditiveBlending }));
  m.renderOrder = 5;
  m.frustumCulled = false;
  return { mesh: m, u };
}
