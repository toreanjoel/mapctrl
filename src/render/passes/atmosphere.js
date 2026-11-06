// Atmosphere, in one shader: haze by depth, then two volumetric cones marched over the fogged frame.
// The scene target's depth texture turns into view distance, the frame fades toward the room's fog
// colour over a near/far range set by one density value, and the key light and the brazier each throw
// a cone that post.js budgets the step count for. This replaces the built-in THREE.Fog, which stage.js
// no longer attaches, so the whole look is tunable from CFG.

import * as THREE from 'three';
import { CFG } from '../../config.js';
import { SMOKE_MASS, SMOKE_SCALE, SMOKE_TOP, smokeDensity, smokeErode } from '../smokePlan.js';
import { smokeStir } from '../smokeStir.js';
import { smokeColumn, smokeColumnBox, smokeColumnOn } from '../smokeColumn.js';
import { SMOKE_EDGE_SAMPLES, smokeEdge } from '../smokeEdge.js';

// How far inside the summit's outline the smoke starts thinning, and where it is gone: it ends on the
// turf, short of the lip, instead of lying out over the drop.
const SMOKE_EDGE_FADE = 3.0;
const SMOKE_EDGE_INSET = 0.6;

export const atmosphereVertex = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// The march runs at most this many samples per pixel; `steps` is the uniform post.js adapts, and it
// is only ever allowed below this bound, never above it.
export const ATMOSPHERE_MAX_STEPS = 32;

// The smoke's own march, through the slab it lies in: CFG.smoke.steps, never above this.
export const SMOKE_MAX_STEPS = 32;

// How far each cone reaches from its emitter by default, in metres: CFG.post.shafts.keyReach and
// .brazierReach override both. The key light starts 25 m out and floods the room; the brazier sits in
// a corner and lifts a short column.
export const ATMOSPHERE_KEY_REACH = 40;
export const ATMOSPHERE_BRAZIER_REACH = 4.6;

// Where a cone stops when it is seen against the background, which has no surface to stop it: far
// enough to cross either emitter's reach and the room behind it.
export const ATMOSPHERE_SKY_REACH = 60;

// The march accumulates brightness in metres of cone crossed, so one unit of strength per metre
// would blow the frame out. This turns the integral into something a 0..1 strength can steer. The
// result is soft-saturated before it reaches the frame, so no setting can clip a shaft to flat white.
export const ATMOSPHERE_SHAFT_SCALE = 0.6;

// A cone is a point at its emitter, and a point drawn in air is a bright dot with a hard edge wherever
// it lands on a wall. The cone fades in over this fraction of its reach instead, so it reads as haze
// gathering away from the source rather than as a beam switched on at a spot.
export const ATMOSPHERE_APEX_FRACTION = 0.15;


export const atmosphereFragment = /* glsl */ `
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform vec3 fogColor;
  uniform float fogNear;
  uniform float fogFar;
  uniform float fogMax;
  uniform float cameraNear;
  uniform float cameraFar;
  uniform mat4 cameraProjectionInverse;
  uniform mat4 cameraWorldMatrix;

  // The key light's shadow map: a sample inside a shadow adds nothing, so the beam is cut by the
  // dummies and the hero instead of being painted over them.
  uniform sampler2D shadowMap;
  uniform mat4 shadowMatrix;
  uniform float shadowStrength;


  uniform int steps;
  uniform float time;
  uniform float shaftScale;

  uniform vec3 keyOrigin;
  uniform vec3 keyAxis;
  uniform vec3 keyColor;
  uniform float keyTan;
  uniform float keyStrength;
  uniform float keyReach;

  uniform vec3 brazierOrigin;
  uniform vec3 brazierAxis;
  uniform vec3 brazierColor;
  uniform float brazierTan;
  uniform float brazierStrength;
  uniform float brazierReach;

  uniform float noiseScale;
  uniform float noiseSpeed;

  // The smoke on the ground: how much of it, how tall the bank is, how big its rolls are and how much
  // finer they are vertically than horizontally, what low end is cut away so it has holes, how fast it
  // crawls (0: not at all), and what colour it takes. It is sampled in world space, so it is fixed to
  // the ground and a body walking through it moves it past them instead of carrying it along.
  uniform float smokeDensity;
  uniform float smokeHeight;
  uniform float smokeScale;
  uniform float smokeVertical;
  uniform float smokeErode;
  uniform float smokeDrift;
  uniform vec3 smokeColor;
  uniform int smokeSteps;
  // What the fight has done to it (render/smokeStir.js): offset in rg around a half, the mass still
  // standing in b, over the box (min x, min z, width, depth) in world metres. The offset decodes
  // against smokeStirReach, and the mass against SMOKE_MASS.
  uniform sampler2D smokeStir;
  uniform vec4 smokeStirBox;
  uniform float smokeStirReach;
  // The platform's outline as radii round the centre (render/smokeEdge.js), and 1 once one is set.
  uniform float smokeEdge[ ${SMOKE_EDGE_SAMPLES} ];
  uniform float smokeEdgeOn;
  // A standing column of the same smoke (render/smokeColumn.js, the tornado): how much, the spine as a curve
  // (foot, mid, top in world xz), its shape (height, foot radius, top radius, bare floor under it), how fast it
  // turns, its colour and density, and the circle it all sits in for the ray test.
  uniform float colOn;
  uniform vec2 colFoot;
  uniform vec2 colMid;
  uniform vec2 colTop;
  uniform vec4 colShape;
  uniform float colSpin;
  uniform vec3 colColor;
  uniform float colDensity;
  uniform vec3 colBox;

  varying vec2 vUv;

  const int ATMOSPHERE_MAX_STEPS = ${ATMOSPHERE_MAX_STEPS};
  const float ATMOSPHERE_SKY_REACH = ${ATMOSPHERE_SKY_REACH.toFixed(1)};

  // The depth texture holds gl_FragCoord.z. Undo the projection to get the view distance: the same
  // depth THREE.Fog measured, so the haze lands where the built-in fog used to.
  float atmosphereViewDepth(float depth) {
    float ndc = depth * 2.0 - 1.0;
    return (2.0 * cameraNear * cameraFar) / (cameraFar + cameraNear - ndc * (cameraFar - cameraNear));
  }

  // The view-space direction of this pixel's ray, scaled so its z is -1: a point at view distance s
  // along it is ray * s, which is exactly what the depth texture reports. Un-projecting the near plane
  // alone gives a point at z = -cameraNear, not a direction: scaling it by -z is what makes the march
  // reach the room instead of stopping a few centimetres in front of the camera.
  vec3 atmosphereRay(vec2 uv) {
    vec4 clip = vec4(uv * 2.0 - 1.0, -1.0, 1.0);
    vec4 view = cameraProjectionInverse * clip;
    vec3 point = view.xyz / view.w;
    return point / max(-point.z, 0.000001);
  }

  // 1 on the cone's axis, falling to 0 at its skin, fading in from the emitter and out over its reach.
  float atmosphereCone(vec3 point, vec3 origin, vec3 axis, float tanAngle, float reach) {
    vec3 delta = point - origin;
    float along = dot(delta, axis);
    if (along <= 0.0 || along >= reach) return 0.0;
    float radius = along * tanAngle;
    float radial = length(delta - axis * along);
    float edge = 1.0 - radial / max(radius, 0.0001);
    if (edge <= 0.0) return 0.0;
    float apex = smoothstep(0.0, reach * ${ATMOSPHERE_APEX_FRACTION.toFixed(4)}, along);
    return edge * edge * (1.0 - along / reach) * apex;
  }

  // Smooth, cheap, and drifting with time: the cone's edges move instead of sitting still.
  float atmosphereNoise(vec3 point, float scale, float t) {
    float a = sin(point.x * scale + t);
    float b = sin(point.y * scale * 1.31 - t * 0.7);
    float c = sin(point.z * scale * 0.93 + t * 0.53);
    return 0.55 + 0.45 * a * b * c;
  }

  // The smoke's own volume: value noise read at (x, y, z) in three octaves, so the smoke has a body
  // with billows, holes and overhangs instead of a pattern on the floor cut off at a height.
  // Hoskins' hash — multiplies and fracts, no sin — and that is what makes a 3D field cost about what
  // the old flat one did. render/smokePlan.js runs the same arithmetic for the check.
  float smokeHash(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float smokeNoise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    vec3 u = f * f * (3.0 - 2.0 * f);
    float x00 = mix(smokeHash(i), smokeHash(i + vec3(1.0, 0.0, 0.0)), u.x);
    float x10 = mix(smokeHash(i + vec3(0.0, 1.0, 0.0)), smokeHash(i + vec3(1.0, 1.0, 0.0)), u.x);
    float x01 = mix(smokeHash(i + vec3(0.0, 0.0, 1.0)), smokeHash(i + vec3(1.0, 0.0, 1.0)), u.x);
    float x11 = mix(smokeHash(i + vec3(0.0, 1.0, 1.0)), smokeHash(i + vec3(1.0, 1.0, 1.0)), u.x);
    return mix(mix(x00, x10, u.y), mix(x01, x11, u.y), u.z);
  }

  float smokeFbm(vec3 p) {
    float n = smokeNoise(p) * 0.5334;
    n += smokeNoise(p * 2.02 + vec3(5.2, 1.3, 9.7)) * 0.2667;
    n += smokeNoise(p * 4.03 + vec3(11.5, 7.7, 3.1)) * 0.2;
    return n;
  }

  // The volume's density at a world point. The stir grid says where the fluid has carried the smoke
  // from and how much mass is still standing there; the field's low end is cut away so what is left
  // is billows with gaps between them, overhangs and thin edges; and the lid rolls with the same
  // field, so the top of the bank is a surface rather than a plane.
  // 1 on the platform, 0 past it: the outline read at this bearing, between its two nearest samples.
  float atmosphereSmokeEdge(vec2 xz) {
    if (smokeEdgeOn <= 0.0) return 1.0;
    float at = fract(atan(xz.y, xz.x) / 6.2831853) * ${SMOKE_EDGE_SAMPLES.toFixed(1)};
    int i0 = int(floor(at)) % ${SMOKE_EDGE_SAMPLES};
    int i1 = (i0 + 1) % ${SMOKE_EDGE_SAMPLES};
    float edge = mix(smokeEdge[i0], smokeEdge[i1], fract(at)) - ${SMOKE_EDGE_INSET.toFixed(2)};
    return 1.0 - smoothstep(edge - ${SMOKE_EDGE_FADE.toFixed(2)}, edge, length(xz));
  }

  float atmosphereSmoke(vec3 world) {
    float lift = max(world.y, 0.0);
    if (lift > smokeHeight * ${SMOKE_TOP.toFixed(2)}) return 0.0;
    float onPlatform = atmosphereSmokeEdge(world.xz);
    if (onPlatform <= 0.0) return 0.0;
    vec4 stir = texture2D(smokeStir, (world.xz - smokeStirBox.xy) / smokeStirBox.zw);
    vec2 carried = (stir.rg * 2.0 - 1.0) * smokeStirReach;
    vec3 p = vec3(world.x - carried.x, lift * smokeVertical, world.z - carried.y) * smokeScale;
    p.x += time * smokeDrift;
    p.z += time * smokeDrift * 0.6;
    float n = smokeFbm(p);
    float shaped = n - smokeErode;
    if (shaped <= 0.0) return 0.0;
    float top = smokeHeight * (0.35 + 1.25 * n);
    float lid = 1.0 - smoothstep(top * 0.55, top, lift);
    return shaped * 1.7 * lid * stir.b * ${SMOKE_MASS.toFixed(1)} * onPlatform;
  }

  // The column's density at a world point: a wall of smoke round a swaying spine, thickest a little inside its
  // radius with a thin fill in the eye, its noise turned round the spine (faster low down) and twisted with height
  // so it winds up in a spiral, and drifting upward. The same fbm as the ground smoke: one smoke, two shapes.
  vec2 colAxis(float k) {
    float a = 1.0 - k;
    return a * a * colFoot + 2.0 * a * k * colMid + k * k * colTop;
  }
  float columnSmoke(vec3 w) {
    float H = colShape.x;
    if (w.y < 0.0 || w.y > H) return 0.0;
    float k = w.y / H;
    vec2 rel = w.xz - colAxis(k);
    float r = colShape.y + (colShape.z - colShape.y) * pow(k, 1.6);
    float d = length(rel);
    if (d > r * 1.9) return 0.0;
    float wall = exp(-pow((d - r * 0.8) / (r * 0.5), 2.0)) + 0.25 * (1.0 - smoothstep(0.0, r, d));
    float ang = time * colSpin * (1.5 - 0.8 * k) + w.y * 0.9;
    float c = cos(ang), s = sin(ang);
    vec2 q = vec2(c * rel.x - s * rel.y, s * rel.x + c * rel.y);
    float n = smokeFbm(vec3(q.x * 1.6, w.y * 0.7 - time * 1.4, q.y * 1.6) + vec3(3.1, 0.0, 7.3));
    float shaped = smoothstep(0.3, 0.7, n);
    // the wind: three lanes winding up round the spine and climbing as they turn, cut nearly clear so the eye sees
    // through the funnel in spiralling gaps, wobbled by the smoke's own noise so no lane is a clean ruled line;
    // between them fine wind streaks run along the same helix (whole multiples of the angle: no seam round the back)
    float th = atan(rel.y, rel.x);
    float lane = th * 3.0 + w.y * 2.6 - time * colSpin * (1.6 - 0.7 * k);
    float band = 0.5 + 0.5 * sin(lane + (n - 0.5) * 2.4);
    float gap = smoothstep(0.66, 0.9, band) * smoothstep(0.0, 0.12, k);
    float streak = 0.5 + 0.5 * sin(lane * 4.0 + (n - 0.5) * 3.0);
    shaped *= (1.0 - 0.9 * gap) * mix(0.55, 1.25, streak * streak);
    float foot = smoothstep(colShape.w, colShape.w + 0.25, w.y);
    float lid = 1.0 - smoothstep(0.84, 1.0, k);
    return wall * shaped * foot * lid * colOn;
  }

  // Whether the key light reaches this point of the beam, as 0 or 1. The shadow map holds depth packed
  // into RGBA, the way three writes it, so the lookup unpacks with the same dot the built-in materials
  // use. Outside the light's box, or with shadows off, everything is lit.
  float atmosphereLit(vec3 viewPoint) {
    if (shadowStrength <= 0.0) return 1.0;
    vec4 coord = shadowMatrix * (cameraWorldMatrix * vec4(viewPoint, 1.0));
    vec3 shadow = coord.xyz / coord.w;
    if (shadow.x < 0.0 || shadow.x > 1.0 || shadow.y < 0.0 || shadow.y > 1.0 || shadow.z < 0.0 || shadow.z > 1.0) {
      return 1.0;
    }
    vec4 packed = texture2D(shadowMap, shadow.xy);
    float stored = dot(packed, vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0));
    float lit = step(shadow.z - 0.0012, stored);
    return mix(1.0, lit, shadowStrength);
  }

  void main() {
    vec4 color = texture2D(tColor, vUv);
    float depth = texture2D(tDepth, vUv).x;
    float fog = 0.0;
    // A drawn pixel ends where its surface is; the background is nothing drawn, so a cone in front of
    // it marches to a fixed distance instead and the beam still shows against the void.
    float span = depth < 1.0 ? atmosphereViewDepth(depth) : ATMOSPHERE_SKY_REACH;
    // Zero density leaves near and far equal, and no fog at all. The background keeps stage.js's colour.
    if (depth < 1.0 && fogFar > fogNear) {
      // Exponential past the near edge and capped under 1: a straight ramp hit full fog at twice the near
      // distance, so everything past the summit's lip — ledge, valley, ridge — came out one flat colour and
      // there was no telling near from far. This keeps thickening with distance and never quite closes.
      fog = fogMax * (1.0 - exp(-max(span - fogNear, 0.0) / max(fogFar - fogNear, 0.001)));
    }
    vec3 result = mix(color.rgb, fogColor, fog);

    vec3 ray = atmosphereRay(vUv);

    if (keyStrength > 0.0 || brazierStrength > 0.0) {
      float key = 0.0;
      float brazier = 0.0;

      if (steps < 8) {
        // Under the floor the march shimmers more than it explains: one additive sample keeps the
        // cone on screen and the frame drawing.
        vec3 mid = ray * span * 0.5;
        float noise = atmosphereNoise(mid, noiseScale, time * noiseSpeed);
        key = atmosphereCone(mid, keyOrigin, keyAxis, keyTan, keyReach) * noise * span * atmosphereLit(mid);
        brazier = atmosphereCone(mid, brazierOrigin, brazierAxis, brazierTan, brazierReach) * noise * span;
      } else {
        float stepSize = span / float(steps);
        // A per-pixel offset breaks the banding that even steps leave behind.
        float jitter = atmosphereNoise(ray * span, noiseScale * 4.0, time * noiseSpeed) * stepSize;
        for (int i = 0; i < ATMOSPHERE_MAX_STEPS; i++) {
          if (i >= steps) break;
          vec3 samplePoint = ray * (float(i) * stepSize + jitter);
          float noise = atmosphereNoise(samplePoint, noiseScale, time * noiseSpeed);
          key += atmosphereCone(samplePoint, keyOrigin, keyAxis, keyTan, keyReach) * noise * stepSize
            * atmosphereLit(samplePoint);
          brazier += atmosphereCone(samplePoint, brazierOrigin, brazierAxis, brazierTan, brazierReach) * noise * stepSize;
        }
      }

      // Soft saturation, not a straight add: however far the ray runs through a cone the light it
      // adds approaches its colour and never clips, so a wide beam cannot turn the floor flat white.
      float keyAmount = 1.0 - exp(-key * keyStrength * shaftScale);
      float brazierAmount = 1.0 - exp(-brazier * brazierStrength * shaftScale);
      result += keyColor * keyAmount + brazierColor * brazierAmount;
    }

    // The smoke goes on last: it is the air nearest the ground, so it hazes the beams rather than glowing
    // through them. It is a volume, so the march composites it front to back — each step laid over what
    // is behind it with its own alpha — instead of summing metres and mixing once at the end. That is
    // what gives it insides: a thin edge in front of a bank reads as a soft veil, the middle of a billow
    // reads dark, and the eye can see into it. It has its own march, through only the slab it lives in,
    // so every step lands in smoke instead of most of them being spent on the air above it.
    if (smokeDensity > 0.0 && smokeSteps > 0) {
      vec3 eye = cameraWorldMatrix[3].xyz;
      vec3 worldRay = mat3(cameraWorldMatrix) * ray;
      float top = smokeHeight * ${SMOKE_TOP.toFixed(2)};
      float enter = 0.0;
      float leave = span;
      if (eye.y > top) enter = worldRay.y < 0.0 ? (eye.y - top) / -worldRay.y : span;
      if (worldRay.y < 0.0) leave = min(leave, eye.y / -worldRay.y);
      if (worldRay.y > 0.0 && eye.y <= top) leave = min(leave, (top - eye.y) / worldRay.y);
      if (leave > enter) {
        float stepSize = (leave - enter) / float(smokeSteps);
        // A fixed per-pixel offset, not a moving one: the smoke is still, and so is its grain.
        float jitter = smokeHash(vec3(gl_FragCoord.xy, 0.37)) * stepSize;
        float trans = 1.0;
        vec3 acc = vec3(0.0);
        for (int i = 0; i < ${SMOKE_MAX_STEPS}; i++) {
          // Once the smoke in front of this step hides almost everything behind it, the rest of the
          // march cannot change the pixel: stopping there is what pays for the extra dimension.
          if (i >= smokeSteps || trans < 0.02) break;
          vec3 at = eye + worldRay * (enter + float(i) * stepSize + jitter);
          float here = atmosphereSmoke(at);
          if (here <= 0.0) continue;
          // The optical depth of this step through the volume, and how much of what is behind it
          // that hides.
          float alpha = 1.0 - exp(-here * smokeDensity * ${SMOKE_SCALE.toFixed(4)} * stepSize);
          // Light from above, and the fact that light does not get into a dense core: thin edges read
          // bright, the middle of a billow reads dark. That is the shading of a cloud, and it costs one
          // mix rather than a second march towards the sun.
          float shade = mix(1.2, 0.62, clamp(here, 0.0, 1.0));
          shade *= mix(0.78, 1.14, clamp(at.y / max(smokeHeight, 0.001), 0.0, 1.0));
          vec3 lit = smokeColor * shade;
          acc += lit * alpha * trans;
          trans *= 1.0 - alpha;
        }
        result = result * trans + acc;
      }
    }

    // The column, marched through only the cylinder it stands in, laid over the ground smoke (it rises out of it)
    if (colOn > 0.0) {
      vec3 eye = cameraWorldMatrix[3].xyz;
      vec3 wr = mat3(cameraWorldMatrix) * ray;
      vec2 oc = eye.xz - colBox.xy;
      float a = dot(wr.xz, wr.xz);
      float b = dot(oc, wr.xz);
      float disc = b * b - a * (dot(oc, oc) - colBox.z * colBox.z);
      if (disc > 0.0 && a > 0.000001) {
        float sq = sqrt(disc);
        float t0 = (-b - sq) / a, t1 = (-b + sq) / a;
        if (abs(wr.y) > 0.00001) {
          float ya = -eye.y / wr.y, yb = (colShape.x - eye.y) / wr.y;
          t0 = max(t0, min(ya, yb));
          t1 = min(t1, max(ya, yb));
        }
        t0 = max(t0, 0.0);
        t1 = min(t1, span);
        if (t1 > t0) {
          const int COL_STEPS = 40;
          float stepSize = (t1 - t0) / float(COL_STEPS);
          float metres = stepSize * length(wr);
          float jitter = smokeHash(vec3(gl_FragCoord.xy, 0.71)) * stepSize;
          float trans = 1.0;
          vec3 acc = vec3(0.0);
          for (int i = 0; i < COL_STEPS; i++) {
            if (trans < 0.02) break;
            vec3 at = eye + wr * (t0 + float(i) * stepSize + jitter);
            float here = columnSmoke(at);
            if (here <= 0.0) continue;
            float alpha = 1.0 - exp(-here * colDensity * metres);
            float shade = mix(1.15, 0.6, clamp(here, 0.0, 1.0)) * mix(0.72, 1.1, clamp(at.y / max(colShape.x, 0.001), 0.0, 1.0));
            acc += colColor * shade * alpha * trans;
            trans *= 1.0 - alpha;
          }
          result = result * trans + acc;
        }
      }
    }

    gl_FragColor = vec4(result, color.a);
  }
`;

// The shader's depth-to-distance step, in JavaScript: window depth in, metres along the camera axis
// out. The same projection inverse, so the checks prove the haze lands where THREE.Fog measured.
export function atmosphereViewDistance(depth, near, far) {
  const ndc = depth * 2 - 1;
  return (2 * near * far) / (far + near - ndc * (far - near));
}

// One density value, two distances: haze starts 1/density metres out and is full at 2/density. The
// default density reproduces phase 1's Fog(38.4, 81.6) from the 24 m room.
export function atmosphereFogRange(density) {
  const value = Number(density) > 0 ? Number(density) : 0;
  if (value === 0) return { near: 0, far: 0 };
  return { near: 1 / value, far: 2 / value };
}

// The shader's fog factor, in JavaScript: the checks and the panel read it without a GL context.
export function atmosphereFogAmount(distance, density, cap = atmosphereFogCap()) {
  const { near, far } = atmosphereFogRange(density);
  if (!(far > near)) return 0;
  return cap * (1 - Math.exp(-Math.max(0, distance - near) / (far - near)));
}

// The most the fog ever covers: past it, the farthest ridge still shows through as a shape.
export function atmosphereFogCap() {
  const value = Number(CFG.room.fogMax);
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.9;
}

// A world point in the camera's space, where the shader marches. A camera matrix is a rotation plus a
// translation, so points carry the translation and directions do not.
export function atmosphereViewPoint(world, matrixWorldInverse) {
  const [x, y, z] = world;
  if (!matrixWorldInverse) return { x, y, z };
  const e = matrixWorldInverse.elements;
  return {
    x: e[0] * x + e[4] * y + e[8] * z + e[12],
    y: e[1] * x + e[5] * y + e[9] * z + e[13],
    z: e[2] * x + e[6] * y + e[10] * z + e[14],
  };
}

export function atmosphereViewDirection(world, matrixWorldInverse) {
  const [x, y, z] = world;
  let dir = { x, y, z };
  if (matrixWorldInverse) {
    const e = matrixWorldInverse.elements;
    dir = {
      x: e[0] * x + e[4] * y + e[8] * z,
      y: e[1] * x + e[5] * y + e[9] * z,
      z: e[2] * x + e[6] * y + e[10] * z,
    };
  }
  const length = Math.hypot(dir.x, dir.y, dir.z) || 1;
  return { x: dir.x / length, y: dir.y / length, z: dir.z / length };
}

// The shader's ray step, in JavaScript: the near-plane point a projection inverse gives back, scaled
// so its z is -1. A sample at view distance s is then ray * s, the distance the depth texture reports.
export function atmosphereRayDirection(viewPoint) {
  const z = Number(viewPoint?.z);
  if (!Number.isFinite(z) || z >= 0) return { x: 0, y: 0, z: -1 };
  const scale = 1 / Math.max(-z, 0.000001);
  return { x: viewPoint.x * scale, y: viewPoint.y * scale, z: -1 };
}

// The shader's cone field in JavaScript: 1 on the axis, 0 outside the skin, fading in from the apex
// and out over the reach.
export function atmosphereConeAmount(point, origin, axis, tanAngle, reach) {
  const dx = point.x - origin.x;
  const dy = point.y - origin.y;
  const dz = point.z - origin.z;
  const along = dx * axis.x + dy * axis.y + dz * axis.z;
  if (along <= 0 || along >= reach) return 0;
  const radius = along * tanAngle;
  const rx = dx - axis.x * along;
  const ry = dy - axis.y * along;
  const rz = dz - axis.z * along;
  const edge = 1 - Math.hypot(rx, ry, rz) / Math.max(radius, 0.0001);
  if (edge <= 0) return 0;
  return edge * edge * (1 - along / reach) * atmosphereSmoothstep(0, reach * ATMOSPHERE_APEX_FRACTION, along);
}

// The shader's smoothstep, in JavaScript, so the checks see the apex fade the frame does.
export function atmosphereSmoothstep(edge0, edge1, x) {
  if (edge1 <= edge0) return x < edge0 ? 0 : 1;
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// The shader's drifting noise, in JavaScript: runs 0.1 to 1, so a cone is never flat.
export function atmosphereNoiseAmount(point, scale, time) {
  const a = Math.sin(point.x * scale + time);
  const b = Math.sin(point.y * scale * 1.31 - time * 0.7);
  const c = Math.sin(point.z * scale * 0.93 + time * 0.53);
  return 0.55 + 0.45 * a * b * c;
}

export function atmosphereShaftStrength(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

// How much of the key light's shadow map the march respects, 0..1, clamped where the pass can read it.
export function atmosphereShadowStrength(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.min(1, Math.max(0, number));
}

// Metres from an emitter to the end of its cone, never behind the emitter itself.
export function atmosphereReach(value, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return Number(fallback) || 0;
  return number;
}

// The brazier's cone axis in world space: up, leaning by tiltDeg towards the aim point on the floor.
// Tilt 0 is a column straight up, which reads as a lamp on a stick and never crosses a fighter; the lean
// is spent towards CFG.post.shafts.brazierAim, so it can point over the dummies rather than over the
// room centre. Aiming at the room centre used to push the beam away from the only things it lights.
export function atmosphereBrazierAxis(position, tiltDeg, aim) {
  const tilt = ((Number(tiltDeg) || 0) * Math.PI) / 180;
  const x = Number(position?.[0]) || 0;
  const z = Number(position?.[2]) || 0;
  const ax = Number(aim?.[0]);
  const az = Number(aim?.[1]);
  const dx = Number.isFinite(ax) ? ax - x : -x;
  const dz = Number.isFinite(az) ? az - z : -z;
  const flat = Math.hypot(dx, dz);
  if (!flat) return [0, 1, 0];
  const lean = Math.sin(tilt);
  return [(dx / flat) * lean, Math.cos(tilt), (dz / flat) * lean];
}

// The shader's soft saturation in JavaScript: the light a beam adds, given how much cone the ray
// crossed. It approaches the colour's own value and never exceeds it, however wide the beam.
export function atmosphereShaftAmount(integral, strength, scale = ATMOSPHERE_SHAFT_SCALE) {
  const light = Math.max(0, Number(integral) || 0) * atmosphereShaftStrength(strength) * (Number(scale) || 0);
  return 1 - Math.exp(-light);
}

// The cone branch runs only while one emitter has strength; with both at zero, fog alone is left.
export function atmosphereShaftActive(shafts = CFG.post?.shafts ?? {}) {
  return atmosphereShaftStrength(shafts.keyStrength) > 0 || atmosphereShaftStrength(shafts.brazierStrength) > 0;
}

// The smoke's numbers — how dense it reads at a given hour, what a ray crossing it covers, and the
// layer's own field — are in render/smokePlan.js, which carries no three.js, so the check in
// .nullrouter/tools/smoke-check.mjs runs the same arithmetic this shader does.

export function createAtmospherePass() {
  const uniforms = {
    tColor: { value: null },
    tDepth: { value: null },
    fogColor: { value: new THREE.Color(CFG.room.fogColor) },
    fogNear: { value: 0 },
    fogFar: { value: 1 },
    fogMax: { value: 0.9 },
    cameraNear: { value: 0.1 },
    cameraFar: { value: 400 },
    cameraProjectionInverse: { value: new THREE.Matrix4() },
    cameraWorldMatrix: { value: new THREE.Matrix4() },
    shadowMap: { value: null },
    shadowMatrix: { value: new THREE.Matrix4() },
    shadowStrength: { value: 0 },
    steps: { value: CFG.post.shafts.steps },
    time: { value: 0 },
    shaftScale: { value: ATMOSPHERE_SHAFT_SCALE },
    keyOrigin: { value: new THREE.Vector3() },
    keyAxis: { value: new THREE.Vector3(0, -1, 0) },
    keyColor: { value: new THREE.Color(CFG.post.shafts.keyColor) },
    keyTan: { value: Math.tan((CFG.post.shafts.keyAngle * Math.PI) / 180) },
    keyStrength: { value: 0 },
    keyReach: { value: CFG.post.shafts.keyReach ?? ATMOSPHERE_KEY_REACH },
    brazierOrigin: { value: new THREE.Vector3() },
    brazierAxis: { value: new THREE.Vector3(0, 1, 0) },
    brazierColor: { value: new THREE.Color(CFG.post.shafts.brazierColor) },
    brazierTan: { value: Math.tan((CFG.post.shafts.brazierAngle * Math.PI) / 180) },
    brazierStrength: { value: 0 },
    brazierReach: { value: CFG.post.shafts.brazierReach ?? ATMOSPHERE_BRAZIER_REACH },
    noiseScale: { value: CFG.post.shafts.noiseScale },
    noiseSpeed: { value: CFG.post.shafts.noiseSpeed },
    smokeDensity: { value: 0 },
    smokeHeight: { value: CFG.smoke.height },
    smokeScale: { value: CFG.smoke.scale },
    smokeVertical: { value: CFG.smoke.vertical },
    smokeErode: { value: smokeErode(CFG.smoke) },
    smokeDrift: { value: CFG.smoke.drift },
    smokeColor: { value: new THREE.Color(CFG.smoke.colour) },
    smokeSteps: { value: 16 },
    smokeStir: { value: null },
    smokeStirBox: { value: new THREE.Vector4(0, 0, 1, 1) },
    smokeStirReach: { value: 3 },
    // The same array the hub writes into, so a rebuilt outline needs no upload step here.
    smokeEdge: { value: smokeEdge.radii },
    smokeEdgeOn: { value: 0 },
    colOn: { value: 0 },
    colFoot: { value: new THREE.Vector2() },
    colMid: { value: new THREE.Vector2() },
    colTop: { value: new THREE.Vector2() },
    colShape: { value: new THREE.Vector4(4, 0.3, 1.2, 0) },
    colSpin: { value: 4 },
    colColor: { value: new THREE.Color() },
    colDensity: { value: 3 },
    colBox: { value: new THREE.Vector3(0, 0, 1) },
  };

  // The stir grid as a texture: bytes, filtered, so a quarter-metre grid reads as a smooth field.
  const stir = smokeStir();
  const stirTexture = new THREE.DataTexture(stir.pack(), stir.cols, stir.rows, THREE.RGBAFormat);
  stirTexture.magFilter = THREE.LinearFilter;
  stirTexture.minFilter = THREE.LinearFilter;
  stirTexture.wrapS = THREE.ClampToEdgeWrapping;
  stirTexture.wrapT = THREE.ClampToEdgeWrapping;
  stirTexture.needsUpdate = true;
  uniforms.smokeStir.value = stirTexture;
  uniforms.smokeStirBox.value.set(...stir.box);
  let stirLive = false;

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: atmosphereVertex,
    fragmentShader: atmosphereFragment,
    depthTest: false,
    depthWrite: false,
  });

  // The march's result, stretched back over the frame. The cones and the haze are the softest thing on
  // screen — no line in them is thinner than a metre of air — so the march runs at half size and this
  // copies it up, which is a quarter of the per-pixel work of marching the full frame.
  const composeUniforms = { tColor: { value: null } };
  const compose = new THREE.ShaderMaterial({
    uniforms: composeUniforms,
    vertexShader: atmosphereVertex,
    fragmentShader: /* glsl */ `
      uniform sampler2D tColor;
      varying vec2 vUv;

      void main() {
        gl_FragColor = texture2D( tColor, vUv );
      }
    `,
    depthTest: false,
    depthWrite: false,
  });

  // Whether the march runs at half size: CFG.render.shaftsHalf, read every frame so the switch in the
  // panel is a live one.
  function halfSize() {
    return CFG.render?.shaftsHalf !== false;
  }

  // The stages post.js draws for this pass: the march, then the stretch when it ran at half size.
  function stages() {
    return halfSize() ? [material, compose] : [material];
  }

  // Where each stage writes: the march's own half-size half-float buffer, then the frame.
  function writes() {
    return halfSize() ? ['march', 'full'] : ['full'];
  }

  // No haze, no cone and no smoke is no pass at all: skipped whole rather than drawn as a no-op.
  function enabled() {
    return Number(CFG.room.fogDensity) > 0 || atmosphereShaftActive() || smokeDensity() > 0 || smokeColumnOn() > 0;
  }

  function bind({ color, depth, stage = 0 }) {
    // Stage 1 reads what stage 0 wrote, which post.js hands over as `color`.
    if (stage > 0) {
      composeUniforms.tColor.value = color;
      return;
    }
    uniforms.tColor.value = color;
    uniforms.tDepth.value = depth;
  }

  // The adaptive count lives in post.js; the pass only wears the number it is handed.
  function setSteps(count) {
    uniforms.steps.value = Math.max(0, Math.round(Number(count) || 0));
  }

  // Read the live values and the camera every frame; the pass never writes CFG.
  function update(camera, time = 0, lights = null) {
    const range = atmosphereFogRange(CFG.room.fogDensity);
    uniforms.fogNear.value = range.near;
    uniforms.fogFar.value = range.far;
    uniforms.fogMax.value = atmosphereFogCap();
    uniforms.fogColor.value.set(CFG.room.fogColor);
    uniforms.time.value = time;

    const shafts = CFG.post.shafts;
    uniforms.keyStrength.value = atmosphereShaftStrength(shafts.keyStrength);
    uniforms.brazierStrength.value = atmosphereShaftStrength(shafts.brazierStrength);
    uniforms.keyColor.value.set(shafts.keyColor);
    uniforms.brazierColor.value.set(shafts.brazierColor);
    uniforms.keyTan.value = Math.tan((Number(shafts.keyAngle) * Math.PI) / 180);
    uniforms.brazierTan.value = Math.tan((Number(shafts.brazierAngle) * Math.PI) / 180);
    uniforms.keyReach.value = atmosphereReach(shafts.keyReach, ATMOSPHERE_KEY_REACH);
    uniforms.brazierReach.value = atmosphereReach(shafts.brazierReach, ATMOSPHERE_BRAZIER_REACH);
    uniforms.noiseScale.value = Number(shafts.noiseScale) || 0;
    uniforms.noiseSpeed.value = Number(shafts.noiseSpeed) || 0;
    uniforms.shadowStrength.value = atmosphereShadowStrength(shafts.shadow);

    // The smoke follows the setting and the hour: off by day when dayScale says so, and its colour and
    // shape read live, so every one of them is a slider that takes effect on the next frame.
    const smoke = CFG.smoke ?? {};
    uniforms.smokeDensity.value = smokeDensity(smoke);
    uniforms.smokeHeight.value = Math.max(0.05, Number(smoke.height) || 1);
    uniforms.smokeScale.value = Number(smoke.scale) || 0;
    uniforms.smokeVertical.value = Math.max(0.05, Number(smoke.vertical) || 1);
    uniforms.smokeErode.value = smokeErode(smoke);
    uniforms.smokeDrift.value = Number(smoke.drift) || 0;
    uniforms.smokeColor.value.set(smoke.colour || '#AEB8C2');

    const col = smokeColumn();
    uniforms.colOn.value = smokeColumnOn();
    if (uniforms.colOn.value > 0) {
      uniforms.colFoot.value.set(...col.foot);
      uniforms.colMid.value.set(...col.mid);
      uniforms.colTop.value.set(...col.top);
      uniforms.colShape.value.set(col.H, col.r0, col.r1, col.lift);
      uniforms.colSpin.value = col.spin;
      uniforms.colColor.value.setRGB(...col.color);
      uniforms.colDensity.value = col.density;
      uniforms.colBox.value.set(...smokeColumnBox());
    }
    uniforms.smokeSteps.value = Math.min(SMOKE_MAX_STEPS, Math.max(0, Math.round(Number(smoke.steps) || 0)));
    uniforms.smokeStirReach.value = stir.reach;
    uniforms.smokeEdgeOn.value = smokeEdge.on;
    // The grid is uploaded while it is moving, and once more as it comes to rest so the last frame of
    // settling is not left standing.
    if (stir.active || stirLive) {
      stir.pack();
      stirTexture.needsUpdate = true;
    }
    stirLive = stir.active;

    // No shadow map yet (the first frame, or a light without castShadow) means nothing blocks a
    // beam; the pass stays on rather than vanishing.
    const shadow = lights?.key?.shadow;
    const map = shadow?.map?.texture ?? null;
    uniforms.shadowMap.value = map;
    if (map && shadow.matrix) uniforms.shadowMatrix.value.copy(shadow.matrix);
    if (!map) uniforms.shadowStrength.value = 0;

    if (!camera) return;
    uniforms.cameraNear.value = camera.near ?? 0.1;
    uniforms.cameraFar.value = camera.far ?? 400;
    if (camera.projectionMatrixInverse) uniforms.cameraProjectionInverse.value = camera.projectionMatrixInverse;
    if (camera.matrixWorld) uniforms.cameraWorldMatrix.value.copy(camera.matrixWorld);

    // Emitters are marched in view space, so their world placement is mapped once a frame here
    // rather than per pixel in the shader.
    const matrix = camera.matrixWorldInverse ?? null;
    const key = CFG.lights.keyPosition;
    uniforms.keyOrigin.value.copy(atmosphereViewPoint(key, matrix));
    uniforms.keyAxis.value.copy(atmosphereViewDirection([-key[0], -key[1], -key[2]], matrix));
    const brazier = shafts.brazierPosition;
    uniforms.brazierOrigin.value.copy(atmosphereViewPoint(brazier, matrix));
    uniforms.brazierAxis.value.copy(
      atmosphereViewDirection(atmosphereBrazierAxis(brazier, shafts.brazierTilt, shafts.brazierAim), matrix),
    );
  }

  return {
    name: 'atmosphere',
    material,
    compose,
    uniforms,
    stages,
    writes,
    bind,
    update,
    enabled,
    setSteps,
    // For the checks and the panel: how much of the frame the march costs, in pixels per pixel.
    get halfSize() {
      return halfSize();
    },
  };
}
