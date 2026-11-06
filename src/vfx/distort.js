import * as THREE from 'three';
import { fx, SPACE } from './space.js';

// Light bending: a screen-space distortion pass (add it to the composer after bloom).
//   vfx.distort(pos, { radius, strength, dur })            – a shockwave ring that refracts the
//        scene as it expands, with a slight colour split (light bending) at its crest
//   vfx.distort(pos, { radius, strength: -k, dur, well: true }) – a gravity well: the image is
//        pinched in toward the point (implosions, black holes, pulls)
// Up to 8 at once. Positions are world space; the pass projects them every frame.

const MAX = 8;
export const DistortShader = {
  uniforms: {
    tDiffuse: { value: null },
    uN: { value: 0 },
    uD: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) },  // x, y (uv), radius (uv, y-units), strength
    uE: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) },  // progress 0..1, well (0/1), split
    // how much the floor is foreshortened at each one: its ring's height on screen over its width (1 = facing)
    uQ: { value: new Array(MAX).fill(1) },
    uAspect: { value: 1 },
    uTint: { value: new THREE.Vector3(0.75, 0.85, 1.25) },
    // screen grade (vfx.grade): saturation, contrast, brightness, tint, vignette, fade, keep-effects
    uGSat: { value: 1 }, uGCon: { value: 1 }, uGBri: { value: 0 }, uGTint: { value: new THREE.Vector3(1, 1, 1) },
    uGVig: { value: 0 }, uGKeep: { value: 0 }, uGFade: { value: 0 }, uGFadeC: { value: new THREE.Vector3(0, 0, 0) },
    // effect mask (renderEffectMask): where the effects are, so a grade keeps even translucent
    // effects (sweeps, smoke, glows) in colour, not only the bright ones
    tMask: { value: null }, uMaskOn: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse;
uniform int uN;
uniform vec4 uD[${MAX}];
uniform vec4 uE[${MAX}];
uniform float uQ[${MAX}];
uniform float uAspect;
uniform vec3 uTint;
uniform float uGSat, uGCon, uGBri, uGVig, uGKeep, uGFade, uMaskOn;
uniform vec3 uGTint, uGFadeC;
uniform sampler2D tMask;
varying vec2 vUv;
void main() {
  vec2 off = vec2(0.0);
  float split = 0.0, desat = 0.0;
  for (int i = 0; i < ${MAX}; i++) {
    if (i >= uN) break;
    vec4 d = uD[i], e = uE[i];
    // a ring lies on the floor: squashed by the floor's foreshortening, so it leans with the ground instead of
    // being a circle stuck to the screen (uQ is 1 for a well, which hangs in the air and reads as a sphere)
    float sq = max(uQ[i], 0.05);
    vec2 q = (vUv - d.xy) * vec2(uAspect, 1.0 / sq);
    float r = length(q);
    vec2 dir = r > 1e-5 ? q / r * vec2(1.0, sq) : vec2(0.0);
    if (e.w > 0.5) {
      // space-time pulse: the world loses its colour where time stopped, the light bending a little at the
      // crest. No colour split on it: the pass sees the frame as a flat picture, so a split reads as a
      // rainbow-edged bubble stuck to the screen instead of something happening in an angled room.
      float R = d.z * (1.0 - pow(1.0 - e.x, 2.5));
      float w = d.z * 0.08;
      float x = (r - R) / w;
      float crest = exp(-x * x * 1.5) * x;
      float f = 1.0 - smoothstep(0.6, 1.0, e.x);
      off += dir * crest * d.w * f;
      // a wash that fades out over the whole reach, never a disc with an edge
      desat = max(desat, (1.0 - smoothstep(0.0, R * 1.7, r)) * f * e.z);
    } else if (e.y > 0.5) {
      // gravity well: pull samples outward so the image pinches in toward the centre
      float k = clamp(1.0 - r / max(d.z, 1e-4), 0.0, 1.0);
      off -= dir * d.w * k * k * (0.6 + 0.4 * sin(e.x * 3.14159));
      split += k * (1.0 - k) * 0.45 * e.z; // a faint rainbow fringe where the light bends round it
    } else {
      // shockwave: a refracting crest that expands and weakens
      float R = d.z * (0.15 + 0.85 * (1.0 - pow(1.0 - e.x, 2.0)));
      float w = d.z * 0.16;
      float x = (r - R) / w;
      float crest = exp(-x * x * 2.0) * x;
      float f = (1.0 - e.x);
      off += dir * crest * d.w * f;
      split += abs(crest) * e.z * f;
    }
  }
  off.x /= uAspect;
  vec2 uv = vUv + off;
  split = min(split, 1.2); // overlapping waves never tear the image into RGB
  vec2 sp = off * split * 2.5;
  vec4 c = texture2D(tDiffuse, uv);
  c.r = texture2D(tDiffuse, uv + sp).r;
  c.b = texture2D(tDiffuse, uv - sp).b;
  float L = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  // where the effects are (renderEffectMask): they keep their colour even when see-through
  float mk = 0.0;
  if (uMaskOn > 0.5) {
    vec4 m = texture2D(tMask, vUv);
    mk = smoothstep(0.06, 0.35, dot(sqrt(max(m.rgb, vec3(0.0))), vec3(0.299, 0.587, 0.114)) * 1.6) * smoothstep(0.02, 0.15, m.a) * 0.92;
  }
  // the world drains to grey; the effects keep their colour, so the skill pops against stopped time
  float keep = max(smoothstep(0.45, 0.85, L), mk);
  c.rgb = mix(c.rgb, mix(vec3(L), vec3(L) * uTint, 0.35), clamp(desat, 0.0, 1.0) * (1.0 - keep));
  // GRADE: the world can lose colour and contrast, darken or warm, while the effects themselves
  // (bright or saturated pixels) keep their colour, so a powerful spell pops against a grey world
  {
    // graded in perceptual space (gamma 2): the pass sees linear colour, where a dark floor is
    // near zero and an offset would crush it to black. Brightness is a gain, contrast pivots on mid grey.
    vec3 pc = sqrt(max(c.rgb, vec3(0.0)));
    float L2 = dot(pc, vec3(0.299, 0.587, 0.114));
    float satv = max(pc.r, max(pc.g, pc.b)) - min(pc.r, min(pc.g, pc.b));
    float keepE = max(smoothstep(0.55, 0.9, max(L2, satv * 1.3)), mk) * uGKeep;
    vec3 g = mix(vec3(L2), pc, uGSat);
    g = (g - 0.45) * uGCon + 0.45;
    g *= 1.0 + uGBri * 2.0;
    g *= uGTint;
    g *= 1.0 - uGVig * smoothstep(0.35, 1.15, length(vUv - 0.5) * 1.5);
    g = mix(max(g, vec3(0.0)), pc, keepE);
    g = mix(g, sqrt(uGFadeC), uGFade * (1.0 - keepE * 0.85)); // the effects stay readable through a fade
    c.rgb = g * g;
  }
  gl_FragColor = c;
}`,
};

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _r = new THREE.Vector3(), _f = new THREE.Vector3(), _z = new THREE.Vector3();
/**
 * Render the effects alone (vfx.root) into a small target, so the grade knows where they are and
 * keeps them in colour while the world greys. Call before composer.render() each frame; it only
 * renders while a grade that keeps effects is live. Cost: one extra pass of the effects at ¼ size.
 */
export function renderEffectMask(renderer, vfx, camera, width, height, pass, { scale = 0.25 } = {}) {
  const G = vfx.gradeNow?.();
  const u = pass.uniforms;
  const pulse = (vfx.distortions ?? []).some((d) => d.time);
  if (!vfx.root || (!pulse && !(G && G.keep > 0))) { u.uMaskOn.value = 0; return; }
  const mw = Math.max(1, Math.floor(width * scale)), mh = Math.max(1, Math.floor(height * scale));
  let rt = vfx._maskRT;
  if (!rt) rt = vfx._maskRT = new THREE.WebGLRenderTarget(mw, mh, { type: THREE.HalfFloatType });
  else if (rt.width !== mw || rt.height !== mh) rt.setSize(mw, mh);
  const prev = renderer.getRenderTarget(), cc = renderer.getClearColor(_cc), ca = renderer.getClearAlpha();
  const fq = vfx._flashQuad, fv = fq?.visible;
  if (fq) fq.visible = false; // a full-screen flash is not "an effect here"
  renderer.setRenderTarget(rt);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(vfx.root, camera);
  renderer.setRenderTarget(prev);
  renderer.setClearColor(cc, ca);
  if (fq) fq.visible = fv;
  u.tMask.value = rt.texture;
  u.uMaskOn.value = 1;
}
const _cc = new THREE.Color();

/** Fill the pass uniforms from vfx.distortions for this camera. Call once per frame before rendering. */
export function updateDistortPass(vfx, pass, camera, width, height) {
  const u = pass.uniforms;
  u.uAspect.value = width / Math.max(height, 1);
  const list = vfx.distortions ?? [];
  let n = 0;
  _r.setFromMatrixColumn(camera.matrixWorld, 0); // camera right, for the radius in screen space
  // the camera's forward laid flat on the floor: a step along it shows how short the floor reads on screen
  camera.getWorldDirection(_f).setY(0);
  if (_f.lengthSq() < 1e-6) _f.set(0, 0, -1); else _f.normalize();
  for (const d of list) {
    if (n >= MAX) break;
    _v.copy(d.pos); _v.y += SPACE.y; _v.project(camera);
    if (_v.z > 1) continue;
    _w.copy(d.pos).addScaledVector(_r, d.radius); _w.y += SPACE.y; _w.project(camera);
    const rr = Math.hypot((_w.x - _v.x) * 0.5 * u.uAspect.value, (_w.y - _v.y) * 0.5);
    u.uD.value[n].set(_v.x * 0.5 + 0.5, _v.y * 0.5 + 0.5, rr, d.strength);
    // the ring's depth on screen: half the span between its near and far points along the floor
    _w.copy(d.pos).addScaledVector(_f, d.radius); _w.y += SPACE.y; _w.project(camera);
    _z.copy(d.pos).addScaledVector(_f, -d.radius); _z.y += SPACE.y; _z.project(camera);
    const ry = Math.hypot((_w.x - _z.x) * 0.25 * u.uAspect.value, (_w.y - _z.y) * 0.25);
    u.uQ.value[n] = d.well ? 1 : Math.min(1, Math.max(0.05, ry / Math.max(rr, 1e-5)));
    // a time pulse carries its desaturation in the split slot (the shader reads it as one); anything else carries
    // its colour split, which is 0 unless the caller asked for one
    u.uE.value[n].set(Math.min(1, d.t / d.dur), d.well ? 1 : 0, d.time ? (d.desat ?? 0.85) : (d.split ?? 0), d.time ? 1 : 0);
    n++;
  }
  u.uN.value = n;
  // combine the live grades into one set of uniforms
  const G = vfx.gradeNow?.();
  u.uGSat.value = G?.sat ?? 1; u.uGCon.value = G?.con ?? 1; u.uGBri.value = G?.bri ?? 0;
  u.uGTint.value.set(...(G?.tint ?? [1, 1, 1])); u.uGVig.value = G?.vig ?? 0; u.uGKeep.value = G?.keep ?? 0;
  u.uGFade.value = G?.fade ?? 0; u.uGFadeC.value.set(...(G?.fadeColor ?? [0, 0, 0]));
  pass.enabled = n > 0 || !!G;
}
