import * as THREE from 'three';
import { NOISE_GLSL } from '../shaders.js';
import { STYLE, STYLE_GLSL } from '../style.js';
import { CelBolt, jaggedPath } from '../meshes.js';
import { line } from '../lines.js';
import { star } from './elements.js';
import { circleFx } from '../circles.js';
import { fade } from './common.js';
import { ghostOnce } from '../body.js';

// Effects a full game needs beyond hits: telegraph zones in any shape, beams, chain lightning
// between targets, and afterimage ghosts of a moving body. All in the house style: soft
// edges, organic wobble, three tones, light on the floor.

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const col3 = (pal, k) => (pal.hex ? new THREE.Color(pal.hex[k]) : new THREE.Color(...pal[k]));

// ─── Zones: ground areas that telegraph an attack or mark a lasting effect ────────────────
// shape: 'disc' | 'cone' (angle) | 'strip' (length × width, forward) | 'rect' | 'ring' | 'seam' (a pointed lens)
// A zone fills in (draw), waits, then flashes when the attack lands (fire()) and retracts.
const ZONE_VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const ZONE_FRAG = /* glsl */ `
${STYLE_GLSL}
#define PI 3.14159265
uniform float uTime, uShape, uAngle, uAspect, uInner, uZFill, uDraw, uOut, uFire, uI, uSeed;
uniform vec3 uCore, uMain, uDeep;
varying vec2 vUv;
${NOISE_GLSL}
float smax(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(a, b, h) + k * h * (1.0 - h); }
void main() {
  vec2 p = vUv;
  float d, edge; // d: signed distance to the zone edge (inside < 0), edge: 0..1 along the fill direction
  float wob = (fbm(vec2(atan(p.y, p.x) * 2.0 + uSeed, uTime * 0.4)) - 0.5) * 0.05 * uLoose;
  if (uShape < 0.5) { d = length(p) - 1.0 + wob; edge = length(p); }
  else if (uShape < 1.5) {
    // cone: forward is +x
    float r = length(p), a = abs(atan(p.y, p.x));
    // every corner of the cone is rounded (smooth max), so it never shows a sharp angle
    d = smax(r - 1.0 + wob, (a - uAngle * 0.5) * max(r, 0.2), 0.12); edge = r;
    d = smax(d, 0.1 - r, 0.08);
  } else if (uShape < 2.5) {
    // strip / rect: x forward (-1..1 maps 0..length), y across
    // a rounded rectangle (corner radius in the strip's own units), never 90° corners
    float rc = 0.6;
    vec2 q = abs(vec2(p.x, p.y)) - vec2(1.0 - rc * uAspect, 1.0 - rc);
    q.x /= max(uAspect, 1e-3);
    d = (length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - rc) + wob; edge = p.x * 0.5 + 0.5;
  } else if (uShape < 3.5) { float r = length(p); d = max(r - 1.0, uInner - r) + wob; edge = r; }
  else {
    // seam: a lens along +x, pointed at both ends, its edges wavering (a rift, a crack of light)
    float k = p.x * 0.5 + 0.5;
    float hw = pow(clamp(sin(PI * k), 0.0, 1.0), 0.7);
    float wv = (fbm(vec2(p.x * 3.0 + uSeed, uTime * 0.8)) - 0.5) * 0.5 * uLoose;
    d = (abs(p.y - wv * 0.3) - hw) * 0.5 + (fbm(vec2(p.x * 9.0 - uTime * 2.0, p.y + uSeed)) - 0.5) * 0.12;
    edge = k;
  }
  float inside = 1.0 - aaStep(0.0, d);
  // the rim: a soft line of light just inside the (noise-wobbled) edge
  float rim = (1.0 - smoothstep(0.0, 0.055, abs(d + 0.04))) * inside;
  // fill draws in along the edge direction, with a bright moving front
  float front = uDraw * 1.15;
  float filled = inside * (1.0 - aaStep(front, edge));
  float atFront = (1.0 - smoothstep(0.0, 0.1, abs(edge - front))) * step(uDraw, 0.999) * inside;
  // the fill is LIGHT on the floor: strongest toward the rim, faint in the middle, mottled by noise
  // and crossed by slow bands. Never a flat painted disc.
  float toRim = 1.0 - smoothstep(0.0, 0.6, -d);
  float mott = 0.55 + 0.9 * fbm(p * 3.2 + uSeed + vec2(uTime * 0.12, 0.0));
  // slow bands, broken and bent by noise (never evenly spaced rings)
  float bn = fbm(p * 2.2 + uSeed + vec2(0.0, uTime * 0.2));
  float bands = 0.82 + 0.18 * sin((edge * 11.0 + bn * 2.5 - uTime * 2.5) * PI) * smoothstep(0.3, 0.7, bn);
  float fillL = filled * uZFill * (0.2 + 0.8 * toRim) * mott * bands + atFront * 0.55;
  // the fire flash: the whole zone blinks bright, then drains
  fillL = mix(fillL, inside * 1.1, uFire);
  float k = (1.0 - uOut) * uI;
  vec3 lineC = mix(uMain, uCore, 0.55 + 0.45 * uFire);
  vec3 fillC = mix(mix(uDeep, uMain, 0.4 + 0.6 * toRim), uCore, uFire * 0.6 + atFront * 0.5);
  float lineA = rim * 0.9;
  if (lineA + fillL < 0.003) discard;
  // premultiplied "light over": the rim covers a little, the fill mostly adds light
  gl_FragColor = vec4((lineC * lineA + fillC * fillL) * k, min(1.0, lineA * 0.55 + fillL * 0.22) * k);
  #include <colorspace_fragment>
}`;
const ZGEO = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const SHAPE_ID = { disc: 0, cone: 1, strip: 2, rect: 2, ring: 3, seam: 4 };

/**
 * zoneFx(vfx, pal, p, { shape, radius, dir, angle, length, width, inner, draw, hold, fill })
 * Returns { fire(), release(), mesh }. fire() flashes it (the attack lands) and retracts it.
 */
export function zoneFx(vfx, pal, p, { shape = 'disc', radius = 2, dir = V(0, 0, 1), angle = 1.2, length = 4, width = 1.5, inner = 0.6, draw = 0.8, hold = Infinity, fill = 0.35, intensity = 1, y = 0.012 } = {}) {
  const u = { uTime: { value: 0 }, uShape: { value: SHAPE_ID[shape] ?? 0 }, uAngle: { value: angle }, uAspect: { value: 1 }, uInner: { value: inner }, uZFill: { value: fill }, uDraw: { value: 0 }, uOut: { value: 0 }, uFire: { value: 0 }, uI: { value: intensity }, uSeed: { value: Math.random() * 10 }, uCore: { value: col3(pal, 'core') }, uMain: { value: col3(pal, 'main') }, uDeep: { value: col3(pal, 'deep') }, ...STYLE };
  const mesh = new THREE.Mesh(ZGEO, new THREE.ShaderMaterial({ vertexShader: ZONE_VERT, fragmentShader: ZONE_FRAG, uniforms: u, transparent: true, premultipliedAlpha: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  mesh.renderOrder = 5;
  mesh.frustumCulled = false;
  const D = dir.clone().setY(0).normalize();
  mesh.rotation.y = Math.atan2(-D.z, D.x); // the plane's +x (the shape's forward) points along dir
  if (shape === 'strip' || shape === 'rect' || shape === 'seam') {
    mesh.scale.set(length, 1, width);
    u.uAspect.value = width / length;
    mesh.position.copy(p).setY(y).addScaledVector(D, length / 2);
  } else {
    mesh.scale.set(radius * 2, 1, radius * 2);
    mesh.position.copy(p).setY(y);
  }
  vfx.scene.add(mesh);
  let t = 0, fired = -1, leaving = -1;
  const h = {
    mesh, u,
    fire() { if (fired < 0) fired = 0; },
    release() { if (leaving < 0) leaving = 0; },
  };
  vfx.add({
    update(dt) {
      t += dt;
      u.uTime.value = t;
      u.uDraw.value = Math.min(1, t / Math.max(draw, 1e-3));
      if (Number.isFinite(hold) && t > draw + hold && fired < 0) fired = 0;
      if (fired >= 0) {
        fired += dt;
        u.uFire.value = Math.max(0, 1 - fired / 0.12);
        if (fired > 0.12 && leaving < 0) leaving = 0;
      }
      if (leaving >= 0) {
        leaving += dt;
        u.uOut.value = Math.min(1, leaving / 0.25);
        if (u.uOut.value >= 1) { mesh.removeFromParent(); mesh.material.dispose(); return false; }
      }
      return true;
    },
  });
  return h;
}

// ─── Beam: see ../beam.js (body, strands, round caps, muzzle and impact orbs, phases) ──────
export { beam } from '../beam.js';

// ─── Chain lightning between targets ─────────────────────────────────────────────────────
/** chain(vfx, pal, points[], { dur }): forking bolts from point to point, a star at each, re-randomising. */
export function chain(vfx, pal, points, { dur = 0.35, width = 0.06 } = {}) {
  if (points.length < 2) return;
  const bolt = new CelBolt(pal, vfx.scene);
  let t = 0, next = 0;
  points.forEach((p, i) => vfx.after(i * 0.03, () => star(vfx, p.clone(), pal.core, 0.7, 0.08)));
  vfx.add({
    update(dt) {
      t += dt;
      if (t >= next) {
        next = t + 0.045;
        const lines = [];
        for (let i = 0; i < points.length - 1; i++) {
          const a = points[i], b = points[i + 1];
          lines.push({ pts: jaggedPath(a, b, { depth: 4, rough: 0.3 }), width });
          if (Math.random() < 0.6) lines.push({ pts: jaggedPath(a.clone().lerp(b, Math.random()), a.clone().lerp(b, Math.random()).add(V(Math.random() - 0.5, Math.random() * 0.6, Math.random() - 0.5)), { depth: 2, rough: 0.5 }), width: width * 0.5 });
        }
        bolt.set(lines);
        bolt.u.uI.value = Math.random() < 0.2 ? 0.4 : 1;
      }
      if (t < dur) return true;
      bolt.dispose();
      return false;
    },
  });
}

// ─── Afterimage ghosts: translucent copies of a moving body left along its path ──────────
/** ghosts(vfx, pal, obj, { every, life, count, dur }) → { stop() }. Tinted additive copies of obj's meshes. */
export function ghosts(vfx, pal, obj, { every = 0.05, life = 0.3, count = 6, dur = 0.3 } = {}) {
  let t = 0, next = 0, n = 0, on = true;
  vfx.add({
    update(dt) {
      t += dt;
      if (on && t >= next && n < count) { next = t + every; n++; ghostOnce(vfx, pal, obj, { life }); }
      if (t > dur) on = false;
      return on || t < dur + life;
    },
  });
  return { stop: () => (on = false) };
}
