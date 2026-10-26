/*
 * Colour schemes for the two target scenes, sampled from the reference images
 * (dominant colours of each region, then nudged so they survive tone mapping and fog).
 *
 *   meadowDusk    inspo.png: the M3 courtyard. Blue dusk, near-black navy stone that only
 *                 warms where firelight hits it, brass trim, navy banners, olive grass full
 *                 of golden flowers, warm flagstone path.
 *   crimsonNight  inspo-battle.png: the battle arena. Violet-blue night, near-black plum
 *                 stone, crimson canopy and heavy red leaf litter, crimson banners, brown-plum
 *                 paving with a brass rune circle, blue storm portal.
 *
 * Every asset takes its colours from one of these, so a scheme is the whole look in one place.
 * Colours are hex strings (sRGB) so they can be copied straight into another engine.
 */
export const LAB_SCHEMES = {
  meadowDusk: {
    name: 'Meadow Dusk',
    // sky and air
    sky: { zenith: '#141c33', mid: '#33415f', horizon: '#56617d', moon: '#e3e6ff' },
    fog: { color: '#3a475f', low: '#2c3650', glow: '#262a40', density: 0.0042, heightDensity: 0.008, top: -60 },
    // lights
    moon: { color: '#b9c4ec', intensity: 2.0 },
    hemi: { sky: '#6f7cae', ground: '#2a2a24', intensity: 1.25 },
    bounce: { color: '#5a6aa0', intensity: 0.7 },
    fire: { color: '#ff9a3c', intensity: 30 },
    exposure: 1.12,
    // stone: for the rock shader (light/dark = texture range, top/bottom = height tint)
    stone: { light: '#3c3f52', dark: '#0e111b', top: '#d9d6e2', bottom: '#8f96b8', moss: '#3d4a26' },
    stoneTones: ['#ffffff', '#e9ecf6', '#d6dcec', '#f4efe8'], // per-block variation
    trim: '#a56b34',          // brass
    banner: { field: '#181c30', sigil: '#b07a3c', border: '#9a6632' },
    lanternGlow: '#ffd89a',
    portal: { deep: '#2e3a54', mid: '#5a6680', bright: '#d8d2e0', bolt: '#f4f0ff' },
    paving: { stone: '#8a6e5c', light: '#c59572', mortar: '#2c2e30' },
    rune: '#b8843e',
    // plants
    treePalette: 'summer',
    bushPalettes: ['evergreen', 'evergreen', 'summer'],
    grass: {
      greens: [['#4f5a28', 4], ['#5d6a2c', 5], ['#6b7630', 4], ['#7a8034', 3], ['#8a8a3a', 2], ['#646e2e', 3]],
      flowers: [['#f2b630', 7], ['#f5cf3f', 4], ['#f4f1e8', 2], ['#e8913a', 1]],
      orange: ['#c8902c', '#d6a238', '#a87024'], golden: ['#d0a83c', '#e2c050'],
      orangeRatio: 0.06, flowerDensity: 3.2,
    },
    litter: 120,               // fallen leaves on the ground
    litterSize: 0.24, litterBrightness: 0.8,
    leafFall: 30,              // leaves in the air
  },

  crimsonNight: {
    name: 'Crimson Night',
    sky: { zenith: '#1b2140', mid: '#3d486b', horizon: '#606891', moon: '#e9e6ff' },
    fog: { color: '#484a68', low: '#34304a', glow: '#3a3050', density: 0.0042, heightDensity: 0.008, top: -60 },
    moon: { color: '#c3c4f2', intensity: 1.9 },
    hemi: { sky: '#7a74b0', ground: '#2a1a1e', intensity: 1.3 },
    bounce: { color: '#6a5ea0', intensity: 0.7 },
    fire: { color: '#ff8030', intensity: 34 },
    exposure: 1.15,
    stone: { light: '#4a3238', dark: '#0c070c', top: '#e6d2d0', bottom: '#8a82aa', moss: '#5c1a1e' }, // "moss" = red leaves on ledges
    stoneTones: ['#ffffff', '#efe4e6', '#ddd3dc', '#f6ece6'],
    trim: '#a8743e',
    banner: { field: '#5a1712', sigil: '#c07a3a', border: '#a5532f' },
    lanternGlow: '#ffb070',
    portal: { deep: '#162a5e', mid: '#3159af', bright: '#a9c8fa', bolt: '#eef4ff' },
    paving: { stone: '#5c4246', light: '#7a5650', mortar: '#1e181f' },
    rune: '#b5844a',
    treePalette: 'crimson',
    bushPalettes: ['barberry', 'crimson', 'barberry'],
    grass: {
      greens: [['#3c3a22', 4], ['#4a4426', 5], ['#55482a', 4], ['#5e3a24', 2], ['#46402a', 3]],
      flowers: [['#c03030', 3], ['#e0a040', 2], ['#f0e6dc', 1]],
      orange: ['#b8402a', '#d0602e', '#902a24'], golden: ['#b8823a', '#cc9a44'],
      orangeRatio: 0.3, flowerDensity: 0.6,
    },
    litter: 3400,
    litterSize: 0.36, litterBrightness: 1.5,
    leafFall: 140,
  },
};

export const SCHEME_NAMES = Object.keys(LAB_SCHEMES);
