import * as THREE from 'three';
import { NOISE_GLSL } from './shaders.js';

// Crisp, shape-driven particles. Every edge is an anti-aliased hard step
// (fwidth), never a soft gaussian, so effects read clearly without bloom.
//
//   puff  – cel-shaded dust/smoke: noisy silhouette, 3 lit bands, erodes into holes
//   shard – tapered lens with a white core; with STRETCH it becomes a velocity streak
//   star  – 4-point impact star with a white core
//
// All layers alpha-blend (NormalBlending): colors stay exactly what you authored.

const SHAPES = { puff: 0, shard: 1, star: 2, wisp: 3, streak: 4, ember: 5 };
const _col = [0, 0, 0];

const VERT = /* glsl */ `
attribute vec3 iPos;
attribute vec3 iVel;
attribute vec4 iColor;
attribute vec4 iParams; // x size, y rotation, z life 0..1, w seed
uniform float uStretch;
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
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
  float s = iParams.x;
#ifdef STRETCH
  vec3 vv = (modelViewMatrix * vec4(iVel, 0.0)).xyz;
  float sp = length(vv.xy);
  vec2 dir = sp > 1e-4 ? vv.xy / sp : vec2(0.0, 1.0);
  vec2 perp = vec2(dir.y, -dir.x); // keeps the winding so the quad is not back-face culled
  vec2 corner = dir * position.y * s * (1.0 + sp * uStretch) + perp * position.x * s;
  vRot = 0.0;
#else
  float c = cos(iParams.y), sn = sin(iParams.y);
  vec2 corner = mat2(c, sn, -sn, c) * (position.xy * s);
#endif
  mv.xy += corner;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uShadow;
varying vec2 vUv;
varying vec4 vColor;
varying float vT;
varying float vSeed;
varying float vRot;
${NOISE_GLSL}
float aaStep(float edge, float x) { float w = fwidth(x) * 0.75; return smoothstep(edge - w, edge + w, x); }
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  vec3 col = vColor.rgb;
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
  col = mix(darkC, col, aaStep(0.12, L));
  col = mix(col, lightC, aaStep(0.62, L));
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
#else
  vec2 q = abs(p);
  float d = pow(q.x, 0.45) + pow(q.y, 0.45);
  a = 1.0 - aaStep(1.0, d);
  col = mix(col, vec3(1.0), 1.0 - aaStep(0.72, d));
#endif
  gl_FragColor = vec4(col, a * vColor.a);
  #include <colorspace_fragment>
}`;

export class ParticleLayer {
  constructor({ shape = 'shard', max = 2000, stretch = 0, renderOrder = 10, shadow = [0.56, 0.57, 0.7], additive = false } = {}) {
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
      },
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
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
      if (c.flow) {
        // Smooth drift: ease velocity toward a slow, wide flow field (no jitter).
        const s = this.seed[i] * 100, px = pos[i3], py = pos[i3 + 1], pz = pos[i3 + 2];
        const fx = Math.sin(py * 0.9 + time * 0.55 + s) * c.flow + Math.sin(pz * 0.6 + time * 0.3 + s * 0.4) * c.flow * 0.5;
        const fz = Math.cos(px * 0.8 - time * 0.5 + s * 1.3) * c.flow + Math.sin(py * 0.7 + time * 0.35 - s) * c.flow * 0.5;
        const fy = c.rise ?? 0;
        const k = 1 - Math.exp(-(c.flowFollow ?? 1.6) * dt);
        vel[i3] += (fx - vel[i3]) * k;
        vel[i3 + 1] += (fy - vel[i3 + 1]) * k;
        vel[i3 + 2] += (fz - vel[i3 + 2]) * k;
      }
      pos[i3] += vel[i3] * dt;
      pos[i3 + 1] += vel[i3 + 1] * dt;
      pos[i3 + 2] += vel[i3 + 2] * dt;
      if (c.collide && pos[i3 + 1] < 0.02) {
        pos[i3 + 1] = 0.02;
        if (vel[i3 + 1] < 0) vel[i3 + 1] *= -(c.bounce ?? 0.35);
        vel[i3] *= 0.7;
        vel[i3 + 2] *= 0.7;
      }
      this.rot[i] += this.rotVel[i] * dt;
    }

    const P = this.aPos.array, V = this.aVel.array, C = this.aColor.array, Q = this.aParams.array;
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
    }
    this.mesh.geometry.instanceCount = this.count;
    if (this.count) this.aPos.needsUpdate = this.aVel.needsUpdate = this.aColor.needsUpdate = this.aParams.needsUpdate = true;
    this.material.uniforms.uTime.value = time;
  }
}
