// A body's three numbers: the shield it wears, the health under it, and the breath it guards with.
//
// Armour is its own pool, and it takes a blow before health does — a hit that is smaller than the pool is
// spent on the pool and never reaches the body, which is what makes armour worth trading attack for. It does
// not heal on its own and nothing puts it back yet except an armoured card coming out. Health is the last of
// it: at zero the body is down (`dead`), and the caller decides what that means.
//
// The deck sets the two ceilings (`set`), so a rebuilt deck never leaves a body with more health than its
// cards allow. Everything is whole numbers, so the bars and the damage numbers agree.

import { CFG } from '../config.js';

export function createVitals() {
  let maxHealth = 1;
  let maxArmor = 0;
  let health = 1;
  let armor = 0;
  let spent = 0;

  // A new deck: both ceilings move and both pools fill to them. `carry` keeps what has been spent instead —
  // the ceilings move and each pool moves with them, so a card drawn mid-fight cannot be used as a heal.
  function set({ hp = 1, armor: shield = 0 } = {}, carry = false) {
    const lostHealth = Math.max(0, maxHealth - health);
    const lostArmor = Math.max(0, maxArmor - armor);
    maxHealth = Math.max(1, Math.round(Number(hp) || 1));
    maxArmor = Math.max(0, Math.round(Number(shield) || 0));
    health = carry ? Math.max(0, maxHealth - lostHealth) : maxHealth;
    armor = carry ? Math.max(0, maxArmor - lostArmor) : maxArmor;
    if (!carry) spent = 0;
  }

  // A blow that got past the guard: armour first, then health. Returns what each pool gave up, so the hurt
  // can be answered in the same tick — a flash and a ring sized by the number that got through.
  function hurt(amount) {
    const whole = Math.max(0, Math.round(Number(amount) || 0));
    const absorbed = Math.min(armor, whole);
    armor -= absorbed;
    const lost = Math.min(health, whole - absorbed);
    health -= lost;
    spent += lost;
    return { absorbed, lost, dead: health <= 0 };
  }

  function heal(amount) {
    const whole = Math.max(0, Math.round(Number(amount) || 0));
    const before = health;
    health = Math.min(maxHealth, health + whole);
    return health - before;
  }

  // Armour granted mid-fight (a boon, cards/specials.js): the ceiling and the pool both rise, so it is a shield
  // that lasts until it is spent rather than a heal that happens to be called armour.
  function addArmor(amount) {
    const whole = Math.max(0, Math.round(Number(amount) || 0));
    if (!whole) return 0;
    maxArmor += whole;
    armor += whole;
    return whole;
  }

  return {
    set,
    hurt,
    heal,
    addArmor,
    get health() {
      return health;
    },
    get armor() {
      return armor;
    },
    get maxHealth() {
      return maxHealth;
    },
    get maxArmor() {
      return maxArmor;
    },
    get damageTaken() {
      return spent;
    },
    get dead() {
      return health <= 0;
    },
    // 0 to 1, for the bars.
    get healthShare() {
      return maxHealth > 0 ? health / maxHealth : 0;
    },
    get armorShare() {
      return maxArmor > 0 ? armor / maxArmor : 0;
    },
  };
}

// A body's breath: the pool the guard is paid out of.
//
// It is what makes a guard something to spend rather than something to hold. A blow that stops on the blade
// costs `blockCost` plus `blockPerDamage` of its own damage; one the blade turns costs far less, so a perfect
// deflect is cheaper than a hold as well as deadlier; one that lands takes `hitCost` as the wind goes out of
// the body. It comes back on its own, `regenDelay` seconds after the last spend, at `regen` points a second.
//
// At zero the guard breaks: it is down and cannot come up again until the pool is back to `recoverShare` of
// its ceiling, which is what makes an emptied guard a real danger instead of a moment's pause. The ceiling is
// the deck's (`stats.stam`, cards/stats.js) — a card is what makes a bigger tank, not a slider.
//
// The numbers live in CFG.vagrant.stamina and are read on every tick, so the panel's sliders take effect at
// once, and the whole thing is whole numbers plus seconds, so the bar and the check agree with the fight.
export function createStamina() {
  const rules = () => CFG.vagrant.stamina ?? {};
  let ceiling = Math.max(1, Number(rules().max ?? 100));
  let value = ceiling;
  let wait = 0;
  let broken = false;
  let spent = 0;

  // A new deck: the ceiling moves, and each pool moves with it, so a card drawn mid-fight cannot be used as a
  // refill to lean on (`carry`, the way game/vitals.js keeps health).
  function set({ max = ceiling } = {}, carry = false) {
    const lost = Math.max(0, ceiling - value);
    ceiling = Math.max(1, Math.round(Number(max) || ceiling || 1));
    value = carry ? Math.max(0, ceiling - lost) : ceiling;
    if (value <= 0) broken = true;
    else if (!carry) broken = false;
    return value;
  }

  // What a blow takes off the pool. Returns what was actually there to take, so the caller can tell a blow
  // that emptied it (`broken`) from one that merely spent some of it. `hold` is how long nothing comes back —
  // a blow that lands stops the refill for longer than a guard that held (CFG.vagrant.stamina.hitRegenDelay),
  // because the wind is out of the body rather than merely spent.
  function spend(amount, hold = null) {
    const whole = Math.max(0, Math.round(Number(amount) || 0));
    const took = Math.min(value, whole);
    value -= took;
    spent += took;
    wait = Math.max(0, Number(hold ?? rules().regenDelay ?? 0.6));
    if (value <= 0) broken = true;
    return took;
  }

  // The breath coming back. `dt` is the tick's own seconds, so the refill is a rate and not a per-frame step.
  function tick(dt) {
    const steps = Math.max(0, Number(dt) || 0);
    if (wait > 0) {
      wait = Math.max(0, wait - steps);
      return value;
    }
    if (value >= ceiling) return value;
    value = Math.min(ceiling, value + Math.max(0, Number(rules().regen ?? 0)) * steps);
    if (broken && value >= ceiling * Math.max(0, Math.min(1, Number(rules().recoverShare ?? 0.35)))) broken = false;
    return value;
  }

  return {
    set,
    spend,
    tick,
    get value() {
      return value;
    },
    get max() {
      return ceiling;
    },
    get share() {
      return ceiling > 0 ? value / ceiling : 0;
    },
    // The guard is down and cannot come up: the pool was emptied.
    get broken() {
      return broken;
    },
    get empty() {
      return value <= 0;
    },
    // How much came off the pool in all, for a check or a readout.
    get spent() {
      return spent;
    },
  };
}
