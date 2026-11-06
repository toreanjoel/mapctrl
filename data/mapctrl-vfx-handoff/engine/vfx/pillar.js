import * as THREE from 'three';
import { NOISE_GLSL } from './shaders.js';
import { STYLE } from './style.js';

// Anime aura cylinders: open cylinders that rise from the feet. Brightest at the base and
// tapering to nothing toward the top (opacity taper), brighter at their silhouette edges than
// their face (so they read as a shell of light, not a tube), with streak lines that run up
// them, each one tapered (bright head, transparent tail). A short wide one expanding out
// from the feet is the "foot wave"; a tall narrow one is the power pillar or the aura.
// dark: the body is near-black with a coloured rim and streaks (for the dark element).

const VERT = /* glsl */ `
uniform float uTime, uWave;
varying vec2 vUv;
varying float vEdge;
varying vec3 vWP;
void main() {
  vUv = uv;
  // the shell waves: its radius breathes along the height and around, so it never reads as a rigid tube
  float wv = sin(uv.y * 9.0 - uTime * 3.0 + uv.x * 12.566) * 0.5 + sin(uv.y * 4.0 + uTime * 1.7 - uv.x * 6.283) * 0.5;
  vec3 pos = position + normal * wv * uWave * 0.22 * (0.3 + uv.y);
  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vWP = wp.xyz;
  // the silhouette edge measured AROUND the vertical axis (horizontal view only): from a high
  // top-down camera every point of a cylinder faces away from the eye, so a plain fresnel would
  // light the whole shell and a tall pillar would read as a giant bright ring
  vec3 wn = mat3(modelMatrix) * normal;
  vec2 rn = normalize(wn.xz + vec2(1e-5, 0.0)), rv = normalize(cameraPosition.xz - wp.xz + vec2(1e-5, 0.0));
  vEdge = 1.0 - abs(dot(rn, rv));
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const FRAG = /* glsl */ `
uniform float uTime, uI, uH, uOut, uN, uSpeed, uTaper, uDark, uSeed, uBody, uLen;
uniform vec3 uCore, uMain, uDeep;
varying vec2 vUv;
varying float vEdge;
varying vec3 vWP;
${NOISE_GLSL}
float aaw(float x) { return max(fwidth(x) * 0.8, 1e-4); }
void main() {
  float y = vUv.y;
  if (y > uH) discard;
  float topFade = 1.0 - smoothstep(uH - 0.3, uH, y);
  // anything that rises close to a top-down camera fades before it can fill the screen
  float nearCam = smoothstep(3.5, 7.5, length(cameraPosition - vWP));
  float taper = pow(max(1.0 - y, 0.0), uTaper);
  // streaks: one per column, each with its own speed, length and phase
  float cx = vUv.x * uN;
  float id = floor(cx), fx = fract(cx) - 0.5;
  float h1 = hash11(id * 1.37 + uSeed), h2 = hash11(id * 4.11 + uSeed), h3 = hash11(id * 7.9 + uSeed);
  float len = uLen * (0.5 + 0.8 * h2);
  float s = fract(y * 0.6 - uTime * uSpeed * (0.7 + 0.6 * h1) + h3);
  float u = clamp(s / len, 0.0, 1.0);
  float on = step(s, len) * step(0.35, h3 + 0.3);
  // the head of a streak is bright but rounds off to a point; the tail fades: no square ends
  float headK = smoothstep(1.0, 0.8, u);
  float wS = 0.12 * (0.4 + 0.6 * u) * (0.35 + 0.65 * headK);
  float streak = (1.0 - smoothstep(wS - aaw(fx) - 0.02, wS + aaw(fx) + 0.02, abs(fx))) * on * pow(u, 1.5) * headK;
  // body: faint face, bright silhouette, a crisp line at the base
  float edge = smoothstep(0.35, 0.95, vEdge);
  // the silhouette edge is broken into flowing strokes by noise, so it never reads as two ruler lines
  float brk = 0.45 + 0.75 * vnoise(vec2(vUv.x * 9.0 + uSeed, y * 5.0 - uTime * 2.2));
  float body = (0.08 + 0.9 * edge * edge * brk) * uBody;
  // where the shell meets the floor: a soft glowing contact, broken by noise (never a ruler line)
  // (a soft glow, broken into pieces by noise and faint: a bright base ring reads as a hard white
  // ellipse from a top-down camera)
  float baseLine = (1.0 - smoothstep(0.0, 0.045, y)) * smoothstep(0.35, 0.75, vnoise(vec2(vUv.x * 18.0 + uSeed, uTime * 1.5))) * 0.45;
  float a = max(body * taper, streak * taper * 0.95);
  a *= smoothstep(0.0, 0.05, y) * 0.75 + 0.25; // soft contact with the floor
  a = max(a, baseLine * 0.7);
  a *= topFade * nearCam;
  // leaving: erode from the top down with a noisy edge
  float n = fbm(vec2(vUv.x * 9.0 + uSeed, y * 3.0 - uTime));
  a *= 1.0 - smoothstep(-0.05, 0.05, uOut * 1.3 - (1.0 - y) - (n - 0.5) * 0.3);
  vec3 col = mix(uCore, uMain, smoothstep(0.0, 0.45, y));
  col = mix(col, uDeep, smoothstep(0.5, 1.0, y));
  col = mix(col, uCore, streak * 0.7 + baseLine);
  if (uDark > 0.5) {
    // dark: a black-violet body, the colour only on the rim and streaks
    vec3 bodyC = uDeep * 0.25;
    col = mix(bodyC, uMain, clamp(edge * 0.8 + streak + baseLine, 0.0, 1.0));
    col = mix(col, uCore, streak * 0.5);
    a = max(a, (0.25 + 0.5 * edge) * taper * topFade * uBody);
  }
  a *= uI;
  if (a < 0.003) discard;
  gl_FragColor = vec4(col, min(a, 1.0));
  #include <colorspace_fragment>
}`;

const GEO = new THREE.CylinderGeometry(1, 1, 1, 48, 1, true).translate(0, 0.5, 0);
const col3 = (pal, k) => (pal.hex ? new THREE.Color(pal.hex[k]) : new THREE.Color(...pal[k]));

/**
 * pillar(vfx, pal, p, opts)
 *   radius [r0, r1] and height [h0, h1] over `grow` seconds (ease out), then hold, then `out` seconds of erosion
 *   dur Infinity → stays until release() (an aura); follow keeps it under an object
 *   streaks: count · speed: rise speed · len: streak length (0..1) · taper: opacity falloff power up the cylinder
 *   body: face/rim strength · dark: black body, coloured rim
 */
export function pillar(vfx, pal, p, { radius = [0.4, 0.7], height = [0.2, 2.6], grow = 0.14, dur = 0.8, out = 0.3, follow = null, streaks = 18, speed = 1.6, len = 0.35, taper = 1.6, intensity = 1, body = 1, dark = false, flare = 0, wave = 1 } = {}) {
  const u = {
    uTime: { value: Math.random() * 10 }, uI: { value: intensity }, uH: { value: 1 }, uOut: { value: 0 }, uN: { value: streaks }, uSpeed: { value: speed },
    uTaper: { value: taper }, uDark: { value: dark ? 1 : 0 }, uWave: { value: STYLE.uLoose.value * wave }, uSeed: { value: Math.random() * 10 }, uBody: { value: body }, uLen: { value: len },
    uCore: { value: col3(pal, 'core') }, uMain: { value: col3(pal, 'main') }, uDeep: { value: col3(pal, 'deep') },
  };
  const mesh = new THREE.Mesh(GEO, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: dark ? THREE.NormalBlending : THREE.AdditiveBlending }));
  mesh.renderOrder = 20;
  mesh.frustumCulled = false;
  mesh.position.copy(p);
  vfx.scene.add(mesh);
  const [r0, r1] = Array.isArray(radius) ? radius : [radius, radius];
  const [h0, h1] = Array.isArray(height) ? height : [height, height];
  let t = 0, leaving = -1, pulse = flare;
  const h = { u, mesh, gain: 1, release() { if (leaving < 0) leaving = 0; }, pulse(k = 1) { pulse = Math.max(pulse, k); } };
  vfx.add({
    update(dt) {
      t += dt;
      pulse = Math.max(0, pulse - dt * 2.5);
      u.uTime.value += dt * (1 + pulse * 2);
      if (follow) follow.getWorldPosition(mesh.position).setY(p.y ?? 0);
      const g = 1 - Math.pow(1 - Math.min(1, t / Math.max(grow, 1e-3)), 3);
      const r = r0 + (r1 - r0) * g, hh = h0 + (h1 - h0) * g;
      mesh.scale.set(r * (1 + pulse * 0.15), hh * (1 + pulse * 0.25), r * (1 + pulse * 0.15));
      u.uI.value = (intensity || 1) * h.gain * (1 + pulse * 1.2);
      mesh.visible = u.uI.value > 0.002;
      if (Number.isFinite(dur) && t > dur - out && leaving < 0) leaving = 0;
      if (leaving >= 0) {
        leaving += dt;
        u.uOut.value = Math.min(1, leaving / Math.max(out, 1e-3));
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

// Guard dome: a see-through shell over a character. Bright rim at its silhouette, a band of
// light that scans up it, opacity tapering toward the top; flashes when struck (pulse).
const DOME_FRAG = /* glsl */ `
uniform float uTime, uI, uOut, uScan;
uniform vec3 uCore, uMain, uDeep;
varying vec2 vUv;
varying float vEdge;
varying vec3 vWP;
void main() {
  float y = vUv.y;                     // 1 at the pole, 0.5 at the rim on a hemisphere
  float h = clamp((y - 0.5) * 2.0, 0.0, 1.0);   // 0 base → 1 top
  float edge = smoothstep(0.45, 0.98, vEdge);
  // light bands running up (uScan 1, a scan) or DOWN (uScan -1, a shield settling), soft-edged
  float ph = fract(h - uTime * 0.6 * uScan);
  float scan = 1.0 - smoothstep(0.0, 0.06, abs(ph - 0.5) - 0.44);
  scan = max(scan, (1.0 - smoothstep(0.0, 0.05, abs(fract(h * 2.0 - uTime * 0.9 * uScan) - 0.5) - 0.46)) * step(uScan, 0.0) * 0.6);
  // a see-through shell: only its silhouette and the light bands hold colour; where it meets the
  // floor it is a faint, noise-broken line (from a top-down camera a bright base reads as a flat disc)
  float brk = 0.55 + 0.45 * sin(vUv.x * 31.4 + h * 5.0 - uTime * 2.0) * sin(vUv.x * 12.6 - h * 3.0 + uTime * 1.3);
  float base = (1.0 - smoothstep(0.0, 0.06, h)) * 0.25 * brk;
  float a = (0.005 + 0.5 * edge * edge * edge) * (1.0 - h * 0.5) * min(brk, 1.0) + scan * 0.16 * (1.0 - h) + base;
  a *= (1.0 - uOut) * uI;
  vec3 col = mix(uDeep, uMain, 0.6 + 0.4 * edge);
  col = mix(col, uCore, scan * 0.4 + base * 0.6);
  if (a < 0.003) discard;
  gl_FragColor = vec4(col, min(a, 1.0));
  #include <colorspace_fragment>
}`;
const DOME_GEO = new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2);
// a dome is a sphere: its silhouette is the 3D fresnel from any view
const DOME_VERT = /* glsl */ `
varying vec2 vUv;
varying float vEdge;
varying vec3 vWP;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWP = wp.xyz;
  vec3 n = normalize(mat3(modelMatrix) * normal);
  vEdge = 1.0 - abs(dot(n, normalize(cameraPosition - wp.xyz)));
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
export function domeFx(vfx, pal, follow, { radius = 0.9, intensity = 0.8, scan = 1 } = {}) {
  const u = { uTime: { value: 0 }, uI: { value: 0 }, uOut: { value: 0 }, uScan: { value: scan }, uWave: { value: STYLE.uLoose.value * 0.3 }, uCore: { value: col3(pal, 'core') }, uMain: { value: col3(pal, 'main') }, uDeep: { value: col3(pal, 'deep') } };
  const mesh = new THREE.Mesh(DOME_GEO, new THREE.ShaderMaterial({ vertexShader: DOME_VERT, fragmentShader: DOME_FRAG, uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  mesh.renderOrder = 19;
  mesh.frustumCulled = false;
  vfx.scene.add(mesh);
  let t = 0, leaving = -1, pulse = 1;
  const h = { mesh, release() { if (leaving < 0) leaving = 0; }, pulse(k = 1) { pulse = Math.max(pulse, k); }, stop() { h.release(); } };
  vfx.add({
    update(dt) {
      t += dt;
      pulse = Math.max(0, pulse - dt * 3);
      u.uTime.value = t;
      follow.getWorldPosition(mesh.position).setY(0);
      const g = 1 - Math.pow(1 - Math.min(1, t / 0.15), 3);
      mesh.scale.setScalar(radius * (0.6 + 0.4 * g) * (1 + pulse * 0.08));
      u.uI.value = intensity * g * (1 + pulse * 1.5);
      if (leaving >= 0) {
        leaving += dt;
        u.uOut.value = Math.min(1, leaving / 0.25);
        mesh.scale.multiplyScalar(1 + leaving * 0.8);
        if (u.uOut.value >= 1) { mesh.removeFromParent(); mesh.material.dispose(); return false; }
      }
      return true;
    },
  });
  return h;
}
