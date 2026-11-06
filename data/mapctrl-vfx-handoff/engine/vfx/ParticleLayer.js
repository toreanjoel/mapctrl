import * as THREE from 'three';
import { NOISE_GLSL } from './shaders.js';
import { STYLE, STYLE_GLSL } from './style.js';
const LOOSE = STYLE.uLoose;

// Crisp, shape-driven particles. Every edge is an anti-aliased hard step
// (fwidth), never a soft gaussian, so effects read clearly without bloom.
//
//   puff  – cel-shaded dust/smoke: noisy silhouette, 3 lit bands, erodes into holes
//   shard – tapered lens with a white core; with STRETCH it becomes a velocity streak
//   star  – 4-point impact star with a white core
//
// All layers alpha-blend (NormalBlending): colors stay exactly what you authored.

const SHAPES = { puff: 0, shard: 1, star: 2, wisp: 3, streak: 4, ember: 5, flame: 6, drop: 7, zap: 8, bubble: 9, fire: 10, smoke: 11, chevron: 12 };
const _col = [0, 0, 0];

const VERT = /* glsl */ `
attribute vec3 iPos;
attribute vec3 iVel;
attribute vec4 iColor;
attribute vec4 iParams; // x size, y rotation, z life 0..1, w seed
attribute vec3 iTone0;   // fire: core tone · smoke: emissive tint (fire light on its underside)
attribute vec3 iTone1;   // fire: deep tone
uniform float uStretch;
uniform float uAspect, uAnchor, uSizeScale;
varying vec3 vTone0;
varying vec3 vTone1;
varying vec2 vUv;
varying vec4 vColor;
varying float vT;
varying float vSeed;
varying float vRot;
void main() {
  vUv = position.xy + 0.5;
  vColor = iColor;
  vT = iParams.z;
  vSeed = iParams.w;
  vRot = iParams.y;
  vTone0 = iTone0;
  vTone1 = iTone1;
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
  float s = iParams.x * uSizeScale;
#ifdef STRETCH
  vec3 vv = (modelViewMatrix * vec4(iVel, 0.0)).xyz;
  float sp = length(vv.xy);
  vec2 dir = sp > 1e-4 ? vv.xy / sp : vec2(0.0, 1.0);
  vec2 perp = vec2(dir.y, -dir.x); // keeps the winding so the quad is not back-face culled
  vec2 corner = dir * position.y * s * (1.0 + sp * uStretch) + perp * position.x * s;
  vRot = 0.0;
#else
  float c = cos(iParams.y), sn = sin(iParams.y);
  vec2 corner = mat2(c, sn, -sn, c) * (position.xy * s * vec2(uAspect, 1.0));
  corner.y += s * uAnchor; // pivot: fire stands on its base instead of its middle
#endif
  mv.xy += corner;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
${STYLE_GLSL}
uniform float uTime;
uniform vec3 uShadow;
uniform sampler2D uAtlas;
uniform vec4 uGrid;   // cols, rows, frames, loop (1) or one-shot (0)
uniform vec2 uFrame;  // frame size in texels (for clamping and normals)
uniform float uFps, uOpacity;
varying vec3 vTone0;
varying vec3 vTone1;
varying vec2 vUv;
varying vec4 vColor;
varying float vT;
varying float vSeed;
varying float vRot;
${NOISE_GLSL}
// soft step: a hard cel edge at uSoft 0, a painterly soft one at 1 (never fully blurred)
float sStep(float edge, float x, float w) { float aw = max(w, fwidth(x) * 0.75); return smoothstep(edge - aw, edge + aw, x); }
vec4 frameAt(float fi, vec2 uv) {
  uv = clamp(uv, 0.5 / uFrame, 1.0 - 0.5 / uFrame);
  vec2 cell = vec2(mod(fi, uGrid.x), floor(fi / uGrid.x));
  return texture2D(uAtlas, (cell + uv) / uGrid.xy);
}
vec4 flip(vec2 uv, float f) {
  float f0 = floor(f), k = f - f0;
  float f1 = uGrid.w > 0.5 ? mod(f0 + 1.0, uGrid.z) : min(f0 + 1.0, uGrid.z - 1.0);
  return mix(frameAt(f0, uv), frameAt(f1, uv), k);
}
float frameIndex() {
  return uGrid.w > 0.5 ? mod(uTime * uFps * uFlow + vSeed * uGrid.z, uGrid.z) : clamp(vT, 0.0, 1.0) * (uGrid.z - 1.0);
}
vec3 hueShift(vec3 c, float h) {
  const vec3 k = vec3(0.57735);
  float cs = cos(h), sn = sin(h);
  return c * cs + cross(k, c) * sn + k * dot(k, c) * (1.0 - cs);
}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  // a little hue and brightness variance per particle, scaled by looseness: no two alike
  vec3 col = hueShift(vColor.rgb, (vSeed - 0.5) * 0.35 * uLoose) * (0.88 + 0.24 * fract(vSeed * 7.31) * uLoose);
  float a = 1.0;
#if SHAPE == 0
  float r = length(p);
  float n = fbm(p * 1.7 + vSeed * 13.0);
  float edge = 0.9 - vT * vT * 0.45 + (n - 0.5) * 0.4;
  a = 1.0 - aaStep(edge, r);
  float holes = fbm(p * 2.6 + vSeed * 7.0 + 2.0);
  a *= aaStep(smoothstep(0.35, 1.0, vT) * 0.78, holes);
  float c = cos(vRot), s = sin(vRot);
  vec2 ps = mat2(c, s, -s, c) * p;
  vec3 nrm = normalize(vec3(ps, sqrt(max(0.0, 1.0 - min(1.0, r * r)))));
  float L = dot(nrm, normalize(vec3(-0.45, 0.65, 0.6))) + (n - 0.5) * 0.6;
  vec3 lightC = mix(col, vec3(1.0), 0.45);
  vec3 darkC = col * uShadow;
  col = mix(mix(col, darkC, uShade + 0.2), col, aaStep(0.12, L));
  col = mix(col, mix(col, lightC, uShade + 0.2), aaStep(0.62, L));
#elif SHAPE == 1
  float d = abs(p.x) / max(1e-3, 1.0 - abs(p.y));
  a = (1.0 - aaStep(1.0, d)) * (1.0 - aaStep(0.985, abs(p.y)));
  col = mix(col, vec3(1.0), 1.0 - aaStep(0.36, d));
#elif SHAPE == 3
  // soft wisp: rounded teardrop with noisy soft edge, for aura and energy residue
  vec2 q = vec2(p.x, p.y * 0.75 + 0.15);
  float n = fbm(p * 2.0 + vec2(vSeed * 11.0, -uTime * 1.5));
  float d = length(q) + (n - 0.5) * 0.45;
  a = 1.0 - smoothstep(0.25, 0.95, d);
  col = mix(col, vec3(1.0), (1.0 - smoothstep(0.0, 0.45, d)) * 0.5);
#elif SHAPE == 5
  // ember: a glowing coal. Bright round core, soft halo, a slow flicker per ember.
  float d = length(p);
  float flick = 0.82 + 0.18 * sin(uTime * (5.0 + vSeed * 4.0) + vSeed * 40.0);
  float core = 1.0 - smoothstep(0.32, 0.56, d);
  float halo = 1.0 - smoothstep(0.3, 1.0, d);
  a = max(core, halo * 0.6) * flick;
  col = mix(col, vec3(1.0), core * 0.75);
#elif SHAPE == 4
  // soft streak: thin lens with a soft edge, stretched along velocity. Smooth energy residue.
  float d = abs(p.x) / max(1e-3, 1.0 - abs(p.y));
  a = (1.0 - smoothstep(0.25, 1.0, d)) * (1.0 - smoothstep(0.55, 1.0, abs(p.y)));
  col = mix(col, vec3(1.0), (1.0 - smoothstep(0.0, 0.35, d)) * 0.45);
#elif SHAPE == 6
  // cel flame tongue: hard edge, three bands (deep rim, main body, hot core), the tip
  // wavers and the whole tongue erodes upward from the base as it dies
  float y = p.y * 0.5 + 0.5;
  float wv = 0.75 + 0.5 * hash11(vSeed * 53.0);
  // the tongue bends into an S and its tip whips around (curl), so no two are straight
  float bend = (hash11(vSeed * 17.0) - 0.5) * 0.7 * y * y + sin(y * 4.0 + uTime * 7.0 * uFlow + vSeed * 30.0) * 0.16 * y * uCurl;
  vec2 q = vec2((p.x - bend) / (wv * 0.55 * sqrt(max(1.12 - y, 0.0)) + 0.02), (p.y + 0.42) * 0.85);
  float n = vnoise(vec2(p.x * 2.6 * uNoiseScale + vSeed * 11.0, p.y * 2.2 * uNoiseScale - uTime * 3.5 * uFlow - vSeed * 7.0));
  float n2 = vnoise(vec2(p.x * 6.0 + vSeed * 5.0, p.y * 5.0 - uTime * 6.0 * uFlow));
  float v = (1.0 - length(q)) + ((n - 0.5) * 0.5 + (n2 - 0.5) * 0.25 * y) * uNoise;
  float thr = vT * 0.6;
  a = aaStep(thr, v);
  vec3 deepC = col * vec3(0.78, 0.42, 0.42);
  vec3 coreC = mix(col, vec3(1.0, 0.98, 0.85), 0.8);
  col = mix(deepC, col, aaStep(thr + 0.12, v));
  col = mix(col, coreC, aaStep(thr + 0.62, v));
#elif SHAPE == 7
  // cel droplet: round head (leading, +y along velocity), tapering tail, a dark rim and one highlight
  float head = length(p - vec2(0.0, 0.3)) / 0.62;
  float w = mix(0.0, 0.6, smoothstep(-1.0, 0.3, p.y));
  float tail = abs(p.x) / max(w, 1e-3) + step(0.3, p.y) * 9.0;
  float d = min(head, tail);
  a = 1.0 - aaStep(1.0, d);
  col = mix(col * 0.62, col, 1.0 - aaStep(0.72, d));
  col = mix(col, vec3(1.0), 1.0 - aaStep(0.17, length(p - vec2(-0.2, 0.48))));
#elif SHAPE == 8
  // electric zap: a jagged line down the quad that re-randomises a few times a second
  float k = floor(uTime * 20.0 + vSeed * 7.0);
  float zig = (vnoise(vec2(p.y * 3.2 + vSeed * 20.0, k)) - 0.5) * 1.1 + (vnoise(vec2(p.y * 9.0 + vSeed * 9.0, k + 3.0)) - 0.5) * 0.3;
  float d = abs(p.x - zig);
  float tp = 1.0 - pow(clamp(abs(p.y) / 0.94, 0.0, 1.0), 3.0); // the zigzag thins to points at both ends
  a = (1.0 - aaStep(0.16 * tp, d)) * step(abs(p.y), 0.94);
  col = mix(col, vec3(1.0), 1.0 - aaStep(0.06 * tp, d));
#elif SHAPE == 9
  // bubble: a thin rim, a faint fill and a hard highlight
  float r = length(p);
  float rim = 1.0 - aaStep(0.92, r);
  float fill = 1.0 - aaStep(0.74, r);
  a = rim * mix(1.0, 0.28, fill);
  col = mix(col * 0.7, col, fill);
  col = mix(col, vec3(1.0), 1.0 - aaStep(0.2, length(p - vec2(-0.32, 0.36))));
  a = max(a, 1.0 - aaStep(0.2, length(p - vec2(-0.32, 0.36))));
  a *= rim;
#elif SHAPE == 10
  // simulated fire flipbook. The sim gives the shape and motion (tongues that tear off and
  // curl); the heat channel is gradient-mapped to deep → main → core with soft cel steps.
  // The alpha curve erodes the flame (it burns away from its thin parts) instead of fading it.
  vec2 uv = vUv;
  if (vSeed > 0.5) uv.x = 1.0 - uv.x;
  uv.x += sin(uv.y * 5.0 + uTime * 4.0 * uFlow + vSeed * 20.0) * 0.025 * uCurl * uv.y;
  vec2 wn = vec2(vnoise(uv * 7.0 * uNoiseScale + vec2(vSeed * 9.0, -uTime * 2.5 * uFlow)), vnoise(uv * 7.0 * uNoiseScale + vec2(-uTime * 2.0 * uFlow, vSeed * 5.0))) - 0.5;
  uv += wn * 0.045 * uNoise;
  vec4 sm = flip(uv, frameIndex());
  float sw = mix(0.012, 0.12, uSoft);
  float d = sm.r * (0.85 + 0.3 * vnoise(uv * 11.0 * uNoiseScale + vSeed * 3.0 - vec2(0.0, uTime * 3.0 * uFlow)) * uNoise);
  float thr = (0.1 + (1.0 - vColor.a) * 0.75) / (0.55 + 0.45 * uTongue);
  a = sStep(thr, d, sw);
  float heat = sm.g * (0.9 + 0.2 * uTongue);
  vec3 smokeC = mix(vec3(0.05, 0.045, 0.045), vTone1 * 0.18, 0.5);
  // deep is only a thin rim between smoke and flame; most of the fire is main and core
  col = mix(smokeC, vTone1, sStep(0.07, heat, sw));
  col = mix(col, vColor.rgb, sStep(0.16, heat, sw));
  col = mix(col, vTone0, sStep(0.46, heat, sw));
  // the cooled smoke is thinner than the flame and erodes first
  a *= mix(0.55, 1.0, sStep(0.07, heat, sw));
  a *= sStep(thr + (1.0 - vColor.a) * 0.3, d + heat * 0.6, sw);
#elif SHAPE == 11
  // simulated smoke flipbook, lit: normals from the height channel, a 3-tone ramp
  // (shadow, body, lit) that steps softly, and erosion along height so the puff keeps its
  // volume while it dies. vTone0 adds fire light on the shadowed underside (smoke over fire).
  vec2 uv = vUv;
  if (vSeed > 0.5) uv.x = 1.0 - uv.x;
  vec2 wn = vec2(vnoise(uv * 6.0 * uNoiseScale + vSeed * 9.0 + uTime * 0.3 * uFlow), vnoise(uv * 6.0 * uNoiseScale - vSeed * 4.0 - uTime * 0.25 * uFlow)) - 0.5;
  uv += wn * 0.05 * uNoise;
  float f = min(1.0, vT * 1.5) * (uGrid.z - 1.0);
  vec4 sm = flip(uv, f);
  vec2 e = 1.5 / uFrame;
  float hx = flip(uv + vec2(e.x, 0.0), f).b - flip(uv - vec2(e.x, 0.0), f).b;
  float hy = flip(uv + vec2(0.0, e.y), f).b - flip(uv - vec2(0.0, e.y), f).b;
  vec3 nrm = normalize(vec3(-hx * 5.0, -hy * 5.0, 1.0));
  float c = cos(vRot), s = sin(vRot);
  nrm.xy = mat2(c, s, -s, c) * nrm.xy;
  float h = sm.b * (0.8 + 0.4 * vnoise(uv * 9.0 * uNoiseScale + vSeed * 7.0) * uNoise);
  float sw = mix(mix(0.02, 0.2, uSoft), 0.45, uSmoke);
  float thr = mix(0.16, 0.95, 1.0 - vColor.a);
  // uSmoke blends the cel-cut silhouette toward a smooth volume: thin at the edge, dense inside
  a = mix(sStep(thr, h, sw), smoothstep(thr - 0.12, thr + 0.5, h) * (1.0 - vT * 0.3), uSmoke);
  float L = dot(nrm, normalize(vec3(-0.5, 0.62, 0.6))) * 0.5 + 0.5;
  L += (sm.b - 0.5) * 0.25; // thick middle is a little brighter: light scatters through the puff
  vec3 shC = col * uShadow, liC = min(col * 1.6 + 0.025, mix(col, vec3(1.0), 0.32)); // dark smoke stays dark when lit
  vec3 c3 = mix(shC, col, sStep(0.42, L, sw));
  col = mix(c3, mix(c3, liC, uShade), sStep(0.7, L, sw));
  col += vTone0 * (1.0 - smoothstep(0.3, 0.75, L)) * (1.0 - vT) * (1.0 - vT) * 1.2;
#elif SHAPE == 12
  // chevron (^): buffs point up, debuffs are rotated to point down. Two tapered arms, a
  // pale core line, a darker outline so it reads on any floor.
  vec2 q = vec2(abs(p.x), p.y);
  vec2 A = vec2(0.0, 0.55), B = vec2(0.78, -0.25);
  vec2 ab = B - A;
  float h = clamp(dot(q - A, ab) / dot(ab, ab), 0.0, 1.0);
  float dd = length(q - A - ab * h);
  float w = mix(0.2, 0.1, h);
  a = 1.0 - aaStep(w, dd);
  col = mix(col * 0.5, col, 1.0 - aaStep(w * 0.7, dd));
  col = mix(col, vec3(1.0), (1.0 - aaStep(w * 0.25, dd)) * 0.7);
#else
  // 4-point star: thin curved arms (never fat wedges), a hot core, and a soft glow around it
  vec2 q = abs(p);
  float d = pow(q.x, 0.33) + pow(q.y, 0.33);
  float arms = 1.0 - aaStep(1.0, d);
  float glow = (1.0 - smoothstep(0.0, 0.9, length(p))) * 0.45;
  a = max(arms, glow * glow * 1.6);
  col = mix(col * mix(1.0, 0.85, 1.0 - arms), vec3(1.0), (1.0 - aaStep(0.62, d)) * arms);
#endif
  { float Lg = dot(col, vec3(0.299, 0.587, 0.114)); col *= 1.0 + (uGlow - 1.0) * smoothstep(0.62, 0.95, Lg); }
  #if SHAPE == 10 || SHAPE == 11
  gl_FragColor = vec4(col, a * uOpacity);
#else
  gl_FragColor = vec4(col, a * vColor.a);
#endif
  #include <colorspace_fragment>
}`;

export class ParticleLayer {
  /**
   * shape 'fire' | 'smoke' are flipbook layers: pass book (from flipbooks()), anchor (pivot
   * offset as a fraction of size, 0.5 = stands on its base), sizeScale and fps (loops only).
   */
  constructor({ shape = 'shard', max = 2000, stretch = 0, renderOrder = 10, shadow = [0.56, 0.57, 0.7], additive = false, book = null, anchor = 0, sizeScale = 1, fps = 24, opacity = 1, loop = false } = {}) {
    this.max = max;
    this.count = 0;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.age = new Float32Array(max);
    this.life = new Float32Array(max);
    this.size = new Float32Array(max);
    this.rot = new Float32Array(max);
    this.rotVel = new Float32Array(max);
    this.seed = new Float32Array(max);
    this.cfg = new Array(max);

    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const mk = (n) => new THREE.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage);
    this.aPos = mk(3);
    this.aVel = mk(3);
    this.aColor = mk(4);
    this.aParams = mk(4);
    this.aTone0 = mk(3);
    this.aTone1 = mk(3);
    geo.setAttribute('iTone0', this.aTone0);
    geo.setAttribute('iTone1', this.aTone1);
    geo.setAttribute('iPos', this.aPos);
    geo.setAttribute('iVel', this.aVel);
    geo.setAttribute('iColor', this.aColor);
    geo.setAttribute('iParams', this.aParams);
    geo.instanceCount = 0;

    const defines = { SHAPE: SHAPES[shape] ?? 1 };
    if (stretch > 0) defines.STRETCH = '';
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      defines,
      uniforms: {
        uTime: { value: 0 },
        uStretch: { value: stretch },
        uShadow: { value: new THREE.Vector3(...shadow) },
        uAtlas: { value: book?.tex ?? null },
        uGrid: { value: new THREE.Vector4(book?.cols ?? 1, book?.rows ?? 1, book?.frames ?? 1, loop ? 1 : 0) },
        uFrame: { value: new THREE.Vector2(book?.fw ?? 1, book?.fh ?? 1) },
        uFps: { value: fps },
        uOpacity: { value: opacity },
        uAspect: { value: book ? book.fw / book.fh : 1 },
        uAnchor: { value: anchor },
        uSizeScale: { value: sizeScale },
        ...STYLE,
      },
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.isFire = shape === 'fire';
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = renderOrder;
  }

  spawn(cfg, x, y, z, vx, vy, vz, preAge = 0) {
    if (this.count >= this.max) return;
    const i = this.count++;
    const i3 = i * 3;
    this.pos[i3] = x + vx * preAge;
    this.pos[i3 + 1] = y + vy * preAge;
    this.pos[i3 + 2] = z + vz * preAge;
    this.vel[i3] = vx;
    this.vel[i3 + 1] = vy;
    this.vel[i3 + 2] = vz;
    this.age[i] = preAge;
    this.life[i] = Math.max(0.01, cfg._life());
    this.size[i] = cfg._sizeBase();
    this.rot[i] = cfg.rotation ?? Math.random() * Math.PI * 2;
    this.rotVel[i] = cfg._rotVel();
    this.seed[i] = Math.random();
    this.cfg[i] = cfg;
  }

  /** Remove every particle spawned from this definition (orbiting motes when a status ends). */
  killCfg(cfg) {
    for (let i = this.count - 1; i >= 0; i--) if (this.cfg[i] === cfg) this._kill(i);
  }

  _kill(i) {
    const last = --this.count;
    if (i === last) return;
    const i3 = i * 3, l3 = last * 3;
    for (let k = 0; k < 3; k++) {
      this.pos[i3 + k] = this.pos[l3 + k];
      this.vel[i3 + k] = this.vel[l3 + k];
    }
    this.age[i] = this.age[last];
    this.life[i] = this.life[last];
    this.size[i] = this.size[last];
    this.rot[i] = this.rot[last];
    this.rotVel[i] = this.rotVel[last];
    this.seed[i] = this.seed[last];
    this.cfg[i] = this.cfg[last];
  }

  update(dt, time) {
    const { pos, vel } = this;
    for (let i = this.count - 1; i >= 0; i--) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) {
        this._kill(i);
        continue;
      }
      const c = this.cfg[i];
      const i3 = i * 3;
      if (c.drag) {
        const k = Math.exp(-c.drag * dt);
        vel[i3] *= k;
        vel[i3 + 1] *= k;
        vel[i3 + 2] *= k;
      }
      if (c.gravity) vel[i3 + 1] += c.gravity * dt;
      if (c.turbulence) {
        const s = this.seed[i] * 100;
        const px = pos[i3], py = pos[i3 + 1], pz = pos[i3 + 2];
        const k = c.turbulence * dt;
        vel[i3] += (Math.sin(py * 1.7 + time * 2.3 + s) + Math.sin(pz * 2.1 + time * 1.3 + s * 0.7)) * k;
        vel[i3 + 1] += Math.sin(px * 1.3 + pz * 1.1 + time * 1.9 + s * 0.5) * k * 0.5;
        vel[i3 + 2] += (Math.cos(px * 1.9 - time * 2.1 + s * 1.3) + Math.sin(py * 1.3 + time * 1.7 - s)) * k;
      }
      const fl = (c.flow ?? 0) + (c.orbit ? 0 : LOOSE.value * 0.12);
      if (fl > 0) {
        // Smooth drift: ease velocity toward a slow, wide flow field (no jitter). Looseness adds some to everything.
        const s = this.seed[i] * 100, px = pos[i3], py = pos[i3 + 1], pz = pos[i3 + 2];
        const fx = Math.sin(py * 0.9 + time * 0.55 + s) * fl + Math.sin(pz * 0.6 + time * 0.3 + s * 0.4) * fl * 0.5;
        const fz = Math.cos(px * 0.8 - time * 0.5 + s * 1.3) * fl + Math.sin(py * 0.7 + time * 0.35 - s) * fl * 0.5;
        const k = (1 - Math.exp(-(c.flowFollow ?? 1.6) * dt)) * (c.flow ? 1 : 0.5);
        vel[i3] += (fx - vel[i3]) * k;
        if (c.flow) vel[i3 + 1] += ((c.rise ?? 0) - vel[i3 + 1]) * k;
        vel[i3 + 2] += (fz - vel[i3 + 2]) * k;
      }
      if (c.orbit) {
        // orbit around the emitter's live centre: angle from the seed and age, radius with a
        // per-particle spread, a bob up and down, and the looseness wobbles the ring
        const o = c.orbit, s = this.seed[i], a = s * 6.2832 + this.age[i] * o.speed * 6.2832 * (o.dir ?? 1);
        const r = o.radius * (1 + (s - 0.5) * o.spread) * (1 + Math.sin(time * 2.1 + s * 9) * 0.08 * LOOSE.value);
        pos[i3] = c._oc.x + Math.cos(a) * r;
        pos[i3 + 1] = c._oc.y + Math.sin(a * 2 + s * 5) * o.bob + vel[i3 + 1] * this.age[i];
        pos[i3 + 2] = c._oc.z + Math.sin(a) * r;
      } else {
        pos[i3] += vel[i3] * dt;
        pos[i3 + 1] += vel[i3 + 1] * dt;
        pos[i3 + 2] += vel[i3 + 2] * dt;
      }
      if (c.collide && pos[i3 + 1] < 0.02) {
        pos[i3 + 1] = 0.02;
        if ((c.bounce ?? 0.35) <= 0) {
          // a drop that lands is gone in a blink: it never skids along the floor (that reads as
          // streaks of ice), it stops dead and fades where it hit
          vel[i3] = vel[i3 + 1] = vel[i3 + 2] = 0;
          this.age[i] = Math.max(this.age[i], this.life[i] * 0.9);
        } else {
          if (vel[i3 + 1] < 0) vel[i3 + 1] *= -(c.bounce ?? 0.35);
          vel[i3] *= 0.7;
          vel[i3 + 2] *= 0.7;
        }
      }
      this.rot[i] += this.rotVel[i] * dt;
    }

    const P = this.aPos.array, V = this.aVel.array, C = this.aColor.array, Q = this.aParams.array, T0 = this.aTone0.array, T1 = this.aTone1.array;
    for (let i = 0; i < this.count; i++) {
      const c = this.cfg[i];
      const t = this.age[i] / this.life[i];
      const i3 = i * 3, i4 = i * 4;
      P[i3] = pos[i3]; P[i3 + 1] = pos[i3 + 1]; P[i3 + 2] = pos[i3 + 2];
      V[i3] = vel[i3]; V[i3 + 1] = vel[i3 + 1]; V[i3 + 2] = vel[i3 + 2];
      c._color(t, _col);
      C[i4] = _col[0];
      C[i4 + 1] = _col[1];
      C[i4 + 2] = _col[2];
      C[i4 + 3] = c._alpha(t);
      Q[i4] = this.size[i] * c._size(t);
      Q[i4 + 1] = this.rot[i];
      Q[i4 + 2] = t;
      Q[i4 + 3] = this.seed[i];
      const tn = c.tones;
      if (tn) {
        // fire: [core, main, deep] · smoke: { emit } handled via tones[0]
        T0[i3] = tn[0][0]; T0[i3 + 1] = tn[0][1]; T0[i3 + 2] = tn[0][2];
        const d = tn[2] ?? tn[0];
        T1[i3] = d[0]; T1[i3 + 1] = d[1]; T1[i3 + 2] = d[2];
      } else {
        T0[i3] = T0[i3 + 1] = T0[i3 + 2] = 0;
        T1[i3] = _col[0] * 0.45; T1[i3 + 1] = _col[1] * 0.3; T1[i3 + 2] = _col[2] * 0.3;
        if (this.isFire) { T0[i3] = Math.min(1, _col[0] * 0.3 + 0.7); T0[i3 + 1] = Math.min(1, _col[1] * 0.3 + 0.68); T0[i3 + 2] = Math.min(1, _col[2] * 0.3 + 0.5); }
      }
    }
    this.mesh.geometry.instanceCount = this.count;
    if (this.count) this.aPos.needsUpdate = this.aVel.needsUpdate = this.aColor.needsUpdate = this.aParams.needsUpdate = this.aTone0.needsUpdate = this.aTone1.needsUpdate = true;
    this.material.uniforms.uTime.value = time;
  }
}
