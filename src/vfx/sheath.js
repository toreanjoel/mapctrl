import * as THREE from 'three';
import { NOISE_GLSL } from './shaders.js';
import { STYLE, STYLE_GLSL } from './style.js';
import { flipbooks } from './flipbooks.js';

// The element WRAPS the weapon. A strip along the blade (base → tip) that always faces the
// camera around the blade's own axis, so it reads from any angle; its "up" side is the
// screen-up side of the blade, so flames rise off the blade toward the top of the screen, and
// the free edge leans back against the swing. Each element draws its own sheath on it:
//   energy: a glowing current hugging the blade, wisps lifting off
//   fire / dark: a row of simulated flames rooted ON the blade (dark: black flame, violet edges)
//   lightning: arcs crawling along the blade, re-forking
//   water: a flowing water skin with highlights and drips
//   wind: spiral streaks wrapping round it
//   ice: a frost crust of teeth on both edges, cold mist lifting
//   poison: a slime coating that drips off the low side, bubbles
// The strip tapers to nothing at the hilt and the tip and every edge is soft, so nothing
// floats detached from the weapon and nothing ends in a hard line.

const EL = { energy: 0, fire: 1, lightning: 2, water: 3, wind: 4, ice: 5, poison: 6, dark: 7, light: 0, sand: 4 };
// width above the blade (the side flames rise to) and below it, in metres. Small on purpose: the element clings to
// the steel rather than burning in a cloud around it (the game's own CFG.vfx.kit.sheathWidth scales it again).
const WIDTH = { energy: [0.13, 0.08], fire: [0.19, 0.05], lightning: [0.12, 0.12], water: [0.1, 0.09], wind: [0.12, 0.11], ice: [0.09, 0.08], poison: [0.08, 0.15], dark: [0.18, 0.06], light: [0.14, 0.07], sand: [0.13, 0.1] };

const VERT = /* glsl */ `
uniform vec3 uA, uB, uVel;
uniform float uW, uWd, uLean;
varying vec2 vUv;
void main() {
  vUv = vec2(position.x, position.y);
  vec4 a = viewMatrix * vec4(uA, 1.0), b = viewMatrix * vec4(uB, 1.0);
  vec4 p = mix(a, b, position.x);
  vec2 d = b.xy - a.xy;
  float L = length(d);
  d = L > 1e-4 ? d / L : vec2(1.0, 0.0);
  vec2 n = vec2(-d.y, d.x);
  if (n.y < 0.0) n = -n;
  // fullest along the middle of the blade, thinning to the hilt, pointed at the tip
  float x = position.x;
  float taper = pow(clamp(sin(3.14159 * (0.08 + 0.92 * x)), 0.0, 1.0), 0.45) * smoothstep(0.0, 0.12, x);
  float side = position.y > 0.0 ? uW : uWd;
  p.xy += n * position.y * side * taper;
  // the free edge trails behind the swing
  vec3 vv = (viewMatrix * vec4(uVel, 0.0)).xyz;
  p.xy -= vv.xy * max(position.y, 0.0) * uLean * taper;
  gl_Position = projectionMatrix * p;
}`;

const FRAG = /* glsl */ `
${STYLE_GLSL}
uniform float uTime, uI, uSeed, uLen;
uniform vec3 uCore, uMain, uDeep;
uniform sampler2D uFire;
uniform vec4 uFGrid;
uniform vec2 uFFrame;
varying vec2 vUv;
${NOISE_GLSL}
float sStep(float e, float x, float w) { float aw = max(w, fwidth(x) * 0.75); return smoothstep(e - aw, e + aw, x); }
vec2 flameAt(float cc, float vy, float layer) {
  float id = floor(cc), f = fract(cc);
  float hT = 0.55 + 0.45 * hash11(id * 1.7 + layer * 13.0);
  float yy = vy / hT;
  if (yy < 0.0 || yy > 1.0) return vec2(0.0);
  float fi = mod(floor(uTime * 26.0 * uFlow + hash11(id * 3.1 + layer * 7.0) * uFGrid.z), uFGrid.z);
  vec2 uv = vec2(0.5 + (f - 0.5) * 0.8, yy * 0.9 + 0.05);
  if (hash11(id * 9.7 + layer) > 0.5) uv.x = 1.0 - uv.x;
  uv = clamp(uv, 0.5 / uFFrame, 1.0 - 0.5 / uFFrame);
  vec2 cell = vec2(mod(fi, uFGrid.x), floor(fi / uFGrid.x));
  vec4 t = texture2D(uFire, (cell + uv) / uFGrid.xy);
  return vec2(t.r * 1.2, t.g);
}
void main() {
  float x = vUv.x, y = vUv.y;          // x: hilt 0 → tip 1 · y: -1 below the blade … 0 on it … 1 at the top
  float up = max(y, 0.0), dn = max(-y, 0.0), ay = abs(y);
  float T = uTime * uFlow, NS = uNoiseScale;
  float ends = smoothstep(0.0, 0.1, x) * (1.0 - smoothstep(0.9, 1.0, x));
  float sw = mix(0.02, 0.14, uSoft);
  vec3 col = uMain; float a = 0.0;
  float cells = 2.5 + uLen * 4.0;
#if EL == 1 || EL == 7
  // flames rooted on the blade: two overlapping rows of simulated flames, leaning with the curl
  float xc = x - up * 0.12 * uCurl + sin(up * 6.0 - T * 4.0 + x * 9.0) * 0.02 * uCurl;
  vec2 fa = flameAt(xc * cells * NS + uSeed, up + 0.04, 0.0);
  vec2 fb = flameAt(xc * cells * NS + uSeed + 0.5, up * 1.15 + 0.06, 1.0);
  // the flames live ABOVE the blade only: below it the flame texture would be sampled at its root
  // row for every y and smear into a comb of stripes, so the underside is just the hot skin
  float onTop = smoothstep(-0.06, 0.0, y);
  float d = max(fa.x, fb.x) * onTop, heat = max(fa.y, fb.y) * onTop;
  float hug = (1.0 - smoothstep(0.0, 0.5, dn)) * (1.0 - smoothstep(0.0, 0.35, up)); // a hot skin on the blade itself
  d = max(d, hug * 0.85);
  heat = max(heat, hug * 0.8);
  a = sStep(0.14, d, sw);
#if EL == 1
  col = mix(uDeep * 0.6, uDeep, sStep(0.08, heat, sw));
  col = mix(col, uMain, sStep(0.25, heat, sw));
  col = mix(col, uCore, sStep(0.55, heat, sw));
#else
  float rimG = 1.0 - sStep(0.3, d, sw * 2.0);
  col = mix(uDeep * 0.22, uMain, rimG);
  col = mix(col, uCore, hug * 0.7 * (1.0 - smoothstep(0.0, 0.12, ay)));
#endif
#elif EL == 2
  // arcs crawl along the blade, jumping a few times a second
  float k = floor(uTime * 16.0);
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float yy = (vnoise(vec2(x * (9.0 + fi * 4.0) + fi * 7.0, k + fi * 3.0)) - 0.5) * 1.5 + (vnoise(vec2(x * 30.0 + fi, k)) - 0.5) * 0.35;
    float dd = abs(y - yy);
    float on = step(0.25, hash11(k * 1.3 + fi * 5.0 + uSeed));
    float ln = (1.0 - smoothstep(0.0, 0.07, dd)) * on;
    float halo = (1.0 - smoothstep(0.0, 0.3, dd)) * on * 0.5;
    col = mix(col, uCore, ln);
    a = max(a, max(ln, halo));
  }
  a = max(a, (1.0 - smoothstep(0.0, 0.35, ay)) * 0.55);
  col = mix(col, uCore, (1.0 - smoothstep(0.0, 0.12, ay)) * 0.8);
#elif EL == 3
  // water: a skin that flows toward the tip, highlight lines, drips on the low side
  float w = 0.45 + (fbm(vec2(x * 6.0 * NS - T * 3.0 + uSeed, 0.5)) - 0.5) * 0.4 * uNoise;
  float skin = 1.0 - smoothstep(w - 0.15, w + 0.1, ay);
  float hi = (1.0 - smoothstep(0.0, 0.06, abs(y - 0.25 - sin(x * 14.0 - T * 6.0) * 0.12))) * skin;
  float drip = pow(vnoise(vec2(x * 18.0 + uSeed, floor(T * 0.5))), 4.0) * 0.9;
  float dr = (1.0 - smoothstep(drip - 0.15, drip + 0.05, dn)) * smoothstep(-0.06, 0.06, -y) * (1.0 - smoothstep(0.0, 0.1, abs(fract(x * 12.0 + uSeed) - 0.5) - 0.15));
  a = max(skin * 0.85, dr * 0.9);
  col = mix(uDeep, uMain, 0.55 + 0.45 * (1.0 - ay));
  col = mix(col, uCore, max(hi, (1.0 - smoothstep(0.0, 0.1, ay)) * 0.6));
#elif EL == 4
  // wind: a calm see-through current flowing to the tip, its edges rippling, and two thin
  // gusts sliding along the edges now and then (no criss-crossing lines over the blade)
  float flow = fbm(vec2(x * 3.0 * NS - T * 2.2, y * 1.3 + uSeed));
  float body = (1.0 - smoothstep(0.1, 0.8, ay + (flow - 0.5) * 0.6)) * (0.18 + 0.3 * flow);
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    float yy = (fi < 0.5 ? 0.5 : -0.5) + sin(x * 5.0 * NS - T * 3.5 + fi * 2.3) * 0.1;
    float ln = (1.0 - smoothstep(0.0, 0.05, abs(y - yy))) * smoothstep(0.5, 0.75, vnoise(vec2(x * 2.5 - T * 2.4 + fi * 9.0, fi)));
    a = max(a, ln * 0.7);
  }
  a = max(a, body);
  col = mix(uMain, uCore, clamp(a * 1.4, 0.0, 1.0));
#elif EL == 5
  // ice: a frost crust, teeth of random height on both edges, cold mist lifting off the top
  float cell = x * (8.0 + uLen * 10.0) * NS + uSeed;
  float id = floor(cell), f = fract(cell);
  float tooth = (1.0 - abs(f - 0.5) * 2.0) * (0.45 + 0.55 * hash11(id * 3.7)) * uTongue;
  float crust = 1.0 - smoothstep(0.25 + tooth * 0.7 - 0.06, 0.25 + tooth * 0.7 + 0.04, ay);
  float mist = smoothstep(0.35, 0.75, fbm(vec2(x * 4.0 + uSeed, up * 2.5 - T * 0.8))) * (1.0 - smoothstep(0.2, 1.0, up)) * smoothstep(-0.06, 0.06, y);
  a = max(crust * 0.9, mist * 0.45);
  col = mix(uMain, uCore, 0.4 + 0.6 * (1.0 - ay));
  col = mix(col, uDeep, crust * smoothstep(0.1, 0.5, ay) * 0.5);
#elif EL == 6
  // poison: a slime coat with a blobby edge, long drips hanging off the low side, bubbles
  float edgeN = (fbm(vec2(x * 7.0 * NS + uSeed, T * 0.6)) - 0.5) * 0.35 * uNoise;
  float coat = 1.0 - smoothstep(0.3 + edgeN - 0.08, 0.3 + edgeN + 0.06, ay);
  float dc = x * 10.0 + uSeed;
  float did = floor(dc), dfx = fract(dc) - 0.5;
  float dlen = (0.3 + 0.7 * hash11(did * 2.3)) * (0.6 + 0.4 * sin(T * 1.5 + did * 3.0));
  float dw = 0.12 * (1.0 - smoothstep(0.0, dlen, dn));
  float drip = (1.0 - smoothstep(dw - 0.03, dw + 0.03, abs(dfx))) * smoothstep(-0.06, 0.06, -y) * (1.0 - smoothstep(dlen - 0.08, dlen, dn));
  vec2 bc = vec2(x * 14.0, y * 3.0 + T * 0.8) + uSeed;
  float bub = step(0.75, hash12(floor(bc))) * (1.0 - smoothstep(0.15, 0.3, length(fract(bc) - 0.5))) * coat;
  a = max(coat * 0.9, drip * 0.9);
  col = mix(uDeep, uMain, 0.5 + 0.5 * (1.0 - ay));
  col = mix(col, uCore, bub * 0.8);
#else
  // energy: a current hugging the blade, ripples running to the tip, wisps lifting off the top
  float wave = sin(x * 15.0 - T * 7.0) * 0.12 + sin(x * 27.0 - T * 11.0 + 1.3) * 0.05;
  float core = 1.0 - smoothstep(0.0, 0.45, abs(y - wave));
  float wisp = smoothstep(0.5, 0.8, fbm(vec2(x * 6.0 * NS + uSeed, up * 3.0 - T * 2.0))) * (1.0 - smoothstep(0.1, 1.0, up)) * smoothstep(-0.06, 0.06, y);
  a = max(core * 0.85, wisp * 0.6);
  col = mix(uDeep, uMain, core);
  col = mix(col, uCore, 1.0 - smoothstep(0.0, 0.12, abs(y - wave)));
#endif
  a *= ends * uI;
  { float Lg = dot(col, vec3(0.299, 0.587, 0.114)); col *= 1.0 + (uGlow - 1.0) * smoothstep(0.62, 0.95, Lg); }
  if (a < 0.004) discard;
  gl_FragColor = vec4(col, min(a, 1.0));
  #include <colorspace_fragment>
}`;

const GEO = new THREE.PlaneGeometry(1, 2, 32, 12).translate(0.5, 0, 0);
const col3 = (pal, k) => (pal.hex ? new THREE.Color(pal.hex[k]) : new THREE.Color(...pal[k]));

export class BladeSheath {
  constructor(vfx, pal, element = 'energy', { intensity = 1 } = {}) {
    const fb = flipbooks().fireLoop;
    this.u = {
      uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3(1, 0, 0) }, uVel: { value: new THREE.Vector3() },
      uW: { value: 0.3 }, uWd: { value: 0.1 }, uLean: { value: 0.012 }, uLen: { value: 1 },
      uTime: { value: 0 }, uI: { value: 1 }, uSeed: { value: Math.random() * 10 },
      uCore: { value: col3(pal, 'core') }, uMain: { value: col3(pal, 'main') }, uDeep: { value: col3(pal, 'deep') },
      uFire: { value: fb.tex }, uFGrid: { value: new THREE.Vector4(fb.cols, fb.rows, fb.frames, 1) }, uFFrame: { value: new THREE.Vector2(fb.fw, fb.fh) },
      ...STYLE,
    };
    this.mesh = new THREE.Mesh(GEO, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, defines: { EL: 0 }, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.renderOrder = 33;
    this.mesh.frustumCulled = false;
    this.intensity = intensity;
    vfx.scene.add(this.mesh);
    this.setElement(element, pal);
  }
  setElement(el, pal) {
    this.element = el;
    const id = EL[el] ?? 0;
    if (this.mesh.material.defines.EL !== id) {
      this.mesh.material.defines.EL = id;
      this.mesh.material.needsUpdate = true;
    }
    this.setWidth();
    // dark and fire are drawn over the blade normally; energy-like ones add light
    if (pal) this.setPalette(pal);
  }
  /** How wide the element sits on the blade: 1 is the table above, 0.5 half of it (the game's own setting). */
  setScale(scale = 1) {
    const s = Number(scale);
    this.scale = Number.isFinite(s) && s > 0 ? s : 1;
    this.setWidth();
  }
  setWidth() {
    const [w, wd] = WIDTH[this.element] ?? WIDTH.energy;
    this.u.uW.value = w * (this.scale ?? 1);
    this.u.uWd.value = wd * (this.scale ?? 1);
  }
  setPalette(pal) {
    this.u.uCore.value.copy(col3(pal, 'core'));
    this.u.uMain.value.copy(col3(pal, 'main'));
    this.u.uDeep.value.copy(col3(pal, 'deep'));
  }
  /** each frame: world base and tip, the tip's velocity, the time, and how strong (0..~1.5) */
  update(base, tip, vel, time, strength) {
    this.u.uA.value.copy(base);
    this.u.uB.value.copy(tip);
    this.u.uLen.value = base.distanceTo(tip);
    this.u.uVel.value.copy(vel).clampLength(0, 14);
    this.u.uTime.value = time;
    this.u.uI.value = strength * this.intensity;
    this.mesh.visible = this.u.uI.value > 0.01;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.material.dispose();
  }
}
