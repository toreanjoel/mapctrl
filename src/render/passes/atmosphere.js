// Atmosphere, in one shader: haze by depth, then two volumetric cones marched over the fogged frame.
// The scene target's depth texture turns into view distance, the frame fades toward the room's fog
// colour over a near/far range set by one density value, and the key light and the brazier each throw
// a cone that post.js budgets the step count for. This replaces the built-in THREE.Fog, which stage.js
// no longer attaches, so the whole look is tunable from CFG.

import * as THREE from 'three';
import { CFG } from '../../config.js';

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
    float apex = smoothstep(0.0, reach * ${ATMOSPHERE_APEX_FRACTION}, along);
    return edge * edge * (1.0 - along / reach) * apex;
  }

  // Smooth, cheap, and drifting with time: the cone's edges move instead of sitting still.
  float atmosphereNoise(vec3 point, float scale, float t) {
    float a = sin(point.x * scale + t);
    float b = sin(point.y * scale * 1.31 - t * 0.7);
    float c = sin(point.z * scale * 0.93 + t * 0.53);
    return 0.55 + 0.45 * a * b * c;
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
      fog = clamp((span - fogNear) / max(fogFar - fogNear, 0.001), 0.0, 1.0);
    }
    vec3 result = mix(color.rgb, fogColor, fog);

    if (keyStrength > 0.0 || brazierStrength > 0.0) {
      vec3 ray = atmosphereRay(vUv);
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
export function atmosphereFogAmount(distance, density) {
  const { near, far } = atmosphereFogRange(density);
  if (!(far > near)) return 0;
  return Math.min(1, Math.max(0, (distance - near) / (far - near)));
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

export function createAtmospherePass() {
  const uniforms = {
    tColor: { value: null },
    tDepth: { value: null },
    fogColor: { value: new THREE.Color(CFG.room.fogColor) },
    fogNear: { value: 0 },
    fogFar: { value: 1 },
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
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: atmosphereVertex,
    fragmentShader: atmosphereFragment,
    depthTest: false,
    depthWrite: false,
  });

  // No haze and no cone is no pass at all: skipped whole rather than drawn as a no-op.
  function enabled() {
    return Number(CFG.room.fogDensity) > 0 || atmosphereShaftActive();
  }

  function bind({ color, depth }) {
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

  return { name: 'atmosphere', material, uniforms, bind, update, enabled, setSteps };
}
