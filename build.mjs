// Joins the src modules and the HTML template into one self-contained index.html at the project root.

import { readFileSync, writeFileSync } from 'node:fs';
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

const bundle = `${[...bare].join('\n')}\n\n${body}\n`;
const html = readFileSync(resolve(root, TEMPLATE), 'utf8').replace('/*__BUNDLE__*/', () => bundle);

writeFileSync(resolve(root, OUT), html);
console.log(`${OUT} — ${order.length} modules, ${(html.length / 1024).toFixed(1)} kB`);
