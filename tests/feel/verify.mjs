// verify.mjs: the feel pass's automated checks, run on the built page in headless Chromium, tick by tick.
//
//   frame data   every move's startup / active / recovery ticks are its config's
//   contact      a hit lands on the tick the move reaches its first active frame
//   reaction     the struck body's flash and pose answer on the hit tick (0–1 ticks)
//   cancels      every cut plays to its end and the next waits in the queue; the roll cuts in at once;
//                a chain opens on a random cut
//   string       the right click's skip cuts in passing and its release strikes again
//   roll         invulnerable exactly over its invuln ticks, and a Creep's swing is dodged there
//   fixed tick   the same move ticks identically at 60, 120 and 144 Hz frame rates
//   presets      Original and the B swap load and come back
//
// node build.mjs && node tests/feel/verify.mjs   (exit code 1 on any failure)

import { openGame } from './harness.mjs';

const game = await openGame();
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`);
};

// Away from everything, so nothing is struck and no cancel is taken.
const FAR = [-14, 18];
await game.config(() => {
  const m = window.mapctrl;
  m.CFG.creep.aggro = 0;
  for (const c of m.creeps.list) c.health = 1e6;
});

// Starts `id` from a standstill and records the hero's phase on every tick until it ends.
const trace = (id, extra = 0) => game.config(([move, more]) => {
  const m = window.mapctrl;
  const hero = m.players[0].hero;
  hero.start(move);
  const ticks = [];
  for (let i = 1; i < 200; i += 1) {
    m.tick(1);
    ticks.push({ i, move: hero.state.move, phase: hero.state.phase, frame: hero.state.frame, inv: hero.state.invulnerable });
    if (!hero.state.move && i > more) break;
  }
  return ticks;
}, [id, extra]);

// 1. Frame data per move.
const moves = await game.config(() => JSON.parse(JSON.stringify(window.mapctrl.CFG.moves.vagrant)));
for (const id of ['light1', 'light3', 'light4', 'special']) {
  await game.place(...FAR, 0);
  await game.idle(10);
  const t = await trace(id);
  const f = moves[id].frames;
  const count = (phase) => t.filter((x) => x.move === id && x.phase === phase).length;
  const firstActive = t.find((x) => x.phase === 'active')?.i;
  const ended = t.find((x) => !x.move)?.i;
  const total = f.startup + f.active + f.recovery;
  check(`frames · ${id}`, firstActive === f.startup && count('active') === f.active && ended === total,
    `active on tick ${firstActive} (want ${f.startup}), active ${count('active')}/${f.active}, free on tick ${ended} (want ${total})`);
}

// 2–3. Contact tick and the target's reaction: light1 into a standing Creep, light1 into a dummy.
async function strike(target) {
  const where = await game.config((which) => {
    const m = window.mapctrl;
    const t = which === 'creep' ? m.creeps.list[0] : m.dummies.list[0];
    return [t.position.x, t.position.z, t.radius];
  }, target);
  await game.place(where[0] - (where[2] + 1.2), where[1], Math.PI / 2);
  await game.idle(40);
  await game.aim(where[0], where[1]);
  // Long enough for the aim's turn to finish: the body no longer snaps round to the cursor (aim.turn), and
  // `hero.start` swings along the facing, as a press on a body that has already turned does.
  await game.idle(24);
  await game.clear();
  return game.config(() => {
    const m = window.mapctrl;
    const hero = m.players[0].hero;
    const hits = [];
    const before = m.feel.beforeHit;
    m.feel.beforeHit = (payload) => {
      hits.push({ tick: m.feel.now + 1, frame: hero.state.frame });
      before(payload);
    };
    const start = m.feel.now + 1;
    hero.start('light1');
    m.tick(40);
    m.feel.beforeHit = before;
    return { start, hits, log: JSON.parse(JSON.stringify(m.feel.log)) };
  });
}
for (const target of ['creep', 'dummy']) {
  const r = await strike(target);
  const hit = r.hits[0];
  const hitTick = hit ? hit.tick - r.start + 1 : null;
  check(`contact tick · light1 → ${target}`, hitTick === moves.light1.frames.startup,
    `struck on tick ${hitTick} of the move (want ${moves.light1.frames.startup})`);
  const entry = r.log.find((e) => e.kind === 'hit');
  check(`reaction · ${target}`, entry && entry.flash !== null && entry.flash <= 1 && entry.pose !== null && entry.pose <= 1,
    `flash ${entry?.flash} · pose ${entry?.pose} · push ${entry?.push} ticks after the hit`);
  if (target === 'creep') {
    const stop = moves.light1.hits[0].hitstop;
    check('knockback starts as hitstop ends', entry && entry.push !== null && entry.push <= stop + 1,
      `push on tick ${entry?.push} (hitstop ${stop})`);
  }
}

// 4. Cancels and the buffer, on a whiff.
// The page's own press path: a real key or click on a chosen tick.
async function realPress(id, input, atTick, run = 60) {
  await game.place(...FAR, 0);
  await game.idle(40);
  await game.aim(FAR[0], FAR[1] - 6);
  await game.idle(5);
  await game.config((move) => window.mapctrl.players[0].hero.start(move), id);
  const seen = [];
  for (let i = 1; i <= run; i += 1) {
    if (i === atTick) {
      if (input === 'attack') await game.page.mouse.down();
      else await game.page.keyboard.down(input);
    }
    const s = await game.step(1);
    seen.push({ i, move: s.move, frame: s.frame, phase: s.phase });
    if (i === atTick) {
      if (input === 'attack') await game.page.mouse.up();
      else await game.page.keyboard.up(input);
    }
  }
  return seen;
}
const startedAt = (seen, id, after = 0) => seen.find((x) => x.i > after && x.move === id && x.frame <= 1.001)?.i ?? null;

const total = (id) => moves[id].frames.startup + moves[id].frames.active + moves[id].frames.recovery;
// The cut after the first: the tick it starts (a new move, or the frame falling back), its id and the tick
// its active frames open.
function nextCut(seen) {
  const k = seen.findIndex((x, n) => n > 0 && x.move && (x.move !== seen[n - 1].move || x.frame < seen[n - 1].frame));
  if (k < 0) return { start: null, id: null, active: null };
  const id = seen[k].move;
  const active = seen.slice(k).find((x) => x.move === id && x.phase === 'active')?.i ?? null;
  return { start: seen[k].i, id, active };
}
const overlap = await game.config(() => window.mapctrl.CFG.combat.chainOverlap);
{
  // A press mid-swing waits in the queue; the next cut flows in `chainOverlap` ticks early as a lead, so
  // its strike lands on the tick it would have after the whole swing.
  const seen = await realPress('light1', 'attack', 3);
  const next = nextCut(seen);
  const want = next.id ? total('light1') + moves[next.id].frames.startup : null;
  check('a queued cut flows in early and strikes on time (whiff)', next.active === want && next.start <= want - moves[next.id].frames.startup - overlap + 1,
    `${next.id} starts tick ${next.start}, strikes tick ${next.active} (want ${want}, lead ${overlap})`);
}
{
  const seen = await realPress('light1', 'Space', 3);
  check('roll cancels the cut on the tick it is pressed', startedAt(seen, 'roll') === 3, `roll on tick ${startedAt(seen, 'roll')} (want 3)`);
}
{
  // Mashing during the finisher: only queueDepth presses wait, the rest run out of their buffer.
  await game.place(...FAR, 0);
  await game.idle(40);
  await game.aim(FAR[0], FAR[1] - 6);
  await game.idle(5);
  await game.config(() => window.mapctrl.players[0].hero.start('light4'));
  const seen = [];
  for (let i = 1; i <= 120; i += 1) {
    const press = i <= 8 && i % 2 === 0;
    if (press) await game.page.mouse.down();
    const st = await game.step(1);
    seen.push({ i, move: st.move, frame: st.frame });
    if (press) await game.page.mouse.up();
  }
  const depth = await game.config(() => window.mapctrl.CFG.combat.queueDepth);
  const starts = seen.filter((x, k) => x.move && x.frame <= 1.001 && (k === 0 || seen[k - 1].move !== x.move || seen[k - 1].frame > x.frame)).length - 1;
  check('the queue holds queueDepth presses and no more', starts === depth, `${starts} cuts after the finisher from 4 presses (want ${depth})`);
}
{
  // A new chain opens on a random cut, never the same one twice running.
  const openers = [];
  for (let n = 0; n < 10; n += 1) {
    await game.idle(40);
    await game.page.mouse.down();
    const st = await game.step(1);
    await game.page.mouse.up();
    openers.push(st.move);
  }
  const repeats = openers.filter((id, k) => k > 0 && id === openers[k - 1]).length;
  check('a chain opens on a random cut', new Set(openers).size > 1 && repeats === 0, openers.join(' '));
}
{
  // On a hit the next cut comes out on the first tick after the hitstop.
  const where = await game.config(() => {
    const c = window.mapctrl.creeps.list[0];
    return [c.position.x, c.position.z, c.radius];
  });
  await game.place(where[0] - (where[2] + 1.2), where[1], Math.PI / 2);
  await game.idle(40);
  await game.aim(where[0], where[1]);
  await game.idle(40);
  await game.config(() => window.mapctrl.players[0].hero.start('light1'));
  const seen = [];
  for (let i = 1; i <= 40; i += 1) {
    if (i === 2) await game.page.mouse.down();
    seen.push({ i, ...(await game.step(1)) });
    if (i === 2) await game.page.mouse.up();
  }
  const stop = moves.light1.hits[0].hitstop;
  const next = nextCut(seen);
  const want = next.id ? total('light1') + stop + moves[next.id].frames.startup : null;
  check('on a hit the next cut strikes after the whole swing', next.active === want, `${next.id} strikes tick ${next.active} (want ${want}: swing ${total('light1')} + hitstop ${stop} + startup)`);
}
{
  // The combo is three cuts: the two openers in either order, then the finisher.
  await game.place(...FAR, 0);
  await game.idle(60);
  await game.clear();
  for (let i = 0; i < 3; i += 1) {
    await game.page.mouse.down();
    await game.tick(1);
    await game.page.mouse.up();
    await game.idle(14);
  }
  await game.idle(90);
  const cuts = (await game.log()).filter((e) => e.kind === 'move' && /^light/.test(e.id)).map((e) => e.id);
  check('the combo is three cuts, the finisher last', cuts.length === 3 && new Set(cuts.slice(0, 2)).size === 2 && cuts[2] === 'light4'
    && cuts.slice(0, 2).every((id) => ['light1', 'light3'].includes(id)), cuts.join(' '));
}

{
  // The string: the skip cuts the Creep in passing (no freeze), and `release.after` ticks after the skip
  // lands the impact strikes it again.
  const where = await game.config(() => {
    const c = window.mapctrl.creeps.list[0];
    return [c.position.x, c.position.z, c.radius];
  });
  await game.place(where[0] - 3, where[1], Math.PI / 2);
  await game.idle(40);
  await game.aim(where[0] + 6, where[1]);
  await game.idle(5);
  await game.clear();
  await game.config(() => window.mapctrl.players[0].hero.start('special'));
  await game.tick(90);
  const log = await game.log();
  const hits = log.filter((e) => e.kind === 'hit' && e.move === 'special');
  const done = log.find((e) => e.kind === 'move' && e.id === 'special');
  const sp = moves.special;
  const releaseAt = sp.frames.startup + sp.frames.active + sp.release.after - 1;
  const after = await game.state();
  check('the string cuts on the skip and strikes again on release', hits.length === 2 && done?.hits?.[1] === releaseAt + (done?.frozen ?? 0) - Number(sp.release.hitstop),
    `${hits.length} hits, at ${JSON.stringify(done?.hits)} (release want ${releaseAt}), hero ${(after.x - where[0]).toFixed(1)} m past the Creep`);
}

// 5. The roll's invulnerable ticks, and a Creep's swing taken whole inside them.
{
  await game.place(...FAR, 0);
  await game.idle(10);
  const t = await trace('roll');
  const roll = await game.config(() => window.mapctrl.CFG.vagrant.roll);
  const inv = t.filter((x) => x.inv).map((x) => x.i);
  check('roll invulnerable ticks', inv[0] === roll.invuln[0] && inv[inv.length - 1] === roll.invuln[1] && inv.length === roll.invuln[1] - roll.invuln[0] + 1,
    `untouchable ticks ${inv[0]}–${inv[inv.length - 1]} (want ${roll.invuln[0]}–${roll.invuln[1]})`);
  const dodge = await game.config(() => {
    const m = window.mapctrl;
    const hero = m.players[0].hero;
    hero.start('roll');
    m.tick(5);
    const inside = hero.owner.takeHit({ dirX: 1, dirZ: 0, knockback: 0.5 });
    m.tick(30);
    const outside = hero.owner.takeHit({ dirX: 1, dirZ: 0, knockback: 0.5 });
    m.tick(20);
    return { inside, outside };
  });
  check('a swing inside the roll is dodged, outside it lands', dodge.inside.dodged === true && dodge.outside.dodged === false, JSON.stringify(dodge));
}

// The guard (right button held) stops a blow from in front, not one from behind; the attack key held
// throws the cut, then the string.
{
  await game.idle(40);
  // Q and J are the guard's and the attack's keys beside the mouse buttons (the cursor may sit over the panel).
  await game.page.keyboard.down('KeyQ');
  await game.step(10);
  const guard = await game.config(() => {
    const h = window.mapctrl.players[0].hero;
    const f = h.state.facing;
    const front = h.owner.takeHit({ dirX: -Math.sin(f), dirZ: -Math.cos(f), knockback: 0.5 });
    window.mapctrl.tick(20);
    const back = h.owner.takeHit({ dirX: Math.sin(f), dirZ: Math.cos(f), knockback: 0.5 });
    return { up: h.state.guard, front: Boolean(front.blocked), back: Boolean(back.blocked) };
  });
  await game.page.keyboard.up('KeyQ');
  check('the guard stops a blow from in front only', guard.up === 1 && guard.front && !guard.back, JSON.stringify(guard));

  await game.idle(180);
  await game.page.keyboard.down('KeyJ');
  const seen = [];
  for (let i = 0; i < 40; i++) seen.push((await game.step(1)).move ?? '-');
  await game.page.keyboard.up('KeyJ');
  await game.idle(120);
  const order = seen.filter((m, i) => m !== seen[i - 1] && m !== '-');
  check('holding attack throws a cut, then the string', /^light/.test(order[0]) && order[1] === 'special', order.join(' → '));
}

// 6. Fixed tick: the same light1 at 60, 120 and 144 Hz.
{
  const runs = {};
  for (const hz of [60, 120, 144]) {
    await game.place(...FAR, 0);
    await game.idle(10);
    runs[hz] = await game.config((rate) => {
      const m = window.mapctrl;
      const hero = m.players[0].hero;
      m.fixed.reset();
      const begin = m.feel.now;
      hero.start('light1');
      const byTick = {};
      m.frames(rate, rate, () => {
        byTick[m.feel.now - begin] = `${hero.state.move}:${hero.state.phase}:${hero.state.frame.toFixed(3)}`;
      });
      return { ticks: m.feel.now - begin, byTick };
    }, hz);
  }
  const same = (a, b) => Object.keys(a.byTick).every((k) => b.byTick[k] === undefined || b.byTick[k] === a.byTick[k]);
  check('fixed tick · 1 s is 60 ticks at every rate', [60, 120, 144].every((hz) => runs[hz].ticks === 60), [60, 120, 144].map((hz) => `${hz} Hz: ${runs[hz].ticks}`).join(', '));
  check('fixed tick · the move is tick-for-tick the same', same(runs[60], runs[120]) && same(runs[60], runs[144]) && same(runs[120], runs[144]));
}

// 7. Press → first response, from the meters.
{
  await game.place(...FAR, 0);
  await game.idle(40);
  await game.aim(FAR[0], FAR[1] - 6);
  await game.idle(5);
  await game.clear();
  await game.page.mouse.down();
  await game.tick(1);
  await game.page.mouse.up();
  await game.idle(20);
  await game.tap('Space');
  await game.idle(20);
  await game.key('d', 20);
  await game.idle(20);
  const log = await game.log();
  const press = (a) => log.find((e) => e.kind === 'press' && e.action === a);
  for (const [a, label] of [['attack', 'slash'], ['dash', 'roll'], ['move', 'move']]) {
    const p = press(a);
    check(`press → seen · ${label}`, p && p.seen !== null && p.seen <= 2, `seen ${p?.seen} · start ${p?.start}`);
  }
}

// 7b. Attacks switched off: E starts nothing; with only the overhead on, every click is the overhead.
{
  await game.place(...FAR, 0);
  await game.idle(40);
  await game.clear();
  await game.tap('e');
  await game.idle(30);
  const kicked = (await game.log()).some((e) => e.kind === 'move');
  await game.config(() => Object.assign(window.mapctrl.CFG.combat.allow, { light1: false, light4: false }));
  await game.clear();
  for (let i = 0; i < 4; i += 1) {
    await game.page.mouse.down();
    await game.tick(1);
    await game.page.mouse.up();
    await game.idle(40);
  }
  const cuts = (await game.log()).filter((e) => e.kind === 'move' && /^light/.test(e.id)).map((e) => e.id);
  await game.config(() => Object.assign(window.mapctrl.CFG.combat.allow, { light1: true, light4: true }));
  check('attacks switch off one at a time', !kicked && cuts.length === 4 && cuts.every((id) => id === 'light3'), `E ${kicked ? 'started a move' : 'did nothing'} · cuts ${cuts.join(' ')}`);
}

// 8. Presets: Original loads and B comes back.
{
  const r = await game.config(() => {
    const m = window.mapctrl;
    const before = m.CFG.moves.vagrant.light1.frames.startup;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyB' }));
    const original = m.CFG.moves.vagrant.light1.frames.startup;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyB' }));
    const after = m.CFG.moves.vagrant.light1.frames.startup;
    return { before, original, after };
  });
  check('B swaps to Original and back', r.original === 12 && r.after === r.before, JSON.stringify(r));
}

const errors = game.errors.filter((line) => !/Failed to load resource/.test(line));
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await game.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
