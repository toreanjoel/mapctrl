import * as THREE from 'three';

/*
 * Height + distance fog. Everything below uFogTop sinks into a brighter "sea of fog",
 * which is what makes a plateau read as high ground. Colours are linear THREE.Colors;
 * mixing happens in output space so it matches the sky shader exactly.
 */
export const fogUniforms = {
  uFogColor: { value: new THREE.Color('#465082') },     // horizon / high fog
  uFogColorLow: { value: new THREE.Color('#3a4374') },  // valley fog, lit by the moon
  uFogGlow: { value: new THREE.Color('#2b2a44') },      // extra brightness toward the moon
  uMoonDir: { value: new THREE.Vector3(-0.45, 0.4, -0.8).normalize() },
  uFogDensity: { value: 0.0034 },
  uFogStart: { value: 40 },
  uFogTop: { value: -3 },
  uFogFalloff: { value: 30 },
  uFogHeightDensity: { value: 0.0045 },
};

export const HEIGHT_FOG_GLSL = /* glsl */ `
uniform vec3 uFogColor;
uniform vec3 uFogColorLow;
uniform vec3 uFogGlow;
uniform vec3 uMoonDir;
uniform float uFogDensity;
uniform float uFogStart;
uniform float uFogTop;
uniform float uFogFalloff;
uniform float uFogHeightDensity;
vec3 hfColorLinear( vec3 dir, float lowness ) {
  vec3 c = mix( uFogColor, uFogColorLow, lowness );
  float g = pow( max( dot( dir, uMoonDir ), 0.0 ), 6.0 );
  return c + uFogGlow * g;
}
vec3 hfColor( vec3 dir, float lowness ) {
  return sRGBTransferOETF( vec4( hfColorLinear( dir, lowness ), 1.0 ) ).rgb;
}
float hfAmount( vec3 wp, out float below ) {
  vec3 d = wp - cameraPosition;
  float dist = length( d );
  float distF = 1.0 - exp( -max( dist - uFogStart, 0.0 ) * uFogDensity );
  below = clamp( ( uFogTop - wp.y ) / uFogFalloff, 0.0, 1.0 );
  float heightF = below * ( 1.0 - exp( -max( dist - uFogStart * 0.5, 0.0 ) * uFogHeightDensity ) );
  return clamp( distF + heightF * ( 1.0 - distF ), 0.0, 1.0 );
}
vec3 applyHeightFog( vec3 col, vec3 wp ) {
  float below;
  float f = hfAmount( wp, below );
  vec3 dir = normalize( wp - cameraPosition );
  return mix( col, hfColor( dir, below ), f );
}
`;

/** Patch for any built-in lit/unlit material. */
export const heightFog = {
  key: 'heightFog',
  apply(shader) {
    Object.assign(shader.uniforms, fogUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFogWP;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvFogWP = ( inverse( viewMatrix ) * mvPosition ).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vFogWP;\n${HEIGHT_FOG_GLSL}`)
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb = applyHeightFog( gl_FragColor.rgb, vFogWP );');
  },
};
