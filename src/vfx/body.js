import * as THREE from 'three';
import { fx, SPACE } from './space.js';
import { NOISE_GLSL } from './shaders.js';
import { STYLE, STYLE_GLSL } from './style.js';
import { flipbooks } from './flipbooks.js';
import { compileParticle } from './Emitter.js';

// Effects that HUG a body (rage, burning, curses, power states, buffs). Everything here is
// aligned to the body as the CAMERA sees it, so nothing floats around it at odd heights:
//
//   bodyAura(vfx, pal, obj, …)   a camera-facing card standing just BEHIND the body: simulated
//        flames (fire / dark) or an anime energy envelope (tongues) rising off the outline. The
//        body hides the middle, so it reads as wrapping the silhouette; the sides burn taller
//        than the middle, so the character stays readable. An optional low "skirt" card in
//        FRONT of the feet adds depth (flames over the feet).
//   silhouette emitter shape     particles born ON the outline (see Emitter: shape 'silhouette')
//   spiral(vfx, pal, obj, …)     motes climbing round the body on 1–3 arms (heal, regen, level)
//   onMove(vfx, obj, fn, …)      calls fn while the body moves fast (haste ghosts, dust)
//   group(...handles)            one handle that stops / pulses several effects together
//
// Rules this file follows (see CATALOG.md → rules): no flat disc under the body, no tube round
// it, no particles spawned in a sphere round the chest; every edge soft; roots on the feet line.
// Reference: fighting-game fire auras (flames over the feet for depth, a core shape linking the
// pieces), anime auras (tongues rising off the outline), LoL readability (colour = identity).

const VERT = /* glsl */ `
uniform float uW, uH;
varying vec2 vUv;
void main() {
  vUv = uv;
  // cylindrical billboard: the card turns round world Y to face the camera, so it stays upright
  // and is foreshortened exactly like the body it stands behind
  vec3 c = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec3 toCam = cameraPosition - c; toCam.y = 0.0; toCam = normalize(toCam);
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toCam));
  vec3 wp = c + right * (uv.x - 0.5) * uW + vec3(0.0, 1.0, 0.0) * uv.y * uH;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const FRAG = /* glsl */ `
${STYLE_GLSL}
uniform float uTime, uI, uSeed, uMode, uCols, uOut, uBW, uEW, uHB, uShell, uBands;
uniform vec3 uCore, uMain, uDeep;
uniform sampler2D uFire;
uniform vec4 uFGrid;
uniform vec2 uFFrame;
varying vec2 vUv;
${NOISE_GLSL}
float sStep(float e, float x, float w) { float aw = max(w, fwidth(x) * 0.75); return smoothstep(e - aw, e + aw, x); }
vec2 flame(float cc, float vy, float layer) {
  float id = floor(cc), f = fract(cc);
  float hT = 0.6 + 0.4 * hash11(id * 1.7 + layer * 13.0);
  float yy = vy / hT;
  if (yy < 0.0 || yy > 1.0) return vec2(0.0);
  float fi = mod(floor(uTime * 24.0 * uFlow + hash11(id * 3.1 + layer * 7.0) * uFGrid.z), uFGrid.z);
  vec2 uv = vec2(0.5 + (f - 0.5) * 0.85, yy * 0.9 + 0.05);
  if (hash11(id * 9.7 + layer) > 0.5) uv.x = 1.0 - uv.x;
  uv = clamp(uv, 0.5 / uFFrame, 1.0 - 0.5 / uFFrame);
  vec2 cell = vec2(mod(fi, uFGrid.x), floor(fi / uFGrid.x));
  vec4 t = texture2D(uFire, (cell + uv) / uFGrid.xy);
  return vec2(t.r * 1.2, t.g);
}
void main() {
  float x = vUv.x, y = vUv.y;
  float ax = abs(x - 0.5) * 2.0;                    // 0 centre → 1 at the card's sides
  float sw = mix(0.02, 0.14, uSoft);
  float T = uTime * uFlow;
  float xc = x + sin(y * 5.0 - T * 3.0) * 0.02 * uCurl;
  // THE ENVELOPE: the aura's outer shape, fitted to the body. Body-width at the feet (so nothing
  // spreads on the floor beside them), fullest at the chest (uEW), back to the head's width, then
  // pointed tongues above the head that keep rising. Noise licks the whole outline.
  float bw = uBW, ky = y / uHB;
  float env = bw * (1.0 - 0.12 * clamp(ky, 0.0, 1.0)) + (uEW - bw) * pow(clamp(sin(3.14159 * clamp(ky, 0.0, 1.0)), 0.0, 1.0), 0.6);
  float n = fbm(vec2(x * 7.0 * uNoiseScale + uSeed, y * 2.6 - T * 2.2));
  env += (n - 0.5) * 0.5 * bw * (0.3 + y) * uNoise;
  float cell = xc * uCols * 1.4 + uSeed;
  float id = floor(cell), f = fract(cell);
  float peak = pow(max(0.0, 1.0 - abs(f - 0.5) * 2.0), 1.3) * (0.45 + 0.55 * hash11(id * 1.7));
  float bob = 0.6 + 0.4 * sin(T * 3.5 + id * 2.3);
  float topY = uHB + (1.0 - uHB) * peak * bob * min(uTongue, 1.0) + (n - 0.5) * 0.05 - uOut * 0.9;
  float s = min(env - ax, (topY - y) * 1.2);          // > 0 inside the envelope
  float k = clamp(s / max(bw * 0.6, 1e-3), 0.0, 1.0); // 0 at the outline → 1 hugging the body
  vec3 col; float a;
  if (uMode < 0.5 || uMode > 1.5) {
    // flames (0 fire, 2 dark): simulated flame columns rising inside the envelope. Near its outline
    // only the dense parts of the flames survive, so the outline IS the flames' licking tips.
    vec2 fa = flame(xc * uCols + uSeed, y, 0.0);
    vec2 fb = flame(xc * uCols + uSeed + 0.5, y * 1.08 + 0.04, 1.0);
    float d = max(fa.x, fb.x), heat = max(fa.y, fb.y);
    float m = clamp(s / max(bw * 0.3, 1e-3) + 0.3, 0.0, 1.5) * step(0.0, s + bw * 0.25);
    a = sStep(0.16 + uOut * 0.6, d * m, sw);
    heat = max(heat, k * 0.45);
    if (uMode < 0.5) {
      col = mix(uDeep * 0.6, uDeep, sStep(0.08, heat, sw));
      col = mix(col, uMain, sStep(0.25, heat, sw));
      col = mix(col, uCore, sStep(0.55, heat, sw));
    } else {
      // dark fire: near-black body, the colour only on its licking rim
      float rim = 1.0 - sStep(0.32, d * m, sw * 2.0);
      col = mix(uDeep * 0.22, uMain, rim);
    }
  } else {
    // energy (1): the anime power envelope: deep at the outline, then main, a hot core hugging the
    // body, light streaming up through it
    a = sStep(0.0, s, sw * 0.6);
    float rise = smoothstep(0.55, 0.85, fbm(vec2(x * 14.0 + uSeed, y * 2.0 - T * 3.0)));
    col = mix(uDeep, uMain, sStep(0.15, k, sw));
    col = mix(col, uCore, max(sStep(0.65, k, sw), rise * 0.6));
    a *= mix(0.6, 1.0, 1.0 - k * 0.5);              // see-through middle (it is mostly behind the body)
    // shell (barriers, shields): only the outline holds colour, the inside is nearly clear
    float rimK = 1.0 - smoothstep(0.0, 0.35, k);
    a *= mix(1.0, 0.18 + 0.82 * rimK, uShell);
    col = mix(col, mix(uMain, uCore, rimK), uShell * 0.7);
    // pulses of light running down (uBands -1: a shield settling) or up (+1: power rising) ALONG the
    // outline — never straight lines across the body
    float bnd = smoothstep(0.55, 1.0, sin((y * 6.0 + T * 2.2 * uBands) * 3.14159)) * step(0.001, abs(uBands));
    float rimB = bnd * (1.0 - smoothstep(0.0, 0.5, k)) * sStep(0.0, s, sw * 0.6);
    col = mix(col, uCore, rimB);
    a = max(a, rimB * 0.9);
  }
  a *= uI * smoothstep(0.0, 0.05, y) * (1.0 - smoothstep(0.85, 1.0, ax));
  { float Lg = dot(col, vec3(0.299, 0.587, 0.114)); col *= 1.0 + (uGlow - 1.0) * smoothstep(0.62, 0.95, Lg); }
  if (a < 0.004) discard;
  gl_FragColor = vec4(col, min(a, 1.0));
  #include <colorspace_fragment>
}`;

const GEO = new THREE.PlaneGeometry(1, 1, 1, 1).translate(0.5, 0.5, 0);
const col3 = (pal, k) => (pal.hex ? new THREE.Color(pal.hex[k]) : new THREE.Color(...pal[k]));
const MODE = { fire: 0, energy: 1, dark: 2 };
const _p = new THREE.Vector3(), _d = new THREE.Vector3();

/**
 * bodyAura(vfx, pal, obj, { radius, height, mode, width, reach, cover, dur, intensity, grow, out, feet })
 *   radius / height: the BODY's (measure(obj) gives them for any model)
 *   mode: 'fire' | 'energy' | 'dark' · width: how far it bulges past the body at the chest (m)
 *   reach: how far the tongues rise above the head (fraction of height) · cover: how much of the body
 *   it wraps (1 = all of it; 0.5 = legs to waist, e.g. a burn) · feet: flames over the feet in front
 *   (particles, for depth; default on for fire/dark) · shell: only the outline glows (a barrier)
 *   bands: light bands scrolling -1 down (a shield settling) / +1 up (power rising)
 * → { release(), pulse(k), gain, setPalette(pal) }. Follows obj; dur Infinity until release().
 */
export function bodyAura(vfx, pal, obj, { radius = 0.4, height = 1.7, mode = 'fire', width = null, reach = 0.4, cover = 1, dur = Infinity, intensity = 1, grow = 0.15, out = 0.35, feet = mode !== 'energy', cols = null, shell = false, bands = 0 } = {}) {
  const wd = width ?? (mode === 'energy' ? 0.2 : 0.26) * Math.sqrt(height / 1.7);
  const W = (radius + wd) * 2 + 0.2, Hh = height * (cover + reach);
  const u = {
    uW: { value: W }, uH: { value: Hh }, uTime: { value: Math.random() * 10 }, uI: { value: 0 }, uSeed: { value: Math.random() * 10 }, uMode: { value: MODE[mode] ?? 0 },
    uCols: { value: cols ?? Math.max(4, Math.round(W * 4)) }, uOut: { value: 0 },
    uBW: { value: radius / (W * 0.5) }, uEW: { value: (radius + wd) / (W * 0.5) }, uHB: { value: (height * cover) / Hh }, uShell: { value: shell ? 1 : 0 }, uBands: { value: bands },
    uCore: { value: col3(pal, 'core') }, uMain: { value: col3(pal, 'main') }, uDeep: { value: col3(pal, 'deep') },
    uFire: { value: flipbooks().fireLoop.tex }, uFGrid: { value: new THREE.Vector4(8, 4, 32, 1) }, uFFrame: { value: new THREE.Vector2(48, 80) },
    ...STYLE,
  };
  const fbk = flipbooks().fireLoop;
  u.uFGrid.value.set(fbk.cols, fbk.rows, fbk.frames, 1);
  u.uFFrame.value.set(fbk.fw, fbk.fh);
  const mesh = new THREE.Mesh(GEO, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  mesh.renderOrder = 17;
  mesh.frustumCulled = false;
  vfx.scene.add(mesh);
  // flames over the feet, in FRONT of the body (depth), as particles: soft natural shapes, no card edge
  const feetFx = feet && vfx.layers.flame ? vfx.emit({
    layer: 'flame', follow: obj, rate: 7 * intensity, duration: Infinity,
    shape: { type: 'silhouette', radius: radius * 0.9, height: 0.1, y0: 0.02, front: 1 },
    velocity: { mode: 'none', up: [0.3, 0.6] },
    particle: { life: [0.25, 0.4], size: [0.16, 0.26].map((x) => x * Math.sqrt(height / 1.7)), sizeVar: 0.5, rotation: 0, tones: mode === 'dark' ? [pal.deep.map((c) => c * 0.25), pal.main, pal.core] : [pal.core, pal.main, pal.deep], color: pal.main, alpha: [[0, 0.9], [0.6, 0.8], [1, 0]], rise: 0.5 },
  }) : null;
  let t = 0, leaving = -1, pulse = 0;
  const h = {
    mesh, u, gain: 1,
    release() { if (leaving < 0) { leaving = 0; feetFx?.stop(); } },
    stop() { h.release(); },
    pulse(k = 1) { pulse = Math.max(pulse, k); },
    setPalette(p2) { u.uCore.value.copy(col3(p2, 'core')); u.uMain.value.copy(col3(p2, 'main')); u.uDeep.value.copy(col3(p2, 'deep')); },
  };
  vfx.add({
    update(dt) {
      t += dt;
      pulse = Math.max(0, pulse - dt * 3);
      obj.getWorldPosition(_p).setY(0);
      const cam = vfx.camera;
      if (cam) _d.subVectors(_p, cam.position).setY(0).normalize(); else _d.set(0, 0, -1);
      // a hair behind the body's axis: the body hides the middle, the outline sits on the body's
      mesh.position.copy(_p).addScaledVector(_d, radius * 0.25);
      const g = Math.min(1, t / Math.max(grow, 1e-3));
      u.uTime.value += dt * (1 + pulse);
      u.uI.value = intensity * h.gain * g * (1 + pulse * 0.6);
      mesh.visible = u.uI.value > 0.003;
      if (feetFx) feetFx.rate = 7 * intensity * Math.min(1, h.gain * 1.5);
      if (Number.isFinite(dur) && t > dur && leaving < 0) h.release();
      if (leaving >= 0) {
        leaving += dt;
        u.uOut.value = Math.min(1, leaving / out);
        if (leaving >= out) { mesh.removeFromParent(); mesh.material.dispose(); return false; }
      }
      return true;
    },
  });
  return h;
}

/**
 * spiral(vfx, pal, obj, { radius, height, arms, turns, rise, rate, layer, size, life, dur, color })
 * Motes climbing round the body on `arms` spirals (turns per second, rise in m/s). → { stop() }
 */
export function spiral(vfx, pal, obj, { radius = 0.5, height = 1.6, arms = 2, turns = 1.1, rise = 1.8, rate = 26, layer = 'mote', size = [0.06, 0.1], life = [0.45, 0.6], dur = Infinity, color = null, y0 = 0.05 } = {}) {
  const cfg = compileParticle({ life, size, sizeVar: 0.5, color: color ?? [[0, pal.core], [0.4, pal.main], [1, pal.main]], sizeCurve: [[0, 0.3], [0.25, 1], [1, 0.15]], alpha: [[0, 0], [0.15, 1], [1, 0]], drag: 2 });
  const L = vfx.layers[layer];
  let t = 0, acc = 0, on = true;
  vfx.add({
    update(dt) {
      t += dt;
      if (!on || t > dur) return false;
      fx(obj.getWorldPosition(_p));
      acc += rate * dt;
      while (acc >= 1) {
        acc -= 1;
        const arm = Math.floor(Math.random() * arms);
        const ph = t - Math.random() * dt;
        const a = ph * turns * Math.PI * 2 + (arm / arms) * Math.PI * 2;
        const y = y0 + ((ph * rise + arm * 0.37 * height) % height);
        const rr = radius * (0.85 + 0.15 * Math.sin(y * 3));
        L.spawn(cfg, _p.x + Math.cos(a) * rr, _p.y + y, _p.z + Math.sin(a) * rr, -Math.sin(a) * 0.4, 0.5, Math.cos(a) * 0.4);
      }
      return true;
    },
  });
  return { stop: () => (on = false) };
}

/** onMove(vfx, obj, fn, { minSpeed, every, dur }) — calls fn(speed, velocity) while obj moves fast. → { stop() } */
export function onMove(vfx, obj, fn, { minSpeed = 2.5, every = 0.06, dur = Infinity } = {}) {
  const prev = obj.getWorldPosition(new THREE.Vector3()), vel = new THREE.Vector3(), cur = new THREE.Vector3();
  let t = 0, next = 0, on = true;
  vfx.add({
    update(dt) {
      t += dt;
      if (!on || t > dur) return false;
      obj.getWorldPosition(cur);
      if (dt > 0) vel.lerp(_d.subVectors(cur, prev).divideScalar(dt), Math.min(1, dt * 12));
      prev.copy(cur);
      const sp = vel.length();
      if (sp > minSpeed && t >= next) { next = t + every; fn(sp, vel); }
      return true;
    },
  });
  return { stop: () => (on = false) };
}

/** One handle for several effects: stop() / release() / pulse() reach all of them. */
export function group(...hs) {
  const parts = hs.filter(Boolean);
  return {
    parts,
    stop() { for (const x of parts) (x.stop ?? x.release)?.call(x); },
    release() { this.stop(); },
    pulse(k = 1) { for (const x of parts) x.pulse?.(k); },
  };
}

/** ghostOnce(vfx, pal, obj, { life, opacity }) — one afterimage of obj's meshes, tinted, fading. */
export function ghostOnce(vfx, pal, obj, { life = 0.3, opacity = 0.45 } = {}) {
  const mat = new THREE.MeshBasicMaterial({ color: col3(pal, 'main'), transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
  const g = new THREE.Group();
  obj.updateWorldMatrix(true, true);
  obj.traverse((m) => {
    if (!m.isMesh || m.userData.vfx || !m.visible) return;
    const c = new THREE.Mesh(m.geometry, mat);
    m.matrixWorld.decompose(c.position, c.quaternion, c.scale);
    g.add(c);
  });
  vfx.scene.add(g);
  vfx.tween(life, (k) => (mat.opacity = opacity * (1 - k) * (1 - k)), () => { mat.dispose(); g.removeFromParent(); });
}
