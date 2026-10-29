// A body's two numbers: the shield it wears and the health under it.
//
// Armour is its own pool, and it takes a blow before health does — a hit that is smaller than the pool is
// spent on the pool and never reaches the body, which is what makes armour worth trading attack for. It does
// not heal on its own and nothing puts it back yet except an armoured card coming out. Health is the last of
// it: at zero the body is down (`dead`), and the caller decides what that means.
//
// The deck sets the two ceilings (`set`), so a rebuilt deck never leaves a body with more health than its
// cards allow. Everything is whole numbers, so the bars and the damage numbers agree.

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

  return {
    set,
    hurt,
    heal,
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
