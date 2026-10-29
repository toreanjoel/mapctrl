// perf.mjs: draw calls and simulation cost per tick, near the Creep with a fight going on.
// node tests/feel/perf.mjs [page]   (page defaults to index.html; index.phase0.html for the before build)
import { openGame } from './harness.mjs';

const file = process.argv[2] || 'index.html';
const game = await openGame({ page: file });
const where = await game.config(() => {
  const m = window.mapctrl;
  m.CFG.creep.aggro = 0;
  for (const c of m.creeps.list) c.health = 1e6;
  const c = m.creeps.list[0];
  return [c.position.x, c.position.z];
});
await game.place(where[0] - 2.1, where[1], Math.PI / 2);
await game.tick(60);
const r = await game.config(() => {
  const m = window.mapctrl;
  const calls = [];
  for (let i = 0; i < 5; i += 1) {
    m.tick(1);
    m.draw();
    calls.push(m.post.calls);
  }
  // Ticks with the hero attacking the Creep, timed.
  const t0 = performance.now();
  for (let i = 0; i < 300; i += 1) {
    if (i % 20 === 0) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }));
    m.tick(1);
  }
  const ms = (performance.now() - t0) / 300;
  return { calls: Math.max(...calls), msPerTick: ms };
});
console.log(`${file}: draw calls ${r.calls} · simulation ${r.msPerTick.toFixed(3)} ms a tick`);
await game.close();
