// slide.mjs: foot slide while running forward, strafing and backpedalling under a cursor held ahead.
// node tests/feel/slide.mjs [stride] — prints the planted toe's median ground speed for each, in m/s.
import { openGame } from './harness.mjs';

const stride = Number(process.argv[2] ?? NaN);
const game = await openGame();
if (Number.isFinite(stride)) await game.config((v) => { window.mapctrl.CFG.vagrant.model.stride = v; }, stride);
const rows = [];
for (const [name, key, sprint] of [['forward', 'w', false], ['strafe', 'd', false], ['back', 's', false], ['sprint', 'w', true]]) {
  await game.place(-6, 8, Math.PI);
  await game.aim(-6, -20);
  await game.tick(10);
  await game.clear();
  if (sprint) await game.down('Shift');
  await game.key(key, 150);
  if (sprint) await game.up('Shift');
  const log = await game.log();
  const slides = log.filter((e) => e.kind === 'slide');
  const speeds = slides.map((e) => e.speed).sort((a, b) => a - b);
  rows.push({ name, slide: speeds.length ? +speeds[Math.floor(speeds.length / 2)].toFixed(3) : null, body: slides.length ? +slides[slides.length - 1].body.toFixed(2) : null });
  await game.tick(20);
}
console.log(`stride ${Number.isFinite(stride) ? stride : 'default'}`);
for (const r of rows) console.log(`${r.name.padEnd(8)} slide ${r.slide} m/s at ${r.body} m/s${r.slide && r.body ? ` (${((r.slide / r.body) * 100).toFixed(0)}%)` : ''}`);
console.log(`slide-mean ${(rows.reduce((a, r) => a + (r.slide ?? 0), 0) / rows.length).toFixed(3)}`);
await game.close();
