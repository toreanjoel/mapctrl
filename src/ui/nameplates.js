// The bars over the bodies: a diamond and the pools, floating above each character's head.
//
// It is DOM over the 3D, one element per body, projected every frame the way the damage numbers are — so a bar
// is never drawn through a wall it should be behind, and it turns with nothing: it is a label, not a sprite.
//
// What it reads: for the hero, game/battle.js's two pools and the base card whose suit gives the sigil; for a
// Creep, its own health. Armour is the upper bar and is spent before health, so a deck built on armour looks
// armoured rather than merely healthy. Nothing here knows what a card does either: it is handed the numbers.

import * as THREE from 'three';

// A plate's DOM, in the overlay's look (ui/overlayStyle.js): a small diamond with a dot in it, then the bar —
// pale for the hero, red for a foe. Armour and the breath are hairlines under the health, so the plate stays one
// bar wide. The numbers ride in the element's dataset and its title (the top-left vitals print the hero's).
function buildPlate(kind) {
  const el = document.createElement('div');
  el.className = `plate ${kind}`;

  const icon = document.createElement('span');
  icon.className = 'ov-dia';
  const glyph = document.createElement('i');
  icon.append(glyph);

  const pools = document.createElement('span');
  pools.className = 'pools';
  const tracks = {};
  // Health over armour over the breath. A foe has no breath bar at all, so the third is hidden until a body
  // hands one over.
  for (const pool of ['hp', 'arm', 'stam']) {
    const track = document.createElement('em');
    track.className = `bar ${pool}`;
    const fill = document.createElement('b');
    track.append(fill);
    pools.append(track);
    tracks[pool] = { track, fill };
  }

  el.append(icon, pools);
  return { el, glyph, icon, ...tracks };
}

export function createNameplates() {
  const layer = document.createElement('div');
  layer.id = 'nameplates';
  document.body.append(layer);

  const plates = new Map();
  const projected = new THREE.Vector3();

  function plateFor(body) {
    let plate = plates.get(body.id);
    if (!plate) {
      plate = buildPlate(body.kind === 'hero' ? 'hero' : 'foe');
      plate.suit = null;
      plate.shown = null;
      plate.last = '';
      plates.set(body.id, plate);
      layer.append(plate.el);
    }
    const suit = body.kind === 'hero' ? body.suit ?? 'ash' : 'foe';
    if (plate.suit !== suit) {
      plate.suit = suit;
      plate.el.dataset.suit = suit;
    }
    return plate;
  }

  // One frame. `bodies` is what the game has: the hero with the two pools, and every Creep with its health.
  function update(camera, bodies) {
    const seen = new Set();
    for (const body of bodies) {
      seen.add(body.id);
      const plate = plateFor(body);
      const maxHealth = Number(body.maxHealth) || 0;
      const health = Math.max(0, Number(body.health) || 0);
      const maxArmor = Number(body.maxArmor) || 0;
      const armor = Math.max(0, Number(body.armor) || 0);
      // Nothing to say about a body with no pool (a Creep that is down, a hero with no deck yet).
      const show = !body.hidden && maxHealth > 0 && body.alive !== false;
      if (plate.shown !== show) {
        plate.shown = show;
        plate.el.style.display = show ? '' : 'none';
      }
      if (!show) continue;

      projected.set(body.position.x, body.position.y + (Number(body.height) || 1) + 0.5, body.position.z);
      const distance = projected.distanceTo(camera.position);
      projected.project(camera);
      if (projected.z > 1 || Math.abs(projected.x) > 1.25 || Math.abs(projected.y) > 1.25) {
        if (plate.el.style.opacity !== '0') plate.el.style.opacity = '0';
        continue;
      }
      if (plate.el.style.opacity !== '1') plate.el.style.opacity = '1';

      const x = (projected.x * 0.5 + 0.5) * window.innerWidth;
      const y = (-projected.y * 0.5 + 0.5) * window.innerHeight;
      // A little smaller with distance, so a fight across the summit does not have bars the size of trees —
      // but never so small that a Creep in the far half reads as a smudge.
      const scale = Math.min(1.05, Math.max(0.72, 1.08 - distance / 70));
      plate.el.style.transform = `translate(-50%, -100%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${scale.toFixed(3)})`;

      const maxStamina = Number(body.maxStamina) || 0;
      const stamina = Math.max(0, Number(body.stamina) || 0);
      const armShare = maxArmor > 0 ? Math.round((armor / maxArmor) * 100) : 0;
      const hpShare = Math.round((health / maxHealth) * 100);
      const stamShare = maxStamina > 0 ? Math.round((stamina / maxStamina) * 100) : 0;
      const key = `${armShare}/${hpShare}/${maxArmor}/${stamShare}/${body.staminaBroken ? 'b' : '-'}`;
      if (key !== plate.last) {
        plate.last = key;
        plate.arm.fill.style.width = `${armShare}%`;
        plate.hp.fill.style.width = `${hpShare}%`;
        plate.arm.track.classList.toggle('bare', maxArmor <= 0);
        // The breath: its own thin bar under the health, dimmed to a line while the guard is broken, so an
        // emptied pool is read without looking away from the body it belongs to.
        plate.stam.track.style.display = maxStamina > 0 ? '' : 'none';
        plate.stam.fill.style.width = `${stamShare}%`;
        plate.stam.track.classList.toggle('broken', body.staminaBroken === true);
        plate.el.dataset.hp = `${health}/${maxHealth}`;
        plate.el.dataset.armor = `${armor}/${maxArmor}`;
        plate.el.dataset.stamina = `${Math.round(stamina)}/${maxStamina}`;
        plate.el.dataset.broken = body.staminaBroken === true ? 'yes' : 'no';
        plate.el.title =
          `${body.name ?? ''} ${health}/${maxHealth}${maxArmor > 0 ? ` · ${armor} armour` : ''}` +
          `${maxStamina > 0 ? ` · ${Math.round(stamina)}/${maxStamina} breath` : ''}`.trim();
      }
    }
    for (const [id, plate] of plates) {
      if (seen.has(id)) continue;
      plate.el.remove();
      plates.delete(id);
    }
  }

  return {
    update,
    layer,
    get count() {
      return plates.size;
    },
  };
}
