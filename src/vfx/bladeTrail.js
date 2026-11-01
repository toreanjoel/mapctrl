// Sword trail: a ribbon swept by the blade itself through a cut's active frames and the first ticks of its
// follow-through. The blade's pose is sampled every update; between two samples the ribbon is swung round
// the chest on an arc rather than cut straight across, so a strike that covers half a circle in one tick
// still reads as a curve. It ages on the body's own clock, so it hangs in the air through hitstop.

import * as THREE from 'three';
import { CFG } from '../config.js';
import { bladeTrailMaterial } from '../shaders/bladeTrail.js';

const TRAIL_MAX = 128;
const TRAIL_DEG = Math.PI / 180;

export function createBladeTrail(scene, rig, color) {
  const positions = new Float32Array(TRAIL_MAX * 6);
  const uvs = new Float32Array(TRAIL_MAX * 4);
  const fades = new Float32Array(TRAIL_MAX * 2);
  const index = [];
  for (let i = 0; i < TRAIL_MAX - 1; i++) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aFade', new THREE.BufferAttribute(fades, 1).setUsage(THREE.DynamicDrawUsage));
  geometry.setIndex(index);
  const material = bladeTrailMaterial(color, 1);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  mesh.visible = false;
  scene.add(mesh);

  const samples = [];
  const base = new THREE.Vector3();
  const tip = new THREE.Vector3();
  const last = { base: new THREE.Vector3(), tip: new THREE.Vector3(), ready: false };
  const pivot = new THREE.Vector3();
  let joined = false;
  let recoveryAt = null;

  // A point swung `t` of the way from `from` to `to` about the pivot: the direction turned, the reach lerped.
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const part = new THREE.Quaternion();
  function swing(from, to, t, out) {
    a.copy(from).sub(pivot);
    b.copy(to).sub(pivot);
    const ra = a.length();
    const rb = b.length();
    if (ra < 1e-4 || rb < 1e-4) return out.copy(from).lerp(to, t);
    turn.setFromUnitVectors(a.divideScalar(ra), b.divideScalar(rb));
    part.identity().slerp(turn, t);
    return out.copy(a).applyQuaternion(part).multiplyScalar(ra + (rb - ra) * t).add(pivot);
  }

  function push(newBase, newTip, step) {
    const prev = samples[samples.length - 1];
    if (prev && joined) {
      a.copy(prev.tip).sub(pivot).normalize();
      b.copy(newTip).sub(pivot).normalize();
      const angle = Math.acos(THREE.MathUtils.clamp(a.dot(b), -1, 1));
      const n = Math.min(16, Math.max(1, Math.ceil(angle / (step * TRAIL_DEG))));
      for (let i = 1; i < n && samples.length < TRAIL_MAX - 1; i++) {
        const t = i / n;
        const s = { base: new THREE.Vector3(), tip: new THREE.Vector3(), age: prev.age * (1 - t) };
        swing(prev.base, newBase, t, s.base);
        swing(prev.tip, newTip, t, s.tip);
        samples.push(s);
      }
    }
    samples.push({ base: newBase.clone(), tip: newTip.clone(), age: 0 });
    while (samples.length > TRAIL_MAX) samples.shift();
  }

  function draw(life) {
    const count = samples.length;
    mesh.visible = count >= 2;
    if (!mesh.visible) return;
    for (let i = 0; i < count; i++) {
      const s = samples[i];
      s.base.toArray(positions, i * 6);
      s.tip.toArray(positions, i * 6 + 3);
      const u = i / (count - 1);
      uvs.set([u, 0, u, 1], i * 4);
      const fade = Math.max(0, 1 - s.age / life);
      fades[i * 2] = fade;
      fades[i * 2 + 1] = fade;
    }
    geometry.setDrawRange(0, (count - 1) * 6);
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.uv.needsUpdate = true;
    geometry.attributes.aFade.needsUpdate = true;
  }

  return {
    // The ribbon's colour, so a caller can keep it on the body's build (shaders/bladeTrail.js setBladeTrailColor).
    material,
    update(dt, state) {
      const cfg = CFG.vfx.bladeTrail ?? {};
      const life = Math.max(0.02, Number(cfg.life ?? 0.14));
      for (const s of samples) s.age += dt;
      while (samples.length && samples[0].age >= life) samples.shift();

      const ends = rig.userData.bladeEnds;
      if (!ends) return draw(life);
      ends(base, tip, Number(cfg.from ?? 0.3));
      rig.getWorldPosition(pivot);
      pivot.y += Number(CFG.vagrant.height ?? 2.3) * 0.6;

      // Armed through the active frames and the first `follow` ticks of the recovery, for every move but
      // the roll and those `skip` names (a move with no blade in it).
      if (state.phase === 'recovery') recoveryAt ??= state.frame;
      else recoveryAt = null;
      const blade = state.move && state.move !== 'roll' && !(cfg.skip ?? []).includes(state.move);
      const armed = cfg.enabled !== false && blade
        && (state.phase === 'active' || (state.phase === 'recovery' && state.frame - recoveryAt < Number(cfg.follow ?? 5)));
      if (armed) {
        // The first sample of a cut is the pose the blade left the wind-up from.
        if (!joined && last.ready) {
          samples.length = 0;
          push(last.base, last.tip, 1);
          joined = true;
        }
        push(base, tip, Number(cfg.step ?? 6));
      } else {
        joined = false;
      }
      last.base.copy(base);
      last.tip.copy(tip);
      last.ready = true;
      material.uniforms.uOpacity.value = Number(cfg.opacity ?? 0.9);
      draw(life);
    },
  };
}
