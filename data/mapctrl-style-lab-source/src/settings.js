// One settings object for the whole look. This is the shape the game's own
// settings files would carry so the game can init its VFX and card style from data.

export const DEFAULTS = {
  version: 1,
  vfx: {
    palette: { core: '#f2fdff', main: '#55d6ff', deep: '#1d4fe0' },
    dust: '#bdb3a6',
    outlineWidth: 0.022,
    footGlow: 0.12,
    embers: 1,
    emberSize: 1,
    trailLife: 0.14,
    hitstop: 0.055,
    shake: 0.22,
  },
  sandbox: {
    element: 'fire',
    floor: 'stone',
    zoom: 13,
    bloom: 0.75,
    bloomRadius: 0.22,
    bloomThreshold: 0.9,
    exposure: 1,
    ambient: 0.05,
    lights: 1,
    quality: 'high',
    density: 1,
    size: 1,
    elements: {
      fire: { core: '#fff0c2', main: '#ff7a1f', deep: '#b3260c', glow: 4 },
      lightning: { core: '#f2f6ff', main: '#6f9dff', deep: '#5a3ae0', glow: 5 },
      water: { core: '#e2fbff', main: '#3fb4ff', deep: '#0f4a9e', glow: 1.8 },
      wind: { core: '#f0fffb', main: '#9fe8d6', deep: '#3f8f86', glow: 1.4 },
      poison: { core: '#efffb0', main: '#7fe02a', deep: '#2b7a12', glow: 2.6 },
      ice: { core: '#f4feff', main: '#8fdcff', deep: '#2b66c4', glow: 2.6 },
    },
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
