// presets.mjs: writes the feel presets (src/feel/feelPresets.js) to presets/feel/*.json, the files the lab's
// "Reload files" reads. Run after changing a default: node tests/feel/presets.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { snappyPreset, originalPreset } from '../../src/feel/feelPresets.js';

const out = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'presets', 'feel');
mkdirSync(out, { recursive: true });
writeFileSync(resolve(out, 'snappy.json'), `${JSON.stringify(snappyPreset(), null, 2)}\n`);
writeFileSync(resolve(out, 'original.json'), `${JSON.stringify(originalPreset(), null, 2)}\n`);
console.log('presets/feel/snappy.json, presets/feel/original.json');
