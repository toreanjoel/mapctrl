// playtest.mjs: the brief's scripted playtest, played with real keys and mouse in headless Chromium, each
// item reported with the numbers that say whether it played right.
//
//   circle      run a full circle round a still cursor: the facing never leaves it
//   strafe/back the speed held strafing and backpedalling under the cursor, against the forward run
//   roll ×8     a roll in each of the 8 directions relative to the facing goes that way, then faces back
//   combo       the four cuts on a dummy and on a Creep: hits landed and how long the chain took
//   cancel      the chain cancelled into a roll: how many ticks after the press the roll came out
//   group       the string down the dummy row: targets struck
//
// node build.mjs && node tests/feel/playtest.mjs

import { openGame } from './harness.mjs';

const game = await openGame();
const report = [];
const line = (name, text) => {
  report.push(`${name.padEnd(10)} ${text}`);
  console.log(report[report.length - 1]);
};
const deg = (r) => (r * 180) / Math.PI;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
await game.config(() => {
  const m = window.mapctrl;
  m.CFG.creep.aggro = 0;
  for (const c of m.creeps.list) c.health = 1e6;
});
const settle = async (x, z, facing = 0) => {
  await game.place(x, z, facing);
  await game.idle(40);
};

// Circle: run round the cursor's ground point, one direction after another. The camera follows the body, so
// the point under a still mouse moves with it: the facing is checked against where the cursor is now.
{
  await settle(-4, 12);
  await game.aim(-4, 9);
  await game.tick(5);
  let worst = 0;
  for (const keys of [['a'], ['a', 's'], ['s'], ['s', 'd'], ['d'], ['d', 'w'], ['w'], ['w', 'a']]) {
    for (const k of keys) await game.down(k);
    for (let i = 0; i < 6; i += 1) {
      const s = await game.config(() => {
        const m = window.mapctrl;
        m.tick(2);
        const p = m.players[0];
        return { x: p.hero.state.position.x, z: p.hero.state.position.z, facing: p.hero.state.facing, tx: p.aim.point.x, tz: p.aim.point.z };
      });
      const want = Math.atan2(s.tx - s.x, s.tz - s.z);
      if (Math.hypot(s.tx - s.x, s.tz - s.z) > 0.8) worst = Math.max(worst, Math.abs(deg(wrap(want - s.facing))));
    }
    for (const k of keys) await game.up(k);
  }
  line('circle', `facing off the cursor at most ${worst.toFixed(1)}° while running round it`);
}

// Strafe and backpedal: the cursor far ahead, hold each direction for a second.
{
  const speeds = {};
  for (const [name, key] of [['forward', 'w'], ['strafe', 'd'], ['back', 's']]) {
    await settle(-4, 14);
    await game.aim(-4, 0);
    await game.tick(5);
    await game.down(key);
    await game.tick(40);
    const s = await game.step(0);
    await game.up(key);
    speeds[name] = s.speed;
  }
  line('strafe', `forward ${speeds.forward.toFixed(2)} · strafe ${speeds.strafe.toFixed(2)} (${(speeds.strafe / speeds.forward).toFixed(2)}×) · backpedal ${speeds.back.toFixed(2)} m/s (${(speeds.back / speeds.forward).toFixed(2)}×)`);
}

// Rolls in 8 directions relative to a facing held on the cursor straight ahead (north).
{
  const out = [];
  const dirs = [['w'], ['w', 'd'], ['d'], ['d', 's'], ['s'], ['s', 'a'], ['a'], ['a', 'w']];
  for (const keys of dirs) {
    await settle(-4, 12);
    await game.aim(-4, 4);
    await game.tick(5);
    const from = await game.step(0);
    for (const k of keys) await game.down(k);
    await game.tick(1);
    await game.tap('Space');
    let rollFacing = null;
    let s = null;
    for (let i = 0; i < 24; i += 1) {
      s = await game.step(1);
      if (s.move === 'roll' && rollFacing === null) rollFacing = s.facing;
    }
    for (const k of keys) await game.up(k);
    const after = await game.step(3);
    const wish = Math.atan2(keys.includes('d') ? 1 : keys.includes('a') ? -1 : 0, keys.includes('s') ? 1 : keys.includes('w') ? -1 : 0);
    const went = Math.atan2(s.x - from.x, s.z - from.z);
    out.push(`${keys.join('')}: off ${Math.abs(deg(wrap(went - wish))).toFixed(0)}°, faced roll ${rollFacing !== null && Math.abs(deg(wrap(rollFacing - wish))) < 5 ? 'yes' : 'no'}, back on cursor ${Math.abs(deg(wrap(after.facing - from.facing))) < 3 ? 'yes' : 'no'}`);
  }
  line('roll ×8', out.join(' | '));
}

// The full combo, clicking every 6 ticks, on a dummy and on a Creep.
async function combo(kind) {
  const w = await game.config((k) => {
    const m = window.mapctrl;
    const t = k === 'creep' ? m.creeps.list[0] : m.dummies.list[0];
    return [t.position.x, t.position.z, t.radius];
  }, kind);
  await settle(w[0] - (w[2] + 1.3), w[1], Math.PI / 2);
  await game.aim(w[0], w[1]);
  await game.idle(10);
  await game.clear();
  for (let i = 0; i < 16; i += 1) {
    await game.page.mouse.down();
    await game.tick(1);
    await game.page.mouse.up();
    await game.tick(5);
  }
  await game.idle(20);
  const log = await game.log();
  const moves = log.filter((e) => e.kind === 'move');
  const chain = moves.filter((m) => /light/.test(m.id)).slice(0, 4);
  const hits = log.filter((e) => e.kind === 'hit');
  const first = log.find((e) => e.kind === 'move' && e.id === 'light1');
  const fourth = chain[3];
  const span = fourth && first ? fourth.tick - first.tick + fourth.total : null;
  line(`combo ${kind}`, `${chain.map((m) => `${m.id}${m.hits.length ? '✓' : '·'}`).join(' → ')} · ${hits.length} hits · reaction ${hits.slice(0, 4).map((h) => `${h.flash}/${h.pose}`).join(' ')} (flash/pose ticks) · light1 → end of light4 ${span ? `${span} ticks (${(span / 60).toFixed(2)} s)` : '–'}`);
}
await combo('dummy');
await combo('creep');

// Cancel the chain into a roll: press Space on the second cut's first tick.
{
  await settle(-14, 18);
  await game.aim(-14, 12);
  await game.idle(5);
  await game.page.mouse.down();
  await game.tick(1);
  await game.page.mouse.up();
  await game.tick(5);
  await game.page.mouse.down();
  await game.tick(1);
  await game.page.mouse.up();
  let pressedAt = null;
  let rolledAt = null;
  let first = null;
  let prev = null;
  for (let i = 0; i < 40; i += 1) {
    const s = await game.step(1);
    first ??= s.move;
    // The second cut: a new move, or the same cut started again (its frame falls back).
    if (pressedAt === null && s.move && prev && (s.move !== prev.move || s.frame < prev.frame) && s.move !== 'roll') {
      pressedAt = i;
      await game.tap('Space');
    }
    if (s.move === 'roll' && rolledAt === null) rolledAt = i;
    prev = s;
  }
  line('cancel', pressedAt === null ? 'the second cut never started' : `roll out ${rolledAt - pressedAt} ticks after the press in the second cut`);
}

// The group: the dummy row, the string down the line of them.
{
  const row = await game.config(() => window.mapctrl.dummies.list.map((d) => [d.position.x, d.position.z]));
  let log;

  // Between the first two dummies, so the spin's circle takes both.
  const from = [(row[0][0] + row[1][0]) / 2 + 0.4, (row[0][1] + row[1][1]) / 2];
  await settle(from[0], from[1], -Math.PI / 2);
  // Aimed down the row, so its travel carries it along the line of them: 3 m that way, on screen (the far
  // dummy itself can sit past the bottom edge, where a click never reaches the page).
  const toward = Math.atan2(row[2][0] - from[0], row[2][1] - from[1]);
  await game.aim(from[0] + Math.sin(toward) * 3, from[1] + Math.cos(toward) * 3);
  await game.idle(5);
  await game.clear();
  const struckBefore = await game.config(() => window.mapctrl.dummies.list.map((d) => d.hits.length));
  // The attack key held past stringHold: the click's cut, then the string.
  await game.page.mouse.down();
  await game.tick(24);
  await game.page.mouse.up();
  // The draw, the skip, the beat and the release: well past 40 ticks.
  await game.idle(100);
  log = await game.log();
  const struckAfter = await game.config(() => window.mapctrl.dummies.list.map((d) => d.hits.length));
  const per = struckAfter.map((n, i) => n - struckBefore[i]);
  line('string', `held: cut + string, ${per.reduce((a, b) => a + b, 0)} hits, per dummy ${per.join(' / ')}`);
}

const errors = game.errors.filter((l) => !/Failed to load resource/.test(l));
line('errors', errors.length ? errors.slice(0, 3).join(' | ') : 'none');
await game.close();
