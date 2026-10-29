// Aim for one player: cursor on the floor, right stick, movement fallback, assist and reticle.

import * as THREE from 'three';
import { CFG } from '../config.js';
import { angleDelta } from '../core/math.js';

function buildReticle(color) {
  const { radius, width } = CFG.aim.reticle;
  const material = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const ring = new THREE.Mesh(new THREE.RingGeometry(radius - width, radius, 32), material);
  ring.rotation.x = -Math.PI / 2;
  const dot = new THREE.Mesh(new THREE.CircleGeometry(width * 0.7, 12), material);
  dot.rotation.x = -Math.PI / 2;

  const group = new THREE.Group();
  group.add(ring, dot);
  group.visible = false;
  return group;
}

function assistTarget(position, direction, targets) {
  const limit = THREE.MathUtils.degToRad(CFG.aim.assist);
  if (limit <= 0) return null;
  const aim = Math.atan2(direction.x, direction.y);
  let best = null;
  let bestDelta = Infinity;

  for (const target of targets) {
    const dx = target.position.x - position.x;
    const dz = target.position.z - position.z;
    const delta = Math.abs(angleDelta(aim, Math.atan2(dx, dz)));
    if (delta > limit || delta >= bestDelta) continue;
    best = target;
    bestDelta = delta;
  }

  return best;
}

function softTarget(position, facing, targets) {
  const { cone, range } = CFG.aim.soft;
  const half = THREE.MathUtils.degToRad(cone) / 2;
  let best = null;
  let bestDistance = Infinity;

  for (const target of targets) {
    const dx = target.position.x - position.x;
    const dz = target.position.z - position.z;
    const distance = Math.hypot(dx, dz);
    if (distance > range || distance >= bestDistance) continue;
    if (Math.abs(angleDelta(facing, Math.atan2(dx, dz))) > half) continue;
    best = target;
    bestDistance = distance;
  }

  return best;
}

export function createAim({ cameras, scene, color, ground = null }) {
  // The reticle sits on the ground the body is standing on, which is flat at zero. aim.point itself stays
  // on that plane, because it is what the cursor ray is intersected against and what a move direction is
  // measured on.
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const raycaster = new THREE.Raycaster();
  const point = new THREE.Vector3();
  const direction = new THREE.Vector2();
  const last = new THREE.Vector2();
  // The cursor's own direction, before the assist bends it toward a target: what the body faces.
  const raw = new THREE.Vector2();
  const reticle = buildReticle(color);
  scene.add(reticle);

  const aim = { direction, raw, point, mode: 'move', assisted: false, reticle, update };

  // Resolves this frame's aim in place; the reticle follows the cursor or the stick.
  function update(position, facing, input, targets) {
    last.copy(direction);
    direction.set(0, 0);
    let mode = 'move';
    let assisted = false;

    if (input.pointer) {
      mode = 'cursor';
      raycaster.setFromCamera(input.pointer, cameras.active());
      if (raycaster.ray.intersectPlane(plane, point)) {
        direction.set(point.x - position.x, point.z - position.z);
      } else if (last.lengthSq() > 1e-6) {
        direction.copy(last);
      }
    }

    if (mode === 'move' && input.stick.lengthSq() > 0) {
      mode = 'stick';
      direction.copy(input.stick);
      const reach = CFG.aim.reticle.stickRange;
      point.set(position.x + direction.x * reach, 0, position.z + direction.y * reach);
    }

    if (mode === 'move') {
      raw.set(0, 0);
      if (input.wish.lengthSq() > 0.01) {
        direction.copy(input.wish);
      } else {
        const target = softTarget(position, facing, targets);
        if (target) {
          mode = 'soft';
          direction.set(target.position.x - position.x, target.position.z - position.z);
        }
      }
    } else {
      // The cursor's own way, kept unless the cursor sits on the body (then the last one stands).
      if (direction.lengthSq() > 0.15 * 0.15) raw.copy(direction).normalize();
      const target = direction.lengthSq() > 1e-6 ? assistTarget(position, direction, targets) : null;
      if (target) {
        assisted = true;
        direction.set(target.position.x - position.x, target.position.z - position.z);
      }
    }

    const reach = direction.length();
    if (reach > 1e-3) direction.multiplyScalar(1 / reach);
    if (mode === 'cursor' && reach < 0.15 && last.lengthSq() > 1e-6) direction.copy(last);

    reticle.position.set(point.x, (ground ? ground(point.x, point.z) : 0) + 0.03, point.z);
    reticle.visible = mode === 'cursor' || mode === 'stick';

    aim.mode = mode;
    aim.assisted = assisted;
    return aim;
  }

  return aim;
}
