// What a card leaves on what it hits, as damage over time.
//
// A blow from a lit card lands its card's `onHit` (cards/starter.js): one of the element effects in DEFAULT_STATUSES,
// each of which has a `dps` on the card. This file is where those numbers actually take health away: the effect is
// put on the body with the card's `dps`, and every 0.5 s the fight's clock (`tick`, room.js) takes that much off
// through the body's own `takeHit`, so armour, damage reduction, death and the killer's credit all still answer to
// the fight, not to this file.
//
// Nothing here decides how long a status lasts: the card's status does (DEFAULT_STATUSES seconds), and a second
// blow refreshes it rather than stacking a second clock. Only the strongest `dps` of a status holds, so five fire
// cards do not add up to a bonfire, the same way the kit's look never stacks.
//
// The whole module is one object with no top-level names of its own: the build puts every game module in one
// scope, so `apply`, `clear` and `tick` would collide with the names cards/actives.js already declares there.

export const dots = (() => {
  const STEP = 0.5; // seconds between ticks
  const live = new Map(); // body → Map(status → { dps, left, acc, hex })

  /** Put a card's effect on a body: `dps` damage a second for `seconds`. A body already carrying it refreshes. */
  function apply(body, { status, dps = 0, seconds = 3, hex = null } = {}) {
    if (!body || !status || !(dps > 0)) return 0;
    let set = live.get(body);
    if (!set) live.set(body, (set = new Map()));
    const had = set.get(status);
    set.set(status, {
      dps: Math.max(dps, had?.dps ?? 0),
      left: Math.max(Number(seconds) || 0, had?.left ?? 0),
      acc: had?.acc ?? 0,
      hex: hex ?? had?.hex ?? null,
    });
    return dps;
  }

  /** What a body is carrying right now: [{ status, dps, left }], for the panel and the checks. */
  function on(body) {
    const set = live.get(body);
    return set ? [...set].map(([status, e]) => ({ status, dps: e.dps, left: e.left })) : [];
  }

  /** Take everything off one body (it died, it left the room, the fight was put back together). */
  function clear(body) {
    live.delete(body);
  }

  /** Take every effect off every body. */
  function clearAll() {
    live.clear();
  }

  /**
   * Run the clocks for `dt` seconds: each body's effects lose that much time, and every `STEP` of it deal their
   * damage. `alive(body)` says whether the body is still in the fight (the room's own test); a body that is not is
   * dropped without being hit.
   */
  function tick(dt, alive = null) {
    if (!(dt > 0) || !live.size) return;
    for (const [body, set] of live) {
      if (alive && !alive(body)) {
        live.delete(body);
        continue;
      }
      for (const [status, e] of set) {
        e.left -= dt;
        e.acc += dt;
        if (e.acc >= STEP) {
          const steps = Math.floor(e.acc / STEP);
          e.acc -= steps * STEP;
          // A tick is not a blow: no reaction, no knockback, no poise (combat/creeps.js takeHit `dot`).
          body.takeHit?.({ damage: e.dps * STEP * steps, dot: true, flash: 0.06, flashColor: e.hex ?? '#FFFFFF' });
        }
        if (e.left <= 1e-3) set.delete(status);
      }
      if (!set.size) live.delete(body);
    }
  }

  return { apply, on, clear, clearAll, tick, STEP };
})();
