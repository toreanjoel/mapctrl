// node vfx/check-catalog.mjs — fails if a registry entry is missing from vfx/CATALOG.md.
// Run it after adding a status, special style, around-effect, death, element, circle, grade, recipe or verb.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const read = (f) => readFileSync(join(here, f), 'utf8');
const catalog = read('CATALOG.md');
const keys = (src, name, re = /^  ([a-zA-Z]+)[:(]/gm) => {
  const m = src.match(new RegExp(`export const ${name} = \\{([\\s\\S]*?)\\n\\};`));
  return m ? [...m[1].matchAll(re)].map((x) => x[1]) : [];
};
const groups = {
  STATUS: keys(read('feedback.js'), 'STATUS', /^  ([a-zA-Z]+): \{/gm),
  STYLES: keys(read('effects/ult.js'), 'STYLES', /^  ([a-zA-Z]+): \{/gm),
  AROUND: keys(read('effects/around.js'), 'AROUND', /^  ([a-zA-Z]+)\(/gm),
  DEATHS: keys(read('effects/death.js'), 'DEATHS'),
  CIRCLES: keys(read('circles.js'), 'CIRCLES'),
  GRADES: keys(read('VFX.js'), 'GRADES'),
  RECIPES: keys(read('recipe.js'), 'RECIPES'),
  VERBS: keys(read('recipe.js'), 'VERBS', /^  ([a-zA-Z]+): /gm),
};
let missing = 0;
for (const [g, list] of Object.entries(groups)) {
  const gone = list.filter((k) => !catalog.includes(k));
  missing += gone.length;
  console.log(`${g.padEnd(8)} ${String(list.length).padStart(3)} ${gone.length ? 'MISSING from CATALOG.md: ' + gone.join(', ') : 'ok'}`);
}
process.exit(missing ? 1 : 0);
