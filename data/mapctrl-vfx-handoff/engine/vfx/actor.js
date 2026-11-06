import * as THREE from 'three';
import { Aura } from './effects/aura.js';
import { BladeFX } from './effects/blade.js';
import { hitAt, projectile, pierce, bash, castAt } from './effects/attack.js';
import { die, materialize } from './effects/death.js';
import { playAround } from './effects/around.js';
import { chargeUlt } from './effects/ult.js';
import { ELEMENT_STATUS } from './feedback.js';

// Attach the VFX system to ANY model: a player, an enemy, a boss, a prop. Nothing about the
// model is assumed. attach() measures it (bounds → radius, height, feet), finds its meshes
// (skinned or not), optionally wires a weapon or limb from an object or a bone, and returns one
// handle with every effect on it: aura, trail, hits, statuses, deaths, around-effects, ult.
//
//   const hero = attach(vfx, heroObject3D, {
//     element: 'fire', merges: ['lightning'], pals,            // elements this actor carries
//     weapon: { object: swordMesh, base: [0.2, 0, 0], tip: [1.3, 0, 0] },   // or
//     weapon: { bone: 'hand_R', length: 1.1, axis: [0, 1, 0] },           // a bone + length
//     feedback: fb,                                                        // numbers/statuses
//   });
//   hero.swing(k, { heavy })      hero.hit({ target: other, contact })      hero.ult(dir)
//   hero.shoot({ to, elements })  hero.cast({ at })   hero.status('burn')   hero.around('heal')
//   hero.die(causes)              hero.spawn()         hero.setElements('ice', ['dark'])
//   hero.update()  each frame (after the model's animation update)

const _box = new THREE.Box3(), _v = new THREE.Vector3(), _c = new THREE.Vector3();

/**
 * Measure an Object3D: radius (xz), height, feet y, centre. Works for skinned meshes (bind pose bounds).
 * exclude: objects (a held weapon, a shield) left out, so body-hugging effects fit the BODY.
 */
export function measure(obj, { exclude = [] } = {}) {
  obj.updateWorldMatrix(true, true);
  _box.makeEmpty();
  const skip = (m) => { for (let o = m; o; o = o.parent) if (exclude.includes(o)) return true; return false; };
  obj.traverse((m) => {
    if (!m.isMesh || !m.geometry || (exclude.length && skip(m))) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    const bb = m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld);
    _box.union(bb);
  });
  if (_box.isEmpty()) return { radius: 0.4, height: 1.6, feet: obj.getWorldPosition(_v).y, center: obj.getWorldPosition(_c).clone() };
  const size = _box.getSize(new THREE.Vector3());
  const center = _box.getCenter(new THREE.Vector3());
  // a body is never wider than ~0.32 of its height for hugging purposes (arms out, capes, tails)
  return { radius: Math.min(Math.max(size.x, size.z) * 0.5, size.y * 0.32), height: size.y, feet: _box.min.y, center };
}

export function attach(vfx, obj, { element = 'energy', merges = [], pals, weapon = null, feedback = null, aura: auraOn = true, id = null, radius = null, height = null } = {}) {
  const m = measure(obj, { exclude: [weapon?.object].filter(Boolean) });
  const R = radius ?? m.radius, H = height ?? m.height;
  const meshes = [];
  obj.traverse((o) => o.isMesh && meshes.push(o));
  const A = {
    obj, vfx, pals, radius: R, height: H, id: id ?? obj.uuid, element, merges: merges.slice(), feedback,
    target: { obj, radius: R, height: H, id: id ?? obj.uuid },
    elements: () => [A.element, ...A.merges],
    pal: () => pals(A.element),
  };
  // aura: outline on the model's own meshes + the around set
  if (auraOn) {
    A.aura = new Aura(vfx, pals(element), { root: obj, meshes, height: H, radius: R });
    A.aura.setElement(element, pals(element));
    A.aura.set(true);
  }
  // weapon or limb: from an object with local base/tip points, or from a bone + length
  if (weapon) {
    let holder = weapon.object, base = weapon.base, tip = weapon.tip;
    if (weapon.bone) {
      holder = obj.getObjectByName(weapon.bone);
      if (!holder) obj.traverse((o) => { if (!holder && o.isBone && o.name.toLowerCase().includes(weapon.bone.toLowerCase())) holder = o; });
      const ax = new THREE.Vector3(...(weapon.axis ?? [0, 1, 0])).normalize();
      base = ax.clone().multiplyScalar(weapon.offset ?? 0);
      tip = ax.clone().multiplyScalar((weapon.offset ?? 0) + (weapon.length ?? 1));
    }
    if (holder) {
      A.blade = new BladeFX(vfx, pals(element), { blade: holder, base: new THREE.Vector3(...(base ?? [0, 0, 0])), tip: new THREE.Vector3(...(tip ?? [1, 0, 0])) });
      A.blade.setElement(element, pals(element));
      A.blade.setMerges(merges.map((e) => ({ element: e, pal: pals(e) })));
    }
  }
  A.setElements = (el, mg = A.merges) => {
    A.element = el; A.merges = mg.slice();
    A.aura?.setElement(el, pals(el));
    A.blade?.setElement(el, pals(el));
    A.blade?.setMerges(A.merges.map((e) => ({ element: e, pal: pals(e) })));
  };
  /** every attack start: k 0..1 through a combo, heavy for finishers */
  A.swing = (k = 0, o = {}) => { A.blade?.swing(k, o); A.aura?.swing(o.heavy ? 0.6 : 0.35); };
  /** a melee hit on another actor (or on {obj, radius, height, id}) at a contact point */
  A.hit = ({ target, contact, power = 'light', dir = null }) => {
    const center = target.obj.getWorldPosition(new THREE.Vector3()).setY(contact.y);
    if (A.blade) A.blade.hit({ center, radius: target.radius, contact, strength: power === 'light' ? 1 : power === 'heavy' ? 1.25 : 1.45 });
    else hitAt(vfx, { contact, center, radius: target.radius, dir: dir ?? contact.clone().sub(center), elements: A.elements(), pals, power });
    vfx.whiteFlash(target.obj, power === 'light' ? 0.08 : 0.11);
    A.aura?.flare(power === 'light' ? 0.4 : 0.8);
    for (const el of A.elements()) feedback?.status.apply(target, ELEMENT_STATUS[el] ?? 'bleed', { dur: 3, dps: 6 });
  };
  A.shoot = (o) => projectile(vfx, { from: A.point(0.6), elements: A.elements(), pals, ...o });
  A.pierce = (o) => pierce(vfx, { from: A.point(0.6), elements: A.elements(), pals, ...o });
  A.bash = (o) => bash(vfx, { at: A.point(0), elements: A.elements(), pals, ...o });
  A.cast = (o) => castAt(vfx, { elements: A.elements(), pals, ...o });
  A.ult = () => chargeUlt(vfx, { anchor: obj, elements: A.elements(), pals, aura: A.aura, radius: R, height: H });
  A.status = (type, o) => feedback?.status.apply(A.target, type, o);
  A.around = (name, o = {}) => playAround(vfx, name, { target: A.target, fb: feedback, ...o });
  A.number = (v, o) => feedback?.number(A.point(H), v, o);
  A.die = (causes = A.elements(), onDone) => { feedback?.status.clear(A.id); A.aura?.set(false); die(vfx, obj, { causes, pals, height: H, onDone }); };
  A.spawn = () => { A.aura?.set(true); materialize(vfx, obj, { pal: pals(A.element), height: H }); };
  A.point = (y = 0) => obj.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, y, 0));
  /** call after the model's animation update, with the frame time and dt */
  A.update = (time, dt) => A.blade?.sample(time, dt);
  A.dispose = () => { A.aura?.set(false); A.blade?.trail?.mesh?.removeFromParent(); };
  return A;
}
