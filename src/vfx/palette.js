import * as THREE from 'three';

// Three tones per element, the way stylized games author them:
//   core – near-white hot center      main – the saturated identity color
//   deep – darker, hue-shifted edge that separates the shape from the ground
// Hex values are sRGB; helpers convert to linear for shaders.

export const PALETTES = {
  azure: { name: 'Azure', core: '#f2fdff', main: '#55d6ff', deep: '#1d4fe0' },
  ember: { name: 'Ember', core: '#fff4dc', main: '#ffa733', deep: '#e0321a' },
  violet: { name: 'Violet', core: '#fbf3ff', main: '#bb86ff', deep: '#5a24d6' },
};

export const DUST = '#bdb3a6';

const _c = new THREE.Color();
/** sRGB hex → linear [r, g, b] for particle gradients. */
export const lin = (hex) => (_c.set(hex), [_c.r, _c.g, _c.b]);
/** sRGB hex → THREE.Color (linear) for uniforms. */
export const col = (hex) => new THREE.Color(hex);

export function resolve(p) {
  return { core: lin(p.core), main: lin(p.main), deep: lin(p.deep), hex: p };
}
