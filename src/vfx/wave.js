// wave.js: a body of water standing on an arc round a point — the tidal special's wave. A lathe sheet whose
// cross-section is a wave (a back slope up to the crest, a lip curling over in front), shaded as water (colour from how
// deep the eye looks into it, bumped normals, Fresnel sky, the crest back-lit, lace foam flowing up it): deep at the
// foot, clear and lit through the face, a broken band of foam riding the crest, blotchy foam patches sliding up the
// face, the top edge torn, the two ends tapering off into spray rather than stopping square. Never streaks: every
// noise here is round (isotropic), so nothing reads as lines.
//
//   const w = waterWave(pal, { half });  scene.add(w.mesh);  w.mesh.position.copy(o);
//   w.set(d, h);   the crest d metres out, h metres tall
//   w.u.uTime.value = t;   w.u.uLean.value = -0.3..0.8 (the top behind / ahead of the foot)
//   the break, each 0..1: w.u.uCurl (the lip rolls over), uFall (the body drops), uWash (a thin sheet running out)
//   w.u.uErode.value = 0..1.3 (coming apart)
import * as THREE from 'three';
import { NOISE_GLSL } from './shaders.js';
import { STYLE, STYLE_GLSL } from './style.js';

// The sheet is never moved as one rigid piece. In the lathe's own units (crest at radius 1, height 1):
//   swells run along the crest, so its height and how far it reaches change from place to place and keep moving;
//   uLean pushes the top ahead of the foot (negative: a low swell leaning back, positive: a face tipping over);
//   uCurl bends the upper sheet over itself like a strip being rolled, tightest at the lip, so the lip arcs forward
//     and points down (a plunging breaker), never a flat board swinging on a hinge;
//   uFall drops the whole body under its own weight, the curled lip landing ahead of the foot;
//   uWash flattens what is left into a thin sloshing sheet running out over the floor.
const VERT = /* glsl */ `
uniform float uTime, uArc, uSeed, uLean, uCurl, uFall, uWash;
varying vec2 vUv; varying vec3 vP;
${NOISE_GLSL}
void main() {
  vUv = uv;
  vec3 p = position;
  float r = length(p.xz);
  vec2 dir = p.xz / max(r, 1e-4);
  float v = uv.y, s = uv.x * uArc;
  float sw = 0.55 * sin(s * 1.25 - uTime * 3.2 + uSeed) + 0.45 * sin(s * 0.6 + uTime * 1.9 + uSeed * 1.7);
  float ends = smoothstep(0.0, 1.6, min(uv.x, 1.0 - uv.x) * uArc);
  float hk = (1.0 + 0.18 * sw) * mix(0.5, 1.0, ends);
  float y = p.y * hk;
  r += (uLean * (1.0 + 0.35 * sw) * 0.4 + 0.05 * sw) * v * v;
  // the surface is never smooth: lumps of water climbing the face, and the lip thrown up in uneven tongues
  float bump = fbm(vec2(s * 0.9 + uSeed, v * 3.0 - uTime * 2.2)) - 0.5;
  r += bump * 0.1 * (0.3 + v);
  y += bump * 0.06 * v;
  float lipK = smoothstep(0.7, 1.0, v), tongue = fbm(vec2(s * 2.2 + uSeed * 1.3, uTime * 1.6)) - 0.5;
  y += tongue * 0.3 * lipK;
  r += tongue * 0.14 * lipK;
  // the curl: above the bend the sheet is laid round a circle of curvature k, so a point h up the strip goes to
  // ((1 - cos kh) / k, sin(kh) / k): the lip rolls forward and over, the face below it stays a face
  float y0 = 0.4 * hk, h = max(y - y0, 0.0);
  float k = max(uCurl * (5.2 + 1.2 * sw), 1e-3);
  r += (1.0 - cos(k * h)) / k;
  y = min(y, y0) + sin(k * h) / k;
  // the fall: everything comes down, the high parts the furthest, and it is thrown forward as it drops
  y *= 1.0 - 0.88 * uFall;
  r += uFall * (0.12 + 0.3 * v);
  // the wash: a thin sheet sloshing as it runs out ahead, its surface rocking
  float slosh = 0.5 + 0.5 * sin(s * 2.1 - uTime * 7.0 + v * 5.0 + uSeed) * sin(s * 0.9 + uTime * 4.3);
  y = mix(y, (0.02 + 0.07 * v * slosh) * hk, uWash);
  r += uWash * (0.1 + 0.4 * v) * (1.0 + 0.2 * sw);
  y = max(y, 0.012);
  p = vec3(dir.x * r, y, dir.y * r);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vP = mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
${STYLE_GLSL}
uniform float uTime, uErode, uSeed, uArc, uI, uWash;
uniform vec3 uCore, uMain, uDeep;
varying vec2 vUv; varying vec3 vP;
${NOISE_GLSL}
void main() {
  // x round the arc in metres-ish, y up the profile 0 (foot) .. 1 (lip)
  float x = vUv.x * uArc, y = vUv.y;
  vec2 q = vec2(x * 1.4, y * 2.2);
  // water sliding up the face: domain-warped, round noise (no direction to it but the flow)
  vec2 w = vec2(fbm(q * 0.8 + vec2(uSeed, -uTime * 0.6)), fbm(q * 0.8 + vec2(uSeed + 5.2, -uTime * 0.7)));
  float n = fbm(q + w * 1.6 + vec2(0.0, -uTime * 1.1));
  float big = fbm(q * 0.45 + vec2(uSeed * 0.3, -uTime * 0.35));

  // the silhouette: the lip torn by noise, the ends of the arc tapering in a ragged curve, the sheet eroding on break
  float ends = min(vUv.x, 1.0 - vUv.x) * uArc;
  // the lip is torn into moving fingers of water, not a clean edge
  float tear = fbm(vec2(x * 3.5 + uSeed, y * 4.0 - uTime * 2.5));
  float top = 0.9 + (big - 0.5) * 0.2 + (tear - 0.5) * 0.26 - smoothstep(1.4, 0.0, ends) * 0.55;
  float cut = top - y;
  float a = smoothstep(0.0, 0.04, cut);
  a *= smoothstep(-0.05, 0.35, ends + (n - 0.5) * 0.5);
  a *= smoothstep(uErode * 1.1, uErode * 1.1 + 0.08, (1.0 - y) * 0.6 + n * 0.55);
  // high up the sheet thins and opens into holes, the way a thrown sheet of water breaks up before it lands
  a *= smoothstep(0.2, 0.36, n + (1.0 - y) * 0.75);

  // The surface: the bent sheet's own normal, roughened per pixel by moving lumps (bump mapping off the screen
  // derivatives of a height field), so light breaks up across the face the way it does on real water.
  vec3 dpx = dFdx(vP), dpy = dFdy(vP);
  vec3 N = normalize(cross(dpx, dpy));
  vec3 V = normalize(-vP);
  if (dot(N, V) < 0.0) N = -N;
  float hb = fbm(q * 2.6 + w * 0.8 + vec2(0.0, -uTime * 1.6)) * 0.6 + n * 0.4;
  vec3 r1 = cross(dpy, N), r2 = cross(N, dpx);
  float det = dot(dpx, r1);
  vec3 grad = sign(det) * (dFdx(hb) * r1 + dFdy(hb) * r2);
  N = normalize(abs(det) * N - grad * 0.9 * (1.0 - 0.6 * uWash));
  float NV = clamp(dot(N, V), 0.0, 1.0);
  vec3 L = normalize(vec3(0.2, 0.9, 0.35));

  // How much water the eye looks through: thick at the foot, thin at the crest and lip, thicker seen edge-on.
  // The colour is what survives that depth (Beer): clear and light through the thin crest, dark and deep low down.
  float thick = mix(1.6, 0.25, smoothstep(0.0, 0.95, y)) * mix(1.0, 0.35, uWash) / max(NV, 0.3);
  thick *= mix(0.75, 1.25, big);
  float trans = exp(-thick * 1.5);
  vec3 col = mix(uDeep, mix(uMain, uCore, 0.35), trans);
  // light carried through the body: lit bands rolling inside it (ridged noise), brightest where it is thin
  float caus = pow(1.0 - abs(fbm(q * 1.8 + w * 1.2 + vec2(uTime * 0.4, -uTime * 1.3)) * 2.0 - 1.0), 6.0);
  col += uCore * caus * trans * 0.45;
  // the sun behind the crest: light through the thin top lit up like glass (wrapped toward the normal)
  float back = pow(clamp(dot(-V, normalize(-L + N * 0.5)) * 0.5 + 0.5, 0.0, 1.0), 3.0);
  col += mix(uMain, uCore, 0.7) * back * smoothstep(0.45, 0.95, y) * (0.35 + 0.65 * trans) * 0.6;
  // the face lit from above-front in two soft steps (the kit's cel look), the hollow under the lip darker
  float lit = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
  col *= mix(0.72, 1.12, aaStep(0.45, lit) * 0.6 + lit * 0.4);
  // the sky off the surface (Fresnel): grazing faces turn to a pale mirror, facing ones you see into
  float F = 0.03 + 0.97 * pow(1.0 - NV, 5.0);
  vec3 sky = mix(uCore, vec3(0.92, 0.97, 1.0), 0.5);
  col = mix(col, sky, F * 0.55);
  // a sharp glint off each lump that catches the light
  float spec = pow(clamp(dot(N, normalize(L + V)), 0.0, 1.0), 70.0);
  col += vec3(1.0) * aaStep(0.35, spec) * 0.55;

  // Foam: lace (the net of white a breaking wave carries, ridges of noise carried up the face with the water),
  // gathering toward the crest, a broken band riding the lip, and white water in patches as it runs out.
  vec2 fq = q * 1.7 + w * 1.4 + vec2(0.0, -uTime * 1.5);
  float lace = 1.0 - abs(fbm(fq) * 2.0 - 1.0);
  lace = max(lace, 1.0 - abs(fbm(fq * 1.9 + 4.1) * 2.0 - 1.0) * 1.2);
  float foamFace = aaStep(0.86 - 0.22 * smoothstep(0.35, 0.9, y), lace) * smoothstep(0.2, 0.65, y);
  foamFace = max(foamFace * 0.85, smoothstep(0.64, 0.74, n + y * 0.18) * smoothstep(0.3, 0.7, y) * 0.7);
  float band = smoothstep(0.16, 0.0, cut) * smoothstep(0.35, 0.6, n + 0.15);
  float foam = max(foamFace, band);
  foam = max(foam, uWash * max(aaStep(0.8, lace), smoothstep(0.45, 0.62, n)) * 0.85);
  vec3 white = mix(uCore, vec3(1.0), 0.6) * mix(0.82, 1.05, lit);
  col = mix(col, white, foam);

  // Seen-through: where the body is thin and faces the eye it is clear (alpha from the same depth), the
  // foam always opaque, the rim a little brighter so it reads as a sheet with thickness, not a flat card.
  col += uCore * (1.0 - NV) * 0.12;
  float body = mix(0.42, 0.92, 1.0 - trans) * mix(0.75, 1.1, n) * mix(0.55, 1.0, smoothstep(0.0, 0.3, y) + F);
  body *= 1.0 - 0.45 * uWash;
  a *= clamp(max(body, foam), 0.0, 1.0) * uI;
  if (a < 0.01) discard;
  { float Lg = dot(col, vec3(0.299, 0.587, 0.114)); col *= 1.0 + (uGlow - 1.0) * smoothstep(0.62, 0.95, Lg); }
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;

// back slope up to the crest, the lip curling over in front (x is the radius at d = 1, y the height at h = 1)
const PROFILE = [[0.72, 0], [0.8, 0.18], [0.88, 0.45], [0.95, 0.75], [1.0, 0.94], [1.05, 1.0], [1.1, 0.93], [1.13, 0.78]];

/** The water sheet, spanning `half` radians each side of `dir` (a THREE.Vector3 on the floor). */
export function waterWave(pal, { dir, half = 0.55 } = {}) {
  const th = Math.atan2(dir.x, dir.z);
  const curve = new THREE.SplineCurve(PROFILE.map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.LatheGeometry(curve.getPoints(32), 96, th - half, 2 * half);
  // the lathe's uv runs u round the arc and v up the profile, which is what the shader wants
  const u = {
    ...STYLE,
    uTime: { value: 0 }, uErode: { value: 0 }, uSeed: { value: Math.random() * 30 }, uArc: { value: 6 }, uI: { value: 1 }, uLean: { value: 0 }, uCurl: { value: 0 }, uFall: { value: 0 }, uWash: { value: 0 },
    uCore: { value: new THREE.Color(pal.hex.core) }, uMain: { value: new THREE.Color(pal.hex.main) }, uDeep: { value: new THREE.Color(pal.hex.deep) },
  };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  mesh.renderOrder = 18;
  mesh.frustumCulled = false;
  return {
    mesh, u,
    // the crest `d` metres out and `h` tall; the noise keeps its size in metres as the arc widens
    set(d, h) { mesh.scale.set(d, h, d); u.uArc.value = Math.max(1, 2 * half * d); },
    dispose() { mesh.removeFromParent(); geo.dispose(); mesh.material.dispose(); },
  };
}
