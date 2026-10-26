import * as THREE from 'three';

/**
 * Foliage lighting extras. Point uSunDir at your key light (direction TOWARD the light,
 * world space) and copy its color into uSunColor every frame or whenever it changes.
 */
export const foliageUniforms = {
  uSunDir: { value: new THREE.Vector3(-0.45, 0.55, -0.7).normalize() },
  uSunColor: { value: new THREE.Color(1, 1, 1) },
  uTranslucency: { value: 0.9 },  // backlit glow through leaves
  uFoliageAmbient: { value: 0.05 }, // keeps canopy cores from going pitch black
};

const DECL = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uTranslucency;
uniform float uFoliageAmbient;
`;

/**
 * Leaves: light leaking through the canopy when you look toward the light,
 * strongest on the side facing away from it.
 */
export const leafLight = {
  key: 'leafLight',
  apply(shader) {
    Object.assign(shader.uniforms, foliageUniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${DECL}`)
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        {
          vec3 V = normalize( vViewPosition );
          vec3 Lv = normalize( ( viewMatrix * vec4( uSunDir, 0.0 ) ).xyz );
          float back = pow( clamp( dot( -V, Lv ) * 0.5 + 0.5, 0.0, 1.0 ), 3.0 );
          float thin = 0.45 + 0.55 * ( 1.0 - clamp( dot( normal, Lv ), 0.0, 1.0 ) );
          outgoingLight += diffuseColor.rgb * uSunColor * ( back * thin * uTranslucency );
          outgoingLight += diffuseColor.rgb * uFoliageAmbient;
        }
        #include <opaque_fragment>`
      );
  },
};

/** Grass: same idea, but only the tips glow. Use after grassWind (needs vTip). */
export const grassLight = {
  key: 'grassLight',
  apply(shader) {
    Object.assign(shader.uniforms, foliageUniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${DECL}`)
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        {
          vec3 V = normalize( vViewPosition );
          vec3 Lv = normalize( ( viewMatrix * vec4( uSunDir, 0.0 ) ).xyz );
          float back = pow( clamp( dot( -V, Lv ) * 0.5 + 0.5, 0.0, 1.0 ), 4.0 );
          outgoingLight += diffuseColor.rgb * uSunColor * ( back * vTip * vTip * uTranslucency * 0.6 );
          outgoingLight += diffuseColor.rgb * uFoliageAmbient * 0.6;
        }
        #include <opaque_fragment>`
      );
  },
};
