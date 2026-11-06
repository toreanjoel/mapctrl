import * as THREE from 'three';
import { NOISE_GLSL } from '../vfx/shaders.js';

// Instanced particles for the realistic kit. Every particle gets a seed, so no two
// look the same: flecks and debris have their own irregular outline, shards their
// own proportions, flames their own tongue. Colours are linear HDR: only values
// above ~1 reach the bloom pass, so glow stays small and local.

const SHAPES = { glow: 0, spark: 1, fleck: 2, flame: 3, smoke: 4, drop: 5, shard: 6, ring: 7, debris: 8, twinkle: 9, cloud: 10 };
const _col = [0, 0, 0];

const VERT = /* glsl */ `
attribute vec3 iPos;
attribute vec3 iVel;
attribute vec4 iColor;
attribute vec4 iParams; // size, rotation, life 0..1, seed
uniform float uStretch, uMinLen;
varying vec2 vUv; varying vec4 vColor; varying float vT; varying float vSeed; varying float vWy;
void main() {
  vUv = position.xy + 0.5;
  vColor = iColor; vT = iParams.z; vSeed = iParams.w;
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
  float s = iParams.x;
#ifdef STRETCH
  vec3 vv = (modelViewMatrix * vec4(iVel, 0.0)).xyz;
  float sp = length(vv.xy);
  vec2 dir = sp > 1e-4 ? vv.xy / sp : vec2(0.0, 1.0);
  vec2 perp = vec2(dir.y, -dir.x); // keeps the quad's winding, so it isn't back-face culled
  vec2 corner = dir * position.y * s * max(uMinLen, 1.0 + sp * uStretch) + perp * position.x * s * 0.35;
#else
  float c = cos(iParams.y), sn = sin(iParams.y);
  vec2 corner = mat2(c, sn, -sn, c) * (position.xy * s);
#endif
  mv.xy += corner;
  // height of this corner above the floor, so sprites fade out instead of being cut by it
  vWy = (inverse(viewMatrix) * mv).y;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
uniform float uTime, uSoft;
varying vec2 vUv; varying vec4 vColor; varying float vT; varying float vSeed; varying float vWy;
${NOISE_GLSL}
#ifdef LOWQ
#define FBM vnoise
#else
#define FBM fbm
#endif
// irregular outline: radius around the centre varies with angle, unique per seed
float blobEdge(vec2 p, float seed, float rough) {
  float a = atan(p.y, p.x);
  vec2 q = vec2(cos(a), sin(a)) * 1.7 + seed * 23.0;
  return 0.55 + (vnoise(q) - 0.5) * rough + (vnoise(q * 2.3 + 5.0) - 0.5) * rough * 0.5;
}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float d = length(p);
  vec3 col = vColor.rgb;
  float a = 0.0;
#if SHAPE == 0
  a = exp(-d * d * 7.0) * (1.0 - smoothstep(0.7, 1.0, d));
#elif SHAPE == 1
  float l = abs(p.x) / max(1e-3, 1.0 - abs(p.y));
  a = (1.0 - smoothstep(0.3, 1.0, l)) * (1.0 - smoothstep(0.6, 1.0, abs(p.y)));
  col *= 1.0 + (1.0 - smoothstep(0.0, 0.45, l)) * 1.6;
#elif SHAPE == 2
  float e = blobEdge(p, vSeed, 0.75);
  a = 1.0 - smoothstep(e - 0.12, e, d);
  col *= 0.55 + 1.1 * (1.0 - smoothstep(0.0, e * 0.8, d));
#elif SHAPE == 3
  // FLAME: a tongue whose width, lean and flicker speed differ per seed; the colour
  // is a temperature ramp (edges dim and red, the dense middle runs toward white)
  float h1 = hash11(vSeed * 53.0), h2 = hash11(vSeed * 17.0);
  float y = p.y * 0.5 + 0.5;
  float wv = 0.7 + 0.6 * h1;
  vec2 q = vec2((p.x - (h2 - 0.5) * 0.6 * y * y) / (wv * 0.5 * sqrt(max(1.15 - y, 0.0)) + 0.03), (p.y + 0.4) * 0.8);
  float n = FBM(vec2(p.x * 2.6 + vSeed * 11.0, p.y * 1.9 - uTime * (2.4 + h1 * 1.6) - vSeed * 7.0));
  float n2 = vnoise(vec2(p.x * 5.0 + vSeed * 3.0, p.y * 4.0 - uTime * 6.0));
  float v = (1.0 - length(q)) + (n - 0.5) * 1.3 + (n2 - 0.5) * 0.3;
  float thr = 0.06 + vT * 0.6;
  a = smoothstep(thr, thr + 0.32, v) * 0.85;
  float heat = smoothstep(thr + 0.05, thr + 0.95, v);
  col = vColor.rgb * (0.3 + 1.0 * heat) + vec3(dot(vColor.rgb, vec3(0.333))) * heat * heat * heat * heat * 0.3;
#elif SHAPE == 4
  // SMOKE: soft, domain-warped and low in contrast. Wide, gentle density edges so
  // neighbouring puffs melt into one plume; it thins out from the edge as it ages.
  vec2 dr = vec2(uTime * 0.03, -uTime * 0.08);
  vec2 w = vec2(FBM(p * 1.3 + vSeed * 7.0 + dr), FBM(p * 1.3 + vSeed * 3.0 + 5.2 - dr));
  float n = FBM(p * 1.6 + w * 1.4 + vSeed * 11.0);
  float dens = (1.0 - d) * (0.55 + n * 0.9) - vT * 0.25;
  a = smoothstep(0.0, 0.55, dens) * (1.0 - smoothstep(0.75, 1.0, d));
  col *= 0.78 + 0.4 * n;
#elif SHAPE == 5
  vec2 q = vec2(p.x, p.y > 0.0 ? p.y : p.y * 0.55);
  float l = length(q * vec2(1.0, 1.0));
  a = 1.0 - smoothstep(0.55, 0.95, l);
  col *= 0.7 + 1.3 * (1.0 - smoothstep(0.0, 0.35, length(p - vec2(-0.15, 0.35))));
#elif SHAPE == 6
  float w = 0.28 + 0.22 * hash11(vSeed * 91.0);
  float sk = (hash11(vSeed * 37.0) - 0.5) * 0.5;
  vec2 q = vec2(p.x - p.y * sk, p.y);
  float l = abs(q.x) / w + abs(q.y);
  a = 1.0 - smoothstep(0.88, 1.0, l);
  col *= (q.x > 0.0 ? 1.25 : 0.62) + smoothstep(0.7, 0.96, l) * 1.1;
#elif SHAPE == 7
  float r = abs(d - 0.72);
  a = 1.0 - smoothstep(0.05, 0.15, r);
  col *= 1.0 + (1.0 - smoothstep(0.0, 0.06, r));
#elif SHAPE == 8
  float e = blobEdge(p, vSeed, 0.9);
  a = 1.0 - smoothstep(e - 0.08, e, d);
  col *= 0.75 + 0.5 * vnoise(p * 3.0 + vSeed * 5.0);
#elif SHAPE == 9
  float cross1 = exp(-abs(p.x) * 16.0) * (1.0 - abs(p.y));
  float cross2 = exp(-abs(p.y) * 16.0) * (1.0 - abs(p.x));
  a = max(max(cross1, cross2), exp(-d * d * 22.0));
  col *= 1.0 + exp(-d * d * 30.0);
#else
  // CLOUD: a billow with a softly lit top edge and a slightly denser middle. The light
  // direction is up-screen; the shading is the density difference toward it.
  vec2 dr = vec2(uTime * 0.04, -uTime * 0.1);
  float n = FBM(p * 1.5 + vSeed * 9.0 + dr);
#ifdef LOWQ
  float n2 = n;
  float nl = FBM((p + vec2(-0.1, 0.16)) * 1.5 + vSeed * 9.0 + dr);
#else
  float n2 = fbm(p * 3.4 + vSeed * 4.0 + 3.0 - dr * 1.5);
  float nl = fbm((p + vec2(-0.1, 0.16)) * 1.5 + vSeed * 9.0 + dr);
#endif
  float dens = (1.0 - d * 1.05) + (n - 0.5) * 0.9 + (n2 - 0.5) * 0.35;
  float lit = clamp((n - nl) * 3.0 + 0.5, 0.0, 1.0);
  a = smoothstep(0.0, 0.6, dens) * (1.0 - smoothstep(0.8, 1.0, d));
  float inner = smoothstep(0.3, 1.1, dens);
  col = vColor.rgb * (0.35 + 0.5 * lit + 0.55 * inner);
#endif
  if (uSoft > 0.0) a *= smoothstep(0.0, uSoft, vWy);
  if (a < 0.003) discard;
  gl_FragColor = vec4(col, a * vColor.a);
}`;

export class Layer {
  constructor({ shape = 'spark', max = 3000, blend = 'add', stretch = 0, minLen = 1, renderOrder = 20, soft = 0 } = {}) {
    this.max = max;
    this.count = 0;
    const F = (n) => new Float32Array(max * n);
    Object.assign(this, { pos: F(3), vel: F(3), age: F(1), life: F(1), size: F(1), rot: F(1), rotVel: F(1), seed: F(1) });
    this.cfg = new Array(max);
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const mk = (n) => new THREE.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage);
    this.aPos = mk(3); this.aVel = mk(3); this.aColor = mk(4); this.aParams = mk(4);
    geo.setAttribute('iPos', this.aPos); geo.setAttribute('iVel', this.aVel); geo.setAttribute('iColor', this.aColor); geo.setAttribute('iParams', this.aParams);
    geo.instanceCount = 0;
    const defines = { SHAPE: SHAPES[shape] };
    if (stretch > 0) defines.STRETCH = '';
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, defines,
      uniforms: { uTime: { value: 0 }, uStretch: { value: stretch }, uMinLen: { value: minLen }, uSoft: { value: soft } },
      transparent: true, depthWrite: false,
      blending: blend === 'add' ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = renderOrder;
  }

  /** 'high' | 'medium' | 'low': low swaps the multi-octave noise for one octave. */
  setQuality(q) {
    const low = q === 'low';
    if (low === ('LOWQ' in this.material.defines)) return;
    if (low) this.material.defines.LOWQ = '';
    else delete this.material.defines.LOWQ;
    this.material.needsUpdate = true;
  }

  spawn(cfg, x, y, z, vx, vy, vz, preAge = 0) {
    if (this.count >= this.max) return;
    const i = this.count++, i3 = i * 3;
    this.pos[i3] = x + vx * preAge; this.pos[i3 + 1] = y + vy * preAge; this.pos[i3 + 2] = z + vz * preAge;
    this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    this.age[i] = preAge;
    this.life[i] = Math.max(0.01, cfg._life());
    this.size[i] = cfg._sizeBase();
    this.rot[i] = cfg.rotation ?? Math.random() * Math.PI * 2;
    this.rotVel[i] = cfg._rotVel();
    this.seed[i] = Math.random();
    this.cfg[i] = cfg;
  }

  _kill(i) {
    const j = --this.count;
    if (i === j) return;
    for (let k = 0; k < 3; k++) {
      this.pos[i * 3 + k] = this.pos[j * 3 + k];
      this.vel[i * 3 + k] = this.vel[j * 3 + k];
    }
    for (const a of ['age', 'life', 'size', 'rot', 'rotVel', 'seed']) this[a][i] = this[a][j];
    this.cfg[i] = this.cfg[j];
  }

  update(dt, time, forces) {
    const { pos, vel } = this;
    for (let i = this.count - 1; i >= 0; i--) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) { this._kill(i); continue; }
      const c = this.cfg[i], i3 = i * 3;
      let px = pos[i3], py = pos[i3 + 1], pz = pos[i3 + 2];
      if (c.drag) {
        const k = Math.exp(-c.drag * dt);
        vel[i3] *= k; vel[i3 + 1] *= k; vel[i3 + 2] *= k;
      }
      if (c.gravity) vel[i3 + 1] += c.gravity * dt;
      if (c.flow) {
        // ease toward a slow, wide drift field: smooth, never jittery
        const s = this.seed[i] * 100;
        const fx = Math.sin(py * 0.9 + time * 0.55 + s) * c.flow + Math.sin(pz * 0.6 + time * 0.3 + s * 0.4) * c.flow * 0.5;
        const fz = Math.cos(px * 0.8 - time * 0.5 + s * 1.3) * c.flow + Math.sin(py * 0.7 + time * 0.35 - s) * c.flow * 0.5;
        const k = 1 - Math.exp(-(c.follow ?? 1.5) * dt);
        vel[i3] += (fx - vel[i3]) * k;
        vel[i3 + 1] += ((c.rise ?? 0) - vel[i3 + 1]) * k;
        vel[i3 + 2] += (fz - vel[i3 + 2]) * k;
      }
      if (c.orbit) {
        // spiral around a centre: tangential spin, pulled to a radius that widens with height
        const o = c.orbit, dx = px - o.x, dz = pz - o.z, r = Math.hypot(dx, dz) || 1e-3;
        const tx = -dz / r, tz = dx / r, target = o.r0 + Math.max(0, py) * o.flare;
        const sp = o.speed * (0.6 + 0.4 * Math.min(1, r / Math.max(o.r0, 0.1)));
        const gx = tx * sp + (dx / r) * (target - r) * 3, gz = tz * sp + (dz / r) * (target - r) * 3;
        const k = 1 - Math.exp(-6 * dt);
        vel[i3] += (gx - vel[i3]) * k;
        vel[i3 + 1] += (o.lift - vel[i3 + 1]) * k;
        vel[i3 + 2] += (gz - vel[i3 + 2]) * k;
      }
      if (forces.length && c.windable !== false) {
        for (const f of forces) {
          const dx = px - f.x, dz = pz - f.z, d2 = dx * dx + dz * dz;
          if (d2 > f.r * f.r) continue;
          const k = f.strength * (1 - Math.sqrt(d2) / f.r) * (1 - f.age / f.life) * dt * (c.windScale ?? 1);
          vel[i3] += f.dx * k; vel[i3 + 2] += f.dz * k; vel[i3 + 1] += k * 0.15;
        }
      }
      px += vel[i3] * dt; py += vel[i3 + 1] * dt; pz += vel[i3 + 2] * dt;
      if (c.collide && py < 0.02) {
        py = 0.02;
        if (vel[i3 + 1] < 0) vel[i3 + 1] *= -(c.bounce ?? 0.3);
        vel[i3] *= c.friction ?? 0.6; vel[i3 + 2] *= c.friction ?? 0.6;
        if (c.dieOnFloor) this.age[i] = Math.max(this.age[i], this.life[i] - 0.05);
      }
      pos[i3] = px; pos[i3 + 1] = py; pos[i3 + 2] = pz;
      this.rot[i] += this.rotVel[i] * dt;
    }
    const P = this.aPos.array, V = this.aVel.array, C = this.aColor.array, Q = this.aParams.array;
    for (let i = 0; i < this.count; i++) {
      const c = this.cfg[i], t = this.age[i] / this.life[i], i3 = i * 3, i4 = i * 4;
      P[i3] = pos[i3]; P[i3 + 1] = pos[i3 + 1]; P[i3 + 2] = pos[i3 + 2];
      V[i3] = vel[i3]; V[i3 + 1] = vel[i3 + 1]; V[i3 + 2] = vel[i3 + 2];
      c._color(t, _col);
      const flick = c.flicker ? 1 - c.flicker + c.flicker * (0.5 + 0.5 * Math.sin(time * 23 + this.seed[i] * 60)) : 1;
      C[i4] = _col[0] * flick; C[i4 + 1] = _col[1] * flick; C[i4 + 2] = _col[2] * flick;
      C[i4 + 3] = c._alpha(t);
      Q[i4] = this.size[i] * c._size(t); Q[i4 + 1] = this.rot[i]; Q[i4 + 2] = t; Q[i4 + 3] = this.seed[i];
    }
    this.mesh.geometry.instanceCount = this.count;
    if (this.count) this.aPos.needsUpdate = this.aVel.needsUpdate = this.aColor.needsUpdate = this.aParams.needsUpdate = true;
    this.material.uniforms.uTime.value = time;
  }

  clear() {
    this.count = 0;
    this.mesh.geometry.instanceCount = 0;
  }
}
