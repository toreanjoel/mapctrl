// Cel shading: one shared 2–3 band toon ramp for every material in the scene.

import * as THREE from 'three';
import { CFG } from '../config.js';

let ramp = null;

export function toonRamp() {
  if (ramp) return ramp;
  const bands = CFG.toon.bands;
  const data = new Uint8Array(bands.map((value) => Math.round(value * 255)));
  ramp = new THREE.DataTexture(data, bands.length, 1, THREE.RedFormat);
  ramp.minFilter = THREE.NearestFilter;
  ramp.magFilter = THREE.NearestFilter;
  ramp.generateMipmaps = false;
  ramp.needsUpdate = true;
  return ramp;
}

export function toonMaterial(color, options = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonRamp(), ...options });
}

export function teamMaterial(color) {
  return toonMaterial(color, {
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.35,
  });
}
