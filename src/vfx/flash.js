// The hit flash: a body's materials take on a colour through their emissive and fade back to their own.

import * as THREE from 'three';

export function createFlash(root) {
  const entries = new Map();

  root.traverse((node) => {
    const material = node.material;
    if (!material?.emissive || entries.has(material)) return;
    entries.set(material, { color: material.emissive.clone(), intensity: material.emissiveIntensity });
  });

  const tint = new THREE.Color();
  let remaining = 0;
  let total = 0;

  // `k` 1 is the full flash colour, 0 the body's own.
  function apply(k) {
    for (const [material, base] of entries) {
      material.emissive.copy(base.color).lerp(tint, k);
      material.emissiveIntensity = base.intensity + (1 - base.intensity) * k;
    }
  }

  function flash(color, seconds) {
    tint.set(color);
    remaining = Math.max(remaining, seconds);
    total = Math.max(remaining, 1e-3);
    apply(1);
  }

  function update(dt) {
    if (remaining <= 0) return;
    remaining -= dt;
    // Held for the first third, then eased out, so even a short flash reads before it goes.
    const t = Math.max(0, remaining) / total;
    apply(Math.min(1, t * 1.5) ** 1.5);
  }

  return { flash, update };
}
