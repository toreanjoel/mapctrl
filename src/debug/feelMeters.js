// The feel meters: what the player waits for, counted in 60 Hz ticks of game time.
//
// main.js calls tick() once after every simulation step. Each tick the hero and every target are read as a
// handful of world points (the root, the hands, head, hips and feet, the blade). A press or a hit is answered
// on the first tick a point leaves the path it was on by more than FEEL_POINT — about a pixel at the play
// camera's distance. The path is the point's own motion over the two ticks before, carried on, so an idle's
// sway or a run's stride is not mistaken for an answer. A latency of 0 is an answer drawn on the very frame
// the press or the hit happened.
//
//   press  press → the move started in logic (`start`), press → first visible change (`seen`)
//   hit    hit → the target's flash, its pose (points against its own root) and its body moving (`push`)
//   move   startup, active and recovery ticks as played, the hitstop it sat through, the ticks it hit on,
//          and the ticks the body stood free before the next move began
//   loco   time to top speed and to a stop, turn time and rate, and how fast a planted foot slides
//
// Everything is kept in `log` (newest last) for the harness in tests/feel/, and the overlay shows the latest.

import * as THREE from 'three';
import { CFG } from '../config.js';
import { angleDelta } from '../core/math.js';

const FEEL_TICK = 1 / 60;
const FEEL_POINT = 0.02;
const FEEL_ROOT = 0.01;
const FEEL_YAW = THREE.MathUtils.degToRad(2);
const FEEL_LIMIT = 45;
// An answer only counts inside this many ticks: an idle's own drift stays under FEEL_POINT for at least this
// long off its carried-on path (the harness's probe checks it, tests/feel/measure.mjs), so later than this
// a "change" may be the idle and not an answer.
const FEEL_WINDOW = 10;
// Ticks of a hit's reaction kept as a profile: the pose's distance off its path, in centimetres, per tick.
const FEEL_PROFILE = 16;
const FEEL_KEEP = 300;
const FEEL_HERO_BONES = /(RightHand|LeftHand|Head|Hips|Spine2|LeftFoot|RightFoot|LeftToeBase|RightToeBase)$/;
const FEEL_TARGET_BONES = /(RightHand|LeftHand|Head|Hips|Spine2|RightForeArm|LeftForeArm)$/;
const FEEL_ACTIONS = { attack: /^light/, special: /^special$/, dash: /^roll$/ };

const feelScratch = new THREE.Vector3();

// The first emissive material under a body, as one number that changes when its glow does.
function feelGlow(root) {
  let found = null;
  root.traverse((node) => {
    if (found || !node.material) return;
    const material = Array.isArray(node.material) ? node.material[0] : node.material;
    if (material?.emissive) found = material;
  });
  return found;
}

function feelGlowValue(material) {
  if (!material) return 0;
  const e = material.emissive;
  return e.r + e.g * 3 + e.b * 7 + material.emissiveIntensity * 11;
}

// A body read the same way every tick: `points` fills a flat array of world xyz, the root first.
function feelBody(kind, source) {
  const body = { kind, source, bones: null, boneHost: null, glow: null, prev: null, prev2: null };
  body.read = () => {
    const out = [];
    const push = (v) => out.push(v.x, v.y, v.z);
    if (kind === 'hero') {
      const rig = source;
      rig.updateMatrixWorld(true);
      push(rig.getWorldPosition(feelScratch));
      const holder = rig.getObjectByName('vagrant-model');
      if (holder !== body.boneHost) {
        body.boneHost = holder;
        body.bones = [];
        holder?.traverse((node) => {
          if (node.isBone && FEEL_HERO_BONES.test(node.name)) body.bones.push(node);
        });
      }
      for (const bone of body.bones ?? []) push(bone.getWorldPosition(feelScratch));
      if (rig.userData.hand) push(rig.userData.hand.getWorldPosition(feelScratch));
      return { pts: out, yaw: rig.rotation.y, glow: 0 };
    }
    const target = source;
    const root = target.group;
    root.updateMatrixWorld(true);
    push(root.getWorldPosition(feelScratch));
    const holder = target.body?.holder ?? null;
    if (holder !== body.boneHost) {
      body.boneHost = holder;
      body.bones = [];
      holder?.traverse((node) => {
        if (node.isBone && FEEL_TARGET_BONES.test(node.name)) body.bones.push(node);
      });
      body.glow = feelGlow(holder ?? root);
    }
    if (body.bones?.length) {
      for (const bone of body.bones) push(bone.getWorldPosition(feelScratch));
    } else {
      const h = Number(target.height) || 1.7;
      for (const [x, y] of [[0, h], [0, h * 0.55], [0.3, h * 0.75]]) {
        push(feelScratch.set(x, y, 0).applyMatrix4(root.matrixWorld));
      }
    }
    if (!body.glow) body.glow = feelGlow(root);
    return { pts: out, yaw: root.rotation.y, glow: feelGlowValue(body.glow) };
  };
  return body;
}

// How far the points of `now` are off the path `prev2 → prev` carried on for `k + 1` ticks. `relative`
// measures every point against its own body's root (a pose), `rootOnly` the root alone (the body moving).
function feelDeviation(now, prev, prev2, k, { relative = false, rootOnly = false } = {}) {
  const a = now.pts;
  const b = prev.pts;
  const c = prev2.pts;
  const n = Math.min(a.length, b.length, c.length);
  let worst = 0;
  const last = rootOnly ? 3 : n;
  for (let i = relative ? 3 : 0; i < last; i += 3) {
    let dev = 0;
    for (let j = 0; j < 3; j += 1) {
      const ra = relative ? a[j] : 0;
      const rb = relative ? b[j] : 0;
      const rc = relative ? c[j] : 0;
      const pb = b[i + j] - rb;
      const pc = c[i + j] - rc;
      const predicted = pb + (k + 1) * (pb - pc);
      const d = a[i + j] - ra - predicted;
      dev += d * d;
    }
    worst = Math.max(worst, Math.sqrt(dev));
  }
  return worst;
}

export function createFeelMeters({ players, targets, hitstop }) {
  const log = [];
  const pending = [];
  const bodies = new Map();
  let tick = 0;
  let hitsThisTick = [];
  const record = (entry) => {
    log.push({ tick, ...entry });
    if (log.length > FEEL_KEEP) log.shift();
  };

  const hero = players[0];
  const heroBody = feelBody('hero', hero.rig);
  const bodyOf = (target) => {
    let body = bodies.get(target);
    if (!body) {
      body = feelBody('target', target);
      bodies.set(target, body);
    }
    return body;
  };

  // The move as it plays, and locomotion's running measures.
  let move = null;
  let lastMove = null;
  let wished = false;
  let accel = null;
  let decel = null;
  let turn = null;
  let lastSpeed = 0;
  let lastFacing = null;
  let movePrev = null;
  const slide = { samples: [], time: 0, travel: 0, moving: 0, toes: null, host: null, was: [] };
  const latest = { press: {}, hit: null, move: null, accel: null, decel: null, turn: null, slide: null };

  // Called by main.js just before the resolver: notes the hit on this tick, then lets it land.
  function beforeHit(payload) {
    hitsThisTick.push({ target: payload.target, id: payload.def?.id ?? '?', heavy: payload.def?.hit === 'heavy', event: payload.eventIndex ?? 0 });
  }

  function startPress(action, from, at = tick) {
    if (!heroBody.prev || !heroBody.prev2) return;
    pending.push({
      type: 'press', action, at, from, body: heroBody, prev: heroBody.prev, prev2: heroBody.prev2,
      start: null, seen: null,
    });
  }

  function startHit(hit, list) {
    const body = bodyOf(hit.target);
    if (!body.prev || !body.prev2) return;
    const creep = typeof hit.target.state === 'string';
    const index = list.filter((t) => (typeof t.state === 'string') === creep).indexOf(hit.target);
    pending.push({
      type: 'hit', at: hit.at ?? tick, id: hit.id, heavy: hit.heavy, body, prev: body.prev, prev2: body.prev2,
      name: `${creep ? 'creep' : 'dummy'} ${index + 1}`,
      state: hit.target.state ?? null, flash: null, pose: null, push: null, profile: [],
    });
  }

  function evaluate(nowOf) {
    for (let i = pending.length - 1; i >= 0; i -= 1) {
      const p = pending[i];
      const k = tick - p.at;
      const now = nowOf(p.body);
      if (!now) continue;
      if (p.type === 'press') {
        if (p.seen === null && k <= FEEL_WINDOW) {
          const dev = feelDeviation(now, p.prev, p.prev2, k);
          const yaw = Math.abs(angleDelta(p.prev.yaw + (k + 1) * angleDelta(p.prev2.yaw, p.prev.yaw), now.yaw));
          if (dev >= FEEL_POINT || feelDeviation(now, p.prev, p.prev2, k, { rootOnly: true }) >= FEEL_ROOT || yaw >= FEEL_YAW) p.seen = k;
        }
        const want = FEEL_ACTIONS[p.action];
        if (want && p.start === null && move && move.start === tick && want.test(move.id)) p.start = k;
        const done = (p.seen !== null || k >= FEEL_WINDOW) && (!want || p.start !== null);
        if (done || k >= FEEL_LIMIT) {
          pending.splice(i, 1);
          const entry = { kind: 'press', action: p.action, from: p.from, seen: p.seen, start: want ? p.start : undefined };
          latest.press[p.action] = entry;
          record(entry);
        }
      } else {
        const pose = feelDeviation(now, p.prev, p.prev2, k, { relative: true });
        const push = feelDeviation(now, p.prev, p.prev2, k, { rootOnly: true });
        p.profile.push(Math.round(pose * 1000) / 10);
        if (p.flash === null && k <= FEEL_WINDOW && Math.abs(now.glow - p.prev.glow) > 1e-4) p.flash = k;
        if (p.pose === null && k <= FEEL_WINDOW && pose >= FEEL_POINT) p.pose = k;
        if (p.push === null && k <= FEEL_WINDOW && push >= FEEL_ROOT) p.push = k;
        if (k >= FEEL_PROFILE - 1) {
          pending.splice(i, 1);
          const entry = {
            kind: 'hit', move: p.id, target: p.name, heavy: p.heavy, state: p.state,
            flash: p.flash, pose: p.pose, push: p.push, profile: p.profile,
          };
          latest.hit = entry;
          record(entry);
        }
      }
    }
  }

  function trackMove(state, frozen) {
    const id = state.move;
    const restarted = move && id === move.id && state.frame < move.frame - 1e-6;
    if (move && (id !== move.id || restarted)) {
      move.end = tick;
      move.into = id ?? null;
      finishMove();
    }
    if (id && !move) {
      move = { id, start: tick, frame: 0, startup: 0, active: 0, recovery: 0, frozen: 0, hits: [], end: null, into: null };
      move.free = lastMove && lastMove.into === null ? tick - lastMove.end : 0;
    }
    if (move) {
      if (frozen) move.frozen += 1;
      else if (state.phase) move[state.phase] += 1;
      move.frame = state.frame;
    }
  }

  function finishMove() {
    const done = move;
    move = null;
    lastMove = done;
    const entry = {
      kind: 'move', id: done.id, startup: done.startup, active: done.active, recovery: done.recovery,
      frozen: done.frozen, total: done.end - done.start, hits: done.hits, into: done.into, free: done.free,
    };
    latest.move = entry;
    record(entry);
  }

  function trackLoco(state, control) {
    const wishing = control.wish.lengthSq() > 0.01;
    const top = Number(state.topSpeed) || 0;
    if (wishing && !wished && !state.move) accel = { at: tick, top };
    if (!wishing && wished && !state.move) decel = { at: tick, from: lastSpeed };
    wished = wishing;
    if (accel) {
      if (!wishing || state.move) accel = null;
      else if (top > 0 && state.speed >= top * 0.95) {
        latest.accel = { kind: 'accel', seconds: (tick - accel.at + 1) * FEEL_TICK, top };
        record(latest.accel);
        accel = null;
      } else if (tick - accel.at > 120) accel = null;
    }
    if (decel) {
      if (wishing || state.move) decel = null;
      else if (state.speed <= Math.max(0.05, decel.from * 0.05)) {
        latest.decel = { kind: 'decel', seconds: (tick - decel.at + 1) * FEEL_TICK, from: decel.from };
        record(latest.decel);
        decel = null;
      } else if (tick - decel.at > 120) decel = null;
    }
    lastSpeed = state.speed;

    // A turn: the facing was more than 30° off where the body wants to face at the start of this tick; it
    // ends inside 3°. Measured from the facing the last tick ended on, so this tick's own turning counts.
    const goal = state.facingGoal;
    const before = lastFacing ?? state.facing;
    lastFacing = state.facing;
    if (goal !== null && goal !== undefined && !state.move) {
      const off = Math.abs(angleDelta(state.facing, goal));
      const was = Math.abs(angleDelta(before, goal));
      if (!turn && was > THREE.MathUtils.degToRad(30)) turn = { at: tick, from: before, angle: was, seen: null };
      if (turn) {
        if (turn.seen === null && Math.abs(angleDelta(turn.from, state.facing)) >= FEEL_YAW) turn.seen = tick - turn.at;
        if (off < THREE.MathUtils.degToRad(3)) {
          const seconds = (tick - turn.at + 1) * FEEL_TICK;
          latest.turn = { kind: 'turn', degrees: THREE.MathUtils.radToDeg(turn.angle), seconds, rate: THREE.MathUtils.radToDeg(turn.angle) / seconds, seen: turn.seen };
          record(latest.turn);
          turn = null;
        } else if (tick - turn.at > 120) turn = null;
      }
    } else {
      turn = null;
    }
  }

  // A planted foot's slide. While the body moves, each toe is "down" in the lowest 15% of the heights it has
  // been at over the last second and moving along the ground at under half the body's speed — a foot in the
  // air passes the body. A down foot should stand still on the ground: the median of its speed along it over
  // the ticks it is down is the slide (the median, so the touch-down and lift-off ticks do not count). A
  // walk clip played too slow for the body's pace drags its feet forward, too fast pushes them back; either
  // way the number grows.
  function trackSlide(rig, state) {
    const holder = rig.getObjectByName('vagrant-model');
    if (holder !== slide.host) {
      slide.host = holder;
      slide.toes = [];
      holder?.traverse((node) => {
        if (node.isBone && /(Left|Right)ToeBase$/.test(node.name)) slide.toes.push(node);
      });
      slide.was = slide.toes.map(() => ({ p: null, heights: [] }));
    }
    if (!slide.toes?.length) return;
    const moving = state.speed > 0.5 && !state.move;
    slide.toes.forEach((toe, i) => {
      const p = toe.getWorldPosition(new THREE.Vector3());
      const was = slide.was[i];
      was.heights.push(p.y);
      if (was.heights.length > 60) was.heights.shift();
      if (moving && was.p && was.heights.length >= 30) {
        const low = Math.min(...was.heights);
        const high = Math.max(...was.heights);
        const speed = Math.hypot(p.x - was.p.x, p.z - was.p.z) / FEEL_TICK;
        if (p.y <= low + (high - low) * 0.15 && speed < state.speed * 0.5) {
          slide.samples.push(speed);
          slide.time += FEEL_TICK;
        }
      }
      if (!moving) was.heights.length = 0;
      was.p = p;
    });
    if (moving) {
      slide.travel += state.speed * FEEL_TICK;
      slide.moving += FEEL_TICK;
    }
    if (slide.time >= 0.5) {
      const sorted = slide.samples.sort((a, b) => a - b);
      latest.slide = { kind: 'slide', speed: sorted[Math.floor(sorted.length / 2)], body: slide.travel / Math.max(FEEL_TICK, slide.moving) };
      record(latest.slide);
      slide.samples = [];
      slide.time = 0;
      slide.travel = 0;
      slide.moving = 0;
    }
  }

  function tickOnce() {
    tick += 1;
    const state = hero.hero.state;
    const control = hero.control;
    // The hero's own hitstop (core/bodyTime.js): its move does not advance while it is frozen.
    // Counted from the tick after the hit: on the hit tick itself the body has already run.
    const t = hero.hero.time;
    const frozen = t ? t.freeze > 0 && t.freeze <= t.freezeTotal : hitstop?.active ?? false;
    const cache = new Map();
    const nowOf = (body) => {
      if (!cache.has(body)) cache.set(body, body.read());
      return cache.get(body);
    };

    trackMove(state, frozen);
    for (const action of control.pressed ?? []) startPress(action, movePrev);
    if (control.wish.lengthSq() > 0.01 && !wished && !state.move) startPress('move', null);
    const list = targets();
    for (const hit of hitsThisTick) {
      if (move && hit.id !== 'probe') move.hits.push(tick - move.start);
      startHit(hit, list);
    }
    hitsThisTick = [];
    evaluate(nowOf);
    trackLoco(state, control);
    trackSlide(hero.rig, state);

    movePrev = state.move;
    heroBody.prev2 = heroBody.prev;
    heroBody.prev = nowOf(heroBody);
    for (const target of list) {
      const body = bodyOf(target);
      body.prev2 = body.prev;
      body.prev = nowOf(body);
    }
  }

  return {
    log,
    latest,
    beforeHit,
    tick: tickOnce,
    // A press of nothing on the next tick: an idle body should never be "seen" answering it. The harness
    // calibrates the thresholds with it.
    probe(label = 'probe') {
      startPress(label, movePrev, tick + 1);
    },
    // A hit of nothing on a target, from the next tick: its idle should never read as a reaction.
    probeTarget(target) {
      startHit({ target, id: 'probe', heavy: false, at: tick + 1 }, targets());
    },
    get now() {
      return tick;
    },
    get enabled() {
      return CFG.debug?.meters !== false;
    },
    clear() {
      log.length = 0;
      pending.length = 0;
      latest.press = {};
      latest.hit = latest.move = latest.accel = latest.decel = latest.turn = latest.slide = null;
    },
  };
}
