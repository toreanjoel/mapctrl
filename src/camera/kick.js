// Kick: a knock to the camera that springs back. Shake is noise — it says "something hit"; a kick has a
// direction — the frame jolts back from a shot's facing and lunges toward where a hit landed, then
// settles. A stiff spring with a little less than critical damping, so it overshoots once and is still.

import * as THREE from 'three';

export function createKick({ stiffness = 140, damping = 17 } = {}) {
  const offset = new THREE.Vector3();
  const velocity = new THREE.Vector3();

  // An impulse in metres a second: the spring turns it into a jolt of a few centimetres.
  function add(x, y, z) {
    velocity.x += x;
    velocity.y += y;
    velocity.z += z;
  }

  // Sub-stepped so a long frame cannot launch the spring past where it should settle.
  function update(dt) {
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / steps;
    for (let i = 0; i < steps; i += 1) {
      velocity.x += (-stiffness * offset.x - damping * velocity.x) * h;
      velocity.y += (-stiffness * offset.y - damping * velocity.y) * h;
      velocity.z += (-stiffness * offset.z - damping * velocity.z) * h;
      offset.addScaledVector(velocity, h);
    }
    return offset;
  }

  return { add, update, offset };
}
