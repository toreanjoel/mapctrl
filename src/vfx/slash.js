// Team-tinted slash streaks: the full hitbox arc as one light ribbon that fades.

import * as THREE from 'three';
import { CFG } from '../config.js';
import { slashRibbon } from '../render/arc.js';
import { slashMaterial, setSlash } from '../shaders/slash.js';

export function createSlashes(scene) {
  const live = [];

  // The whole cut shows at once as a thin streak, then fades where it was made.
  function spawn({ x, y = 0, z, facing, radius, arc, color, strength = 1 }) {
    const cfg = CFG.vfx.slash;
    if (!cfg.enabled) return;

    const geometry = slashRibbon(radius, radius * cfg.thickness * (0.85 + strength * 0.15), arc);
    const material = slashMaterial(color, cfg.opacity);

    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = cfg.lift + cfg.liftPerStrength * (strength - 1);

    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    pivot.rotation.y = facing;
    pivot.add(mesh);
    scene.add(pivot);

    live.push({ pivot, mesh, life: cfg.life, max: cfg.life });
  }

  function update(dt) {
    for (let i = live.length - 1; i >= 0; i--) {
      const item = live[i];
      item.life -= dt;
      if (item.life <= 0) {
        scene.remove(item.pivot);
        item.mesh.geometry.dispose();
        item.mesh.material.dispose();
        live.splice(i, 1);
        continue;
      }

      const t = 1 - item.life / item.max;
      setSlash(item.mesh.material, (1 - t) * (1 - t));
      item.mesh.scale.setScalar(1 + t * 0.05);
    }
  }

  return { spawn, update };
}
