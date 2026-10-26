// The trees' and bushes' colours, as five panel colours each, turned into the palette the lab's tree takes.
//
// The lab's palettes are hand-picked sets of a dozen colours (TREE_PALETTES in lab/tree.js). A panel of a
// dozen pickers per plant is not something anyone tunes, so the hub takes five — the darkest leaf, the
// body of the crown, its lit edge, the accent leaves sprinkled through it, and the bark — and derives the
// rest the way the lab's own palettes are built: a five-stop leaf ramp weighted to the middle, the inner
// shadow well under the darkest leaf, the highlight past the lightest.

import * as THREE from 'three';
import { CFG } from '../../config.js';

// The defaults are the lab's own `crimson` (trees) and `barberry` (bushes), so nothing changes until a
// colour is moved.
export const TREE_COLOURS = { leafDark: '#7A1320', leafMid: '#BF2A25', leafLight: '#E8702E', accent: '#F09A38', bark: '#AE8A6C' };
export const BUSH_COLOURS = { leafDark: '#5C1424', leafMid: '#932535', leafLight: '#C0583E', accent: '#E8A040', bark: '#806452' };

const colourHex = (colour) => `#${colour.getHexString()}`;

// A palette object for createTree / createBush / the litter. `vary` brightens or darkens the whole set, so
// a row of bushes on one palette is not a row of copies.
export function plantPalette(colours, defaults, vary = 1) {
  const pick = (key) => new THREE.Color(colours?.[key] ?? defaults[key]).multiplyScalar(vary);
  const dark = pick('leafDark');
  const mid = pick('leafMid');
  const light = pick('leafLight');
  const accent = pick('accent');
  const bark = pick('bark');
  const white = new THREE.Color(1, 1, 1);
  return {
    leaves: [
      [colourHex(dark), 2],
      [colourHex(dark.clone().lerp(mid, 0.5)), 3],
      [colourHex(mid), 3],
      [colourHex(mid.clone().lerp(light, 0.5)), 2],
      [colourHex(light), 1],
    ],
    alt: [colourHex(accent), colourHex(light), colourHex(accent.clone().lerp(white, 0.25)), colourHex(dark)],
    shadow: colourHex(dark.clone().multiplyScalar(0.32)),
    highlight: colourHex(light.clone().lerp(white, 0.35)),
    bark: colourHex(bark),
    barkDark: colourHex(bark.clone().multiplyScalar(0.45)),
  };
}

// The panel's one-colour leaf control: the crown's body is the picked colour, and the dark leaf, the lit
// edge and the accent are stepped off it the way the lab's crimson steps — darker and a touch cooler, then
// lighter and warmer. Returns the four keys, as hex, for a plant's `colors`.
export function leafRampFrom(hex) {
  const mid = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  mid.getHSL(hsl, THREE.SRGBColorSpace);
  const step = (dh, ds, dl) =>
    `#${new THREE.Color()
      .setHSL((hsl.h + dh + 1) % 1, Math.min(1, Math.max(0, hsl.s + ds)), Math.min(0.95, Math.max(0.04, hsl.l + dl)), THREE.SRGBColorSpace)
      .getHexString()}`;
  return {
    leafDark: step(-0.01, 0.05, -0.17),
    leafMid: `#${mid.getHexString()}`,
    leafLight: step(0.04, 0, 0.13),
    accent: step(0.07, 0.02, 0.2),
  };
}

// The other crowns the reference mixes in: the one gold tree by the door (the spec's #F09A38 body over a
// #E8913A shadow), and gold and dark-green bushes among the crimson ones.
export const TREE_GOLD = { leafDark: '#9A5A1E', leafMid: '#E8913A', leafLight: '#F09A38', accent: '#F6C45A', bark: '#8F735A' };
export const BUSH_TONES = {
  gold: { leafDark: '#7A4E16', leafMid: '#C9922A', leafLight: '#E8B840', accent: '#F2D060', bark: '#806452' },
  green: { leafDark: '#232C1E', leafMid: '#374238', leafLight: '#5E6B3A', accent: '#7A8240', bark: '#5A4A3C' },
};

export const treePalette = (vary = 1, tone = 'crimson') =>
  tone === 'gold' ? plantPalette(TREE_GOLD, TREE_GOLD, vary) : plantPalette(CFG.hub?.trees?.colors, TREE_COLOURS, vary);
export const bushPalette = (vary = 1, tone = 'red') =>
  BUSH_TONES[tone] ? plantPalette(BUSH_TONES[tone], BUSH_TONES[tone], vary) : plantPalette(CFG.hub?.bushes?.colors, BUSH_COLOURS, vary);

// The colours a repaint covers. A change here rebuilds the plants and the turf only; everything else in
// CFG.hub is structure, and a change there rebuilds the whole hub.
const GROUND_KEYS = ['turf', 'turfWarm', 'moss', 'soil'];

export function paintSignature() {
  const hub = CFG.hub ?? {};
  return JSON.stringify([
    hub.trees?.colors ?? null,
    hub.bushes?.colors ?? null,
    GROUND_KEYS.map((key) => hub.colors?.[key] ?? null),
  ]);
}

export function structureSignature() {
  const hub = CFG.hub ?? {};
  const strip = (part) => (part ? { ...part, colors: undefined } : part);
  const colors = { ...(hub.colors ?? {}) };
  for (const key of GROUND_KEYS) delete colors[key];
  // The wind is live uniforms (windlink.js), not structure: moving it rebuilds nothing.
  return JSON.stringify({ ...hub, trees: strip(hub.trees), bushes: strip(hub.bushes), colors, wind: undefined });
}
