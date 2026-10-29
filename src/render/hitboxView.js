// Debug arc showing the current move's hitbox, and a ring round every body that can be struck (its
// hurtbox: the circle the arc test reads), toggled from the lab's overlays. The rings are one instanced
// mesh, one draw call, and only drawn while they are on; an invulnerable body's ring turns cyan.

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

  const HURT_MAX = 32;
  const rings = new THREE.InstancedMesh(
    new THREE.RingGeometry(0.92, 1, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }),
    HURT_MAX,
  );
  rings.frustumCulled = false;
  rings.visible = false;
  scene.add(rings);
  const place = new THREE.Matrix4();
  const tint = new THREE.Color();

  return {
    show(origin, facing, box, active) {
      if (!CFG.combat.hitboxDisplay || !box) {
        mesh.visible = false;
        return;
      }
      const line = box.shape === 'line';
      const key = line ? `line:${box.radius}:${box.width}` : `${box.radius}:${box.arc}`;
      if (key !== built) {
        mesh.geometry.dispose();
        // A line box is a flat strip out of the front, the arc a ring segment.
        mesh.geometry = line
          ? new THREE.PlaneGeometry(Number(box.width ?? 1), box.radius).rotateX(-Math.PI / 2).translate(0, 0, box.radius / 2)
          : arcGeometry(box.radius * 0.94, box.radius, box.arc);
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
    // `bodies`: { position, radius, invulnerable } for every hero and target.
    hurt(bodies) {
      rings.visible = Boolean(CFG.debug?.hurtboxes);
      if (!rings.visible) return;
      let n = 0;
      for (const body of bodies) {
        if (n >= HURT_MAX || !body?.position) continue;
        const r = Number(body.radius ?? 0.5);
        place.makeScale(r, 1, r).setPosition(body.position.x, (body.position.y ?? 0) + 0.05, body.position.z);
        rings.setMatrixAt(n, place);
        rings.setColorAt(n, tint.set(body.invulnerable ? '#3CD6FF' : body.alive === false ? '#555555' : '#FF5FA8'));
        n += 1;
      }
      rings.count = n;
      rings.instanceMatrix.needsUpdate = true;
      if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
    },
  };
}
