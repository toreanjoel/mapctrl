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

// `export { … } from '…'` pulls a module in as an import does; the VFX kit's index is made of them.
const relativeReexport = /^export\s+\{[^}]*\}\s*from\s*'(\.\.?\/[^']+)';?/gm;

// The VFX kit (src/vfx/, from the Style Lab handoff) is written as real modules whose private names
// overlap each other's and the game's, so it cannot share the one scope. Each of its modules is wrapped
// in its own function and hands back an object of its exports; the game reaches it only through
// `import * as Name from '…/vfx/index.js'`. Everything reachable from this entry is wrapped.
const KIT_ENTRY = 'src/vfx/index.js';

const order = [];
const seen = new Set();
const visiting = new Set();
const bare = new Set();
const deps = new Map();
const cycles = [];

function collect(file) {
  const abs = resolve(root, file);
  // A cycle is harmless in the shared scope, but a kit module must come after what it reads (checked below).
  if (visiting.has(abs)) return void cycles.push(abs);
  if (seen.has(abs)) return;
  seen.add(abs);
  visiting.add(abs);
  const src = readFileSync(abs, 'utf8');
  const mine = [];
  for (const re of [relativeImport, relativeReexport]) {
    for (const m of src.matchAll(re)) {
      const dep = resolve(dirname(abs), m[1]);
      mine.push(dep);
      collect(dep);
    }
  }
  for (const m of src.matchAll(bareImport)) bare.add(m[0]);
  visiting.delete(abs);
  deps.set(abs, mine);
  order.push({ file: relative(root, abs), src });
}

collect('src/config.js');
collect(ENTRY);

const kit = new Set();
(function mark(abs) {
  if (kit.has(abs) || !deps.has(abs)) return;
  kit.add(abs);
  for (const d of deps.get(abs)) mark(d);
})(resolve(root, KIT_ENTRY));
for (const abs of cycles) if (kit.has(abs)) throw new Error(`import cycle through ${relative(root, abs)}, inside the VFX kit`);

const kitId = (abs) => `__vfx_${relative(resolve(root, 'src/vfx'), abs).replace(/\.js$/, '').replace(/[^\w]/g, '_')}`;
const names = (list) => list.split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
  const [from, to = from] = s.split(/\s+as\s+/);
  return [from.trim(), to.trim()];
});

// One kit module as a function scope: its imports become reads off the modules before it, its exports
// live getters on the object it returns.
function scopeKit(file, src) {
  const dir = dirname(resolve(root, file));
  const at = (p) => kitId(resolve(dir, p));
  const out = [];
  let code = src
    .replace(bareImport, '')
    .replace(/^import\s+\*\s+as\s+(\w+)\s+from\s+'(\.\.?\/[^']+)';?/gm, (_, ns, p) => `const ${ns} = ${at(p)};`)
    .replace(/^import\s+\{([^}]*)\}\s+from\s+'(\.\.?\/[^']+)';?/gm, (_, list, p) =>
      `const { ${names(list).map(([a, b]) => (a === b ? a : `${a}: ${b}`)).join(', ')} } = ${at(p)};`)
    .replace(/^export\s+\{([^}]*)\}\s*from\s*'(\.\.?\/[^']+)';?/gm, (_, list, p) => {
      for (const [a, b] of names(list)) out.push([b, `${at(p)}.${a}`]);
      return '';
    })
    .replace(/^export\s+\{([^}]*)\};?/gm, (_, list) => {
      for (const [a, b] of names(list)) out.push([b, a]);
      return '';
    })
    .replace(/^export\s+((?:async\s+)?(?:const|let|var|function\*?|class)\s+([A-Za-z_$][\w$]*))/gm, (_, decl, name) => {
      out.push([name, name]);
      return decl;
    });
  if (/^export\s/m.test(code) || /^import\s/m.test(code)) throw new Error(`${file}: an import or export the kit wrapper cannot read`);
  const api = out.map(([n, e]) => `get ${n}() { return ${e}; }`).join(', ');
  return `const ${kitId(resolve(root, file))} = (() => {\n${code.trim()}\nreturn { ${api} };\n})();`;
}

// A game module reaches the kit by namespace only, so no kit name lands in the shared scope.
function kitImports(file, src) {
  const dir = dirname(resolve(root, file));
  return src.replace(/^import\s+(\*\s+as\s+\w+|\{[^}]*\})\s+from\s+'(\.\.?\/[^']+)';?/gm, (whole, what, p) => {
    const abs = resolve(dir, p);
    if (!kit.has(abs)) return whole;
    const ns = /^\*\s+as\s+(\w+)$/.exec(what.trim());
    if (!ns) throw new Error(`${file} imports names from the VFX kit; use import * as Name from '${p}'`);
    return `const ${ns[1]} = ${kitId(abs)};`;
  });
}

const body = order
  .map(({ file, src }) => {
    if (kit.has(resolve(root, file))) return `// ${file}\n${scopeKit(file, src)}`;
    const code = kitImports(file, src)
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

// Only the kit gets a namespace. A star import of another game module is stripped with the rest of the import
// line, so the name it binds never exists and the page dies on the first frame that reads it. Export an object
// and import it by name instead (cards/actives.js does this).
const starImport = /^import\s+\*\s+as\s+\w+\s+from\s+'(\.\.?\/[^']+)';?/gm;
function checkStarImports(file, src) {
  for (const [, p] of src.matchAll(starImport)) {
    if (!kit.has(resolve(dirname(resolve(root, file)), p))) throw new Error(`${file} star-imports ${p}; export an object and import it by name`);
  }
}

function checkCollisions() {
  const owner = new Map();
  for (const { file, src } of order) {
    if (!kit.has(resolve(root, file))) checkStarImports(file, src);
    // A kit module keeps its names in its own scope; a game module's namespace for the kit is a name here.
    if (kit.has(resolve(root, file))) {
      owner.set(kitId(resolve(root, file)), file);
      continue;
    }
    for (const line of kitImports(file, src).split('\n')) {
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
