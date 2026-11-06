// What a status DOES to a body, not how it looks (the kit draws that) or what it ticks for (game/dot.js).
//
// A blow, a special or a lit card's field lands one of the kit's on-hit types (cards/starter.js `onHit`) on a
// body through `land`. This keeps the body's state and answers the questions the fight asks of it:
//
//   pace(body)    0..1 — how fast it moves, swings and plays its clips (chill, slow, soak; 0 when held)
//   held(body)    seconds it cannot act at all (stun, freeze)
//   rooted(body)  whether it may walk
//   taken(body)   × on damage it takes (vulnerable, a full poison stack, the shatter of a frozen body)
//   dealt(body)   × on damage it deals (weaken)
//
// Stun has an immunity after it, so a fast blade cannot hold a body forever. Chill stacks to a freeze, and the
// next real blow on a frozen body shatters it for double. Shock stacks to a discharge that jumps to the bodies
// round it (`hooks.discharge`, room.js). Curse heals whoever cut it (`hooks.leech`). Words go out through
// `hooks.say`, so a freeze, a shatter or a discharge reads on screen.
//
// A field (the aura a lit card wears, room.js passiveField) lands softly: no stun, no shock stacks, chill no
// further than a slow — standing near the hero must not freeze a body solid every half second.
//
// One object, no top-level names: the build puts every game module in one scope (see game/dot.js).

export const afflict = (() => {
  const R = {
    stun: { secs: 0.9, immune: 2.2 },
    chill: { per: 0.14, max: 4, decay: 3, freeze: 1.6, shatter: 2.0, window: 2.5 },
    slow: { by: 0.4, secs: 2.5 },
    soak: { by: 0.2, secs: 3.5 },
    root: { secs: 1.6 },
    vulnerable: { amp: 0.3, secs: 4 },
    weaken: { by: 0.35, secs: 4 },
    shock: { max: 3, decay: 3, stun: 0.5 },
    poison: { max: 5, decay: 5, amp: 0.2 },
    curse: { secs: 4, leech: 0.12 },
  };
  const live = new Map();
  const hooks = { discharge: null, leech: null, say: null };
  const of = (b) => {
    let s = live.get(b);
    if (!s) live.set(b, (s = { stun: 0, immune: 0, chill: 0, chillT: 0, frozen: 0, shatter: 0, slow: 0, soak: 0, root: 0, vuln: 0, weak: 0, shock: 0, shockT: 0, poison: 0, poisonT: 0, curse: 0, from: null }));
    return s;
  };

  /** One status landing on a body. `soft` for a field; `from` is whoever put it there. */
  function land(body, type, { soft = false, from = null } = {}) {
    if (!body || body.alive === false || !type) return;
    const s = of(body);
    switch (type) {
      case 'stun':
        if (soft || s.immune > 0) return;
        s.stun = R.stun.secs; s.immune = R.stun.secs + R.stun.immune;
        hooks.say?.(body, 'Stunned', '#FFE27A');
        return;
      case 'chill': {
        if (s.frozen > 0) return;
        const add = s.soak > 0 ? 2 : 1;
        s.chill = Math.min(soft ? 2 : R.chill.max, s.chill + add);
        s.chillT = R.chill.decay;
        if (!soft && s.chill >= R.chill.max) {
          s.chill = 0; s.frozen = R.chill.freeze; s.shatter = R.chill.freeze + R.chill.window;
          hooks.say?.(body, 'Frozen', '#A9ECFF');
        }
        return;
      }
      case 'slow': s.slow = Math.max(s.slow, R.slow.secs); return;
      case 'soak': s.soak = Math.max(s.soak, R.soak.secs); return;
      case 'root': if (!soft) s.root = Math.max(s.root, R.root.secs); return;
      case 'vulnerable': s.vuln = Math.max(s.vuln, R.vulnerable.secs); return;
      case 'weaken': s.weak = Math.max(s.weak, R.weaken.secs); return;
      case 'curse': s.curse = Math.max(s.curse, R.curse.secs); s.from = from ?? s.from; return;
      case 'poison':
        s.poison = Math.min(R.poison.max, s.poison + 1); s.poisonT = R.poison.decay;
        if (s.poison === R.poison.max) hooks.say?.(body, 'Toxic', '#86E534');
        return;
      case 'shock':
        if (soft) return;
        s.shock += s.soak > 0 ? 2 : 1; s.shockT = R.shock.decay;
        if (s.shock >= R.shock.max) {
          s.shock = 0;
          s.stun = Math.max(s.stun, R.shock.stun);
          hooks.say?.(body, 'Discharge', '#B9C8FF');
          hooks.discharge?.(body, from);
        }
        return;
      default:
    }
  }

  const held = (b) => { const s = live.get(b); return s ? Math.max(s.stun, s.frozen) : 0; };
  const rooted = (b) => { const s = live.get(b); return !!s && (s.root > 0 || s.stun > 0 || s.frozen > 0); };
  function pace(b) {
    const s = live.get(b);
    if (!s) return 1;
    if (s.stun > 0 || s.frozen > 0) return 0;
    let k = 1 - R.chill.per * s.chill;
    if (s.slow > 0) k *= 1 - R.slow.by;
    if (s.soak > 0) k *= 1 - R.soak.by;
    return Math.max(0.2, k);
  }
  /** × on what the body takes. A real blow (not a tick) on a frozen or just-thawed body shatters it once. */
  function taken(b, { dot = false } = {}) {
    const s = live.get(b);
    if (!s) return 1;
    let k = 1;
    if (s.vuln > 0) k += R.vulnerable.amp;
    if (s.poison >= R.poison.max) k += R.poison.amp;
    if (!dot && s.shatter > 0) {
      k *= R.chill.shatter;
      s.frozen = 0; s.shatter = 0; s.chill = 0;
      hooks.say?.(b, 'Shatter!', '#E6FBFF');
    }
    return k;
  }
  const dealt = (b) => { const s = live.get(b); return s && s.weak > 0 ? 1 - R.weaken.by : 1; };
  /** What a cursed body gave up to the blow: a share of it back to whoever cursed it. */
  function bled(b, amount) {
    const s = live.get(b);
    if (s && s.curse > 0 && amount > 0) hooks.leech?.(Math.max(1, Math.round(amount * R.curse.leech)), s.from);
  }

  function tick(dt) {
    if (!(dt > 0)) return;
    for (const [b, s] of live) {
      if (b.alive === false) { live.delete(b); continue; }
      for (const k of ['stun', 'immune', 'frozen', 'shatter', 'slow', 'soak', 'root', 'vuln', 'weak', 'curse']) s[k] = Math.max(0, s[k] - dt);
      if ((s.chillT -= dt) <= 0) s.chill = 0;
      if ((s.shockT -= dt) <= 0) s.shock = 0;
      if ((s.poisonT -= dt) <= 0) s.poison = 0;
    }
  }

  /** Everything a body is under, for the checks and the panel. */
  const state = (b) => { const s = live.get(b); return s ? { ...s, pace: pace(b), held: held(b) } : null; };
  const clear = (b) => live.delete(b);
  const clearAll = () => live.clear();

  return { land, held, rooted, pace, taken, dealt, bled, tick, state, clear, clearAll, hooks, RULES: R };
})();
