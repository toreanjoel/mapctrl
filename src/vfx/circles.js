import * as THREE from 'three';
import { NOISE_GLSL } from './shaders.js';
import { STYLE, STYLE_GLSL } from './style.js';

// Designed ground circles: never a plain ring. One decal, up to 8 layers, each one of:
//   arcs   – `count` arcs around a radius; each tapers in width AND opacity from its head
//            to its tail (taper 0..1), draws in, spins, and retracts from its tail when it leaves
//   ticks  – short radial marks around a radius, tapered toward their outer end
//   dots   – small round dots around a radius
//   ring   – a thin continuous ring with a soft inner fade (the only full circle, kept faint)
//   petals – geometric lens shapes pointing out from the centre (compass / flower), never symbols
//   fill   – a soft radial fill that fades toward the centre (opacity taper inward)
// Clean geometry only: arcs, ticks, dots, petals. No runes, pentagrams or demonic symbols.
//
// Layer fields (all optional):
//   { type, r (0..1 of the decal radius), w (width, same units), count, span (0..1 of each slot),
//     taper (0..1), spin (turns/s), phase (turns), tone (0 deep → 1 core), alpha,
//     delay (0..1 of the draw-in), dir (+1 / -1) }

const T = { arcs: 0, ticks: 1, dots: 2, ring: 3, petals: 4, fill: 5 };
const MAX = 8;

const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAG = /* glsl */ `
${STYLE_GLSL}
#define PI 3.14159265
#define TAU 6.2831853
uniform vec4 uA[${MAX}];   // type, r, w, count
uniform vec4 uB[${MAX}];   // span, taper, spin, phase
uniform vec4 uC[${MAX}];   // tone, alpha, delay, dir
uniform int uN;
uniform float uTime, uDraw, uOut, uI, uSeed;
uniform vec3 uCore, uMain, uDeep;
uniform float uGlowMul, uOrganic, uCover;
varying vec2 vUv;
${NOISE_GLSL}
float aaw(float x) { return max(fwidth(x) * 0.8, uSoft * 0.03); }
float band(float d, float w) { float f = aaw(d); return 1.0 - smoothstep(w - f, w + f, d); }
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float d = length(p);
  float th = atan(p.y, p.x) / TAU + 0.5; // 0..1 turns
  vec3 col = vec3(0.0);
  float A = 0.0, H = 0.0;
  vec3 FL = vec3(0.0); // light added to the floor (fills, halos): it brightens, it never covers
  for (int i = 0; i < ${MAX}; i++) {
    if (i >= uN) break;
    vec4 a = uA[i], b = uB[i], c = uC[i];
    float type = a.x, r = a.y, w = a.z, cnt = max(a.w, 1.0);
    float fi = float(i);
    // per-layer draw-in: layers can start late (delay), and leave by retracting (uOut)
    float drawK = clamp((uDraw - c.z) / max(1.0 - c.z, 1e-3), 0.0, 1.0);
    drawK = 1.0 - pow(1.0 - drawK, 3.0);
    float outK = uOut;
    float m = 0.0, halo = 0.0, tone = c.x;
    float rot = th * c.w + uTime * b.z + b.w;
    // ORGANIC: nothing is a ruler line. The radius breathes and wobbles with noise, the edges are
    // a little ragged, widths swell and thin like a brush stroke, and a soft halo glows under
    // every line. uOrganic 0 gives clean vector lines back.
    float wob = (fbm(vec2(th * 5.0 + fi * 3.1 + uSeed, uTime * 0.5 + fi)) - 0.5) * (0.03 + 0.06 * uLoose) * uOrganic;
    float rr = r + wob;
    float rag = (vnoise(vec2(th * 60.0 + fi * 7.0, uTime * 2.0 + fi)) - 0.5) * uOrganic;
    if (type < 0.5) {
      // tapered arcs: head at s = len, tail at s = 0. The head swings slightly outward (a curl,
      // not a concentric ruler arc), the width swells along it, and light flows toward the head.
      float slot = fract(rot * cnt);
      float len = b.x * drawK;
      float tail = len * outK;
      float s = slot;
      float span_ = max(len - tail, 1e-4);
      float uu = (s - tail) / span_;
      float inside = step(0.0, uu) * step(uu, 1.0);
      float u = clamp(uu, 0.0, 1.0);
      // crescent profile: the width runs to zero at BOTH ends (a pointed tail and a pointed head,
      // fullest about two thirds along), so an arc never ends in a square cut
      float prof = pow(clamp(sin(3.14159 * pow(u, 1.6)), 0.0, 1.0), 0.5);
      float brush = 0.65 + 0.7 * vnoise(vec2(s * 9.0 + fi * 5.0 + floor(rot * cnt) * 3.0, uTime * 1.2));
      float wt = w * prof * mix(1.0 - b.y * 0.6, 1.0, u) * mix(1.0, brush, uOrganic);
      float curl = (u - 0.6) * w * 2.5 * uOrganic * c.w;
      float dd = abs(d - rr - curl) + rag * w * 0.35 * prof;
      m = band(dd, wt) * inside * mix(1.0 - b.y, 1.0, pow(u, 1.0 + b.y));
      halo = exp(-max(dd - wt, 0.0) / max(w * 2.0, 1e-3)) * inside * pow(u, 1.5) * prof;
      float flow = 0.5 + 0.5 * sin(u * 14.0 - uTime * 9.0 + fi);
      tone = mix(c.x * 0.5, c.x, u) + flow * 0.12 * uOrganic;
    } else if (type < 1.5) {
      // ticks: short comet strokes that curve with the spin, pointed at both ends, glowing
      float len = (0.6 + 0.4 * hash11(floor(rot * cnt) + fi * 9.0 + uSeed)) * drawK;
      float k = (d - rr) / max(w * 6.0 * len, 1e-3);
      float inK = step(0.0, k) * step(k, 1.0);
      k = clamp(k, 0.0, 1.0);
      float bend = k * k * 0.35 * uOrganic / cnt;
      float slot = fract(rot * cnt + bend * cnt) - 0.5;
      float ang = abs(slot) / cnt * TAU * d;
      float prof = pow(clamp(sin(3.14159 * k), 0.0, 1.0), 0.6);
      float wt = w * 0.5 * prof * (1.0 - k * b.y * 0.4);
      m = band(ang + rag * w * 0.2 * prof, wt) * inK * mix(1.0, 1.0 - b.y * 0.6, k);
      halo = exp(-max(ang - wt, 0.0) / max(w * 1.5, 1e-3)) * inK * prof * (1.0 - k);
    } else if (type < 2.5) {
      float slot = fract(rot * cnt) - 0.5;
      vec2 q = vec2(slot / cnt * TAU * rr, d - rr);
      float pulse = 0.75 + 0.5 * sin(uTime * 6.0 + floor(rot * cnt) * 1.7);
      m = band(length(q), w * drawK * mix(1.0, pulse, uOrganic)) * (1.0 - outK);
      halo = exp(-max(length(q) - w, 0.0) / max(w * 2.0, 1e-3)) * (1.0 - outK);
    } else if (type < 3.5) {
      // the faint ring: broken into a dashed, wavering line rather than a perfect circle
      float brk = mix(1.0, smoothstep(0.25, 0.45, vnoise(vec2(th * 18.0 + fi, uTime * 0.7))), uOrganic);
      float dd = abs(d - rr * drawK) + rag * w * 0.8;
      m = band(dd, w) * (1.0 - outK) * brk;
      halo = exp(-max(dd - w, 0.0) / max(w * 4.0, 1e-3)) * (1.0 - outK) * brk;
    } else if (type < 4.5) {
      // petals: flame-like leaves with a soft heart and a bright outline, edges licked by noise
      float slot = (fract(rot * cnt) - 0.5) / cnt * TAU;
      float k = clamp((d - rr * 0.25) / max(rr * 0.75 * drawK, 1e-3), 0.0, 1.0);
      float lean = (k * k) * 0.25 * uOrganic / cnt * TAU;
      float half_ = w * sin(k * PI) * (1.0 - outK * 0.6) * (1.0 + rag * 0.4);
      float x = abs(slot - lean) * d;
      float inP = band(x, half_) * step(rr * 0.25, d) * step(k, 0.999);
      float edgeP = inP * (1.0 - band(x, half_ * 0.6));
      m = mix(inP, inP * 0.35 + edgeP, uOrganic) * mix(1.0, 1.0 - b.y, k);
      halo = exp(-max(x - half_, 0.0) / max(w * 1.5, 1e-3)) * step(rr * 0.25, d) * step(k, 0.999) * 0.6;
    } else {
      // fill: a soft disc fading toward the centre, mottled like light on the floor
      // the outer edge is a wide soft falloff broken by noise, never a hard disc rim (no flat sticker)
      float en = (fbm(vec2(th * 6.0 + uSeed, uTime * 0.3)) - 0.5) * 0.18 * r * uOrganic;
      m = smoothstep(0.0, r * 0.95, d) * (1.0 - smoothstep(r * 0.5, r * 1.05, d + en)) * drawK * (1.0 - outK);
      m = pow(m, 1.0 + b.y * 2.0) * mix(1.0, 0.55 + 0.9 * fbm(p * 3.0 + uSeed + uTime * 0.2), uOrganic);
      // a fill is LIGHT on the floor, never a painted disc: it is added, not laid over the ground
      vec3 fc = mix(uMain, uCore, smoothstep(0.4, 1.0, tone));
      FL += fc * m * c.y * 0.55;
      continue;
    }
    m *= c.y;
    H = max(H, halo * c.y * 0.45 * uOrganic);
    vec3 lc = mix(mix(uDeep, uMain, smoothstep(0.0, 0.5, tone)), uCore, smoothstep(0.5, 1.0, tone));
    float nA = A + m * (1.0 - A);
    col = (lc * m + col * A * (1.0 - m)) / max(nA, 1e-4);
    A = nA;
  }
  // the halo glows under the lines in the main colour (so lines never look drawn with a ruler); it
  // is added light too
  FL += uMain * H * (1.0 - A) * 0.6;
  // nothing reaches the quad's own edge (wide halos used to show its square outline)
  float qe = 1.0 - smoothstep(0.86, 0.99, d);
  A *= qe; FL *= qe;
  if (A + dot(FL, vec3(0.333)) < 0.003) discard;
  { float Lg = dot(col, vec3(0.299, 0.587, 0.114)); col *= 1.0 + (uGlowMul - 1.0) * smoothstep(0.62, 0.95, Lg); }
  // premultiplied "light over": the lines add their colour and only partly cover the floor (uCover),
  // fills and halos only add light. A circle can never read as a flat sticker on the ground.
  gl_FragColor = vec4((col * A + FL) * uI, A * uCover * uI);
  #include <colorspace_fragment>
}`;

/** Global circle style: organic 0 = clean vector lines … 1 = brush strokes with glow and wobble. */
export const CIRCLE_STYLE = {
  organic: 1, cover: 0.55, mode: 'soft',
  // The `petals` layer: lens-shaped leaves pointing out from the centre. They read as flower petals or leaves
  // lying on the floor, not as light, and the game wants none of them, so they are stripped from every circle it
  // draws — presets and hand-written layer lists alike. `vfx.kit.petals` turns them back on.
  petals: false,
};
// mode: 'soft' (default) draws every circle as a smoky ring of light on the floor: no arcs, ticks,
// petals or dots, nothing that reads as a vector drawing. 'designed' keeps the layered arcs.
// 'off' hides ground circles entirely. A call can force one with { mode }.

const SOFT_FRAG = /* glsl */ `
${STYLE_GLSL}
uniform float uTime, uDraw, uOut, uI, uSeed, uR, uW, uFillA, uSpin, uGlowMul;
uniform vec3 uCore, uMain, uDeep;
varying vec2 vUv;
${NOISE_GLSL}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float d = length(p), th = atan(p.y, p.x);
  float drawK = 1.0 - pow(1.0 - clamp(uDraw, 0.0, 1.0), 3.0);
  float R = uR * mix(0.6, 1.0, drawK);
  // a ring of light with smoke in it: radius and width breathe with noise that flows round it
  // noise sampled on the circle itself (cos, sin), so it never shows a seam where the angle wraps
  float a1 = th + uTime * uSpin * 1.5, a2 = th - uTime * uSpin * 2.2;
  float n1 = fbm(vec2(cos(a1), sin(a1)) * 1.6 + vec2(uSeed, d * 3.0 - uTime * 0.5));
  float n2 = fbm(vec2(cos(a2), sin(a2)) * 3.6 + vec2(uSeed * 1.7 + d * 5.0, uTime * 0.3));
  float w = uW * (0.55 + 1.0 * n1);
  float x = (d - R - (n2 - 0.5) * uW * 1.4) / max(w, 1e-3);
  float ring = exp(-x * x * 1.4) * (0.45 + 0.75 * n1);
  // wisps curling off it, in and out
  float wisp = smoothstep(0.55, 0.9, n2) * exp(-abs(d - R) / max(uW * 2.2, 1e-3)) * 0.55;
  // a soft mottled pool of light inside (only when the circle had a fill)
  float fill = uFillA * (1.0 - smoothstep(R * 0.4, R * 1.05, d)) * smoothstep(0.0, R * 0.5, d) * (0.45 + 0.8 * fbm(p * 2.4 + uSeed + uTime * 0.12));
  float L = (ring + wisp) * (1.0 - uOut * uOut) * drawK;
  fill *= (1.0 - uOut) * drawK;
  float qe = 1.0 - smoothstep(0.84, 0.99, d);
  L *= qe; fill *= qe;
  vec3 col = mix(uDeep, uMain, smoothstep(0.05, 0.5, L));
  col = mix(col, uCore, smoothstep(0.65, 1.1, L));
  { float Lg = dot(col, vec3(0.299, 0.587, 0.114)); col *= 1.0 + (uGlowMul - 1.0) * smoothstep(0.62, 0.95, Lg); }
  vec3 light = (col * L + uMain * fill) * uI;
  if (dot(light, vec3(0.333)) < 0.002) discard;
  gl_FragColor = vec4(light, L * 0.22 * uI);
  #include <colorspace_fragment>
}`;

export const CIRCLES = {
  /** Shock from a hit or slam: three tapered arcs + a faint thin ring, all expanding. */
  shock: [
    { type: 'arcs', r: 0.92, w: 0.035, count: 3, span: 0.62, taper: 0.85, spin: 0.15 },
    { type: 'arcs', r: 0.78, w: 0.018, count: 2, span: 0.5, taper: 0.9, spin: -0.2, tone: 0.5, phase: 0.3 },
    { type: 'ring', r: 0.92, w: 0.008, tone: 0.3, alpha: 0.45 },
  ],
  /** Power-up under the feet: soft fill, petals, ticks, counter-spinning tapered arcs. */
  power: [
    { type: 'fill', r: 0.7, taper: 0.6, tone: 0.2, alpha: 0.16 },
    { type: 'petals', r: 0.62, w: 0.05, count: 8, taper: 0.7, tone: 0.45, alpha: 0.55, spin: 0.05, delay: 0.25 },
    { type: 'ring', r: 0.66, w: 0.006, tone: 0.6, alpha: 0.7 },
    { type: 'ticks', r: 0.7, w: 0.012, count: 36, taper: 0.8, tone: 0.5, alpha: 0.7, spin: -0.04, delay: 0.35 },
    { type: 'arcs', r: 0.86, w: 0.03, count: 3, span: 0.55, taper: 0.9, spin: 0.35, tone: 0.85, delay: 0.1 },
    { type: 'arcs', r: 0.94, w: 0.012, count: 4, span: 0.4, taper: 0.9, spin: -0.5, tone: 0.6, delay: 0.2 },
    { type: 'dots', r: 0.78, w: 0.014, count: 12, span: 0, tone: 0.9, spin: 0.35, alpha: 0.9, delay: 0.45 },
  ],
  /** Aura under the character: quiet, slow, never a plain ring. */
  aura: [
    { type: 'fill', r: 0.8, taper: 0.8, tone: 0.2, alpha: 0.16 },
    { type: 'arcs', r: 0.82, w: 0.022, count: 2, span: 0.42, taper: 0.9, spin: 0.12, tone: 0.75 },
    { type: 'arcs', r: 0.68, w: 0.01, count: 3, span: 0.3, taper: 0.9, spin: -0.18, tone: 0.5, alpha: 0.7 },
    { type: 'ticks', r: 0.9, w: 0.01, count: 24, taper: 0.9, tone: 0.5, alpha: 0.45, spin: 0.03 },
  ],
  /** Crit / combo finisher: short arcs bursting outward with radial ticks. */
  crit: [
    { type: 'arcs', r: 0.9, w: 0.04, count: 6, span: 0.38, taper: 0.9, spin: 0.6, tone: 0.9 },
    { type: 'ticks', r: 0.55, w: 0.02, count: 16, taper: 0.9, tone: 0.8, alpha: 0.9, spin: -0.1 },
    { type: 'ring', r: 0.5, w: 0.008, tone: 0.6, alpha: 0.5 },
  ],
  /** Wind-up under an attack (anticipation): arcs drawing in toward the centre. */
  charge: [
    { type: 'arcs', r: 0.88, w: 0.022, count: 4, span: 0.5, taper: 0.9, spin: -0.6, tone: 0.7 },
    { type: 'ticks', r: 0.62, w: 0.012, count: 20, taper: 0.9, tone: 0.5, alpha: 0.7, spin: 0.2 },
    { type: 'fill', r: 0.6, taper: 0.7, tone: 0.2, alpha: 0.2 },
  ],
};

const GEO = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const col3 = (pal, k) => (pal.hex ? new THREE.Color(pal.hex[k]) : new THREE.Color(...pal[k]));

/**
 * A designed circle on the floor.
 *   radius   metres, or [r0, r1] to grow/shrink over its life
 *   draw     seconds to draw in · out: seconds to retract at the end · dur: total (Infinity = until release())
 *   follow   Object3D to stay under (e.g. the character root)
 * Returns { u, mesh, release(), pulse(k) }.
 */
/** The layers a circle draws: a call's own list, or the preset's, with the leaf shapes (`petals`) dropped unless
 *  CIRCLE_STYLE.petals says otherwise. One place, so no preset and no hand-written list can smuggle one in. */
export function circleLayers(preset, layers) {
  return (layers ?? CIRCLES[preset] ?? []).filter((l) => CIRCLE_STYLE.petals || l.type !== 'petals');
}

export function circleFx(vfx, pal, p, { preset = 'shock', layers, radius = 2, draw = 0.12, out = 0.2, dur = 0.5, intensity = 1, spin = 1, follow = null, ease = (k) => 1 - Math.pow(1 - k, 3), y = 0.014, glow = 1.2, organic = CIRCLE_STYLE.organic, cover = CIRCLE_STYLE.cover, mode = CIRCLE_STYLE.mode } = {}) {
  const L = circleLayers(preset, layers).slice(0, MAX);
  const soft = mode !== 'designed';
  if (mode === 'off') intensity = 0;
  const uA = [], uB = [], uC = [];
  for (let i = 0; i < MAX; i++) {
    const l = L[i] ?? {};
    uA.push(new THREE.Vector4(T[l.type] ?? 0, l.r ?? 0.9, l.w ?? 0.02, l.count ?? 1));
    uB.push(new THREE.Vector4(l.span ?? 0.5, l.taper ?? 0.8, (l.spin ?? 0) * spin, l.phase ?? Math.random()));
    uC.push(new THREE.Vector4(l.tone ?? 0.6, l.alpha ?? 1, l.delay ?? 0, l.dir ?? 1));
  }
  const u = {
    uA: { value: uA }, uB: { value: uB }, uC: { value: uC }, uN: { value: L.length },
    uTime: { value: 0 }, uDraw: { value: 0 }, uOut: { value: 0 }, uI: { value: intensity }, uSeed: { value: Math.random() * 10 },
    uCore: { value: col3(pal, 'core') }, uMain: { value: col3(pal, 'main') }, uDeep: { value: col3(pal, 'deep') },
    uGlowMul: { value: glow }, uOrganic: { value: organic }, uCover: { value: cover }, ...STYLE,
  };
  if (soft) {
    // the soft ring sits where the circle's outermost line was; a fill becomes a pool of light
    const lines = L.filter((l) => l.type !== 'fill');
    const fillL = L.find((l) => l.type === 'fill');
    u.uR = { value: Math.min(0.86, Math.max(0.3, ...lines.map((l) => l.r ?? 0.9))) };
    u.uW = { value: Math.min(0.16, 0.05 + Math.max(0, ...lines.map((l) => l.w ?? 0.02)) * 1.4) };
    u.uFillA = { value: fillL ? (fillL.alpha ?? 0.2) * 1.4 : 0 };
    u.uSpin = { value: (lines.reduce((a, l) => a + (l.spin ?? 0), 0) / Math.max(1, lines.length)) * spin + 0.05 };
  }
  const mesh = new THREE.Mesh(GEO, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: soft ? SOFT_FRAG : FRAG, uniforms: u, transparent: true, premultipliedAlpha: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  mesh.renderOrder = 6;
  mesh.frustumCulled = false;
  const [r0, r1] = Array.isArray(radius) ? radius : [radius, radius];
  mesh.position.set(p.x, y, p.z);
  mesh.scale.setScalar(r0 * 2);
  vfx.scene.add(mesh);
  let t = 0, releasing = -1, pulse = 0;
  const h = {
    u, mesh, gain: 1,
    release() { if (releasing < 0) releasing = 0; },
    pulse(k = 1) { pulse = Math.max(pulse, k); },
  };
  vfx.add({
    update(dt) {
      t += dt;
      u.uTime.value += dt * (1 + pulse * 3);
      pulse = Math.max(0, pulse - dt * 3);
      if (follow) { follow.getWorldPosition(mesh.position); mesh.position.y = y; }
      if (Number.isFinite(dur)) {
        const k = Math.min(1, t / dur);
        mesh.scale.setScalar((r0 + (r1 - r0) * ease(k)) * 2);
        if (t > dur - out && releasing < 0) releasing = 0;
      }
      u.uDraw.value = Math.min(1, t / Math.max(draw, 1e-3));
      u.uI.value = (intensity || 1) * h.gain * (1 + pulse * 0.8);
      mesh.visible = u.uI.value > 0.002;
      if (releasing >= 0) {
        releasing += dt;
        u.uOut.value = Math.min(1, releasing / Math.max(out, 1e-3));
        if (u.uOut.value >= 1) {
          mesh.removeFromParent();
          mesh.material.dispose();
          return false;
        }
      }
      return true;
    },
  });
  return h;
}
