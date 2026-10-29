// What a struck body shows on the tick it is hit, laid on one node of its visuals (never on its logical
// position): the shake along the blow while it sits in hitstop, the squash-and-stretch pop, and a lean away
// from the cut that springs back. The shove itself is the body's own (it moves the logical position), and
// starts when its hitstop ends: `knock` hands it out tick by tick.
//
// Everything runs on the world's ticks, not the body's, so the shake plays while the body itself is frozen.

import { CFG } from '../config.js';

export function createReaction(node) {
  const base = { x: node.position.x, y: node.position.y, z: node.position.z, sx: node.scale.x, sy: node.scale.y, sz: node.scale.z };
  const vib = { x: 0, z: 0, amp: 0 };
  const pop = { amount: 0, ticks: 1, age: 1 };
  const lean = { x: 0, z: 0, amount: 0, ticks: 1, age: 1 };
  const shove = { x: 0, z: 0, ticks: 0, total: 1, waiting: false };
  // Ticks the body has shaken through this hitstop: it flips side every vibrateRate of them.
  let shaken = 0;
  let turn = 0;

  // `dirX`/`dirZ` is the blow's way on the ground (unit), `facing` the body's turn (to bring it into the
  // node's space), the rest in metres, radians and ticks.
  function hit({ dirX = 0, dirZ = 0, facing = 0, vibrate = 0, knockback = 0, knockbackTicks = null, lean: leanBy = 0, leanTicks = 10 }) {
    const feel = CFG.feel ?? {};
    turn = facing;
    const c = Math.cos(-facing);
    const s = Math.sin(-facing);
    // The blow in the node's own frame (it turns with the body).
    const lx = dirX * c + dirZ * s;
    const lz = -dirX * s + dirZ * c;
    if (feel.vibrate !== false && vibrate > 0) Object.assign(vib, { x: lx, z: lz, amp: vibrate * Number(feel.vibrateScale ?? 1) });
    if (feel.squash !== false) Object.assign(pop, { amount: Number(feel.squashAmount ?? 0.08), ticks: Math.max(1, Number(feel.squashTicks ?? 6)), age: 0 });
    if (feel.reaction !== false && leanBy > 0) Object.assign(lean, { x: lx, z: lz, amount: leanBy, ticks: Math.max(1, leanTicks), age: 0 });
    if (feel.knockback !== false && knockback > 0) {
      const ticks = Math.max(1, Number(knockbackTicks ?? feel.knockbackTicks ?? 6));
      Object.assign(shove, { x: dirX * knockback, z: dirZ * knockback, ticks, total: ticks, waiting: true });
    }
    shaken = 0;
  }

  // One world tick of the visuals. `frozen` and `through` (0 at the hit, 1 at its end) are the body's hitstop.
  function update(dt, frozen, through = 1) {
    const ticks = dt * 60;
    let ox = 0;
    let oz = 0;
    if (frozen && vib.amp > 0) {
      const rate = Math.max(1, Number(CFG.feel?.vibrateRate ?? 1));
      const amp = vib.amp * (1 - 0.6 * through);
      const side = Math.floor(shaken / rate) % 2 === 0 ? 1 : -1;
      ox = vib.x * amp * side;
      oz = vib.z * amp * side;
      shaken += ticks;
    } else if (!frozen) {
      vib.amp = 0;
    }
    node.position.set(base.x + ox, base.y, base.z + oz);

    // The pop: wide and short at the hit, back to rest over its ticks with one small overshoot.
    pop.age = Math.min(pop.ticks, pop.age + ticks);
    const p = pop.age >= pop.ticks ? 0 : pop.amount * Math.cos((Math.PI * 1.5 * pop.age) / pop.ticks) * (1 - pop.age / pop.ticks);
    node.scale.set(base.sx * (1 + p), base.sy * (1 - p), base.sz * (1 + p));

    // The lean: away from the cut at once, then back.
    if (!frozen) lean.age = Math.min(lean.ticks, lean.age + ticks);
    const k = lean.age >= lean.ticks ? 0 : lean.amount * (1 - lean.age / lean.ticks) ** 2;
    node.rotation.x = k * lean.z;
    node.rotation.z = -k * lean.x;
  }

  // The shove's share for this tick of the body's own time: nothing while it is frozen.
  function knock(dt, frozen) {
    if (shove.ticks <= 0 || frozen) return null;
    const ticks = dt * 60;
    const t0 = 1 - shove.ticks / shove.total;
    shove.ticks = Math.max(0, shove.ticks - ticks);
    const t1 = 1 - shove.ticks / shove.total;
    const ease = (t) => 1 - (1 - t) * (1 - t);
    const share = ease(t1) - ease(t0);
    shove.waiting = false;
    return { x: shove.x * share, z: shove.z * share };
  }

  // A node rebuilt under the body (the rigged model replacing the stand-in) keeps its own rest.
  function rebase() {
    Object.assign(base, { x: node.position.x, y: node.position.y, z: node.position.z, sx: node.scale.x, sy: node.scale.y, sz: node.scale.z });
  }

  return { hit, update, knock, rebase, get turn() { return turn; } };
}
