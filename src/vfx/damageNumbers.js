// Floating damage numbers above the target, tinted with the attacker's team color.

import * as THREE from 'three';
import { CFG } from '../config.js';

const LIFE = 0.55;

export function createDamageNumbers() {
  const layer = document.createElement('div');
  layer.id = 'numbers';
  document.body.append(layer);
  // One size for every word on screen (vfx.kit.say): the CSS sizes are written at 1 and multiplied by this, so the
  // panel's slider moves the numbers, the crits and the words over a body together.
  const say = () => String(Math.max(0.4, Number(CFG.vfx?.kit?.say ?? 2.3)));

  const live = [];
  const projected = new THREE.Vector3();

  // `crit` (from the resolver's roll, cards/stats.js) is drawn as a bigger number in the attacker's own colour,
  // so a crit is read at a glance without the VFX pass having landed yet.
  function spawn(position, amount, color, height = 1.9, { crit = false } = {}) {
    layer.style.setProperty('--say', say());
    const element = document.createElement('div');
    element.className = crit ? 'dmg crit' : 'dmg';
    element.textContent = crit ? `${amount}!` : String(amount);
    element.style.color = color;
    layer.append(element);
    live.push({
      element,
      anchor: new THREE.Vector3(position.x, (position.y ?? 0) + height, position.z),
      drift: (Math.random() - 0.5) * 0.5,
      life: LIFE,
    });
  }

  function update(dt, camera) {
    for (let i = live.length - 1; i >= 0; i--) {
      const item = live[i];
      item.life -= dt;
      if (item.life <= 0) {
        item.element.remove();
        live.splice(i, 1);
        continue;
      }

      const t = 1 - item.life / LIFE;
      projected.copy(item.anchor);
      projected.x += item.drift * t;
      projected.y += t * 0.8;
      projected.project(camera);

      if (projected.z > 1) {
        item.element.style.opacity = '0';
        continue;
      }

      const x = (projected.x * 0.5 + 0.5) * window.innerWidth;
      const y = (-projected.y * 0.5 + 0.5) * window.innerHeight;
      // A pop on arrival that settles, so each number lands rather than fades in.
      const scale = 1 + 0.45 * (1 - t) ** 4 + t * 0.12;
      item.element.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${scale.toFixed(3)})`;
      item.element.style.opacity = String(Math.min(1, (1 - t) * 2.2));
    }
  }

  return { spawn, update };
}
