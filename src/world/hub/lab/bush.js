import { createTree, createTreeMaterials, TREE_PALETTES } from './tree.js';

/*
 * Bushes reuse the tree system: many thin stems from the ground, short side shoots,
 * and leaf sprigs packed from low on each stem so the foliage forms a dome down to the
 * ground. Same camera-facing sprigs, leaf textures, translucency and wind as the trees,
 * so a bush sits naturally next to them. Wind sway scales with the bush's height.
 *
 * `size` scales every length (1 = about 1.6 m tall, 2 = about 3.2 m). You can also scale
 * the returned group; textures stay correct either way.
 */
export const BUSH_DEFAULTS = {
  seed: 3,
  size: 1,
  palette: 'evergreen',
  leafShape: 'oval',
  trunkHeight: 0.18,
  trunkRadius: 0.07,
  flare: 0,
  lean: 0.05,
  forkStart: 0.0,
  limbs: 8,
  limbLength: 1.25,
  limbAngle: 58,
  subBranches: 3,
  subLength: 0.65,
  gnarl: 0.45,
  clusterSize: 0.62,
  clusterStart: 0.15,
  leafDensity: 1.3,
  cardSize: 0.5,
  barkScale: 0.35,
  radialSegments: 6,
};

const LENGTH_KEYS = ['trunkHeight', 'trunkRadius', 'limbLength', 'clusterSize', 'cardSize', 'barkScale'];

/** Build one bush. Accepts every createTree option plus `size`. */
export function createBush(options = {}) {
  const o = { ...BUSH_DEFAULTS, ...options };
  const s = o.size ?? 1;
  for (const k of LENGTH_KEYS) o[k] = o[k] * s;
  const bush = createTree(o);
  bush.group.name = 'bush';
  return bush;
}

/** Materials for bushes (oval leaves by default). Share one set across all bushes. */
export const createBushMaterials = (opts = {}) => createTreeMaterials({ leafShape: 'oval', ...opts });

export const BUSH_PALETTES = ['evergreen', 'barberry', 'ember', 'amber', 'crimson', 'summer'].filter((k) => TREE_PALETTES[k]);
