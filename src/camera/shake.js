// Trauma screen shake: decays at 1.5 per second, offset scales with trauma squared.

import * as THREE from 'three';
import { CFG } from '../config.js';

function noise(seed) {
  return Math.sin(seed * 12.9898) * 0.6 + Math.sin(seed * 7.233 + 1.7) * 0.4;
}

export function createShake() {
  let trauma = 0;
  let time = 0;
  const offset = new THREE.Vector3();

  function add(amount) {
    trauma = Math.min(1, trauma + amount * CFG.combat.shakeScale);
  }

  // Reused offset vector, already scaled by the Shake scale.
  function update(dt) {
    time += dt;
    trauma = Math.max(0, trauma - CFG.combat.traumaDecay * dt);
    const power = trauma * trauma * CFG.combat.shakeAmplitude;
    offset.set(noise(time * 37.1), noise(time * 23.7) * 0.5, noise(time * 41.3)).multiplyScalar(power);
    return offset;
  }

  return {
    add,
    update,
    get trauma() {
      return trauma;
    },
  };
}
