// measure.mjs: the feel pass's numbers, measured in the built game. Drives the hero through every move,
// the locomotion checks and hits on a dummy and a Creep, one 60 Hz tick at a time, and prints the table
// FEEL_NOTES.md quotes. Writes the raw meter logs and the summary to tests/feel/results/<name>.json.
//
//   node build.mjs && node tests/feel/measure.mjs baseline
//
// The page loads with ?defaults, so the numbers are the code's own, never a browser's saved tuning.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openGame } from './harness.mjs';

const NAME = process.argv[2] || 'run';
const HERE = dirname(fileURLToPath(import.meta.url));
const game = await openGame();
const raw = {};
const summary = { name: NAME, moves: {}, presses: {}, hits: [], loco: {}, chain: {}, cancels: {}, config: null };

const of = (log, kind, filter = () => true) => log.filter((e) => e.kind === kind && filter(e));
async function scenario(name, fn) {
  await game.clear();
  const extra = await fn();
  const log = await game.log();
  raw[name] = { log, extra };
  return log;
}
const ahead = async () => {
  const s = await game.state();
  return [s.x + Math.sin(s.facing) * 3, s.z + Math.cos(s.facing) * 3];
};

// The Creeps stand still and do not die; whatever the clips time is measured as the game has it.
summary.config = await game.config(() => {
  const m = window.mapctrl;
  m.CFG.creep.aggro = 0;
  for (const c of m.creeps.list) c.health = 1e6;
  const timing = m.players[0].rig.userData.moveTiming ?? null;
  const round = (o) => (o ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? +v.toFixed(2) : round(v)])) : o);
  return {
    clipTiming: round(timing),
    panelFrames: Object.fromEntries(Object.entries(m.CFG.moves.vagrant).map(([k, v]) => [k, v.frames])),
    chainDelay: m.CFG.combat.chainDelay,
    comboWindow: m.CFG.combat.comboWindow,
    buffer: m.CFG.input.buffer,
    hitstop: m.CFG.combat.classes,
    faceCursor: m.CFG.aim.faceCursor,
    paces: { walk: m.players[0].rig.userData.paces?.walk, run: m.players[0].rig.userData.paces?.run },
    turnRate: m.CFG.vagrant.turnRate,
    accelTime: m.CFG.vagrant.accelTime,
    decelTime: m.CFG.vagrant.decelTime,
  };
});

// 1. Calibration: a press of nothing on an idle body is never seen.
await game.place(-4, 6, 0);
await game.tick(30);
const calibration = await scenario('calibration', async () => {
  for (let i = 0; i < 3; i += 1) {
    await game.page.evaluate(() => window.mapctrl.feel.probe());
    await game.tick(50);
  }
});
summary.calibration = of(calibration, 'press').map((e) => e.seen);
const targetCalibration = await scenario('calibration-targets', async () => {
  await game.page.evaluate(() => {
    const m = window.mapctrl;
    for (const t of [m.dummies.list[0], m.creeps.list[0]]) m.feel.probeTarget(t);
  });
  await game.tick(30);
});
summary.calibrationTargets = of(targetCalibration, 'hit').map((e) => ({ target: e.target, pose: e.pose, push: e.push, flash: e.flash, profile: e.profile }));

// 2. Walk and run from a standstill, and back to a stop; the first turn is the 90° from facing +z to +x.
await game.place(-4, 6, 0);
await game.tick(30);
const walk = await scenario('walk', async () => {
  await game.key('d', 45);
  await game.tick(45);
});
await game.place(-4, 6, 0);
await game.tick(30);
const run = await scenario('run', async () => {
  await game.down('Shift');
  await game.key('d', 45);
  await game.up('Shift');
  await game.tick(45);
});
summary.loco.walk = { seen: of(walk, 'press', (e) => e.action === 'move')[0]?.seen, top: of(walk, 'accel')[0], stop: of(walk, 'decel')[0], turn90: of(walk, 'turn')[0] };
summary.loco.run = { seen: of(run, 'press', (e) => e.action === 'move')[0]?.seen, top: of(run, 'accel')[0], stop: of(run, 'decel')[0] };

// 3. Foot slide over a long straight walk and run, up the path from the south.
for (const [name, sprint] of [['slideWalk', false], ['slideRun', true]]) {
  await game.place(0, 16, Math.PI);
  await game.tick(20);
  const log = await scenario(name, async () => {
    if (sprint) await game.down('Shift');
    await game.key('w', 160);
    if (sprint) await game.up('Shift');
    await game.tick(20);
    return game.state();
  });
  summary.loco[name] = of(log, 'slide').map((e) => ({ speed: +e.speed.toFixed(3), body: +e.body.toFixed(2) }));
}

// 4. A reversal: running right, then left — a 180° turn on the move.
await game.place(-4, 6, Math.PI / 2);
await game.tick(20);
const reverse = await scenario('reverse', async () => {
  await game.down('d');
  await game.tick(25);
  await game.up('d');
  await game.key('a', 40);
  await game.tick(20);
});
summary.loco.turn180 = of(reverse, 'turn').pop();

// 5. Turning to the mouse, with the panel's "Turn with mouse" on: a flick from right to left.
await game.config(() => {
  window.mapctrl.CFG.aim.faceCursor = true;
});
await game.place(-4, 6, 0);
await game.aim(0, 6);
await game.tick(30);
const flick = await scenario('flick', async () => {
  await game.aim(-8, 6);
  await game.tick(30);
});
summary.loco.mouseFlick = of(flick, 'turn').pop() ?? null;
await game.config(() => {
  window.mapctrl.CFG.aim.faceCursor = false;
});

// 6. Every move from a standstill, aimed the way the body already faces so the snap does not count.
const lone = [
  ['light1', async (x, z) => game.click(x, z)],
  ['kick', async () => game.tap('e')],
  ['special', async (x, z) => game.aim(x, z).then(() => game.tap('k'))],
  ['roll', async () => game.tap('Space')],
];
for (const [id, press] of lone) {
  await game.idle();
  await game.place(-4, 6, 0);
  await game.tick(60);
  const [x, z] = await ahead();
  await game.aim(x, z);
  await game.tick(2);
  const log = await scenario(`lone-${id}`, async () => {
    await press(x, z);
    await game.tick(id === 'special' ? 160 : 100);
  });
  const move = of(log, 'move', (e) => e.id === id)[0];
  const action = { light1: 'attack', kick: 'alt', special: 'special', roll: 'dash' }[id];
  const p = of(log, 'press', (e) => e.action === action)[0];
  summary.moves[id] = { ...move };
  summary.presses[id] = { seen: p?.seen ?? null, start: p?.start ?? null };
}

// 7. The light chain, mashed at ten clicks a second: when each cut starts, and the pause between them.
await game.idle();
await game.place(-4, 6, 0);
await game.tick(60);
{
  const [x, z] = await ahead();
  await game.aim(x, z);
  const log = await scenario('chain-air', async () => {
    for (let i = 0; i < 160; i += 1) {
      if (i % 6 === 0 && i < 120) await game.click(x, z);
      await game.tick(1);
    }
    await game.tick(40);
  });
  const moves = of(log, 'move');
  for (const m of moves) if (!summary.moves[m.id] || m.id.startsWith('light')) summary.moves[m.id] = summary.moves[m.id] ?? { ...m };
  let at = 0;
  summary.chain.air = moves.map((m) => {
    const row = { id: m.id, startsAt: at === 0 && m === moves[0] ? 0 : at + (m.free ?? 0), total: m.total, free: m.free, frozen: m.frozen };
    at = row.startsAt + m.total;
    return row;
  });
  // light2..light4 as played inside the chain.
  for (const m of moves) if (m.id !== 'light1') summary.moves[m.id] = { ...m };
}

// 8. The earliest a roll cuts each move short: Space tapped on every tick from the move's first.
for (const [id, press] of [
  ['light1', async (x, z) => game.click(x, z)],
  ['kick', async () => game.tap('e')],
  ['special', async (x, z) => game.aim(x, z).then(() => game.tap('k'))],
]) {
  await game.idle();
  await game.page.evaluate(() => {
    const c = window.mapctrl.players[0].hero.state.cooldowns;
    c.special = 0;
    c.roll = 0;
  });
  await game.place(-4, 6, 0);
  await game.tick(60);
  const [x, z] = await ahead();
  await game.aim(x, z);
  await game.tick(2);
  await game.clear();
  await press(x, z);
  await game.tick(1);
  let at = null;
  for (let i = 1; i < 130 && at === null; i += 1) {
    await game.tap('Space');
    const s = await game.step(1);
    if (s.move === 'roll') at = i;
  }
  summary.cancels[id] = at;
  await game.tick(60);
}

// 9. Hits. A dummy from 1.4 m; then the Creep, standing, from 2.4 m: the light chain mashed into it, the
// spin, the kick; then the Creep caught mid-swing.
await game.idle();
await game.place(-10.6, 4, -Math.PI / 2);
await game.tick(40);
{
  const log = await scenario('hit-dummy', async () => {
    await game.click(-12, 4);
    await game.tick(60);
  });
  summary.hits.push(...of(log, 'hit'));
}
const creepAt = await game.config(() => {
  const c = window.mapctrl.creeps.list[0];
  return [c.position.x, c.position.z];
});
const nearCreep = async () => {
  await game.idle();
  await game.page.evaluate(() => {
    window.mapctrl.players[0].hero.state.cooldowns.special = 0;
  });
  await game.place(creepAt[0] - 2.4, creepAt[1], Math.PI / 2);
  await game.tick(60);
  await game.aim(creepAt[0], creepAt[1]);
  await game.tick(2);
};
await nearCreep();
{
  const log = await scenario('chain-creep', async () => {
    for (let i = 0; i < 200; i += 1) {
      if (i % 6 === 0 && i < 150) await game.click(creepAt[0], creepAt[1]);
      await game.tick(1);
    }
    await game.tick(40);
  });
  summary.hits.push(...of(log, 'hit'));
  const moves = of(log, 'move');
  let at = 0;
  summary.chain.creep = moves.map((m) => {
    const row = { id: m.id, startsAt: m === moves[0] ? 0 : at + (m.free ?? 0), total: m.total, free: m.free, frozen: m.frozen, hits: m.hits };
    at = row.startsAt + m.total;
    return row;
  });
}
for (const [name, press] of [
  ['spin-creep', async () => game.aim(creepAt[0], creepAt[1]).then(() => game.tap('k'))],
  ['kick-creep', async () => game.tap('e')],
]) {
  await nearCreep();
  const log = await scenario(name, async () => {
    await press();
    await game.tick(90);
  });
  summary.hits.push(...of(log, 'hit'));
}
// Mid-swing: let it come for the hero, and cut it once its swing has started.
await game.config(() => {
  window.mapctrl.CFG.creep.aggro = 7;
});
await nearCreep();
{
  const swinging = (await game.until((m) => m.creeps.list[0].state === 'attack', 600)) !== null;
  const log = await scenario('swing-creep', async () => {
    const at = await game.config(() => [window.mapctrl.creeps.list[0].position.x, window.mapctrl.creeps.list[0].position.z]);
    await game.aim(at[0], at[1]);
    await game.click(at[0], at[1]);
    await game.tick(60);
  });
  summary.hits.push(...of(log, 'hit').map((h) => ({ ...h, note: swinging ? 'mid-swing' : 'never swung' })));
}

summary.errors = game.errors.filter((line) => !/Failed to load resource/.test(line));
await game.close();

mkdirSync(resolve(HERE, 'results'), { recursive: true });
writeFileSync(resolve(HERE, 'results', `${NAME}.json`), `${JSON.stringify({ summary, raw }, null, 1)}\n`);

// The table.
const t = (v) => (v === null || v === undefined ? '–' : String(v));
console.log(`feel · ${NAME}\n`);
console.log(`calibration (idle probe seen, want –): ${summary.calibration.map(t).join(' ')}`);
for (const c of summary.calibrationTargets) console.log(`calibration ${c.target} idle (want – – –): pose ${t(c.pose)} push ${t(c.push)} flash ${t(c.flash)} · cm off path ${c.profile.join(' ')}`);
console.log('\nmove      startup active recovery  hitstop  total  hits     press→seen  press→start  roll-cancel');
for (const id of ['light1', 'light2', 'light3', 'light4', 'kick', 'special', 'roll']) {
  const m = summary.moves[id];
  const p = summary.presses[id] ?? {};
  if (!m) continue;
  console.log(`${id.padEnd(9)} ${t(m.startup).padStart(7)} ${t(m.active).padStart(6)} ${t(m.recovery).padStart(8)}  ${t(m.frozen).padStart(7)}  ${t(m.total).padStart(5)}  ${t((m.hits ?? []).join(',')).padEnd(8)} ${t(p.seen).padStart(10)}  ${t(p.start).padStart(11)}  ${t(summary.cancels[id]).padStart(11)}`);
}
console.log('\nchain (air, 10 clicks/s):', summary.chain.air.map((r) => `${r.id}@${r.startsAt}`).join(' → '));
console.log('chain (creep):', summary.chain.creep.map((r) => `${r.id}@${r.startsAt}(stop ${r.frozen})`).join(' → '));
console.log('\nhits                      flash  pose  push');
for (const h of summary.hits) console.log(`${`${h.move} → ${h.target} (${h.state}${h.note ? `, ${h.note}` : ''})`.padEnd(40)} ${t(h.flash).padStart(5)} ${t(h.pose).padStart(5)} ${t(h.push).padStart(5)}   cm off path t0..: ${(h.profile ?? []).join(' ')}`);
const L = summary.loco;
console.log(`\nwalk  seen ${t(L.walk.seen)} · top ${L.walk.top?.seconds.toFixed(3)} s at ${L.walk.top?.top.toFixed(2)} m/s · stop ${L.walk.stop?.seconds.toFixed(3)} s`);
console.log(`run   seen ${t(L.run.seen)} · top ${L.run.top?.seconds.toFixed(3)} s at ${L.run.top?.top.toFixed(2)} m/s · stop ${L.run.stop?.seconds.toFixed(3)} s`);
const turnLine = (x) => (x ? `${x.degrees.toFixed(0)}° in ${x.seconds.toFixed(3)} s (${x.rate.toFixed(0)}°/s, seen ${t(x.seen)})` : '–');
console.log(`turn  90° start ${turnLine(L.walk.turn90)} · reversal ${turnLine(L.turn180)} · mouse flick ${turnLine(L.mouseFlick)}`);
console.log(`slide walk ${JSON.stringify(L.slideWalk)} · run ${JSON.stringify(L.slideRun)}`);
console.log(`\nerrors ${summary.errors.length}`);
for (const line of summary.errors.slice(0, 6)) console.log(`  ${line}`);
