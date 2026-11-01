// Soft ground dust and short additive streaks: flat discs that spread and fade, no faceted smoke.

import * as THREE from 'three';
import { CFG } from '../config.js';
import { dustMaterial, setDustOpacity } from '../shaders/dust.js';

export function createDust(scene) {
  const live = [];
  const puffGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const streakGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

  function add(entry) {
    live.push({ ...entry, max: entry.life });
    scene.add(entry.mesh);
  }

  // One puff: a flat soft disc on the floor that spreads, lifts a little and fades. `color` overrides the dust's
  // own grey with a body's colour, so the smoke behind a roll is tinted by the cards the body carries.
  function puff({ x, y = 0, z, dirX, dirZ, size = 1, speed = 1, color = null }) {
    const cfg = CFG.vfx.dust;
    const material = dustMaterial(color ?? cfg.color, cfg.opacity);
    const mesh = new THREE.Mesh(puffGeometry, material);
    const spread = cfg.spread;
    mesh.position.set(
      x + (Math.random() - 0.5) * spread,
      y + cfg.height * (0.6 + Math.random() * 0.8),
      z + (Math.random() - 0.5) * spread,
    );
    mesh.scale.setScalar(size);
    mesh.renderOrder = 2;

    add({
      mesh,
      material,
      kind: 'puff',
      size,
      life: cfg.life * (0.8 + Math.random() * 0.4),
      velocity: new THREE.Vector3(
        -dirX * cfg.drift * speed + (Math.random() - 0.5) * 0.5,
        cfg.rise * (0.4 + Math.random() * 0.6),
        -dirZ * cfg.drift * speed + (Math.random() - 0.5) * 0.5,
      ),
    });
  }

  // A flat ground streak laid along the dash, sold as light rather than smoke. `color` is the body's own, so the
  // light off a roll is the colour of the build rather than a fixed cream.
  function streak({ x, y = 0, z, dirX, dirZ, color = null }) {
    const cfg = CFG.vfx.dust.streak;
    const material = new THREE.MeshBasicMaterial({
      color: color ?? cfg.color,
      transparent: true,
      opacity: cfg.opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(streakGeometry, material);
    mesh.position.set(x - dirX * cfg.length * 0.4, y + 0.06, z - dirZ * cfg.length * 0.4);
    mesh.rotation.y = Math.atan2(dirX, dirZ);
    mesh.scale.set(cfg.width, 1, cfg.length);

    add({ mesh, material, kind: 'streak', life: cfg.life, size: 1 });
  }

  function update(dt) {
    const cfg = CFG.vfx.dust;
    for (let i = live.length - 1; i >= 0; i--) {
      const item = live[i];
      item.life -= dt;
      if (item.life <= 0) {
        scene.remove(item.mesh);
        item.material.dispose();
        live.splice(i, 1);
        continue;
      }

      const t = 1 - item.life / item.max;
      if (item.kind === 'puff') {
        const drag = Math.exp(-cfg.drag * dt);
        item.velocity.x *= drag;
        item.velocity.z *= drag;
        item.mesh.position.addScaledVector(item.velocity, dt);
        item.mesh.scale.setScalar(item.size * (1 + cfg.grow * t));
        setDustOpacity(item.material, cfg.opacity * (1 - t));
      } else {
        item.material.opacity = cfg.streak.opacity * (1 - t);
        item.mesh.scale.x = cfg.streak.width * (1 - t * 0.5);
      }
    }
  }

  return { puff, streak, update };
}
