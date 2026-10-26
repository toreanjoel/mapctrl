// Joins the src modules and the HTML template into one self-contained index.html at the project root.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const ENTRY = 'src/main.js';
const TEMPLATE = 'index.template.html';
const OUT = 'index.html';

const relativeImport = /import\s+(?:\*\s+as\s+\w+|\{[^}]*\})\s+from\s+'(\.\.?\/[^']+)';?/g;
const bareImport = /import\s+(?:\*\s+as\s+\w+|\{[^}]*\})\s+from\s+'([^'.][^']*)';?/g;

const order = [];
const seen = new Set();
const bare = new Set();

function collect(file) {
  const abs = resolve(root, file);
  if (seen.has(abs)) return;
  seen.add(abs);
  const src = readFileSync(abs, 'utf8');
  for (const m of src.matchAll(relativeImport)) collect(resolve(dirname(abs), m[1]));
  for (const m of src.matchAll(bareImport)) bare.add(m[0]);
  order.push({ file: relative(root, abs), src });
}

collect('src/config.js');
collect(ENTRY);

const body = order
  .map(({ file, src }) => {
    const code = src
      .replace(relativeImport, '')
      .replace(bareImport, '')
      .replace(/^export\s+(?=(async\s+)?(const|let|var|function|class)\s)/gm, '')
      // `export { x } from '…'` is not an import, so the rules below leave its ` from '…';` half behind as a
      // bare string literal — a SyntaxError in the bundle that the collision check cannot see. Strip it
      // whole, and before the plain `export { … }` rule, which would otherwise eat only its first half.
      .replace(/^export\s+(?:\*|\{[^}]*\})\s*from\s*'[^']*';?/gm, '')
      .replace(/^export\s+\{[^}]*\};?/gm, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    return `// ${file}\n${code}`;
  })
  .join('\n\n');

// Every module shares one scope in the bundle, so two modules declaring the same top-level name is fatal.
// `export` is matched too: an exported declaration takes the same slot, and missing it once let a second
// `smoothstep` reach the page as a SyntaxError.
const topLevel = /^(?:export\s+(?:default\s+)?)?(?:const|let|var|function|class|async function)\s+([A-Za-z_$][\w$]*)/;

function checkCollisions() {
  const owner = new Map();
  for (const { file, src } of order) {
    for (const line of src.split('\n')) {
      const m = topLevel.exec(line);
      if (!m) continue;
      const name = m[1];
      const first = owner.get(name);
      if (first && first !== file) throw new Error(`${file} redeclares '${name}', already declared in ${first}`);
      owner.set(name, file);
    }
  }
}

checkCollisions();

// The bundle is one scope, so a syntax error anywhere in it reaches the browser as a blank page and a
// console message. Parse it here, in a module context, and refuse to write a broken index.html.
function checkSyntax(bundle) {
  const probe = resolve(root, '.nullrouter', 'scratch', 'bundle.check.mjs');
  mkdirSync(dirname(probe), { recursive: true });
  writeFileSync(probe, bundle);
  const r = spawnSync(process.execPath, ['--check', probe], { encoding: 'utf8' });
  if (r.status !== 0) {
    const at = /bundle\.check\.mjs:(\d+)/.exec(r.stderr || '');
    const line = at ? Number(at[1]) : 0;
    const lines = bundle.split('\n');
    const from = Math.max(0, line - 4);
    const near = lines.slice(from, line + 2).map((t, i) => `${from + i + 1}: ${t}`).join('\n');
    throw new Error(`bundle does not parse, line ${line}\n${near}\n${(r.stderr || '').split('\n')[1] || ''}`);
  }
}

const bundle = `${[...bare].join('\n')}\n\n${body}\n`;
checkSyntax(bundle);
const html = readFileSync(resolve(root, TEMPLATE), 'utf8').replace('/*__BUNDLE__*/', () => bundle);

writeFileSync(resolve(root, OUT), html);
console.log(`${OUT} — ${order.length} modules, ${(html.length / 1024).toFixed(1)} kB`);
