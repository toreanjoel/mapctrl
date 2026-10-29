// strip.mjs: frame strips of the feel pass's key moments, one 60 Hz tick per frame, cropped round the hero
// and joined into one JPEG per moment in tests/feel/strips/<name>-<moment>.jpg (needs ImageMagick's
// `magick`). The game is held and stepped exactly as measure.mjs steps it, and drawn after every tick.
//
//   node build.mjs && node tests/feel/strip.mjs baseline

import { mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openGame } from './harness.mjs';

const NAME = process.argv[2] || 'run';
const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, 'strips');
const TMP = resolve(HERE, 'strips', `.frames-${NAME}`);
mkdirSync(OUT, { recursive: true });

const game = await openGame();
await game.config(() => {
  const m = window.mapctrl;
  m.CFG.creep.aggro = 0;
  m.CFG.debug.meters = false;
  for (const c of m.creeps.list) c.health = 1e6;
  document.getElementById('panel')?.classList.add('closed');
  for (const id of ['hud', 'feel']) {
    const el = document.getElementById(id);
    if (el) el.style.visibility = 'hidden';
  }
});

// Draws the frame and crops a box round a ground point.
async function shoot(file, [x, z], size = 360) {
  await game.page.evaluate(() => window.mapctrl.draw());
  const [sx, sy] = await game.page.evaluate(([px, pz]) => {
    const m = window.mapctrl;
    const v = m.players[0].hero.state.position.clone().set(px, 1, pz).project(m.cameras.active());
    return [(v.x + 1) * 0.5 * window.innerWidth, (1 - v.y) * 0.5 * window.innerHeight];
  }, [x, z]);
  await game.page.screenshot({ path: file, clip: { x: Math.max(0, sx - size / 2), y: Math.max(0, sy - size / 2), width: size, height: size } });
}

async function moment(label, frames, setup, act, focus) {
  rmSync(TMP, { recursive: true, force: true });
  mkdirSync(TMP, { recursive: true });
  await setup();
  const files = [];
  for (let i = 0; i < frames; i += 1) {
    if (i === 0) await act();
    await game.tick(1);
    const file = resolve(TMP, `${String(i).padStart(3, '0')}.png`);
    await shoot(file, await focus());
    files.push(file);
  }
  // Rows of ten, each frame labelled with its tick.
  const labelled = files.map((file, i) => {
    const out = file.replace('.png', '-l.png');
    execFileSync('magick', [file, '-resize', '200x200', '-gravity', 'NorthWest', '-fill', '#ffd9a8', '-undercolor', '#000a', '-pointsize', '16', '-annotate', '+4+4', `t${i}`, out]);
    return out;
  });
  const rows = [];
  for (let i = 0; i < labelled.length; i += 10) {
    const row = resolve(TMP, `row-${i}.png`);
    execFileSync('magick', [...labelled.slice(i, i + 10), '+append', row]);
    rows.push(row);
  }
  const target = resolve(OUT, `${NAME}-${label}.jpg`);
  execFileSync('magick', [...rows, '-append', '-quality', '82', target]);
  console.log(`  ${label}: ${target}`);
}

const creepAt = await game.config(() => [window.mapctrl.creeps.list[0].position.x, window.mapctrl.creeps.list[0].position.z]);
const heroAt = async () => {
  const s = await game.state();
  return [s.x, s.z];
};
const nearCreep = async () => {
  await game.place(creepAt[0] - 2.4, creepAt[1], Math.PI / 2);
  await game.tick(60);
  await game.aim(creepAt[0], creepAt[1]);
  await game.tick(2);
};

console.log(`strips · ${NAME}`);
await moment('slash-creep', 40, nearCreep, () => game.click(creepAt[0], creepAt[1]), async () => [creepAt[0] - 1.2, creepAt[1]]);
await moment('finisher-creep', 40, async () => {
  await nearCreep();
  for (let i = 0; i < 3; i += 1) {
    await game.click(creepAt[0], creepAt[1]);
    for (let k = 0; k < 90; k += 1) {
      await game.tick(1);
      const s = await game.state();
      if (s.move === `light${i + 2}`) break;
    }
  }
  // Holding at light4's start: the strip opens on it.
}, async () => {}, async () => [creepAt[0] - 1.2, creepAt[1]]);
await moment('roll', 30, async () => {
  await game.place(-4, 6, Math.PI / 2);
  await game.tick(40);
}, () => game.tap('Space'), heroAt);
await moment('run-start', 20, async () => {
  await game.place(-4, 6, 0);
  await game.tick(40);
}, () => game.down('d'), heroAt);
await game.up('d');

rmSync(TMP, { recursive: true, force: true });
await game.close();
