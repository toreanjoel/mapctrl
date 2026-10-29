// Turns one hitbox contact into damage, hit feel and feedback.

import { CFG } from '../config.js';

export function createResolver({ hitstop, shake, numbers }) {
  function hit({ attacker, target, def, index = 0 }) {
    const combat = CFG.combat;
    const kind = combat.classes[def.hit] ?? combat.classes.light;
    const falloff = Math.pow(def.falloff ?? 1, index);
    const armor = target.armored ? CFG.dummies.armoredDamage : 1;
    const damage = Math.max(1, Math.round(def.damage * falloff * armor));

    const dx = target.position.x - attacker.position.x;
    const dz = target.position.z - attacker.position.z;
    const length = Math.hypot(dx, dz) || 1;
    const knockback = (def.knockback ?? kind.knockback) * combat.knockbackScale;

    const result = target.takeHit({
      damage,
      knockback,
      dirX: dx / length,
      dirZ: dz / length,
      // The class the move hits in ('light' or 'heavy'), so a target that cares can tell a heavy cut from
      // a light one: the Creep only flinches to a heavy unless it is caught mid-swing.
      hit: def.hit,
      flash: kind.flash / combat.fps,
    });

    hitstop.trigger(kind.hitstop * combat.hitstopScale);
    shake.add(kind.shake);
    if (combat.damageNumbers) numbers.spawn(target.position, damage, attacker.color, target.height);

    if (result?.killed) {
      hitstop.trigger(combat.kill.hitstop * combat.hitstopScale);
      shake.add(combat.kill.shake);
    }
  }

  return { hit };
}
