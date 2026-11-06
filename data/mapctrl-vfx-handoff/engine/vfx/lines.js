import * as THREE from 'three';

// Thin camera-facing lines between two world points: cut lines through a struck target,
// tracer lines, beams. They always face the camera around their own axis (so they never
// vanish edge-on), taper to points at both ends, and keep a white core.

const VERT = /* glsl */ `
uniform vec3 uA, uB;
uniform float uW, uGrow;
varying vec2 vUv;
void main() {
  vUv = position.xy;
  vec4 a = viewMatrix * vec4(uA, 1.0), b = viewMatrix * vec4(uB, 1.0);
  float x = (position.x + 0.5) * uGrow + (1.0 - uGrow) * 0.5; // grows out from the middle
  vec4 p = mix(a, b, x);
  vec2 d = b.xy - a.xy;
  d = length(d) > 1e-5 ? normalize(d) : vec2(1.0, 0.0);
  vec2 n = vec2(-d.y, d.x);
  float t = 1.0 - pow(abs(position.x * 2.0), 2.5);
  p.xy += n * position.y * uW * t;
  gl_Position = projectionMatrix * p;
}`;
const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uI;
varying vec2 vUv;
void main() {
  // across the width: a soft falloff to nothing at the sides and a hot core, so a line is a
  // stroke of light, never a flat band with hard edges
  float y = abs(vUv.y) * 2.0;
  float c = 1.0 - smoothstep(0.0, 0.45, y);
  float a = 1.0 - smoothstep(0.2, 1.0, y);
  vec3 col = mix(uColor, vec3(1.0), c * 0.8);
  gl_FragColor = vec4(col, uI * a);
  #include <colorspace_fragment>
}`;
const GEO = new THREE.PlaneGeometry(1, 1, 24, 1);

export function line(vfx, a, b, { color = [1, 1, 1], width = 0.04, grow = 0.04, hold = 0.03, fade = 0.1, renderOrder = 30 } = {}) {
  const u = { uA: { value: a.clone() }, uB: { value: b.clone() }, uW: { value: width }, uGrow: { value: 0 }, uColor: { value: new THREE.Color(...color) }, uI: { value: 1 } };
  const m = new THREE.Mesh(GEO, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide }));
  m.frustumCulled = false;
  m.renderOrder = renderOrder;
  vfx.scene.add(m);
  const dur = grow + hold + fade;
  vfx.tween(dur, (k) => {
    const t = k * dur;
    u.uGrow.value = Math.min(1, t / grow);
    const f = Math.max(0, (t - grow - hold) / fade);
    u.uW.value = width * (1 - f * 0.85);
    u.uI.value = 1 - f * f;
  }, () => (m.removeFromParent(), m.material.dispose()));
}

/** Two or three straight cut lines through a struck point along the swing: the cleanest "it cut" read. */
export function cutLines(vfx, p, dir, { color = [1, 1, 1], len = 2.4, width = 0.065, n = 2 } = {}) {
  const d = dir.clone().normalize();
  const side = new THREE.Vector3(-d.z, 0, d.x);
  for (let i = 0; i < n; i++) {
    const o = side.clone().multiplyScalar((i - (n - 1) / 2) * 0.12).add(new THREE.Vector3(0, (Math.random() - 0.5) * 0.1, 0));
    const r = d.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), (Math.random() - 0.5) * 0.12);
    const L = len * (i === 0 ? 1 : 0.65 + Math.random() * 0.2);
    const c = p.clone().add(o).addScaledVector(r, L * 0.1);
    vfx.after(i * 0.015, () => line(vfx, c.clone().addScaledVector(r, -L / 2), c.clone().addScaledVector(r, L / 2), { color: i === 0 ? [1, 1, 1] : color, width: i === 0 ? width : width * 0.6 }));
  }
}
