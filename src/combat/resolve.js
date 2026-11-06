// Turns one hit event into damage and feedback, all of it on the contact tick: the target's reaction, both
// bodies' hitstop, the camera's punch along the blow and, for a finisher, the world's brief slow-down.
//
// A move's hit event (CFG.moves.*.hits, combat/moves.js) carries its own amounts; CFG.feel switches and
// scales each kind of feedback for every move at once. A move without events (an old save) falls back on
// its class in CFG.combat.classes.

import { CFG } from '../config.js';
import { critOf } from '../cards/stats.js';

export function createResolver({ hitstop, shake, punch, numbers, onGround = null }) {
  function hit({ attacker, target, def, event = null, index = 0, angle = null }) {
    const combat = CFG.combat;
    const feel = CFG.feel ?? {};
    const kind = combat.classes[def.hit] ?? combat.classes.light;
    const e = event ?? { hitstop: kind.hitstop * 60, knockback: def.knockback ?? kind.knockback, flash: kind.flash, shake: kind.shake * 0.2, shakeTicks: 6 };
    const falloff = Math.pow(def.falloff ?? 1, index);
    const armor = target.armored ? CFG.dummies.armoredDamage : 1;
    // `attacker.attack` is what the deck puts behind the cut (characters/hero.js, cards/stats.js): 1 is the
    // move as it was authored, and an attacker without a deck — a Creep, a dummy — leaves it out entirely.
    // The crit is rolled here too, off the same line: a body carrying Keen Eye or Glass Blade sometimes doubles
    // down, and the number over the target says so (`result.crit`).
    const critStats = attacker.critStats ?? null;
    const crit = critStats ? critOf(critStats) : { crit: false, share: 100 };
    const critShare = crit.crit ? crit.share / 100 : 1;
    const damage = Math.max(1, Math.round(def.damage * Number(e.damage ?? 1) * falloff * armor * Math.max(0.1, Number(attacker.attack ?? 1)) * critShare));

    const dx = target.position.x - attacker.position.x;
    const dz = target.position.z - attacker.position.z;
    const length = Math.hypot(dx, dz) || 1;
    // `push: 'facing'` shoves straight down the attacker's line (the kick), not out from its centre.
    const along = e.push === 'facing' && angle !== null;
    const dirX = along ? Math.sin(angle) : dx / length;
    const dirZ = along ? Math.cos(angle) : dz / length;
    const stop = feel.hitstop === false ? 0 : Math.round(Number(e.hitstop ?? 0) * Number(combat.hitstopScale ?? 1));
    const knockback = Number(e.knockback ?? 0) * Number(combat.knockbackScale ?? 1);

    // Both bodies freeze from this tick: the attacker's next `stop` updates are skipped, and the target's.
    attacker.time?.hold(stop);
    target.time?.hold(stop);

    const result = target.takeHit({
      damage,
      knockback,
      knockbackTicks: e.knockbackTicks ?? null,
      dirX,
      dirZ,
      // The class the move hits in ('light' or 'heavy'), and the event's own reaction and poise damage.
      hit: def.hit,
      reaction: e.reaction ?? (def.hit === 'heavy' ? 'stagger' : 'flinch'),
      poise: Number(e.poise ?? 10),
      hitstop: stop,
      vibrate: Number(e.vibrate ?? 0),
      flash: feel.flash === false ? 0 : Number(e.flash ?? 2) / combat.fps,
      flashFade: Number(feel.flashFade ?? 2) / combat.fps,
      flashColor: feel.flashColor ?? combat.hitFlash,
    });

    // The camera: along the blow, from the attacker to the target.
    punch?.shake(dirX, dirZ, Number(e.shake ?? 0), Number(e.shakeTicks ?? 6));
    punch?.zoom(Number(e.zoom ?? 0), 14);
    const slow = Array.isArray(e.slowmo) ? e.slowmo : null;
    if (feel.slowmo !== false && slow && slow[0] < 1 && slow[1] > 0) hitstop.slow(slow[0], slow[1] + stop);
    // A blow that stopped on the guard shows no number over the body: the guard is what it cost, and a number
    // there reads as a blow that landed (characters/hero.js answers a blocked hit with 0 damage and the pools
    // keep what they have — game/battle.js).
    if (combat.damageNumbers && !result?.blocked) numbers.spawn(target.position, damage, attacker.color, target.height, { crit: crit.crit });

    // A perfect deflect (combat/deflect.js): the guard went up in the last moment, so the blade turns the
    // blow and the body behind it is thrown out of its swing — whatever it was doing, its arm is spent for a
    // while (combat/creeps.js takeDeflect). The ringing is the camera's: a shorter, harder punch than the block's.
    if (result?.deflected) {
      const deflect = combat.deflect ?? {};
      attacker.takeDeflect?.({ dirX: -dirX, dirZ: -dirZ });
      punch?.shake(dirX, dirZ, Number(deflect.shake ?? 0.12), Number(deflect.shakeTicks ?? 8));
    }

    // And the other end of it: a blow the guard took until the breath behind it ran out (game/vitals.js). The
    // blade is knocked aside, the body is open for the break's stun, and the camera says so louder than either
    // of the answers that held. It is still not a blow that landed, so there is still no number over the body.
    if (result?.guardBroken) {
      const broken = combat.guardBreak ?? {};
      punch?.shake(dirX, dirZ, Number(broken.shake ?? 0.2), Number(broken.shakeTicks ?? 10));
      onGround?.({ x: target.position.x, z: target.position.z, kind: 'block', reach: Math.max(1, Number(target.radius ?? 0.5) * 2.2) });
    }

    // The ground under the body it landed on, on the contact tick — while the two bodies are frozen, so the
    // turf gives round the impact instead of after it. The class carries the weight, not the move, and a blow
    // that puts the body down lands as one going down. The ring itself has no front (vfx/groundForce.js): it
    // is the ground giving, and the ground gives every way out of it.
    onGround?.({
      x: target.position.x,
      z: target.position.z,
      kind: result?.killed ? 'fall' : def.hit === 'heavy' ? 'heavy' : 'hit',
      reach: Math.max(0.8, Number(target.radius ?? 0.5) * 1.6),
    });

    if (result?.killed) {
      attacker.time?.hold(stop + 2);
      shake.add(combat.kill.shake);
    }
    // Whether the cut was a crit, for the VFX kit's heavier hit (game/vfx.js).
    if (result) result.crit = crit.crit;
    return result;
  }

  return { hit };
}
