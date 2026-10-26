// The smoke the valley sinks into, on the surfaces themselves.
//
// The fog banks are soft cards lying in the drop; between them, and through them wherever a card thins, a
// tree on the flank or the valley floor showed at full strength, lit, sharp — which is not what smoke does.
// This patch hazes every surface below the summit by how deep it lies and how far off it is, toward the
// fog banks' own colours, so a tree in the valley is in the smoke whether or not a card happens to cover
// it. Deep and far goes almost to the haze colour; the flank just under the lip keeps its rock.
//
// The mix happens before tone mapping, in linear light, so it is right whatever the target's colour space.
// One set of uniforms for every hazed material: the panel's slider moves them all at once.

import * as THREE from 'three';
import { CFG } from '../../config.js';
import { COLORS, shade } from './look.js';

export const hazeUniforms = {
  uHazeHigh: { value: new THREE.Color() },
  uHazeLow: { value: new THREE.Color() },
  // Where the haze starts thickening with depth, and over how many metres it reaches full.
  uHazeTop: { value: -3 },
  uHazeDepth: { value: 32 },
  // Where it starts thickening with distance from the eye, and how fast.
  uHazeStart: { value: 25 },
  uHazeDensity: { value: 0.012 },
  uHazeStrength: { value: 0.85 },
};

// The panel's values into the uniforms. Called once a frame; it is a handful of assignments.
export function syncHaze() {
  const cfg = CFG.hub?.depths ?? {};
  hazeUniforms.uHazeHigh.value.copy(shade(COLORS().fog ?? '#4A5878'));
  hazeUniforms.uHazeLow.value.copy(shade(COLORS().fogLow ?? '#2B3651'));
  hazeUniforms.uHazeStrength.value = Math.min(1, Math.max(0, Number(cfg.haze ?? 0.85)));
}
syncHaze();

const HAZE_GLSL = /* glsl */ `
  uniform vec3 uHazeHigh;
  uniform vec3 uHazeLow;
  uniform float uHazeTop;
  uniform float uHazeDepth;
  uniform float uHazeStart;
  uniform float uHazeDensity;
  uniform float uHazeStrength;
  varying vec3 vHazeWP;
  vec3 hubHaze( vec3 col ) {
    float dist = length( vHazeWP - cameraPosition );
    float far = 1.0 - exp( -max( dist - uHazeStart, 0.0 ) * uHazeDensity );
    float low = smoothstep( uHazeTop, uHazeTop - uHazeDepth, vHazeWP.y );
    float f = 1.0 - ( 1.0 - 0.55 * far ) * ( 1.0 - 0.85 * low );
    return mix( col, mix( uHazeHigh, uHazeLow, low ), clamp( f * uHazeStrength, 0.0, 0.95 ) );
  }
`;

function patch(shader, cap = 0.95) {
  Object.assign(shader.uniforms, hazeUniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vHazeWP;')
    .replace('#include <fog_vertex>', '#include <fog_vertex>\nvHazeWP = ( inverse( viewMatrix ) * mvPosition ).xyz;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${HAZE_GLSL.replace('0.0, 0.95', `0.0, ${cap.toFixed(3)}`)}`)
    .replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = hubHaze( gl_FragColor.rgb );\n#include <tonemapping_fragment>');
}

// The patch in the lab's own mod shape, for createTreeMaterials({ mods }).
export const hazeMod = { key: 'hubHaze', apply: patch };

// Any built-in material, keeping whatever patch it already carries. `cap` is the most the haze may take of
// the surface: the far islands keep their light and dark under it, and the smoke round them does the rest.
export function hazed(material, cap = 0.95) {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before?.call(material, shader, renderer);
    patch(shader, cap);
  };
  const key = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => `${key ? key() : ''}|hubHaze${cap}`;
  material.needsUpdate = true;
  return material;
}
