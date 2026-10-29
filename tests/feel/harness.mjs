// harness.mjs: serves the project, opens the built page in headless Chromium, waits for the rigged models,
// holds the game still (debug/timeControl.js) and hands back helpers that drive it one 60 Hz tick at a time
// with real key and mouse events. The feel meters (debug/feelMeters.js) do the measuring; scripts here only
// press, step and read `mapctrl.feel.log`.
//
//   import { openGame } from './harness.mjs';
//   const game = await openGame();
//   await game.key('d', 30); ...
//   await game.close();

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.fbx': 'application/octet-stream',
};

function serve() {
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const path = normalize(join(ROOT, decodeURIComponent(url.pathname)));
    if (!path.startsWith(ROOT) || !existsSync(path)) {
      response.writeHead(404).end('not found');
      return;
    }
    try {
      const body = await readFile(path);
      response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' });
      response.end(body);
    } catch (error) {
      response.writeHead(500).end(String(error));
    }
  });
  return new Promise((resolveListen) => {
    const tryPort = (port) => {
      server.once('error', () => tryPort(port + 1));
      server.listen(port, () => resolveListen({ server, port }));
    };
    tryPort(Number(process.env.PORT || 8811));
  });
}

export async function openGame({ query = '?defaults', page: file = 'index.html', width = 1280, height = 720, waitMs = 60000 } = {}) {
  const { server, port } = await serve();
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width, height } });
  const logs = [];
  const errors = [];
  page.on('pageerror', (error) => errors.push(`pageerror · ${error.message}`));
  page.on('console', (message) => {
    logs.push(message.text());
    if (message.type() === 'error') errors.push(`console · ${message.text()}`);
  });
  await page.goto(`http://localhost:${port}/${file}${query}`, { waitUntil: 'load' });
  const has = (text) => logs.some((line) => line.includes(text));
  for (let waited = 0; waited < waitMs; waited += 500) {
    const hero = has('vagrant · walk') || has('vagrant · assets/vagrant/vagrant.glb not loaded');
    const creep = has('creep · model in') || has('creep · assets/creep/creep.glb not loaded');
    if (hero && creep && (await page.evaluate(() => Boolean(window.mapctrl?.tick)))) break;
    await page.waitForTimeout(500);
  }
  await page.evaluate(() => {
    window.mapctrl.time.pause(true);
    window.mapctrl.time.quiet = true;
  });
  // Let the last drawn frame land before the clock is ours.
  await page.waitForTimeout(300);

  const tick = (count = 1) => page.evaluate((n) => window.mapctrl.tick(n), count);
  // Where a ground point is on screen, through the camera the game is using now.
  const screenOf = (x, z) => page.evaluate(([px, pz]) => {
    const m = window.mapctrl;
    const v = m.players[0].hero.state.position.clone().set(px, 0, pz).project(m.cameras.active());
    return [(v.x + 1) * 0.5 * window.innerWidth, (1 - v.y) * 0.5 * window.innerHeight];
  }, [x, z]);

  const game = {
    page,
    logs,
    errors,
    tick,
    async state() {
      return game.step(0);
    },
    // `count` ticks, then the hero's state, in one round trip.
    async step(count = 1) {
      return page.evaluate((n) => {
        if (n > 0) window.mapctrl.tick(n);
        const s = window.mapctrl.players[0].hero.state;
        return { x: s.position.x, z: s.position.z, facing: s.facing, speed: s.speed, move: s.move, phase: s.phase, frame: s.frame };
      }, count);
    },
    // Ticks until `test(mapctrl)` is true inside the page, at most `max`; the tick count it took, or null.
    async until(test, max = 600) {
      return page.evaluate(([source, limit]) => {
        const check = new Function('m', `return (${source})(m);`);
        for (let i = 1; i <= limit; i += 1) {
          window.mapctrl.tick(1);
          if (check(window.mapctrl)) return i;
        }
        return null;
      }, [test.toString(), max]);
    },
    async place(x, z, facing = 0) {
      await page.evaluate(([px, pz, f]) => {
        const p = window.mapctrl.players[0];
        p.hero.state.position.set(px, 0, pz);
        p.hero.state.velocity.set(0, 0, 0);
        p.hero.state.facing = f;
        p.rig.position.set(px, 0, pz);
      }, [x, z, facing]);
    },
    // Ticks until the hero has stood free of any move (and anything queued behind it) for `quiet` ticks.
    async idle(quiet = 30, max = 900) {
      return page.evaluate(([q, limit]) => {
        let still = 0;
        for (let i = 1; i <= limit; i += 1) {
          window.mapctrl.tick(1);
          still = window.mapctrl.players[0].hero.state.move ? 0 : still + 1;
          if (still >= q) return i;
        }
        return null;
      }, [quiet, max]);
    },
    async config(fn, arg) {
      return page.evaluate(fn, arg);
    },
    // Holds a key for `ticks` ticks, then lets it go (0 leaves it held).
    async key(name, ticks = 1) {
      await page.keyboard.down(name);
      if (ticks > 0) {
        await tick(ticks);
        await page.keyboard.up(name);
      }
    },
    async down(name) {
      await page.keyboard.down(name);
    },
    async up(name) {
      await page.keyboard.up(name);
    },
    // A tap: pressed and let go before the next tick reads it.
    async tap(name) {
      await page.keyboard.press(name);
    },
    async aim(x, z) {
      const [sx, sy] = await screenOf(x, z);
      await page.mouse.move(sx, sy);
    },
    async click(x, z, button = 'left') {
      const [sx, sy] = await screenOf(x, z);
      await page.mouse.click(sx, sy, { button });
    },
    async clear() {
      await page.evaluate(() => window.mapctrl.feel.clear());
    },
    async log() {
      return page.evaluate(() => JSON.parse(JSON.stringify(window.mapctrl.feel.log)));
    },
    async close() {
      await browser.close();
      server.close();
    },
  };
  return game;
}
