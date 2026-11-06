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
  // A steady drag on the body (a black hole's well, room.js pullField): metres owed, paid on the next knock and
  // added to any shove under way. No pop, no lean — a pull is not a blow.
  const drag = { x: 0, z: 0 };
  // A steady lean toward something (a black hole): asked for every frame by `tug`, eased in, and let go when
  // nobody asks. In world terms, turned into the node's frame by the body's facing.
  const tilt = { x: 0, z: 0, wantX: 0, wantZ: 0 };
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
    const ease = 1 - Math.exp(-dt * 4);
    tilt.x += (tilt.wantX - tilt.x) * ease;
    tilt.z += (tilt.wantZ - tilt.z) * ease;
    tilt.wantX = 0; tilt.wantZ = 0;
    node.rotation.x = k * lean.z + tilt.z;
    node.rotation.z = -(k * lean.x + tilt.x);
  }

  /** Lean the body `amount` radians toward world (dirX, dirZ) this frame; the lean fades when not asked again. */
  function tug(dirX = 0, dirZ = 0, amount = 0, facing = turn) {
    const c = Math.cos(-facing), s = Math.sin(-facing);
    tilt.wantX = (dirX * c + dirZ * s) * amount;
    tilt.wantZ = (-dirX * s + dirZ * c) * amount;
  }

  /** Drag the body by (x, z) metres, paid out on its next unfrozen tick. Capped so a frozen body is not flung. */
  function pull(x = 0, z = 0) {
    drag.x = Math.max(-0.5, Math.min(0.5, drag.x + x));
    drag.z = Math.max(-0.5, Math.min(0.5, drag.z + z));
  }

  // The shove's share for this tick of the body's own time: nothing while it is frozen.
  function knock(dt, frozen) {
    if (frozen) return null;
    if (shove.ticks <= 0) {
      if (!drag.x && !drag.z) return null;
      const out = { x: drag.x, z: drag.z };
      drag.x = 0; drag.z = 0;
      return out;
    }
    const ticks = dt * 60;
    const t0 = 1 - shove.ticks / shove.total;
    shove.ticks = Math.max(0, shove.ticks - ticks);
    const t1 = 1 - shove.ticks / shove.total;
    const ease = (t) => 1 - (1 - t) * (1 - t);
    const share = ease(t1) - ease(t0);
    shove.waiting = false;
    const out = { x: shove.x * share + drag.x, z: shove.z * share + drag.z };
    drag.x = 0; drag.z = 0;
    return out;
  }

  // A node rebuilt under the body (the rigged model replacing the stand-in) keeps its own rest.
  function rebase() {
    Object.assign(base, { x: node.position.x, y: node.position.y, z: node.position.z, sx: node.scale.x, sy: node.scale.y, sz: node.scale.z });
  }

  return { hit, pull, tug, update, knock, rebase, get turn() { return turn; } };
}
