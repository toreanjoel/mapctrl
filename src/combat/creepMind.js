// How the Creeps fight as a pack rather than as three bodies walking at the hero (combat/creeps.js asks it once
// a tick, before any of them moves).
//
//   Surround  every Creep on the hero is given a slot on a ring round it, spread evenly and kept in the order
//             they already stand in, so two come from opposite sides and three from thirds — never in a queue.
//             The ring turns slowly, so the pack circles.
//   Tokens    only `tokens` of them may close in and swing at once; the rest hold the ring just outside reach
//             and wait their turn. The token goes to whoever is ready soonest and nearest.
//   Openings  a hero with its back to a Creep is an opening: that Creep swings whatever the tokens say, sooner.
//   Lead      they walk to where the hero is going (its velocity a beat ahead), not where it was.
//   Caution   a Creep low on health holds the ring further out and only swings into an opening.
//   Recoil    after its own swing a Creep steps back out to the ring before it comes in again.
//
// All of it is goals and permissions: the Creep's own state machine still walks, turns and swings.

const MIND_TAU = Math.PI * 2;
const mindWrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createCreepMind(config = {}) {
  const C = { tokens: 2, ring: 1.7, close: 0.8, orbit: 0.22, lead: 0.35, low: 0.3, wary: 1.4, back: 2.1, ...config };
  const last = new Map(); // hero → { x, z, vx, vz }
  let spin = 0;
  const plans = new Map(); // creep → { goal: {x, z}, mayAttack, opening }

  function heroVel(hero, dt) {
    const p = hero.position ?? hero;
    const was = last.get(hero);
    const vx = was && dt > 0 ? (p.x - was.x) / dt : 0;
    const vz = was && dt > 0 ? (p.z - was.z) / dt : 0;
    const v = { x: p.x, z: p.z, vx: was ? was.vx * 0.8 + vx * 0.2 : 0, vz: was ? was.vz * 0.8 + vz * 0.2 : 0 };
    last.set(hero, v);
    return v;
  }

  /** `engaged` = [{ creep, hero }] (the hero object it is after). Works out every plan for this tick. */
  function think(engaged, dt, reach) {
    plans.clear();
    spin += C.orbit * dt;
    const byHero = new Map();
    for (const e of engaged) {
      if (!byHero.has(e.hero)) byHero.set(e.hero, []);
      byHero.get(e.hero).push(e.creep);
    }
    for (const [hero, pack] of byHero) {
      const h = heroVel(hero, dt);
      const hx = h.x + h.vx * C.lead, hz = h.z + h.vz * C.lead;
      // where each stands round the hero now, in order round the circle
      const at = pack.map((c) => ({ c, a: Math.atan2(c.position.x - h.x, c.position.z - h.z) })).sort((p, q) => p.a - q.a);
      const n = at.length, gap = MIND_TAU / n;
      // the ring's turn that moves them least (a circular mean of where each already is against its slot)
      let sx = 0, sz = 0;
      at.forEach((p, i) => { sx += Math.sin(p.a - i * gap); sz += Math.cos(p.a - i * gap); });
      const base = Math.atan2(sx, sz) + spin;
      // the tokens: whoever is ready soonest, then nearest
      const ready = [...pack].sort((p, q) => (p.cooldown - q.cooldown) || (dist(p, h) - dist(q, h)));
      const holders = new Set(ready.slice(0, C.tokens).filter((c) => !c.recoil));
      const facing = Number(hero.facing ?? 0);
      at.forEach((p, i) => {
        const c = p.c;
        // its back to this one: the angle from the hero's facing to the Creep
        const opening = Math.abs(mindWrap(Math.atan2(c.position.x - h.x, c.position.z - h.z) - facing)) > C.back;
        const low = c.health < c.maxHealth * C.low;
        const mayAttack = !c.recoil && (opening || (holders.has(c) && (!low || n === 1)));
        const r = mayAttack ? reach * C.close : reach + C.ring + (low ? C.wary : 0);
        const a = n === 1 ? p.a : base + i * gap;
        plans.set(c, { goal: { x: hx + Math.sin(a) * r, z: hz + Math.cos(a) * r }, mayAttack, opening });
      });
    }
  }

  const dist = (c, h) => Math.hypot(c.position.x - h.x, c.position.z - h.z);
  const plan = (creep) => plans.get(creep) ?? null;
  const forget = (hero) => last.delete(hero);

  return { think, plan, forget, config: C };
}
