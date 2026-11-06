// Inverted-hull outlines at a constant screen-space width in pixels.
//
// Width, colour and on/off are live: every hull shares one material, so a change is two uniform
// writes and a visibility flag, once, however many hulls the room has.

import * as THREE from 'three';
import { CFG, LOOK_RANGES } from '../config.js';

const outlineHulls = new Set();
let outlineSnapshot = null;

const uniforms = {
  uPx: { value: CFG.outline.px },
  uColor: { value: new THREE.Color(CFG.outline.color) },
  uViewport: { value: new THREE.Vector2(1, 1) },
  uOrtho: { value: 0 },
};

const material = new THREE.ShaderMaterial({
  uniforms,
  side: THREE.BackSide,
  vertexShader: /* glsl */ `
    uniform float uPx;
    uniform vec2 uViewport;
    uniform float uOrtho;

    void main() {
      vec4 view = modelViewMatrix * vec4(position, 1.0);
      vec3 n = normalize(normalMatrix * normal);
      float depth = mix(-view.z, 1.0, uOrtho);
      float scale = 2.0 * depth / (uViewport.y * projectionMatrix[1][1]);
      view.xy += n.xy * uPx * scale;
      gl_Position = projectionMatrix * view;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor;

    void main() {
      gl_FragColor = vec4(uColor, 1.0);
    }
  `,
});

export function setOutlineViewport(width, height) {
  uniforms.uViewport.value.set(width, height);
}

// Orthographic needs a depth-independent width, perspective scales with view depth.
export function setOutlineProjection(isOrtho) {
  uniforms.uOrtho.value = isOrtho ? 1 : 0;
}

// The width slider's range and the shader's clamp are the same numbers.
export function outlinePx(value) {
  const [min, max] = LOOK_RANGES.outline.px;
  const n = Number(value);
  return Math.min(max, Math.max(min, Number.isFinite(n) ? n : min));
}

export function outlineColor(value, fallback) {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
}

export function outlineOn(value) {
  return value !== false && value !== 0 && value !== 'off';
}

// Called once a frame; a guard on the three values means a still panel costs three property reads.
export function outlineSync() {
  const { px, color, on } = CFG.outline;
  const key = `${px}|${color}|${on}`;
  if (key === outlineSnapshot) return false;
  outlineSnapshot = key;
  uniforms.uPx.value = outlinePx(px);
  uniforms.uColor.value.set(outlineColor(color, `#${uniforms.uColor.value.getHexString()}`));
  const visible = outlineOn(on);
  for (const hull of outlineHulls) hull.visible = visible;
  return true;
}

export function addOutline(mesh, side = null) {
  const hull = new THREE.Mesh(mesh.geometry, material);
  hull.visible = outlineOn(CFG.outline.on);
  outlineHulls.add(hull);
  mesh.add(hull);
  if (side) addSeeHull(mesh, side, false);
  return mesh;
}

// The same hull for a skinned body: it is bound to the body's own skeleton, so the outline bends with the
// arms and legs instead of standing in the bind pose. Same uniforms, so it follows the panel the same way.
const skinnedOutlineMaterial = new THREE.ShaderMaterial({
  uniforms,
  side: THREE.BackSide,
  vertexShader: /* glsl */ `
    #include <common>
    #include <skinning_pars_vertex>
    uniform float uPx;
    uniform vec2 uViewport;
    uniform float uOrtho;

    void main() {
      #include <skinbase_vertex>
      #include <begin_vertex>
      #include <beginnormal_vertex>
      #include <skinnormal_vertex>
      #include <skinning_vertex>
      vec4 view = modelViewMatrix * vec4(transformed, 1.0);
      vec3 n = normalize(normalMatrix * objectNormal);
      float depth = mix(-view.z, 1.0, uOrtho);
      float scale = 2.0 * depth / (uViewport.y * projectionMatrix[1][1]);
      view.xy += n.xy * uPx * scale;
      gl_Position = projectionMatrix * view;
    }
  `,
  fragmentShader: material.fragmentShader,
});

export function addSkinnedOutline(mesh, side = null) {
  const hull = new THREE.SkinnedMesh(mesh.geometry, skinnedOutlineMaterial);
  hull.bind(mesh.skeleton, mesh.bindMatrix);
  hull.frustumCulled = false;
  hull.visible = outlineOn(CFG.outline.on);
  outlineHulls.add(hull);
  mesh.add(hull);
  if (side) addSeeHull(mesh, side, true);
  return mesh;
}

// SEEN THROUGH SPELLS. A second hull on every fighter, drawn AFTER the effects (they write no depth, so it lands
// on top of fire, smoke, water and light) in the fighter's side colour: the player warm light, an enemy red. The
// body stays hidden behind walls and other bodies (it still tests depth); only the effects stop hiding it. It is
// on while a special and its aftermath run (room.js `setSeeThrough`), and off otherwise, so the plain outline is
// the look the rest of the time.
const SEE_COLORS = { hero: '#F6EBD2', foe: '#FF4A3D' };
const seeUniforms = { uSee: { value: 0 } };
const seeHulls = new Set();
const seeMaterials = new Map();
function seeMaterial(side, skinned) {
  const key = `${side}|${skinned}`;
  if (!seeMaterials.has(key)) {
    seeMaterials.set(key, new THREE.ShaderMaterial({
      uniforms: { ...uniforms, ...seeUniforms, uPx: { value: 0 }, uSeeColor: { value: new THREE.Color(SEE_COLORS[side] ?? SEE_COLORS.foe) } },
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      vertexShader: (skinned ? skinnedOutlineMaterial : material).vertexShader,
      fragmentShader: /* glsl */ `
        uniform vec3 uSeeColor;
        uniform float uSee;
        void main() { gl_FragColor = vec4(uSeeColor, uSee); }
      `,
    }));
  }
  return seeMaterials.get(key);
}
function addSeeHull(mesh, side, skinned) {
  const mat = seeMaterial(side, skinned);
  const hull = skinned ? new THREE.SkinnedMesh(mesh.geometry, mat) : new THREE.Mesh(mesh.geometry, mat);
  if (skinned) hull.bind(mesh.skeleton, mesh.bindMatrix);
  hull.frustumCulled = false;
  hull.renderOrder = 900;
  hull.visible = false;
  seeHulls.add(hull);
  mesh.add(hull);
}

/** How much the fighters show through effects, 0..1 (0 hides the see-through hulls). */
export function setSeeThrough(amount) {
  const k = Math.max(0, Math.min(1, Number(amount) || 0));
  seeUniforms.uSee.value = 0.9 * k;
  const on = k > 0.01 && outlineOn(CFG.outline.on);
  // a touch wider than the plain outline, so it still reads where it sits over a bright effect
  for (const m of seeMaterials.values()) m.uniforms.uPx.value = outlinePx(CFG.outline.px) * 1.25 + 0.5;
  for (const hull of seeHulls) {
    if (!hull.parent) { seeHulls.delete(hull); continue; }
    hull.visible = on;
  }
}
