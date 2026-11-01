// The aura a body wears: the shape its heaviest card names (vfx/auraShapes.js), drawn in the body's own colour
// (vfx/look.js). One aura per body, never one per card — a body carrying five effect cards still shows the one
// silhouette of the loudest, which is what makes a build readable at a glance and keeps the scene from filling.
//
// Nothing here has a colour of its own: every material is re-tinted from the look each frame, so the aura moves
// with the 0.4 s colour fade when a card is attached or put back.
//
//   const aura = createAura({ look, cfg: CFG.vfx.aura });
//   rig.add(aura.group);
//   aura.setCard('rising-embers');     // whenever the hand changes; '' hides it
//   aura.update(dt);                   // once a frame

import * as THREE from 'three';
import { CFG } from '../config.js';
import { AURA_AT, auraSpec } from './auraShapes.js';

const TAU = Math.PI * 2;
const AURA_DEG = Math.PI / 180;

function geometryFor(part) {
  const size = Math.max(0.004, Number(part.size ?? 0.05));
  const radius = Math.max(0.02, Number(part.radius ?? 0.5));
  switch (part.kind) {
    case 'disc':
      return new THREE.CircleGeometry(radius, 32);
    case 'halo':
      return new THREE.TorusGeometry(radius, size, 6, 40);
    case 'spike':
      return new THREE.ConeGeometry(size, Math.max(0.1, size * 3), 5);
    case 'chevron':
      return new THREE.TorusGeometry(radius, size, 4, 20, Number(part.arc ?? 1.2));
    case 'mote':
    case 'crystal':
      return new THREE.OctahedronGeometry(size, 0);
    case 'ribbon':
      return new THREE.BoxGeometry(size, Math.max(0.1, Number(part.height ?? 0.4)), size);
    case 'pillar':
      return new THREE.CylinderGeometry(radius, radius, Math.max(0.2, Number(part.height ?? 1)), 18, 1, true);
    case 'shell':
      return new THREE.SphereGeometry(radius, 16, 12);
    case 'ring':
    default:
      return new THREE.TorusGeometry(radius, size, 6, 40);
  }
}

const FLAT = new Set(['ring', 'disc', 'halo', 'chevron']);

export function createAura({ name = '', look = null, cfg = null } = {}) {
  const rules = cfg ?? CFG.vfx?.aura ?? {};
  const scale = Math.max(0.05, Number(rules.scale ?? 1));
  const fade = Math.max(0.01, Number(rules.fade ?? 0.25));

  const group = new THREE.Group();
  group.name = 'aura';
  group.visible = false;

  const pieces = [];
  const materials = [];
  let spec = null;
  let card = '';
  let time = 0;
  let shown = 0;

  function clear() {
    for (const piece of pieces) {
      group.remove(piece.holder);
      piece.mesh.geometry.dispose();
    }
    pieces.length = 0;
    for (const material of materials) material.dispose();
    materials.length = 0;
    spec = null;
  }

  function build(next) {
    clear();
    spec = next;
    if (!next) {
      group.visible = false;
      return;
    }
    const base = (AURA_AT[next.at] ?? 0) * scale;
    const whole = Math.max(0, Math.min(1, Number(rules.opacity ?? 1)));

    for (const part of next.parts ?? []) {
      const count = Math.max(1, Math.round(Number(part.count ?? 1)));
      const role = part.role === 'edge' ? 'edge' : 'core';
      const opacity = whole * Math.max(0, Math.min(1, Number(part.opacity ?? (role === 'edge' ? 0.8 : 0.55))));
      for (let i = 0; i < count; i++) {
        const material = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
          side: THREE.DoubleSide,
        });
        materials.push(material);
        const mesh = new THREE.Mesh(geometryFor(part), material);
        const holder = new THREE.Group();
        holder.add(mesh);
        group.add(holder);
        pieces.push({
          mesh,
          holder,
          part,
          role,
          opacity,
          base,
          angle: (i / count) * TAU + i * 0.7,
          offset: i * 1.7,
          // Whole shapes (a ring, a halo) stand in the middle; pieces (motes, spikes, crystals) orbit.
          orbit: FLAT.has(part.kind) && count === 1 ? 0 : Number(part.radius ?? 0.5),
          height: base + (Number(part.height ?? 0) + (Number(part.spread ?? 0) || 0) * (i - (count - 1) / 2)) * scale,
        });
        if (part.kind === 'spike') mesh.rotation.z = -Math.PI / 2;
        else if (part.kind === 'ribbon') mesh.rotation.x = Number(part.tilt ?? 0);
        else if (FLAT.has(part.kind)) mesh.rotation.x = -Math.PI / 2 + Number(part.tilt ?? 0);
        else if (part.kind === 'shell' || part.kind === 'pillar') {
          // A shell is seen from the inside, so the far side shows through the near.
          material.side = part.kind === 'shell' ? THREE.BackSide : THREE.DoubleSide;
        } else if (Number(part.tilt ?? 0)) mesh.rotation.x = Number(part.tilt);
      }
    }
  }

  // The colour each material draws with this frame: the blend for the body of the shape, the heaviest card's own
  // for the edge of it. No look at all (a check, a body with no fight) leaves the aura hidden rather than white.
  function paint() {
    if (!look) {
      group.visible = false;
      return;
    }
    group.visible = true;
    const core = new THREE.Color(look.core);
    const edge = new THREE.Color(look.edge);
    for (const piece of pieces) {
      piece.mesh.material.color.copy(piece.role === 'edge' ? edge : core);
    }
  }

  function setCard(next) {
    const wanted = String(next ?? '').trim();
    if (wanted === card) return false;
    card = wanted;
    shown = 0;
    build(auraSpec(card));
    return true;
  }

  function update(dt) {
    if (!spec) {
      group.visible = false;
      return;
    }
    if (rules.enabled === false) {
      group.visible = false;
      return;
    }
    time += Math.max(0, Number(dt) || 0);
    shown = Math.min(1, shown + Math.max(0, Number(dt) || 0) / fade);
    const spin = Number(spec.spin ?? 0) * AURA_DEG;
    const pulse = spec.pulse ?? null;
    const beat = pulse && pulse.period > 0 ? 1 + Number(pulse.amount ?? 0) * Math.sin((time / pulse.period) * TAU) : 1;

    for (const piece of pieces) {
      const part = piece.part;
      const a = piece.angle + spin * time;
      const rise = Number(part.rise ?? 0) * scale;
      const wobble = rise
        ? Math.sin(time * 1.6 + piece.offset) * rise * 0.35 + rise * (0.5 + 0.5 * Math.sin(time * 0.9 + piece.offset))
        : 0;
      piece.holder.position.set(
        Math.sin(a) * piece.orbit * scale,
        piece.height + wobble,
        Math.cos(a) * piece.orbit * scale,
      );
      piece.holder.rotation.y = a;
      const swell = beat * (0.92 + 0.08 * Math.sin(time * 2.1 + piece.offset)) * shown;
      piece.mesh.scale.setScalar(swell);
      piece.mesh.material.opacity = piece.opacity * shown * (0.85 + 0.15 * Math.sin(time * 3.1 + piece.offset));
    }
    paint();
  }

  function dispose() {
    clear();
    group.parent?.remove(group);
  }

  setCard(name);

  return {
    group,
    setCard,
    update,
    dispose,
    get card() {
      return card;
    },
    get spec() {
      return spec;
    },
    get pieces() {
      return pieces.length;
    },
  };
}
