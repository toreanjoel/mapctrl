// Hero movement, facing, the blade and the roll, for one player.
//
// The Vagrant faces the cursor at all times and runs any way under it: forward, strafing and backpedalling,
// at CFG.vagrant's strafe and backpedal shares of its pace. The attack key chains three cuts: the openers
// in a random order, then the finisher; held, it throws the string after the cut. The right button held is
// the guard, the blade up flat across the body. Space rolls the way the keys are held, untouchable for the
// roll's invuln ticks. A press is buffered for its bufferTicks, so a click made
// during a swing comes out on the first tick the swing allows it.
//
// Every move is data (CFG.moves.vagrant, combat/moveset.js) run by combat/moves.js, in ticks of the body's
// own clock (core/bodyTime.js): main.js does not update a body in hitstop at all.

import * as THREE from 'three';
import { CFG } from '../config.js';
import { angleDelta } from '../core/math.js';
import { resolveCollision } from '../world/collide.js';
import { createMoveRunner } from '../combat/moves.js';
import { isDeflect } from '../combat/deflect.js';
import { createBodyTime } from '../core/bodyTime.js';
import { createTurn } from '../core/turn.js';
import { createFeetTurn } from '../core/turnFeet.js';
import { createFlash } from '../vfx/flash.js';

const LIGHTS = new Set(['light1', 'light3', 'light4']);
const HERO_DEG = Math.PI / 180;

// How far through its current phase a move is, 0 to 1: the startup, then the active frames, then recovery.
function phaseShare(frames, frame) {
  const { startup, active, recovery } = frames;
  if (frame < startup) return startup > 0 ? frame / startup : 1;
  if (frame < startup + active) return active > 0 ? (frame - startup) / active : 1;
  return recovery > 0 ? Math.min(1, (frame - startup - active) / recovery) : 1;
}

// The nearest living target inside a cone round `angle`, within `range`, or null.
// How a body goes over and how it comes back, as shapes rather than clocks. Falling: it holds, gives, then
// drops and settles a hair past flat. Rising: a beat gathering itself on the ground, then a push up to the
// feet that overshoots upright slightly before it settles. Both end exactly on 0 and 1 so a fall that hands
// over to a rise has no jump in it. Used only while no real knocked-down clip is in its slot.
export function toppleCurve(p) {
  const k = Math.max(0, Math.min(1, Number(p) || 0));
  if (k < 0.75) return ((k / 0.75) ** 2.4) * 1.04;    // it balances, gives, then drops
  return 1.04 - ((k - 0.75) / 0.25) * 0.04;           // lands a little past flat and settles back
}

export function riseCurve(p, gather = 0.18, over = 0.04) {
  const k = Math.max(0, Math.min(1, Number(p) || 0));
  if (k >= 1) return 1;                              // exactly upright, no float dust left over
  const hold = Math.max(0, Math.min(0.6, Number(gather) || 0));
  if (k <= hold) return 0;                            // a beat on the ground
  const t = (k - hold) / (1 - hold);
  const up = t * t * (3 - 2 * t);                     // it pushes itself up onto its feet
  const past = Math.max(0, Math.min(0.3, Number(over) || 0));
  // The last stretch of the push carries it a hair past upright and back down, rather than stopping dead.
  if (past <= 0 || up <= 1 - past) return up;
  return 1 + past * Math.sin(Math.PI * ((up - (1 - past)) / past));
}

function magnetTarget(position, angle, magnet, targets) {
  if (!magnet || !(magnet.range > 0)) return null;
  const half = (Number(magnet.cone ?? 60) * HERO_DEG) / 2;
  let best = null;
  let bestDistance = Infinity;
  for (const target of targets) {
    if (target.alive === false) continue;
    const dx = target.position.x - position.x;
    const dz = target.position.z - position.z;
    const distance = Math.hypot(dx, dz) - (target.radius ?? 0);
    if (distance > magnet.range || distance >= bestDistance) continue;
    if (Math.abs(angleDelta(angle, Math.atan2(dx, dz))) > half) continue;
    best = target;
    bestDistance = distance;
  }
  return best;
}

export function createHero(rig, stats, { moveset, world, color, onHit, onActive, onGround, onHurt = null, mods = null, stamina = null, downed = null }) {
  const state = {
    position: new THREE.Vector3(rig.position.x, 0, rig.position.z),
    velocity: new THREE.Vector3(),
    facing: 0,
    speed: 0,
    move: null,
    frame: 0,
    phase: null,
    hitbox: null,
    // How far through the roll the body is, 0 to 1; 0 when not rolling.
    roll: 0,
    invulnerable: false,
    // The evade window a boon opens (cards/specials.js, effect 'evade' — Momentum's Sidestep): `seconds` left on
    // it and the share of the blows aimed at the body that it takes. A blow that rolls under `chance` is a dodge;
    // 1 takes every one of them. Nothing here moves the body: the answer is the same one a roll's ticks give.
    evade: { seconds: 0, chance: 0 },
    // Hits a roll's invulnerable ticks took, and hits that landed (no health yet: M5).
    dodged: 0,
    struck: 0,
    // Read by the feel meters: the speed the body is steering toward, and the way it is turning to face.
    topSpeed: 0,
    facingGoal: null,
    // The run's direction against the facing, radians (0 forward, ±π/2 strafing, π backpedalling).
    runAngle: 0,
    cooldowns: { roll: 0, special: 0 },
    // How long the attack key has been held, in ticks, for the string.
    held: 0,
    // The guard: how far up the blade is, 0 to 1, ticks it has been up, whether it stops blows now, the blows
    // it has stopped, and the ones it turned.
    guard: 0,
    guardTicks: 0,
    blocking: false,
    blocked: 0,
    deflected: 0,
    // The breath the guard is paid out of (game/vitals.js): whether the pool is empty enough that the guard
    // will not come up, how many blows broke it, and what the last blow cost.
    staminaBroken: false,
    guardLocked: false,
    guardBreaks: 0,
    staminaSpent: 0,
    lastCost: 0,
    // Taking a blow (CFG.vagrant.react): the clip role the body is showing, how much of the body it has, the
    // blows it has flinched from and the staggers it has taken whole. `down` is the body falling, 0 to 1, and
    // `dead` is a body that is out of the fight until it is put together again.
    react: null,
    reactShare: 0,
    flinches: 0,
    staggers: 0,
    down: 0,
    dead: false,
    // The role the fall rides on — 'knockdown' once the asset session's clip is in its slot, else 'death' (the
    // react clip held, with the body tipped over by code) — and how far over it has gone, 0 to 1, which is the
    // eased shape of `down` rather than its clock.
    downRole: 'death',
    downTilt: 0,
  };
  // Pitch is turned inside the facing, so the tumble is about the body's own side-to-side axis.
  rig.rotation.order = 'YXZ';
  const time = createBodyTime();
  // The turn toward the aim: a delay and a rate rather than a snap (core/turn.js).
  const turn = createTurn();
  // The turn of the feet toward the run, eased the same way (core/turnFeet.js).
  const feetTurn = createFeetTurn();
  // A shove the body is carrying out (from a hit), in metres left and ticks left.
  const knock = { x: 0, z: 0, ticks: 0, total: 1, phasing: false };

  // A roll that ends inside an enemy carries on through it along the roll, at the roll's own pace, rather
  // than being popped out of whichever side is nearest (which is often back the way it came).
  function carryThrough(angle) {
    const dx = Math.sin(angle);
    const dz = Math.cos(angle);
    let far = 0;
    for (const c of world.enemies ?? []) {
      const rx = state.position.x - c.x;
      const rz = state.position.z - c.z;
      const reach = c.r + stats.radius;
      const inside = rx * rx + rz * rz - reach * reach;
      if (inside >= 0) continue;
      // The far crossing of the enemy's edge along the roll line.
      const b = rx * dx + rz * dz;
      far = Math.max(far, -b + Math.sqrt(b * b - inside) + 0.02);
    }
    if (far <= 0) return;
    // At the roll's mean pace, evenly: the roll has slowed to its end, so an eased push would jolt.
    const perTick = Number(stats.roll?.distance ?? 3.8) / Math.max(1, Number(stats.roll?.ticks ?? 22));
    const ticks = Math.max(2, Math.ceil(far / perTick));
    Object.assign(knock, { x: dx * far, z: dz * far, ticks, total: ticks, phasing: 'enemies', even: true });
  }
  let stun = 0;
  // A broken guard keeps the blade down for `breakStun` ticks; it does not keep the body still. The roll and
  // the swing stay theirs to ask for — an empty pool costs the guard, never the limbs.
  let guardLock = 0;
  let flash = null;
  let flashHost = null;

  // The breath the guard is paid out of (game/vitals.js), handed in by main.js from the fight's own pools so
  // that a card sets its ceiling. A body with no deck has none, and then nothing is ever spent: the guard is
  // what it was before there was a pool.
  const pool = () => (typeof stamina === 'function' ? stamina() : stamina);

  // What one blow costs the pool, before it is spent: the two numbers the config gives that answer, and the
  // multiplier a heavy blow carries.
  function costOf(base, per, { damage = 0, hit = 'light' } = {}) {
    const rules = stats.stamina ?? {};
    const heavy = hit === 'heavy' ? Number(rules.heavyScale ?? 1) : 1;
    return (Number(base ?? 0) + Number(per ?? 0) * Math.max(0, Number(damage) || 0)) * heavy;
  }

  // Spend it and report what the body has to do about it: a pool that ran dry breaks the guard — the blade
  // comes down for at least `breakStun` ticks, and nothing raises it until the breath is back. The body itself
  // is never held: the guard is what an empty pool costs.
  function spendBreath(cost, hold = null) {
    const breath = pool();
    const took = breath ? breath.spend(cost, hold) : 0;
    state.staminaSpent += took;
    state.lastCost = took;
    const rules = stats.stamina ?? {};
    if (breath?.broken) {
      if (!state.staminaBroken) state.guardBreaks += 1;
      state.staminaBroken = true;
      state.guard = 0;
      state.blocking = false;
      state.guardTicks = 0;
      guardLock = Math.max(guardLock, Number(rules.breakStun ?? 20));
      return { took, broken: true };
    }
    return { took, broken: false };
  }

  // A move spending the pool without the guard's break: a cut that empties the breath does not blow the body
  // open the way a blocked blow does (there is nothing to break — no blade is up), it simply leaves nothing in
  // the pool, so the guard cannot be raised until the breath is back. The refill waits `regenDelay`, the same
  // as a held guard's, so swinging is never free between blows.
  function spendForMove(cost) {
    const breath = pool();
    if (!breath || !(cost > 0)) return 0;
    const rules = stats.stamina ?? {};
    const took = breath.spend(cost, rules.regenDelay);
    state.staminaSpent += took;
    state.lastCost = took;
    state.staminaBroken = breath.broken === true;
    return took;
  }

  // The body taking a blow (CFG.vagrant.react, characters/vagrantModel.js): one react clip played over the whole
  // body while the blow holds it. A flinch is the clip's first doubling cut short; a stagger plays most of it;
  // a body going down holds it doubled over (`held`) for as long as it is down.
  const reactRules = () => stats.react ?? {};
  const react = { role: null, ticks: 0, total: 0, time: 0, held: null };

  function startReact(ticks, role = 'stagger', held = null) {
    react.role = role;
    react.total = Math.max(1, Number(ticks) || 1);
    react.ticks = react.total;
    react.time = 0;
    react.held = held;
    state.react = role;
  }

  // One tick of it: where in the clip the body is, and how much of the body the pose has — eased in over
  // blendIn ticks, held, and handed back over blendOut as the blow lets go. The clip is played at its own pace
  // from the tick the blow landed, so a flinch shows the doubling and a stagger most of the gut reaction.
  function tickReact(dt) {
    const rules = reactRules();
    if (!react.role) {
      state.react = null;
      state.reactShare = 0;
      return;
    }
    const ticks = dt * CFG.combat.fps;
    react.ticks = Math.max(0, react.ticks - ticks);
    react.time = react.held === null ? react.time + dt : Number(react.held);
    const blendIn = Math.max(1, Number(rules.blendIn ?? 3));
    const blendOut = Math.max(0.01, Number(rules.blendOut ?? 6));
    const elapsed = react.total - react.ticks;
    const share = Math.min(1, elapsed / blendIn, react.ticks / blendOut);
    state.reactShare = THREE.MathUtils.clamp(share, 0, 1);
    state.react = react.role;
    if (react.ticks <= 0) {
      react.role = null;
      react.held = null;
      state.react = null;
      state.reactShare = 0;
    }
  }

  // Whether a role is playing a clip of its own (characters/vagrantModel.js `reactOwn`). Until it is, the body
  // is tipped over by code below.
  function ownClip(role) {
    return Boolean(rig.userData.reactOwn?.(role));
  }

  // Down and out: the body goes down over `deathTicks` (a share the render reads) and comes back up over
  // `riseTicks` once the fight says it may (game/battle.js `down`). With the asset session's knocked-down clip
  // in its slot the clip is the whole fall and the rise plays the get-up clip; without one the react clip is
  // held doubled over and the body is tipped over by code, on the curves above.
  function tickDown(dt) {
    const rules = reactRules();
    const ticks = dt * CFG.combat.fps;
    const out = typeof downed === 'function' ? Boolean(downed()) : false;
    if (out && !state.dead) {
      state.dead = true;
      runner.stop();
      state.velocity.set(0, 0, 0);
      state.downRole = ownClip('knockdown') ? 'knockdown' : 'death';
      // A real knocked-down clip runs; the stand-in is held at the frame the gut reaction doubles the body.
      startReact(1e9, state.downRole, state.downRole === 'death' ? Number(rules.deathHold ?? 0.47) : null);
    } else if (!out && state.dead) {
      state.dead = false;
      // Up again. A real get-up clip is played from its first frame over the rise; without one the pose lets go
      // of the body over its blendOut while the body pushes itself upright.
      if (ownClip('getup')) startReact(Math.max(1, Number(rules.riseTicks ?? 22)), 'getup');
      else react.ticks = Math.min(react.ticks, Math.max(1, Number(rules.blendOut ?? 6)));
    }
    const goal = state.dead ? 1 : 0;
    const span = Math.max(1, Number((state.dead ? rules.deathTicks : rules.riseTicks) ?? 20));
    const step = ticks / span;
    state.down = goal > state.down ? Math.min(goal, state.down + step) : Math.max(goal, state.down - step);
    // The shape of that clock, which is what the body is tipped by: a topple while it is going down and a push
    // up off the ground on the way back. Zero when a real clip is carrying the fall.
    const byCode = state.downRole !== 'knockdown';
    state.downTilt = !byCode ? 0
      : state.dead ? toppleCurve(state.down) : 1 - riseCurve(1 - state.down, rules.riseGather, rules.riseOver);
  }

  // The flash on whichever body is showing (the rigged model once it has loaded).
  function flashOn() {
    const holder = rig.getObjectByName('vagrant-model') ?? rig;
    if (holder !== flashHost) {
      flash = createFlash(holder);
      flashHost = holder;
    }
    return flash;
  }

  const owner = {
    position: state.position,
    color,
    time,
    radius: stats.radius,
    targets: world.targets,
    get facing() {
      return state.facing;
    },
    get invulnerable() {
      return state.invulnerable;
    },
    // What the deck puts behind a blow (cards/stats.js): 1 is the moves as they were authored. The resolver
    // multiplies every hit event's damage by it, so a card drawn mid-fight is felt on the next cut.
    get attack() {
      return Number(mods?.attack?.() ?? 1);
    },
    // What the cards make of the crit (cards/stats.js critOf): the resolver rolls it on every cut that lands and
    // reads `null` as "no crit", so a body with no deck is exactly the body there was before cards.
    get critStats() {
      return mods?.crit?.() ?? null;
    },
    // `phasing` true passes through every body; 'enemies' (the roll) through the enemies only.
    push(dx, dz, phasing) {
      state.position.x += dx;
      state.position.z += dz;
      resolveCollision(state.position, stats.radius, phasing === true ? [] : phasing === 'enemies' ? world.solid ?? world.obstacles : world.obstacles);
    },
    // A boon's evade window (cards/specials.js, effect 'evade' — Momentum's Sidestep): for `seconds` every blow
    // aimed at the body is rolled against `chance`, and one that rolls under it misses. Never a move to make and
    // never a guard to raise: it is the special, so it is free. Re-arming keeps the longer window and the better
    // chance, so pressing again never shortens a good one.
    evade(seconds = 6, chance = 0.9) {
      const s = Math.max(0, Number(seconds) || 0);
      if (!(s > 0)) return 0;
      const c = Math.max(0, Math.min(1, Number(chance) || 0));
      state.evade.chance = Math.max(state.evade.seconds > 0 ? state.evade.chance : 0, c);
      state.evade.seconds = Math.max(state.evade.seconds, s);
      return s;
    },
    // An enemy's blade. A roll's invulnerable ticks take it whole; otherwise the body flashes, freezes,
    // drops what it was doing and is shoved along the blow once its hitstop ends.
    takeHit({ dirX = 0, dirZ = 0, knockback = 0, damage = 0, hit: blow = 'light' }) {
      if (state.invulnerable) {
        state.dodged += 1;
        return { dodged: true };
      }
      // The evade window (owner.evade below): a blow inside it is rolled, and a roll under the chance misses the
      // body entirely — no flash, no hitstop, no knockback, no breath spent, which is what makes it a special.
      if (state.evade.seconds > 0 && Math.random() < state.evade.chance) {
        state.dodged += 1;
        return { dodged: true, evaded: true };
      }
      // The guard stops a blow from in front: the blow runs from the attacker to the body, so it comes from
      // ahead when it runs against the facing.
      const guard = stats.block ?? {};
      const breath = stats.stamina ?? {};
      const against = -(dirX * Math.sin(state.facing) + dirZ * Math.cos(state.facing));
      if (state.blocking && against >= Math.cos((Number(guard.arc ?? 150) * HERO_DEG) / 2)) {
        // Raised as the blow came, the guard does not just stop it: it turns it (combat/deflect.js), and the
        // resolver throws the body behind it out of its swing (combat/resolve.js, CFG.creep.deflect).
        const deflect = isDeflect(guard, state.guardTicks, state.blocking);
        const hold = deflect ? Number(guard.deflectHitstop ?? guard.hitstop ?? 4) : Number(guard.hitstop ?? 4);
        const shove = deflect ? Number(guard.deflectPush ?? guard.push ?? 0) : Number(guard.push ?? 0.3);
        if (deflect) state.deflected += 1;
        else state.blocked += 1;
        flashOn().flash('#FFFFFF', Number(deflect ? guard.deflectFlash ?? guard.flash ?? 2 : guard.flash ?? 2) / 60);
        time.hold(hold * Number(CFG.combat.hitstopScale ?? 1));
        const metres = shove * Number(CFG.combat.knockbackScale ?? 1);
        Object.assign(knock, { x: dirX * metres, z: dirZ * metres, ticks: 6, total: 6, phasing: false, even: false });
        // A stopped blow goes somewhere: the blade does not move, so the ground under the feet takes it. It is
        // the heaviest of the three answers for that reason (CFG.ground.force.block), and a deflect heavier
        // still, because the blade turned it and the body behind it is off balance.
        onGround?.({ x: state.position.x, z: state.position.z, kind: deflect ? 'deflect' : 'block' });
        // A stopped blow costs the pools nothing: the guard is what armour is instead of. It costs the
        // breath, though — a hold costs more of it than a turn, so a deflect is the cheaper answer as well as
        // the deadlier one (game/vitals.js). An emptied pool breaks the guard where it stands.
        const cost = deflect
          ? costOf(breath.deflectCost, breath.deflectPerDamage, { damage, hit: blow })
          : costOf(breath.blockCost, breath.blockPerDamage, { damage, hit: blow });
        const spent = spendBreath(cost);
        onHurt?.({ damage: 0, blocked: true, deflected: deflect });
        return { dodged: false, blocked: true, deflected: deflect, stamina: spent.took, guardBroken: spent.broken };
      }
      const hit = CFG.combat.playerHit ?? {};
      state.struck += 1;
      flashOn().flash(hit.color ?? '#E83A8C', Number(hit.flash ?? 3) / 60);
      time.hold(Number(hit.hitstop ?? 6) * Number(CFG.combat.hitstopScale ?? 1));
      const metres = Number(knockback || hit.knockback || 0) * Number(CFG.combat.knockbackScale ?? 1);
      Object.assign(knock, { x: dirX * metres, z: dirZ * metres, ticks: 6, total: 6, phasing: false, even: false });
      // The blow lands on the body, so the turf it is standing on takes the shove as well.
      onGround?.({ x: state.position.x, z: state.position.z, kind: 'hurt' });
      if (runner.def && runner.def.id !== 'roll') runner.stop();
      // The body shows the blow (CFG.vagrant.react): a light one is a flinch, a heavy one a stagger, both played
      // by the model over the whole body — the number and the red flash now have a body behind them. The blow
      // holds the body for exactly as long as the pose does.
      const rules = reactRules();
      if (blow === 'heavy') {
        state.staggers += 1;
        startReact(Number(rules.staggerTicks ?? 30), 'stagger');
      } else {
        state.flinches += 1;
        startReact(Number(rules.flinchTicks ?? 14), 'stagger');
      }
      stun = Math.max(8, react.total);
      // What it takes off the body: the attacker's number, and game/battle.js answers the pools with it. A
      // blow that lands takes the wind out of the body too, which is the third thing the pool is spent on —
      // and it takes it for longer than a guard does: nothing comes back for `hitRegenDelay` seconds.
      const spent = spendBreath(costOf(breath.hitCost, breath.hitPerDamage, { damage, hit: blow }), breath.hitRegenDelay);
      onHurt?.({ damage: Number(damage) || 0, blocked: false });
      return { dodged: false, blocked: false, stamina: spent.took, guardBroken: spent.broken, staggered: blow === 'heavy' };
    },
  };

  const runner = createMoveRunner({
    get: moveset.get,
    hit: (payload) => onHit({ ...payload, attacker: owner }),
    activate: (def, travel) => onActive?.(def, state, travel),
  });

  const wish = new THREE.Vector3();
  const wanted = new THREE.Vector3();
  // The cuts still to come in this combo, and how long it stays open after a move has ended.
  let chain = null;
  let chainTimer = 0;
  // Ticks since the last move ended (the "Original" preset's breath between cuts reads it).
  let sinceMove = Infinity;
  let lastWish = null;
  let wishMemory = 0;
  // Presses waiting for the move playing now to end (CFG.combat.queue), oldest first.
  const queue = [];
  let lastOpener = null;
  // The string a held attack key has asked for, waiting for the cut before it; and whether this hold has
  // asked already.
  let stringWanted = false;
  let stringAsked = false;

  // Whether an attack is switched on (CFG.combat.allow) and exists.
  const allowed = (id) => CFG.combat.allow?.[id] !== false && Boolean(moveset.get(id));

  // A new combo: every opener that is on, in a random order that never opens on the last one's opener
  // again, then the finisher.
  function newCombo() {
    const list = (CFG.combat.openers ?? ['light1']).filter(allowed);
    for (let i = list.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    if (list.length > 1 && list[0] === lastOpener) list.push(list.shift());
    if (list.length) lastOpener = list[0];
    const finisher = CFG.combat.finisher ?? 'light4';
    if (allowed(finisher)) list.push(finisher);
    return list;
  }

  // The cut an attack press starts: the combo's next that is on, else the first of a new combo; null when
  // every cut is off. The rest of the combo waits in `chain`.
  function lightCut() {
    const rest = (chain ?? []).filter(allowed);
    const combo = rest.length ? rest : newCombo();
    if (!combo.length) return null;
    chain = combo.slice(1);
    return combo[0];
  }

  // A roll follows the held direction; the cursor only decides when nothing is held.
  function rollAngle(aimAngle, wishAngle) {
    const held = wishAngle ?? (wishMemory > 0 ? lastWish : null);
    if (held !== null) return held;
    return CFG.aim.dashTowardCursor && aimAngle !== null ? aimAngle : state.facing;
  }

  // Starts a move aimed on its first tick: at the cursor (with the aim's assist), stepped toward the enemy in
  // its magnet cone, or for the roll the held direction.
  function startMove(id, aimAngle, wishAngle, lead = 0) {
    const def = moveset.get(id);
    if (!def) return false;
    let angle = (id === 'roll' ? rollAngle(aimAngle, wishAngle) : aimAngle ?? wishAngle) ?? state.facing;
    let distance = def.move?.distance ?? 0;
    const target = id === 'roll' ? null : magnetTarget(state.position, angle, def.magnet, world.targets());
    if (target) {
      const dx = target.position.x - state.position.x;
      const dz = target.position.z - state.position.z;
      angle = Math.atan2(dx, dz);
      const gap = Math.hypot(dx, dz) - (target.radius ?? 0);
      if (def.lunge) {
        distance = THREE.MathUtils.clamp(gap - Number(def.lunge.stop ?? 1.4), Number(def.lunge.min ?? 0), Number(def.lunge.max ?? 6));
      } else {
        // Close the gap to a comfortable striking distance, never more than `max`, never into the body.
        const want = gap - (def.hitbox?.radius ?? 2) * 0.5;
        distance = want > distance ? Math.min(Number(def.magnet.max ?? 0.8), want) : Math.min(distance, Math.max(0, want));
      }
    }
    state.facing = angle;
    if (!runner.start(id, owner, { angle, distance, lead })) return false;
    // The roll's scripted travel is its whole movement; every other move keeps momentum. Every move is wind
    // spent, the roll included — `rollCost` for the travel, the cut and the finisher for the swing.
    const rules = stats.stamina ?? {};
    if (id === 'roll') {
      state.velocity.set(0, 0, 0);
      spendForMove(Number(rules.rollCost ?? 0));
    } else spendForMove(Number(LIGHTS.has(id) ? rules.attackCost ?? 0 : rules.attackHeavyCost ?? 0));
    state.cooldowns[id] = cooldownOf(id, def.cooldown ?? 0);
    if (!LIGHTS.has(id)) chain = null;
    chainTimer = CFG.combat.comboWindow;
    return true;
  }

  // The wait before a move can start again, with the cards' own hand on it: attack speed (swings a second, so 1.5
  // takes two thirds of the wait) for the cuts and the finisher, and the roll's own cooldown for the dodge
  // (cards/stats.js, `dodge` in the settings' body line). Nothing else is stretched — the moves are the moves.
  function cooldownOf(id, seconds) {
    const base = Math.max(0, Number(seconds) || 0);
    if (!base) return base;
    if (id === 'roll') {
      const scale = Math.max(0.05, Number(mods?.dodge?.() ?? 1));
      return base * scale;
    }
    if (!LIGHTS.has(id) && id !== 'special') return base;
    const speed = Math.max(0.25, Number(mods?.attackSpeed?.() ?? 1));
    return base / speed;
  }

  // Everything a press may start this tick, in order: the roll, the string and the next cut. A press that
  // cannot start yet is left in its buffer, so it comes out on the first tick the move allows.
  function act(input, aimAngle, wishAngle) {
    input.take('alt');
    const def = runner.def;
    const allows = (kind) => !def || runner.canCancel(kind);
    const rollCuts = CFG.combat.rollCancels !== false;
    // A broken guard takes the dodge with it: while the arms are down after a break, a press of roll is lost
    // rather than held over, so it cannot come out the instant the lock lifts as if nothing had happened. A
    // cut is still allowed — an empty pool costs the blade, not the feet (see spendForMove).
    if (guardLock > 0 && input.take('dash')) {
      state.rollsRefused = (state.rollsRefused ?? 0) + 1;
      return;
    }
    if (state.cooldowns.roll <= 0 && stun <= 0 && (rollCuts || allows('roll')) && input.take('dash')) {
      queue.length = 0;
      stringWanted = false;
      startMove('roll', aimAngle, wishAngle);
      return;
    }
    if (stun > 0) return;
    if (!CFG.combat.attacksEnabled) {
      input.take('attack');
      input.take('special');
      return;
    }
    if (!allowed('special')) input.take('special');
    // The held attack key's string comes out the tick the cut before it has struck, or straight away.
    if (stringWanted) {
      const after = !def || (LIGHTS.has(def.id) && runner.phase === 'recovery') || (def.id === 'roll' && runner.canCancel('attack'));
      if (!allowed('special')) stringWanted = false;
      else if (after && state.cooldowns.special <= 0) {
        stringWanted = false;
        queue.length = 0;
        input.take('attack');
        startMove('special', aimAngle, wishAngle);
        return;
      }
    }
    if (CFG.combat.queue !== false) {
      queued(input, aimAngle, wishAngle);
      return;
    }
    // The "Original" preset's pause between cuts.
    if (!def && sinceMove < Number(CFG.combat.chainDelay ?? 0)) return;
    if (state.cooldowns.special <= 0 && allows('attack') && input.take('special')) {
      startMove('special', aimAngle, wishAngle);
      return;
    }
    const chaining = def && LIGHTS.has(def.id) && chain?.length;
    if (allows(chaining ? 'combo' : 'attack') && input.take('attack')) {
      const cut = lightCut();
      if (cut) startMove(cut, aimAngle, wishAngle);
    }
  }

  // Every attack plays to its end. A press while a move plays joins the queue (up to queueDepth), and the
  // queue's oldest comes out on the tick the move ends, or the roll's attackFrom tick — or, for a cut after a
  // cut, chainOverlap ticks before the end, so the arm travels out of one into the next. The combo carries
  // on from whatever ended last.
  function queued(input, aimAngle, wishAngle) {
    const depth = Math.max(1, Number(CFG.combat.queueDepth ?? 2));
    for (const kind of ['special', 'attack']) {
      if (queue.length < depth && input.take(kind)) queue.push(kind);
    }
    const def = runner.def;
    const overlap = Math.max(0, Number(CFG.combat.chainOverlap ?? 0));
    const flowing = def && LIGHTS.has(def.id) && queue[0] === 'attack' && overlap > 0 && runner.left <= overlap;
    const free = !def || flowing || (def.id === 'roll' && runner.canCancel('attack'));
    if (!free || !queue.length) return;
    if (!def && sinceMove < Number(CFG.combat.chainDelay ?? 0)) return;
    const kind = queue.shift();
    if (kind === 'special') {
      if (state.cooldowns.special <= 0) startMove('special', aimAngle, wishAngle);
    } else {
      const cut = lightCut();
      if (cut) startMove(cut, aimAngle, wishAngle, flowing ? runner.left : 0);
    }
  }

  // The pace the body runs at: the rigged model's own, when it has them — the ground speed its run and
  // sprint clips were made at, so the feet keep to the ground — and the panel's otherwise.
  // The cards' own hand on it: a deck can make a body quicker or slower (cards/stats.js), and the model's own
  // paces are scaled with it rather than replaced, so the feet stay on the ground they were made for.
  const modPace = () => Math.max(0.1, Number(mods?.pace?.() ?? 1));
  const paceOf = (sprint) => (sprint
    ? (rig.userData.paces?.run ?? stats.runSpeed) * modPace()
    : (rig.userData.paces?.walk ?? stats.walkSpeed) * modPace());

  // The share of the pace the body keeps running `rel` radians off its facing: 1 forward, strafeSpeed side
  // on, backSpeed backwards, blended on the angle between.
  function directionShare(rel) {
    const c = Math.cos(rel);
    const strafe = Number(stats.strafeSpeed ?? 1);
    const back = Number(stats.backSpeed ?? 1);
    return c >= 0 ? strafe + (1 - strafe) * c : strafe + (back - strafe) * -c;
  }

  // The guard comes up while the block key is held and no move plays, and stops blows once it has been up
  // holdFrom ticks; it drops at once for a move, and eases down over `lower` ticks when let go. An empty pool
  // keeps it down: `staminaBroken` stays true until the breath is back to the pool's recover share, so
  // holding the key through a break does nothing at all until then.
  function raiseGuard(ticks, input) {
    const guard = stats.block ?? {};
    const breathless = Boolean(pool()?.broken);
    state.staminaBroken = breathless;
    const down = Boolean(input.held.block) && !runner.def;
    const up = down && stun <= 0 && guardLock <= 0 && !breathless;
    const rate = up ? 1 / Math.max(1, Number(guard.raise ?? 4)) : -1 / Math.max(1, Number(guard.lower ?? 6));
    state.guard = runner.def || breathless ? 0 : THREE.MathUtils.clamp(state.guard + rate * ticks, 0, 1);
    // The deflect window counts from the key, not from the blade being free to come up (combat/deflect.js): an
    // emptied pool or a stagger holds the guard down, and the moment it lifts again is not a fresh raise — only
    // letting go and pressing again is. Without this the recovery from a break hands out a turn nobody asked for.
    state.guardTicks = down ? state.guardTicks + ticks : 0;
    state.blocking = up && state.guardTicks >= Number(guard.holdFrom ?? 3);
  }

  // Input-driven travel; scale below 1 slows the body while a move runs instead of rooting it.
  function steer(dt, input, scale) {
    wish.set(input.wish.x, 0, input.wish.y);
    const moving = wish.lengthSq() > 0.01;
    const rel = moving ? angleDelta(state.facing, Math.atan2(wish.x, wish.z)) : 0;
    const sprint = input.sprint && state.guard <= 0;
    const top = paceOf(sprint) * scale * (moving ? directionShare(rel) : 1);
    state.topSpeed = top;
    wanted.copy(wish).multiplyScalar(top);

    const accel = input.sprint ? stats.sprintAccelTime ?? stats.accelTime : stats.accelTime;
    const ramp = Math.max(moving ? accel : stats.decelTime, 1e-3);
    const rate = (moving ? paceOf(input.sprint) : paceOf(true)) / ramp;
    const delta = wanted.sub(state.velocity);
    if (delta.length() > rate * dt) delta.setLength(rate * dt);
    state.velocity.add(delta);

    state.position.addScaledVector(state.velocity, dt);
    // While a roll's carry takes the body out the far side of an enemy, the enemy does not shove it back.
    const carrying = knock.ticks > 0 && knock.phasing === 'enemies';
    resolveCollision(state.position, stats.radius, carrying ? world.solid ?? world.obstacles : world.obstacles);
  }

  // Where the body faces when no move holds it: the cursor, through the aim's turn (a delay, a rate and a
  // cone the feet have to move out of, core/turn.js), or the run while sprinting if sprintFacing says so,
  // and the run when there is no cursor or stick.
  function face(dt, input, aim, faceAngle, wishAngle) {
    const moving = wishAngle !== null;
    state.facingGoal = null;
    const sprinting = input.sprint && moving && stats.sprintFacing === 'move';
    if (CFG.aim.faceCursor && faceAngle !== null && aim.mode !== 'move' && !sprinting) {
      state.facingGoal = faceAngle;
      state.facing = turn.toward(state.facing, faceAngle, dt, CFG.aim.turn, moving);
      feetTurn.forget();
    } else if (moving) {
      // The run's own turn is the feet's: the body is going that way, so it swings round to it over a few
      // frames instead of snapping — the same eased turner as the aim's, with no delay and no cone.
      state.facingGoal = wishAngle;
      state.facing = feetTurn.toward(state.facing, wishAngle, dt, stats);
    } else {
      // Standing with nothing to face: the next run starts its swing from a standstill.
      feetTurn.forget();
    }
  }

  // A body that is down does nothing: no keys reach it, nothing is aimed, and the clips it was showing are let
  // go. `quiet` and `noAim` are what it is handed instead of the player's.
  const quiet = { wish: new THREE.Vector3(), held: {}, take: () => false };
  const noAim = { direction: new THREE.Vector3(), raw: new THREE.Vector3() };

  function update(dt, input, aim) {
    const ticks = dt * CFG.combat.fps;
    for (const key of Object.keys(state.cooldowns)) {
      state.cooldowns[key] = Math.max(0, state.cooldowns[key] - dt);
    }
    stun = Math.max(0, stun - ticks);
    // The evade window runs on the body's own clock, so it is spent whether or not anything swings at it.
    if (state.evade.seconds > 0) {
      state.evade.seconds = Math.max(0, state.evade.seconds - dt);
      if (state.evade.seconds === 0) state.evade.chance = 0;
    }
    guardLock = Math.max(0, guardLock - ticks);
    tickDown(dt);
    tickReact(dt);
    // A body that is down does nothing at all until the fight puts it back on its feet.
    if (state.dead) {
      input = quiet;
      aim = noAim;
    }
    // The chain stays open while a move plays and for the combo window after it; then it starts over.
    chainTimer = Math.max(0, chainTimer - dt);
    if (runner.def) chainTimer = CFG.combat.comboWindow;
    if (chainTimer <= 0) chain = null;
    sinceMove = runner.def ? 0 : sinceMove + ticks;

    const aimAngle = aim.direction.lengthSq() > 1e-6 ? Math.atan2(aim.direction.x, aim.direction.y) : null;
    const raw = aim.raw ?? aim.direction;
    const faceAngle = raw.lengthSq() > 1e-6 ? Math.atan2(raw.x, raw.y) : aimAngle;
    const wishAngle = input.wish.lengthSq() > 0.01 ? Math.atan2(input.wish.x, input.wish.y) : null;

    if (wishAngle !== null) {
      lastWish = wishAngle;
      wishMemory = stats.roll.wishMemory;
    } else {
      wishMemory = Math.max(0, wishMemory - dt);
    }
    if (input.held.attack) state.held += ticks;
    else state.held = 0;
    if (state.held <= 0) stringAsked = false;
    else if (!stringAsked && state.held >= Number(CFG.combat.stringHold ?? 18)) {
      stringAsked = true;
      if (state.cooldowns.special <= 0 && allowed('special') && CFG.combat.attacksEnabled) {
        stringWanted = true;
        queue.length = 0;
      }
    }
    if (stun > 0) stringWanted = false;

    act(input, aimAngle, wishAngle);
    raiseGuard(ticks, input);
    // Running breaks out of a move's follow-through, unless an attack is queued behind it.
    if (runner.def && runner.def.id !== 'roll' && !queue.length && wishAngle !== null && runner.canCancel('move')) runner.stop();

    if (runner.def) {
      const def = runner.def;
      const rolling = def.id === 'roll';
      if (rolling) state.velocity.set(0, 0, 0);
      const rollAngleNow = runner.angle;
      runner.update(dt);
      if (rolling && runner.def?.id !== 'roll') carryThrough(rollAngleNow);
      const index = runner.phase === 'startup' ? 0 : runner.phase === 'active' ? 1 : 2;
      const share = Array.isArray(def.steer) ? Number(def.steer[index] ?? 0) : CFG.combat.attackMove;
      if (!rolling) steer(dt, input, share * CFG.combat.attackMove);
      // The move holds the facing it was aimed at; the roll faces where it rolls. The aim's turn rests
      // behind it, planted where the move puts the feet, so coming out of a cut does not spend a delay
      // already run.
      state.facing = runner.def ? runner.angle : state.facing;
      turn.planted = state.facing;
      turn.forget();
      feetTurn.forget();
      if (!runner.def) face(dt, input, aim, faceAngle, wishAngle);
    } else {
      const guardPace = 1 - (1 - Number(stats.block?.move ?? 0.45)) * state.guard;
      steer(dt, input, (stun > 0 ? 0.3 : 1) * guardPace);
      face(dt, input, aim, faceAngle, wishAngle);
    }

    // A shove from a hit, eased out over its ticks.
    if (knock.ticks > 0) {
      const t0 = 1 - knock.ticks / knock.total;
      knock.ticks = Math.max(0, knock.ticks - ticks);
      const t1 = 1 - knock.ticks / knock.total;
      const e = knock.even ? (t) => t : (t) => 1 - (1 - t) * (1 - t);
      const share = e(t1) - e(t0);
      owner.push(knock.x * share, knock.z * share, knock.phasing);
    }
    flash?.update(dt);

    const def = runner.def;
    state.invulnerable = Boolean(def?.invuln && runner.frame >= def.invuln[0] && runner.frame <= def.invuln[1]);
    if (state.velocity.lengthSq() > 0.01) state.runAngle = angleDelta(state.facing, Math.atan2(state.velocity.x, state.velocity.z));
    state.speed = state.velocity.length();
    state.move = runner.def?.id ?? null;
    state.frame = runner.frame;
    state.phase = runner.phase;
    state.hitbox = runner.def?.hitbox ?? null;
    state.roll = state.move === 'roll' ? runner.progress : 0;
    state.guardLocked = guardLock > 0;

    rig.position.copy(state.position);
    rig.rotation.y = state.facing;
    // The roll: one full forward turn about the hips, eased so it tucks fast and comes up slow. Turning
    // the rig about its feet would swing the head through the floor, so the pivot is lifted to `hip` by
    // moving the rig the other way round the same circle.
    // A rigged body that carries its own roll clip tumbles in the clip instead (characters/vagrantModel.js).
    const hip = 0.55;
    const tumble = state.roll > 0 && !rig.userData.ownsRoll ? Math.PI * 2 * (1 - (1 - state.roll) * (1 - state.roll)) : 0;
    rig.rotation.x = tumble;
    if (tumble) {
      const lift = hip - hip * Math.cos(tumble);
      const ahead = -hip * Math.sin(tumble);
      rig.position.x += Math.sin(state.facing) * ahead;
      rig.position.z += Math.cos(state.facing) * ahead;
      rig.position.y += lift;
    }
    rig.userData.roll?.(state.roll);
    // Going down: the body tips forward about its feet, `deathFall` degrees over `deathTicks`, and lies there
    // until it is up again. The react clip has it doubled over while it falls, so the two read together.
    // Tipped over by code only while no knocked-down clip is in play: the eased topple, and a lean to one side
    // so it is not a plank hinging on its feet. A real clip is the whole of it.
    const fall = Number(reactRules().deathFall ?? 78) * HERO_DEG * state.downTilt;
    rig.rotation.x += fall;
    rig.rotation.z = Number(reactRules().deathSide ?? 8) * HERO_DEG * state.downTilt;
    const playing = runner.def;
    rig.userData.animate?.({
      dt,
      speed: state.speed,
      maxSpeed: paceOf(true),
      // The run's angle off the facing, so the legs can run that way under a chest that faces the cursor.
      runAngle: state.runAngle,
      guard: state.guard,
      // The blow the body is showing, if any: the clip role, the second of it, and how much of the body it has
      // (characters/vagrantModel.js blends everything else away by as much).
      react: state.react ? { role: state.react, time: react.time, share: state.reactShare } : null,
      // `phase` is startup, active or recovery and `t` how far through that phase the move is, 0 to 1, so
      // a body can wind up, cut and come back to its guard on the move's own frames; `frame` and `def` give
      // the model the whole of the move's data for its retime.
      move: playing
        ? {
            id: playing.id,
            def: playing,
            frame: runner.frame,
            lead: runner.lead,
            rawFrame: runner.rawFrame,
            progress: runner.progress,
            swing: Math.min(1, runner.frame / Math.max(playing.frames.startup + playing.frames.active, 1)),
            phase: runner.phase,
            t: phaseShare(playing.frames, runner.frame),
          }
        : null,
    });
  }

  // Where the drawn frame puts the body between two ticks (main.js, on screens faster than 60 Hz).
  // `view` is the body's ground position as drawn, for the camera to follow.
  const drawn = { from: new THREE.Vector3(), to: new THREE.Vector3(), at: new THREE.Vector3(), atFrom: new THREE.Vector3(), yawFrom: 0, yawTo: 0, ready: false };
  const view = new THREE.Vector3().copy(state.position);
  function settle() {
    drawn.from.copy(drawn.ready ? drawn.to : rig.position);
    drawn.atFrom.copy(drawn.ready ? drawn.at : state.position);
    drawn.yawFrom = drawn.ready ? drawn.yawTo : rig.rotation.y;
    drawn.to.copy(rig.position);
    drawn.at.copy(state.position);
    drawn.yawTo = rig.rotation.y;
    drawn.ready = true;
    view.copy(state.position);
  }
  function interpolate(alpha) {
    if (!drawn.ready) return;
    rig.position.lerpVectors(drawn.from, drawn.to, alpha);
    rig.rotation.y = drawn.yawFrom + angleDelta(drawn.yawFrom, drawn.yawTo) * alpha;
    view.lerpVectors(drawn.atFrom, drawn.at, alpha);
  }

  return {
    state,
    update,
    owner,
    time,
    turn,
    settle,
    interpolate,
    view,
    // Starts a move as a press would, aimed along the facing (tests/feel/verify.mjs).
    start: (id) => startMove(id, state.facing, null),
    // The evade window, for the room's boon handler (room.js boonRelease): `seconds`, `chance`.
    evade: (seconds, chance) => owner.evade(seconds, chance),
    // A special that carries the body (vfx/effects/ult.js `dash`): an even slide to (x, z) over `seconds`, through
    // the enemies in the way, on the same carry a roll uses to clear a body it ends inside.
    slide: (x, z, seconds = 0.17) => {
      const dx = x - state.position.x, dz = z - state.position.z;
      const ticks = Math.max(2, Math.round(seconds * 60));
      Object.assign(knock, { x: dx, z: dz, ticks, total: ticks, phasing: 'enemies', even: true });
    },
    canCancel: (kind) => runner.canCancel(kind),
  };
}
