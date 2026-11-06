// One settings object for the whole look. This is the shape the game's own
// settings files would carry so the game can init its VFX and card style from data.

export const DEFAULTS = {
  version: 1,
  vfx: {
    palette: { core: '#f2fdff', main: '#55d6ff', deep: '#1d4fe0' },
    dust: '#bdb3a6',
    auraStrength: 0, // the character aura (outline, foot glow, body aura, motes): off, your game draws its own outline
    bladeAura: 0.35, // how strongly the element wraps the blade (sheath + shed particles)
    fxScale: 1.35, // specials and hits drawn bigger, for small characters at a far camera
    smokeSoft: 0.75, // smoke: 0 cel-cut puffs … 1 smooth soft volumes (swap in the game's own smoke here)
    circles: 'soft', // ground circles: soft (light and smoke), designed (arcs, ticks, petals), off
    specialStyle: 'auto', // the hold special's style; auto picks one from the colour set
    pullOut: 1.45, // how far the camera pulls back while a special plays
    outlineWidth: 0.022,
    footGlow: 0.12,
    embers: 0.35,
    emberSize: 1,
    trailLife: 0.18,
    sweepReach: 1.8, // the see-through sweep reaches this many blade lengths from the hand
    sweepLife: 1.5, // and lives this many times the trail's life
    hitstop: 0.055,
    shake: 0.22,
    ink: '#6e1020',
    // which element the sword carries, and each element's three tones (core, main, deep)
    element: 'fire',
    merge: 'none', // a second element merged in (cards stack)
    elements: {
      fire: { core: '#fff3b0', main: '#ff8a1f', deep: '#d1301b' },
      lightning: { core: '#ffffff', main: '#9fb6ff', deep: '#6a3df0' },
      water: { core: '#effcff', main: '#3cb8ff', deep: '#1748c9' },
      wind: { core: '#ffffff', main: '#8ff5cf', deep: '#2fae8e' },
      ice: { core: '#ffffff', main: '#a9ecff', deep: '#3d8fe0' },
      poison: { core: '#efffa8', main: '#86e534', deep: '#2f8f1e' },
      dark: { core: '#efe2ff', main: '#9b5cff', deep: '#1c0a33' },
    },
    // each element's look: noise, tongue height, curl, flow, glow on the core (bloom), shading,
    // softness (0 hard cel edges … 1 soft painterly edges on the simulated fire and smoke)
    looks: {
      energy: { noise: 1, noiseScale: 1, tongue: 1, curl: 0.4, flow: 1, glow: 1.2, shade: 0.6, soft: 0.3, fill: 0.38, smear: 0 },
      fire: { noise: 1.2, noiseScale: 1, tongue: 1.3, curl: 0.7, flow: 1.2, glow: 1.6, shade: 0.6, soft: 0.35, fill: 0.3, smear: 0 },
      lightning: { noise: 1, noiseScale: 1, tongue: 1, curl: 0.3, flow: 1.4, glow: 1.8, shade: 0.5, soft: 0.15, fill: 0.3, smear: 0 },
      water: { noise: 1, noiseScale: 1, tongue: 1.1, curl: 0.6, flow: 1, glow: 1.2, shade: 0.7, soft: 0.35, fill: 0.34, smear: 0 },
      wind: { noise: 0.8, noiseScale: 1, tongue: 1, curl: 1, flow: 1.3, glow: 1.2, shade: 0.5, soft: 0.3, fill: 0.3, smear: 0 },
      ice: { noise: 0.8, noiseScale: 1, tongue: 1.1, curl: 0.2, flow: 0.6, glow: 1.4, shade: 0.7, soft: 0.2, fill: 0.32, smear: 0 },
      poison: { noise: 1.2, noiseScale: 1, tongue: 1, curl: 0.5, flow: 0.8, glow: 1.1, shade: 0.7, soft: 0.45, fill: 0.3, smear: 0 },
      dark: { noise: 1.1, noiseScale: 1, tongue: 1.2, curl: 0.8, flow: 0.9, glow: 1.4, shade: 0.5, soft: 0.3, fill: 0.32, smear: 0 },
    },
    bloom: 0.45,
  },
  sandbox: {
    element: 'fire',
    floor: 'stone',
    zoom: 13,
    bloom: 0.45,
    bloomRadius: 0.22,
    bloomThreshold: 0.9,
    exposure: 1,
    ambient: 0.05,
    lights: 1,
    quality: 'high',
    density: 1,
    size: 1,
  },
  cards: { border: 2, fade: 'smooth', celArt: true, levels: 4, ink: 0.55 },
  hud: { reduceMotion: false, cardStatIcons: true },
};

const KEY = 'mapctrl-style-lab-v3';
const clone = (o) => JSON.parse(JSON.stringify(o));
function merge(base, over) {
  for (const k in over) {
    if (over[k] && typeof over[k] === 'object' && !Array.isArray(over[k]) && base[k] && typeof base[k] === 'object') merge(base[k], over[k]);
    else if (k in base) base[k] = over[k];
  }
  return base;
}
function load() {
  try {
    const s = localStorage.getItem(KEY);
    if (s) return merge(clone(DEFAULTS), JSON.parse(s));
  } catch {}
  return clone(DEFAULTS);
}

let data = load();
const listeners = [];
const save = () => {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {}
};

export const settings = {
  get(path) {
    return path.split('.').reduce((o, k) => (o == null ? o : o[k]), data);
  },
  set(path, value) {
    const ks = path.split('.');
    let o = data;
    for (const k of ks.slice(0, -1)) o = o[k];
    o[ks[ks.length - 1]] = value;
    save();
    for (const l of listeners) if (path.startsWith(l.prefix)) l.fn(path, value);
  },
  /** fn(path, value) on change under prefix; fn('*') after a reset. */
  on(prefix, fn) {
    listeners.push({ prefix, fn });
  },
  reset() {
    data = clone(DEFAULTS);
    save();
    for (const l of listeners) l.fn('*');
  },
  data: () => data,
  json: () => JSON.stringify(data, null, 2),
};
