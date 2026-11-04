// modes.mjs: the sandbox pages open and draw without errors.
//
// spec-bb55cb, goal 1 — `?mode=cards`: every starter card at full and mini size, the selected card at inspect
// size, a blank back for each, a turntable that turns, and an upload that puts your own picture on a card.
// The scene is never built: `window.mapctrl` must not exist on the sandbox page.
//
// The `?mode=vfx` half of this file lands with the vfx sandbox (goal 3), on the same checks: it opens, it casts
// every element, and it reports no page error.
//
//   node build.mjs && node tests/feel/modes.mjs

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { DEFAULT_POOL } from '../../src/cards/starter.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.fbx': 'application/octet-stream',
};

// A 1x1 red PNG, so the upload path has a real image to run through the anime filter.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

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
  return new Promise((ready) => {
    const tryPort = (port) => {
      server.once('error', () => tryPort(port + 1));
      server.listen(port, () => ready({ server, port }));
    };
    tryPort(Number(process.env.PORT || 8823));
  });
}

const failures = [];
const out = [];
const say = (...a) => out.push(a.join(' '));
const check = (ok, what) => { say(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failures.push(what); };

const { server, port } = await serve();
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (error) => errors.push(`pageerror · ${error.message}`));
page.on('console', (message) => { if (message.type() === 'error') errors.push(`console · ${message.text()}`); });

await page.goto(`http://localhost:${port}/index.html?mode=cards&defaults`, { waitUntil: 'load' });
await page.waitForFunction(() => window.sandbox?.mode === 'cards', null, { timeout: 30000 });
await page.waitForTimeout(400); // the placeholder art is painted a card per idle slice

/* ───────── every card, every size, and its back ───────── */
const cards = await page.evaluate(() => window.sandbox.cards());
const names = await page.evaluate(() => window.sandbox.names());
const missing = DEFAULT_POOL.filter((card) => !cards.includes(card.id)).map((card) => card.id);
check(missing.length === 0, `${cards.length} cards on the page${missing.length ? ` — missing ${missing.join(', ')}` : ''}`);

const faces = await page.evaluate(() => {
  // Layout size, not the on-screen box: the grid cards sit at no angle, but the turntable's do.
  const box = (node) => {
    const art = node.querySelector('.mc-art');
    return { w: node.offsetWidth, h: node.offsetHeight, art: Boolean(art?.style.backgroundImage) };
  };
  return [...document.querySelectorAll('.cgrid:not(.igrid) .mc-card[data-id]')].map((node) => ({
    id: node.dataset.id,
    full: box(node),
    name: node.querySelector('.mc-name')?.textContent ?? '',
    inspect: box(document.querySelector(`.cgrid.igrid .mc-inspect[data-id="${node.dataset.id}"]`)),
    mini: box(document.querySelector(`.strip:not(.backs) .mc-mini[data-id="${node.dataset.id}"]`)),
    back: box(document.querySelector(`.strip.backs .mc-mini[data-id="${node.dataset.id}"]`)),
  }));
});

for (const face of faces) {
  const card = DEFAULT_POOL.find((entry) => entry.id === face.id);
  const sizes = face.full.w === 240 && face.full.h === 336 && face.mini.w === 112 && face.mini.h === 156
    && face.inspect.w === 360 && face.inspect.h === 504;
  const back = face.back.w === 112 && face.back.h === 156;
  check(
    sizes && back && face.full.art && face.inspect.art && face.mini.art && face.name === (card?.name ?? ''),
    `${face.id} — ${face.name || '?'}: full ${face.full.w}×${face.full.h}, inspect ${face.inspect.w}×${face.inspect.h}, `
      + `mini ${face.mini.w}×${face.mini.h}, back ${face.back.w}×${face.back.h}${face.full.art ? '' : ', no art'}`,
  );
}

/* ───────── the turntable, at inspect size, with its back ───────── */
const inspect = await page.evaluate(() => {
  const face = document.querySelector('.turn .spin .mc-inspect:not(.mc-back)');
  const back = document.querySelector('.turn .spin .mc-inspect.mc-back');
  const r = (node) => `${node.offsetWidth}×${node.offsetHeight}`;
  return { face: face ? r(face) : null, back: back ? r(back) : null, deg: window.sandbox.deg() };
});
check(inspect.face === '360×504' && inspect.back === '360×504', `turntable — face ${inspect.face}, back ${inspect.back}`);

await page.click('#show-sec .nav2 [data-t="turn"]');
await page.waitForFunction(() => Math.abs(window.sandbox.deg() - 180) < 20, null, { timeout: 4000 }).catch(() => {});
const turned = await page.evaluate(() => window.sandbox.deg());
check(turned > 150, `turn over — ${turned.toFixed(1)}°`);
await page.click('#show-sec .nav2 [data-t="reset"]');
await page.waitForFunction(() => Math.abs(window.sandbox.deg()) < 20, null, { timeout: 4000 }).catch(() => {});
check(Math.abs(await page.evaluate(() => window.sandbox.deg())) < 20, 'face up again');

/* ───────── your own art ───────── */
const artBefore = await page.evaluate(() => document.querySelector('.turn .spin .mc-art')?.style.backgroundImage.length ?? 0);
await page.setInputFiles('#f-cardart', { name: 'art.png', mimeType: 'image/png', buffer: PNG });
await page.waitForFunction(() => window.sandbox.artOf(window.sandbox.selected()), null, { timeout: 8000 }).catch(() => {});
const art = await page.evaluate(() => ({
  on: window.sandbox.artOf(window.sandbox.selected()),
  url: document.querySelector('.turn .spin .mc-art')?.style.backgroundImage ?? '',
  clear: !document.querySelector('#cardart-clear')?.hidden,
}));
check(art.on && /^url\("?data:image\/jpeg/.test(art.url) && art.clear, `upload — ${art.on ? 'on the card' : 'not applied'} (art was ${artBefore} chars)`);
await page.click('#cardart-clear');
await page.waitForTimeout(200);
check(!(await page.evaluate(() => window.sandbox.artOf(window.sandbox.selected()))), 'art removed again');

/* ───────── the room was never built ───────── */
check(!(await page.evaluate(() => 'mapctrl' in window && Boolean(window.mapctrl))), 'no room behind the sandbox');

const real = errors.filter((line) => !/Failed to load resource/.test(line));
console.log(out.join('\n'));
console.log(real.length ? `ERRORS\n${real.join('\n')}` : 'no page errors');
await browser.close();
server.close();
process.exit(real.length || failures.length ? 1 : 0);
