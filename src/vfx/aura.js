// The aura a body wears: the circle on the ground under it, in the body's own colour (vfx/look.js). With
// CFG.vfx.aura.shapes on it wears instead the shape its heaviest card names (vfx/auraShapes.js); with it off —
// the shipped default — there is one ring and nothing on the body, and the blade and the slash carry the rest.
//
// Nothing here has a colour of its own: every material is re-tinted from the look each frame, so the aura moves
// with the 0.4 s colour fade when a card is attached or put back.
//
//   const aura = createAura({ look, cfg: CFG.vfx.aura });
//   rig.add(aura.group);
//   aura.setCard('rising-embers');     // whenever the hand changes; '' is the bare ring
//   aura.update(dt);                   // once a frame

import * as THREE from 'three';
import { CFG } from '../config.js';
import { AURA_AT, RING, auraSpec } from './auraShapes.js';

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
  // Off: the body wears nothing, and the build shows as the ring on the ground. On: the card's own silhouette.
  const shapes = rules.shapes !== false;

  const group = new THREE.Group();
  group.name = 'aura';
  group.visible = false;

  const pieces = [];
  const materials = [];
  // `cardSpec` is what the card names; `drawn` is what is actually built (RING while shapes are off).
  let cardSpec = null;
  let drawn = null;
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
    drawn = null;
  }

  // What a card's shape is drawn as: itself when shapes are on, the one ground ring when they are off.
  function drawnFor(shapeSpec) {
    return shapes ? shapeSpec : RING;
  }

  function build(shapeSpec) {
    clear();
    cardSpec = shapeSpec;
    drawn = drawnFor(shapeSpec);
    if (!drawn) {
      group.visible = false;
      return;
    }
    const next = drawn;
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
    const wantedSpec = auraSpec(card);
    // With the ring only, a change of card changes the tint, not the geometry — do not rebuild for it.
    if (drawnFor(wantedSpec) !== drawn) {
      shown = 0;
      build(wantedSpec);
    } else {
      cardSpec = wantedSpec;
    }
    return true;
  }

  function update(dt) {
    if (!drawn) {
      group.visible = false;
      return;
    }
    if (rules.enabled === false) {
      group.visible = false;
      return;
    }
    time += Math.max(0, Number(dt) || 0);
    shown = Math.min(1, shown + Math.max(0, Number(dt) || 0) / fade);
    const spin = Number(drawn.spin ?? 0) * AURA_DEG;
    const pulse = drawn.pulse ?? null;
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

  // Built once at creation, so a body with no card still has its ring from the first frame.
  card = String(name ?? '').trim();
  build(auraSpec(card));

  return {
    group,
    setCard,
    update,
    dispose,
    // What is actually built, and whether the card's own shape is among it.
    get shapes() {
      return shapes;
    },
    get card() {
      return card;
    },
    get spec() {
      return cardSpec;
    },
    get drawn() {
      return drawn;
    },
    get pieces() {
      return pieces.length;
    },
  };
}
