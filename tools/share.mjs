// Stages a share folder of the game (no src, no .git, no docs), optionally mangles
// the bundle, then serves it behind a password and prints the tunnel command.
//   node tools/share.mjs stage        build .share/dist
//   node tools/share.mjs obf          mangle dist/index.html (needs npx terser)
//   node tools/share.mjs serve        password-gated server on :8787
//   node tools/share.mjs check        prove src/.git/docs are not reachable
//   node tools/share.mjs all          stage + obf + check
import { spawn } from 'node:child_process';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const SHARE = path.join(ROOT, '.share');
const DIST = path.join(SHARE, 'dist');
const DIST_DEV = path.join(SHARE, 'dist-dev');   // same build with the dev handles kept, for the checks
const PORT = Number(process.env.PORT || 8787);

// The only things the page asks for at runtime. Everything else stays home: src/, .git/ (551 MB of
// history), reports/, sessions/, .nullrouter/, assets/*.blend, tests/, node_modules/.
// `node .nullrouter/tools/share-paths.mjs` rewrites .share/fetched.txt with what the page really fetches.
const MANIFEST = path.join(SHARE, 'fetched.txt');
const FALLBACK = ['index.html', 'island-kit/glb', 'island-kit/tex', 'presets/feel', 'assets'];
const ALWAYS = ['presets/feel'];
// The tuning panel is a dev surface: every number the game is balanced with, laid open down the right of
// the screen. Visitors get the game, not the workbench. Hidden, not removed — it is still in the bundle.
const PANEL = '<style id="share-seal">#panel{display:none!important}</style>';
// Never reachable, even if someone gets past the password.
const DENY = /(^|\/)(\.git|\.share|src|tests|sessions|reports|tools|node_modules)(\/|$)|\.(blend|mjs|md)$|^\./;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ktx2': 'image/ktx2',
  '.css': 'text/css; charset=utf-8',
};

function stage() {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });
  const listed = fs.existsSync(MANIFEST)
    ? fs.readFileSync(MANIFEST, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean).map(decodeURIComponent)
    : null;
  const ship = [...(listed || FALLBACK), ...ALWAYS];
  let files = 0;
  let bytes = 0;
  for (const rel of ship) {
    const from = path.join(ROOT, rel);
    if (!fs.existsSync(from)) { console.log(`stage  skip ${rel} (not here)`); continue; }
    const to = path.join(DIST, rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.cpSync(from, to, { recursive: true });
  }
  for (const f of fs.globSync(`${DIST}/**/*`)) {
    if (!fs.statSync(f).isFile()) continue;
    files += 1;
    bytes += fs.statSync(f).size;
  }
  const page = path.join(DIST, 'index.html');
  const html = fs.readFileSync(page, 'utf8');
  const sealed = html.includes(PANEL) ? html : html.replace('</head>', `${PANEL}\n</head>`);
  if (sealed !== html) fs.writeFileSync(page, sealed);
  console.log(`stage  ${files} files, ${(bytes / 1e6).toFixed(1)} MB -> .share/dist`);
  console.log('stage  panel hidden (dev surface, still in the bundle)');
  console.log(`stage  source ${listed ? `.share/fetched.txt (${listed.length} paths)` : 'fallback dirs'}, plus ${ALWAYS.join(', ')}`);
}

async function obf({ keep = false } = {}) {
  const file = path.join(keep ? DIST_DEV : DIST, 'index.html');
  const html = fs.readFileSync(file, 'utf8');
  const open = html.indexOf('<script type="module">');
  const end = html.lastIndexOf('</script>');
  if (open < 0 || end < 0) throw new Error('no module script in dist/index.html');
  const head = html.slice(0, open + '<script type="module">'.length);
  const code = html.slice(open + '<script type="module">'.length, end);
  const tail = html.slice(end);
  // window.mapctrl is the dev handle the checks and the console drive the game with. Nothing in the game
  // reads it, so the share build sends every write to a module-local binding instead: same statements, no
  // global. `void __dev` keeps them alive so the build cannot quietly drop a call with a side effect.
  const sealed = keep
    ? code
    : `let __dev;\n${code.replace(/window\s*\.\s*mapctrl/g, '__dev')}\nvoid __dev;\n`;
  fs.writeFileSync(path.join(SHARE, 'raw.js'), sealed);

  const args = [
    '--yes', 'terser@5', path.join(SHARE, 'raw.js'),
    '--module', '--compress', 'passes=2', '--mangle', 'toplevel',
    '--format', 'comments=false,beautify=false',
  ];
  const out = await new Promise((res, rej) => {
    const p = spawn('npx', args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    let buf = '';
    let err = '';
    p.stdout.on('data', (d) => { buf += d; });
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', rej);
    p.on('close', (c) => (c === 0 ? res(buf) : rej(new Error(err.slice(-600) || `terser ${c}`))));
  });

  if (!keep && /window\s*\.\s*mapctrl|\bmapctrl\s*=/.test(out)) throw new Error('a mapctrl global survived the seal');
  // No `// src/<module>.js` banners means no map of how the game is built.
  const banners = (code.match(/\/\/ src\//g) || []).length;
  fs.writeFileSync(file, `${head}\n${out}\n${tail}`);
  fs.rmSync(path.join(SHARE, 'raw.js'), { force: true });
  console.log(`obf    ${keep ? 'dev    ' : 'sealed'} ${banners} banners gone, ${(code.length / 1e6).toFixed(2)} -> ${(out.length / 1e6).toFixed(2)} MB`);
}

function password() {
  const file = path.join(SHARE, 'password');
  if (process.env.SHARE_PASSWORD) return process.env.SHARE_PASSWORD;
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8').trim();
  const made = randomBytes(9).toString('base64url');
  fs.mkdirSync(SHARE, { recursive: true });
  fs.writeFileSync(file, `${made}\n`, { mode: 0o600 });
  return made;
}

const token = (pw) => createHash('sha256').update(`mapctrl:${pw}`).digest('hex');
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

function cookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

const LOGIN = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>mapctrl</title><style>
html,body{height:100%;margin:0;background:#0e0d0c;color:#e8e2d6;font:14px/1.5 ui-monospace,monospace;display:grid;place-items:center}
form{display:flex;flex-direction:column;gap:10px;width:min(88vw,300px)}label{opacity:.6;letter-spacing:.14em;text-transform:uppercase;font-size:11px}
input,button{font:inherit;padding:10px 12px;background:#171614;color:inherit;border:1px solid #3a352e;border-radius:3px}
button{background:#2a2620;cursor:pointer}button:hover{background:#3a352e}p{opacity:.45;font-size:12px;margin:0}
</style><form method="post" action="/__login"><label for="p">Shrine key</label>
<input id="p" name="password" type="password" autocomplete="current-password" autofocus>
<button>Enter</button><p id="w">Invite only.</p></form>
<script>if(location.search.includes('bad'))document.getElementById('w').textContent='Wrong key.'</script>`;

function serve(dev = false) {
  const root = dev ? DIST_DEV : DIST;
  const pw = password();
  const want = token(pw);
  const fails = new Map();

  const server = http.createServer((req, res) => {
    const ip = req.socket.remoteAddress || '?';
    const url = new URL(req.url, 'http://x');
    const send = (code, type, body, extra = {}) => {
      res.writeHead(code, {
        'content-type': type,
        'cache-control': 'no-store',
        'x-robots-tag': 'noindex, nofollow',
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer',
        ...extra,
      });
      res.end(body);
    };

    if (url.pathname === '/__login' && req.method === 'POST') {
      let body = '';
      req.on('data', (d) => { body += d; if (body.length > 4096) req.destroy(); });
      req.on('end', () => {
        const got = new URLSearchParams(body).get('password') || '';
        if (!same(token(got), want)) {
          const n = (fails.get(ip) || 0) + 1;
          fails.set(ip, n);
          if (n > 8) { send(429, 'text/plain', 'too many tries'); return; }
          send(303, 'text/plain', '', { location: '/?bad=1' });
          return;
        }
        fails.delete(ip);
        send(303, 'text/plain', '', {
          location: '/',
          'set-cookie': `share=${want}; Path=/; HttpOnly; SameSite=Strict; Max-Age=43200`,
        });
      });
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') { send(405, 'text/plain', 'no'); return; }
    const held = cookies(req.headers.cookie).share;
    if (!held || !same(held, want)) {
      if (url.pathname !== '/') { send(404, 'text/plain', 'not found'); return; }
      send(200, 'text/html; charset=utf-8', LOGIN);
      return;
    }

    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
    if (rel.includes('..') || DENY.test(rel)) { send(404, 'text/plain', 'not found'); return; }
    const file = path.join(root, rel);
    if (!file.startsWith(root + path.sep) && file !== path.join(root, 'index.html')) {
      send(404, 'text/plain', 'not found'); return;
    }
    let stat;
    try { stat = fs.statSync(file); } catch { send(404, 'text/plain', 'not found'); return; }
    if (!stat.isFile()) { send(404, 'text/plain', 'not found'); return; }
    const ext = path.extname(file).toLowerCase();
    res.setHeader('content-length', stat.size);
    send(200, MIME[ext] || 'application/octet-stream',
      req.method === 'HEAD' ? '' : fs.readFileSync(file));
  });

  server.listen(PORT, () => {
    console.log(`serve  http://localhost:${PORT} ${dev ? '(dev build: handles kept)' : '(sealed: no window.mapctrl)'}`);
    console.log(`serve  key: see .share/password (SHARE_PASSWORD to override)`);
    console.log(`tunnel ngrok http ${PORT}   # then share the https:// URL it prints`);
  });
}

async function check() {
  const host = `http://127.0.0.1:${PORT}`;
  const pw = fs.readFileSync(path.join(SHARE, 'password'), 'utf8').trim();
  const login = await fetch(`${host}/__login`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ password: pw }),
    redirect: 'manual',
  });
  const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
  const hit = async (p, withCookie) => (await fetch(host + p, {
    headers: withCookie ? { cookie } : {}, redirect: 'manual',
  })).status;

  const rows = [
    ['/', false, 200], ['/index.html', false, 404], ['/src/main.js', false, 404],
    ['/index.html', true, 200], ['/src/main.js', true, 404], ['/.git/config', true, 404],
    ['/.git/HEAD', true, 404], ['/tools/share.mjs', true, 404], ['/reports/README.md', true, 404],
    ['/sessions/data/s09.json', true, 404], ['/src/cards/pool.js', true, 404],
    ['/presets/feel/original.json', true, 200], ['/island-kit/glb/statue.glb', true, 200],
    ['/../src/main.js', true, 404],
  ];
  let red = 0;
  for (const [p, c, want] of rows) {
    const got = await hit(p, c);
    const ok = got === want;
    if (!ok) red += 1;
    console.log(`check  ${ok ? 'ok  ' : 'FAIL'} ${c ? 'in ' : 'out'} ${String(got).padEnd(4)} ${p}`);
  }
  console.log(`check  ${rows.length - red}/${rows.length}`);
  return red;
}

const cmd = process.argv[2] || 'stage';
const flag = process.argv[3];
if (cmd === 'stage') stage();
else if (cmd === 'obf') await obf({ keep: flag === '--keep' });
else if (cmd === 'serve') serve(flag === '--dev');
else if (cmd === 'all') {
  stage();
  fs.rmSync(DIST_DEV, { recursive: true, force: true });
  fs.cpSync(DIST, DIST_DEV, { recursive: true });
  await obf({ keep: true });
  await obf();
}
else if (cmd === 'check') process.exitCode = (await check()) ? 1 : 0;
else console.log('usage: node tools/share.mjs stage|obf [--keep]|serve [--dev]|check|all');
