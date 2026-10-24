// Debug arc showing the current move's hitbox, toggled from the Combat feel group.

import * as THREE from 'three';
import { CFG } from '../config.js';
import { arcGeometry } from './arc.js';

export function createHitboxView(scene) {
  const mesh = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({
      color: CFG.combat.hitboxColor,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  mesh.visible = false;
  scene.add(mesh);
  let built = '';

  return {
    show(origin, facing, box, active) {
      if (!CFG.combat.hitboxDisplay || !box) {
        mesh.visible = false;
        return;
      }
      const key = `${box.radius}:${box.arc}`;
      if (key !== built) {
        mesh.geometry.dispose();
        mesh.geometry = arcGeometry(box.radius * 0.94, box.radius, box.arc);
        built = key;
      }
      mesh.position.set(origin.x, (origin.y ?? 0) + 0.04, origin.z);
      mesh.rotation.y = facing;
      mesh.material.opacity = active ? 0.32 : 0.12;
      mesh.visible = true;
    },
    hide() {
      mesh.visible = false;
    },
  };
}
