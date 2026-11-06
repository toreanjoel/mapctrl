// The tuning lab: Room, Camera, Aim, Movement, Shooting, every move, Combat feel, Dummies, Time and
// Presets, then the whole look table below them.

import { CFG, clampLook, lookRange } from '../config.js';
import { createPanel } from './panel.js';
import { button, color, note, onConfigChange, segmented, slider, toggle } from './fields.js';
import { createPresets } from './presets.js';
import { stash } from '../core/settings.js';
import { leafRampFrom } from '../world/hub/plantColours.js';
import { createFeelLab } from './feelLab.js';
import { createClipSlotsLab } from './clipSlots.js';
import { createCardShelfLab } from './cardShelf.js';
import { createPlacementLab } from './placement.js';

// Every look control, in panel order: the group, the label, the CFG path and the widget. Bounds are
// not written here on purpose — lookField reads them from LOOK_RANGES by the same path, so there is
// one set of numbers behind the slider and the pass that clamps.
const LOOK_CONTROLS = [
  { group: 'Look · shading', label: 'Shading bands', path: 'toon.count', step: 1, decimals: 0 },
  { group: 'Look · shading', label: 'Band 1', path: 'toon.bands.0', step: 0.01 },
  { group: 'Look · shading', label: 'Band 2', path: 'toon.bands.1', step: 0.01 },
  { group: 'Look · shading', label: 'Band 3', path: 'toon.bands.2', step: 0.01 },
  { group: 'Look · shading', label: 'Band softness', path: 'toon.softness', step: 0.01 },
  { group: 'Look · shading', note: 'Bands are the shades the ramp steps through, as fractions of the surface colour: three bands at a count of three is the shipped look. A count of two keeps the ends, five fills in between. Softness 0 is a hard step; raise it to round the edges.' },

  { group: 'Look · outlines', label: 'Outline width (px)', path: 'outline.px', step: 0.1, decimals: 1 },
  { group: 'Look · outlines', label: 'Outline colour', path: 'outline.color', kind: 'color' },
  { group: 'Look · outlines', label: 'Outlines on', path: 'outline.on', kind: 'bool' },
  { group: 'Look · outlines', note: 'Width is in screen pixels at any distance. Every part carries its own hull, so 0 is a clean silhouette and 8 a heavy ink line.' },

  { group: 'Look · resolution', label: 'Resolution scale', path: 'render.scale', step: 0.05, decimals: 2 },
  { group: 'Look · resolution', label: 'Pixel ratio cap', path: 'render.ratioCap', step: 0.05, decimals: 2 },
  { group: 'Look · resolution', label: 'Haze at half size', path: 'render.shaftsHalf', kind: 'bool' },
  { group: 'Look · resolution', note: 'The one place the frame is made cheaper without touching the look. Resolution scale is a share of the device pixels the window asks for — 0.5 quarters the pixel count of 1 — and pixel ratio cap is the most device pixels per CSS pixel that share is measured against, which is what makes a 4K laptop screen expensive. Both land on the next frame. Haze at half size marches the two light cones and the fog at half resolution and stretches the result over the frame: the cones are soft and low-frequency, so it is almost invisible, and it is a quarter of the shader work. Everything else that costs: blade count and view distance in the grass groups, blade detail distance, and the shafts group\'s march steps.' },

  { group: 'Look · lights', label: 'Key intensity', path: 'lights.keyIntensity', step: 0.05 },
  { group: 'Look · lights', label: 'Key colour', path: 'lights.keyColor', kind: 'color' },
  { group: 'Look · lights', label: 'Key direction x (m)', path: 'lights.keyPosition.0', step: 0.5, decimals: 1 },
  { group: 'Look · lights', label: 'Key direction y (m)', path: 'lights.keyPosition.1', step: 0.5, decimals: 1 },
  { group: 'Look · lights', label: 'Key direction z (m)', path: 'lights.keyPosition.2', step: 0.5, decimals: 1 },
  { group: 'Look · lights', label: 'Shadow softness', path: 'lights.shadowSoftness', step: 0.5, decimals: 1 },
  { group: 'Look · lights', label: 'Ambient (hemi)', path: 'lights.hemiIntensity', step: 0.05 },
  { group: 'Look · lights', label: 'Brazier intensity', path: 'lights.brazierIntensity', step: 0.5, decimals: 1 },
  { group: 'Look · lights', label: 'Brazier colour', path: 'lights.brazierColor', kind: 'color' },
  { group: 'Look · lights', label: 'Brazier reach (m)', path: 'lights.brazierDistance', step: 0.5, decimals: 1 },
  { group: 'Look · lights', label: 'Brazier falloff', path: 'lights.brazierDecay', step: 0.05 },
  { group: 'Look · lights', label: 'Rim intensity', path: 'lights.rimIntensity', step: 0.05 },
  { group: 'Look · lights', label: 'Rim colour', path: 'lights.rimColor', kind: 'color' },
  { group: 'Look · lights', label: 'Rim light x (m)', path: 'lights.rimPosition.0', step: 0.5, decimals: 1 },
  { group: 'Look · lights', label: 'Rim light y (m)', path: 'lights.rimPosition.1', step: 0.5, decimals: 1 },
  { group: 'Look · lights', label: 'Rim light z (m)', path: 'lights.rimPosition.2', step: 0.5, decimals: 1 },
  { group: 'Look · lights', note: 'The key light stays aimed at the room centre, so its x/y/z move the light and its beam together. Shadow softness coarsens the shadow map: 0 is the shipped 2048, -0.5 is 4096 and crisp, 1 is 512 and very soft. The rim is a cool light from the far side, off until you raise it.' },

  { group: 'Look · floor', label: 'Ground repeat (m)', path: 'floor.metres', step: 0.1, decimals: 1 },
  { group: 'Look · floor', note: 'One flush floor of seamless ground texture for the whole room, with the cobble walkway inside it; there are no per-cell pieces and no steps between them. Metres is how much ground one repeat of the texture covers — smaller is a finer ground, larger is a coarser one.' },


  { group: 'Look · grass', label: 'Blades', path: 'grass.count', step: 1000, decimals: 0 },
  { group: 'Look · grass', label: 'Blade root', path: 'grass.root', kind: 'color' },
  { group: 'Look · grass', label: 'Blade middle', path: 'grass.mid', kind: 'color' },
  { group: 'Look · grass', label: 'Blade tip', path: 'grass.tip', kind: 'color' },
  { group: 'Look · grass', label: 'Accent colour', path: 'grass.accent', kind: 'color' },
  { group: 'Look · grass', label: 'Accent share', path: 'grass.accentRatio', step: 0.01 },
  { group: 'Look · grass', label: 'Blade height (m)', path: 'grass.height', step: 0.01 },
  { group: 'Look · grass', label: 'Blade width (m)', path: 'grass.width', step: 0.005, decimals: 3 },
  { group: 'Look · grass', label: 'Wind', path: 'grass.wind', step: 0.05 },
  { group: 'Look · grass', label: 'Wind gusts', path: 'wind.gust', step: 0.05 },
  { group: 'Look · grass', label: 'Gust speed', path: 'wind.gustSpeed', step: 0.1 },
  { group: 'Look · grass', label: 'View distance (m)', path: 'grass.fade', step: 1, decimals: 0 },
  { group: 'Look · grass', label: 'Detail distance (m)', path: 'grass.detail', step: 1, decimals: 0 },
  { group: 'Look · grass', label: 'Receives shadows', path: 'grass.receiveShadow', kind: 'bool' },
  { group: 'Look · grass', label: 'Chunk size (m)', path: 'grass.chunk', step: 1, decimals: 0 },
  { group: 'Look · grass', label: 'Attack gust', path: 'gust.scale', step: 0.05 },
  { group: 'Look · grass', label: 'Gust life (s)', path: 'gust.life', step: 0.01, decimals: 2 },

  { group: 'Look · quality', label: 'Shadow map (px)', path: 'lights.shadowMapSize', step: 256, decimals: 0 },
  { group: 'Look · quality', label: 'Blades (see Grass)', path: 'grass.count', step: 1000, decimals: 0 },
  { group: 'Look · quality', note: 'The two knobs that cost the most: shadow resolution and blade density. Everything else in the hub is a seed or a size and costs the same whatever it is set to.' },

  { group: 'Look · hub', label: 'Ground seed', path: 'hub.ground.seed', step: 1, decimals: 0 },
  { group: 'Look · hub', label: 'Summit radius (m)', path: 'hub.ground.radius', step: 0.5, decimals: 1 },
  { group: 'Look · hub', label: 'Unevenness (m)', path: 'hub.ground.undulation', step: 0.01 },
  { group: 'Look · hub', label: 'Lip drop (m)', path: 'hub.ground.lip', step: 0.05 },
  { group: 'Look · hub', label: 'Cliff grain (m)', path: 'hub.cliff.voxel', step: 0.01 },
  { group: 'Look · hub', label: 'Cliff seed', path: 'hub.cliff.seed', step: 1, decimals: 0 },
  { group: 'Look · hub', label: 'Cliff depth (m)', path: 'hub.cliff.depth', step: 1, decimals: 0 },
  { group: 'Look · hub', label: 'Flowers', path: 'hub.flowers.enabled', kind: 'bool' },
  { group: 'Look · hub', label: 'Flower count', path: 'hub.flowers.count', step: 50, decimals: 0 },
  { group: 'Look · hub', label: 'Flower size', path: 'hub.flowers.size', step: 0.05 },
  { group: 'Look · hub', label: 'Rock under the summit', path: 'hub.cliff.enabled', kind: 'bool' },
  { group: 'Look · hub', label: 'Court radius (m)', path: 'hub.shrine.radius', step: 0.1 },
  { group: 'Look · hub', label: 'Path width (m)', path: 'hub.shrine.pathWidth', step: 0.1 },
  { group: 'Look · hub', label: 'Path curve (m)', path: 'hub.shrine.curve', step: 0.1 },
  { group: 'Look · hub', label: 'Broken slabs', path: 'hub.ruins.count', step: 1, decimals: 0 },
  { group: 'Look · hub', label: 'Landmark tower', path: 'hub.landmark.enabled', kind: 'bool' },
  { group: 'Look · hub', label: 'Tower height (m)', path: 'hub.landmark.height', step: 0.5, decimals: 1 },
  { group: 'Look · hub', label: 'Tree leaves', path: 'hub.trees.colors.leafMid', kind: 'leaves' },
  { group: 'Look · hub', label: 'Bush leaves', path: 'hub.bushes.colors.leafMid', kind: 'leaves' },
  { group: 'Look · hub', label: 'Tree height (m)', path: 'hub.trees.height', step: 0.1, decimals: 1 },
  { group: 'Look · hub', label: 'Tree seed', path: 'hub.trees.seed', step: 1, decimals: 0 },
  { group: 'Look · hub', label: 'Leaf clump (m)', path: 'hub.trees.clump', step: 0.05 },
  { group: 'Look · hub', label: 'Falling leaves', path: 'hub.trees.falling', step: 1, decimals: 0 },
  { group: 'Look · hub', label: 'Bushes', path: 'hub.bushes.count', step: 1, decimals: 0 },
  { group: 'Look · hub', label: 'Bush size', path: 'hub.bushes.size', step: 0.05 },
  { group: 'Look · hub', label: 'Rocks', path: 'hub.rocks.count', step: 1, decimals: 0 },
  { group: 'Look · hub', label: 'Rock size', path: 'hub.rocks.size', step: 0.05 },
  { group: 'Look · hub', label: 'Rock sink', path: 'hub.rocks.sink', step: 0.01 },
  { group: 'Look · hub', label: 'Rock seed', path: 'hub.rocks.seed', step: 1, decimals: 0 },
  { group: 'Look · hub', label: 'Bough sway ×', path: 'hub.wind.sway', step: 0.05 },
  { group: 'Look · hub', label: 'Leaf flutter ×', path: 'hub.wind.flutter', step: 0.05 },
  { group: 'Look · hub', label: 'Attack gust in trees ×', path: 'hub.wind.attack', step: 0.05 },
  { group: 'Look · hub', label: 'Path stone (m)', path: 'hub.path.stone', step: 0.02 },
  { group: 'Look · hub', label: 'Path gap (m)', path: 'hub.path.gap', step: 0.005, decimals: 3 },
  { group: 'Look · hub', label: 'Gathering floor (m)', path: 'hub.path.apron', step: 0.5, decimals: 1 },
  { group: 'Look · hub', label: 'Trees', path: 'hub.trees.count', step: 1, decimals: 0 },
  { group: 'Look · hub', label: 'Flower orange share', path: 'hub.flowers.orangeShare', step: 0.01 },
  { group: 'Look · hub', label: 'Flower pink share', path: 'hub.flowers.pinkShare', step: 0.01 },
  { group: 'Look · hub', label: 'Flower patch size (m)', path: 'hub.flowers.drift', step: 0.5, decimals: 1 },
  { group: 'Look · hub', label: 'Grave markers', path: 'hub.markers.count', step: 1, decimals: 0 },
  { group: 'Look · hub', label: 'Marker seed', path: 'hub.markers.seed', step: 1, decimals: 0 },
  { group: 'Look · hub', label: 'Statue', path: 'hub.statue.enabled', kind: 'bool' },
  { group: 'Look · hub', label: 'Statue size', path: 'hub.statue.scale', step: 0.05 },
  { group: 'Look · hub', label: 'Kit bush models', path: 'hub.bushes.kit', kind: 'bool' },
  { group: 'Look · hub', label: 'Stone rim', path: 'hub.rim.enabled', kind: 'bool' },
  { group: 'Look · hub', label: 'Rim outset (m)', path: 'hub.rim.outset', step: 0.05 },
  { group: 'Look · hub', label: 'Sky, mist and far islands', path: 'hub.distance.enabled', kind: 'bool' },
  { group: 'Look · hub', label: 'Far islands', path: 'hub.distance.kitIslands', step: 1, decimals: 0 },
  { group: 'Look · hub', label: 'Mist banks', path: 'hub.distance.mist', step: 1, decimals: 0 },
  { group: 'Look · hub', label: 'Clouds', path: 'hub.distance.clouds', step: 1, decimals: 0 },
  { group: 'Look · plants', label: 'Tree leaf dark', path: 'hub.trees.colors.leafDark', kind: 'color' },
  { group: 'Look · plants', label: 'Tree leaf', path: 'hub.trees.colors.leafMid', kind: 'color' },
  { group: 'Look · plants', label: 'Tree leaf light', path: 'hub.trees.colors.leafLight', kind: 'color' },
  { group: 'Look · plants', label: 'Tree accent', path: 'hub.trees.colors.accent', kind: 'color' },
  { group: 'Look · plants', label: 'Tree bark', path: 'hub.trees.colors.bark', kind: 'color' },
  { group: 'Look · plants', label: 'Bush leaf dark', path: 'hub.bushes.colors.leafDark', kind: 'color' },
  { group: 'Look · plants', label: 'Bush leaf', path: 'hub.bushes.colors.leafMid', kind: 'color' },
  { group: 'Look · plants', label: 'Bush leaf light', path: 'hub.bushes.colors.leafLight', kind: 'color' },
  { group: 'Look · plants', label: 'Bush accent', path: 'hub.bushes.colors.accent', kind: 'color' },
  { group: 'Look · plants', label: 'Bush bark', path: 'hub.bushes.colors.bark', kind: 'color' },
  { group: 'Look · plants', label: 'Turf', path: 'hub.colors.turf', kind: 'color' },
  { group: 'Look · plants', label: 'Turf, dry', path: 'hub.colors.turfWarm', kind: 'color' },
  { group: 'Look · plants', label: 'Moss', path: 'hub.colors.moss', kind: 'color' },
  { group: 'Look · plants', label: 'Soil at the lip', path: 'hub.colors.soil', kind: 'color' },
  { group: 'Look · plants', note: 'Tree leaves and Bush leaves (in Hub) set the whole leaf ramp from one colour; these pick each shade on its own. Tree colours paint the summit trees and the leaf litter. A colour change repaints the plants and the turf in a few tens of milliseconds; nothing else is rebuilt.' },
  { group: 'Look · hub', note: 'The hub is generated at load from these seeds and sizes. A change to a seeded value rebuilds it once the slider settles; the flowers toggle, the wind and the colours are live. The summit is the whole world: nothing stands past its lip, and the rocks on it have no collision.' },
  { group: 'Look · grass', label: 'Gust arc ×', path: 'gust.spread', step: 0.05, decimals: 2 },
  { group: 'Look · grass', note: 'Blades cover every grass cell of the floor and the whole apron outside the walls, at one density; the cobble walkway from the gate takes none. View distance is a radius around the player, not a distance from the camera: past it a blade folds into the ground, so the camera can pull back without the field moving. Count and chunk size rebuild the field, settling a moment after the slider stops, and the rest are live. The console prints the blade count and the density per square metre on every rebuild — over the whole floor and apron, 8000 blades is under 3/m² and reads as bare ground. Every move that goes active also pushes a gust into the blades: a WEDGE aimed the way the body faces and as wide as the move\'s own hitbox arc, so a cut stirs the grass in front of the character and leaves the grass behind it standing — a 360 move has no front and pushes straight out instead. Attack gust is how far a tip moves, Gust life is how long it takes to settle, and Gust arc × opens or closes the wedge against the move\'s arc.' },

  { group: 'Look · sky', label: 'Time of day (h)', path: 'daynight.hours', step: 0.25, decimals: 2 },
  { group: 'Look · sky', label: 'Cycle speed (h/s)', path: 'daynight.speed', step: 0.01, decimals: 2 },
  { group: 'Look · sky', label: 'Cycle running', path: 'daynight.on', kind: 'bool' },
  { group: 'Look · sky', note: 'Time 0 is midnight and 12 is noon; the sun climbs from 06:00 and sets at 18:00, and the moon takes the same arc through the dark. The clock multiplies the key and ambient strengths the Lights group sets, so a fight can be held at any hour without resetting the look. With the cycle running, the key light walks the sky by itself; stopped, its direction stays where the Lights sliders put it and only the colour, strength and sky follow the hour.' },

  { group: 'Look · cover', label: 'See-through strength', path: 'xray.strength', step: 0.01 },
  { group: 'Look · cover', label: 'See-through size', path: 'xray.radius', step: 0.005, decimals: 3 },
  { group: 'Look · cover', label: 'Cover above (m)', path: 'xray.floor', step: 0.05 },
  { group: 'Look · cover', note: 'A tree, a bush or a stone standing between the camera and the hero is dithered away where it covers them, so a body fighting behind cover is still readable. Size is the hole\'s radius as a share of the frame height; strength is how much of the cover it takes away at the hole\'s centre. Nothing in front of the hero is touched, and nothing the hero is standing against: cover they are beside is cover they are not hidden behind.' },

  { group: 'Look · portal', label: 'Flow speed', path: 'portal.flow', step: 0.01 },  { group: 'Look · portal', label: 'Surface brightness', path: 'portal.brightness', step: 0.01 },
  { group: 'Look · portal', note: 'The surface is white water noise stepped into four hard bands, so it shades like the room while it flows. Flow speed and brightness are live; the arch\'s size is not a control, because a door that changes size is not a door.' },

  { group: 'Look · fog', label: 'Fog colour', path: 'room.fogColor', kind: 'color' },
  { group: 'Look · fog', label: 'Fog density', path: 'room.fogDensity', step: 0.002, decimals: 3 },
  { group: 'Look · fog', label: 'Fog most', path: 'room.fogMax', step: 0.01 },
  { group: 'Look · fog', note: 'Haze starts 1/density metres out and is full at twice that. The slider stops at 0.08 because past it the far wall merges into the void and the frame reads flat; 0 leaves the cones alone on the image.' },

  { group: 'Look · smoke', label: 'Smoke', path: 'smoke.on', kind: 'bool' },
  { group: 'Look · smoke', label: 'Thickness', path: 'smoke.density', step: 0.01 },
  { group: 'Look · smoke', label: 'Bank height (m)', path: 'smoke.height', step: 0.05, decimals: 2 },
  { group: 'Look · smoke', label: 'Roll size', path: 'smoke.scale', step: 0.01, decimals: 2 },
  { group: 'Look · smoke', label: 'Vertical detail ×', path: 'smoke.vertical', step: 0.05, decimals: 2 },
  { group: 'Look · smoke', label: 'Cut away (holes)', path: 'smoke.erode', step: 0.01, decimals: 2 },
  { group: 'Look · smoke', label: 'Drift (m/s)', path: 'smoke.drift', step: 0.01, decimals: 2 },
  { group: 'Look · smoke', label: 'March steps', path: 'smoke.steps', step: 1, decimals: 0 },
  { group: 'Look · smoke', label: 'Walk stirs', path: 'smoke.stir.walk', step: 0.05, decimals: 2 },
  { group: 'Look · smoke', label: 'Cuts stir', path: 'smoke.stir.slash', step: 0.05, decimals: 2 },
  { group: 'Look · smoke', label: 'Thickness of the moving smoke', path: 'smoke.stir.viscosity', step: 0.01, decimals: 2 },
  { group: 'Look · smoke', label: 'Settles back (/s)', path: 'smoke.stir.settle', step: 0.01, decimals: 2 },
  { group: 'Look · smoke', label: 'Refills (/s)', path: 'smoke.stir.refill', step: 0.01, decimals: 2 },
  { group: 'Look · smoke', label: 'Fades in daylight', path: 'smoke.dayScale', step: 0.01 },
  { group: 'Look · smoke', label: 'Smoke colour', path: 'smoke.colour', kind: 'color' },
  { group: 'Look · smoke', note: 'Smoke as a volume, not a floor pattern: the density is read at every point in the air, so it has billows, holes, overhangs and a rolling top, and the pass composites it front to back so a billow has a bright edge and a dark core like a cloud. It is sampled in world space, so it stays where it is and you walk through it. It does not crawl on its own (Drift 0) — the fight moves it, and it moves as a fluid: walking shoves the mass aside and piles it into a ridge along the edge of the lane, and a cut blows it out of the arc the blade sweeps, leaving a wedge (or a ring, for the spin) that closes again. Cut away is how much of the low end is torn out: low is a solid block, high is separate clouds. Thickness of the moving smoke is how syrupy the flow is. Settles back is how fast carried smoke eases home, Refills how fast the room fills back in. It is occluded by walls and bodies, because it is marched against the depth of the frame.' },

  { group: 'Look · shafts', label: 'Key shaft strength', path: 'post.shafts.keyStrength', step: 0.01 },
  { group: 'Look · shafts', label: 'Key shaft width (deg)', path: 'post.shafts.keyAngle', step: 0.5, decimals: 1 },
  { group: 'Look · shafts', label: 'Key shaft reach (m)', path: 'post.shafts.keyReach', step: 0.5, decimals: 1 },
  { group: 'Look · shafts', label: 'Brazier shaft strength', path: 'post.shafts.brazierStrength', step: 0.01 },
  { group: 'Look · shafts', label: 'Brazier shaft width (deg)', path: 'post.shafts.brazierAngle', step: 0.5, decimals: 1 },
  { group: 'Look · shafts', label: 'Brazier shaft reach (m)', path: 'post.shafts.brazierReach', step: 0.1, decimals: 1 },
  { group: 'Look · shafts', label: 'Brazier shaft tilt (deg)', path: 'post.shafts.brazierTilt', step: 1, decimals: 0 },
  { group: 'Look · shafts', label: 'Brazier lean toward x', path: 'post.shafts.brazierAim.0', step: 0.2, decimals: 1 },
  { group: 'Look · shafts', label: 'Brazier lean toward z', path: 'post.shafts.brazierAim.1', step: 0.2, decimals: 1 },
  { group: 'Look · shafts', label: 'Shaft shadows', path: 'post.shafts.shadow', step: 0.01 },
  { group: 'Look · shafts', label: 'Shaft noise scale', path: 'post.shafts.noiseScale', step: 0.05 },
  { group: 'Look · shafts', label: 'Shaft drift speed', path: 'post.shafts.noiseSpeed', step: 0.05 },
  { group: 'Look · shafts', label: 'March steps (ceiling)', path: 'post.shafts.steps', step: 1, decimals: 0 },
  { group: 'Look · shafts', note: 'Strength 0 on both removes the cones; fog stays. Width is the cone half-angle, so wide is a pool and narrow is a beam. Shaft shadows let a dummy or the hero cut the key beam. March steps is the most the frame-rate watcher will spend; it starts there and settles lower.' },

  { group: 'Look · bloom', label: 'Bloom strength', path: 'post.bloom.strength', step: 0.01 },
  { group: 'Look · bloom', label: 'Bloom threshold (display)', path: 'post.bloom.threshold', step: 0.01 },
  { group: 'Look · bloom', label: 'Bloom radius (% of frame)', path: 'post.bloom.radius', step: 0.1, decimals: 1 },
  { group: 'Look · bloom', note: 'Threshold is display brightness, not linear light: it sits just above the wall caps so the glow, the hero and the dummies spill and the flat floor does not. Radius is a share of the frame height. Strength 0 removes the pass.' },

  { group: 'Look · depth of field', label: 'Sharp band height', path: 'post.dof.band', step: 0.01 },
  { group: 'Look · depth of field', label: 'Band centre', path: 'post.dof.centre', step: 0.01 },
  { group: 'Look · depth of field', label: 'Blur amount', path: 'post.dof.blur', step: 0.01 },
  { group: 'Look · depth of field', note: 'Tilt-shift: a horizontal band at Band centre stays sharp and the frame blurs above and below it. Height 1 with centre 0.5 covers the frame and switches the pass off.' },

  { group: 'Look · grade', label: 'Exposure (stops)', path: 'post.grade.exposure', step: 0.05 },
  { group: 'Look · grade', label: 'Contrast', path: 'post.grade.contrast', step: 0.01 },
  { group: 'Look · grade', label: 'Saturation', path: 'post.grade.saturation', step: 0.01 },
  { group: 'Look · grade', label: 'Temperature', path: 'post.grade.temperature', step: 0.01 },
  { group: 'Look · grade', label: 'Tint', path: 'post.grade.tint', step: 0.01 },
  { group: 'Look · grade', label: 'Vignette', path: 'post.grade.vignette', step: 0.01 },
  { group: 'Look · grade', label: 'Grain', path: 'post.grade.grain', step: 0.001, decimals: 3 },
  { group: 'Look · grade', note: 'Exposure, temperature and tint act on the light; contrast, saturation, vignette and grain act on the finished image. Contrast pivots at mid-grey, vignette at the corners, grain drifts with the clock.' },
];

export function createLab({ cameras, freefly, dummies, post, rooms, stage = null }) {
  const panel = createPanel('Tuning lab');
  onConfigChange(stash);

  // A save or a preset can carry a look value from before its slider had these bounds, so everything
  // ranged is pulled back inside the panel's reach before a widget is built from it.
  clampLook();

  // Which room the arena shows. Both rooms exist at once; the switch also swaps the collision set, so
  // the characters walk the walls of the room they are standing in.
  const arena = panel.group('Room');
  const arenaStatus = note('', 'status');
  arena.add(
    segmented({
      label: 'Arena',
      path: 'room.mode',
      options: [
        { label: 'Kit', value: 'kit' },
        { label: 'Placeholder', value: 'placeholder' },
      ],
      onChange: (value) => rooms?.select(value),
    }),
    arenaStatus,
    note('The kit room is built from assets/mapctrl_kit.glb at its modelled size and carries its own collision. The placeholder is the blockout it replaced. Switching rooms leaves characters, dummies and traps where they are.'),
  );
  rooms?.onStatus((text) => {
    arenaStatus.textContent = text;
  });
  rooms?.onSelect(() => panel.refresh());
  // A loaded slot or a reset can change room.mode behind the switch's back; the refresh that follows
  // brings the live room in line with it.
  arena.sync(() => {
    if (rooms && CFG.room.mode !== rooms.mode) rooms.select(CFG.room.mode);
  });


  const camera = panel.group('Camera');
  const projection = segmented({
    label: 'Projection',
    path: 'camera.projection',
    options: [
      { label: 'Perspective', value: 'perspective' },
      { label: 'Ortho', value: 'orthographic' },
    ],
    onChange: () => cameras.sync(),
  });
  const flyLabel = note('Follow camera · press F to inspect');
  const flyButton = button({
    label: 'Free-fly (F)',
    tone: 'wide',
    onClick: () => {
      freefly.toggle();
      syncFly();
    },
  });

  function syncFly() {
    flyLabel.textContent = freefly.active ? 'Free-fly: WASD / QE / drag to look' : 'Follow camera · press F to inspect';
    flyButton.classList.toggle('on', freefly.active);
  }

  camera.add(
    slider({ label: 'Pitch', path: 'camera.pitch', min: 10, max: 85, step: 1, decimals: 0 }),
    slider({ label: 'Yaw', path: 'camera.yaw', min: -180, max: 180, step: 15, decimals: 0 }),
    slider({ label: 'Field of view', path: 'camera.fov', min: 10, max: 70, step: 1, decimals: 0 }),
    slider({
      label: 'Distance',
      path: 'camera.distance',
      min: CFG.camera.distanceMin,
      max: CFG.camera.distanceMax,
      step: 0.5,
      decimals: 1,
    }),
    slider({ label: 'Follow lag', path: 'camera.lag', min: 0, max: 0.5, step: 0.01, decimals: 2 }),
    slider({ label: 'Look-ahead', path: 'camera.lookAhead', min: 0, max: 3, step: 0.1, decimals: 1 }),
    projection,
    flyButton,
    flyLabel,
  );

  panel.group('Aim').add(
    slider({ label: 'Aim assist (°)', path: 'aim.assist', min: 0, max: 30, step: 1, decimals: 0 }),
    toggle({ label: 'Roll toward cursor (no input)', path: 'aim.dashTowardCursor' }),
    note('The hero faces the cursor (Feel · Vagrant movement). An attack is aimed with the assist; a roll goes the way you are pressing, and the toggle above only picks the line when no direction is held.'),
  );

  panel.group('Movement').add(
    slider({ label: 'Walk speed (no model)', path: 'vagrant.walkSpeed', min: 1, max: 10, step: 0.1, decimals: 1 }),
    slider({ label: 'Run speed (no model)', path: 'vagrant.runSpeed', min: 3, max: 20, step: 0.1, decimals: 1 }),
    slider({ label: 'Legs in (rad)', path: 'vagrant.model.legsIn', min: 0, max: 0.4, step: 0.01, decimals: 2 }),
    slider({ label: 'Footstep gust', path: 'vagrant.model.step.strength', min: 0, max: 2, step: 0.05, decimals: 2 }),
    note('With the rigged model in, the speeds are the clips\' own times Run pace (Feel · Vagrant movement), so the feet stay planted. Everything else about moving is in the Feel groups.'),
  );

  panel.group('Input').add(
    toggle({ label: 'Attacks on (T)', path: 'combat.attacksEnabled' }),
    note('Off, the cuts and the string are eaten at the press, so walk, run and roll can be tested alone. The roll stays on.'),
    note('Walk by default, hold Shift to run. Space rolls. Jump (C) and block (Q or U) have no move yet.'),
  );

  panel.group('Combat feel').add(
    slider({ label: 'Move while attacking ×', path: 'combat.attackMove', min: 0, max: 1, step: 0.05, decimals: 2 }),
    toggle({ label: 'Damage numbers', path: 'combat.damageNumbers' }),
    note('Hitstop, shake, knockback and every other hit feedback are in Feel · global; each move\'s in its own Feel · move group.'),
  );

  // The step count the march settled on, read off the chain twice a second. Declared here because the
  // table-driven build adds it to the shafts group once that group exists.
  const stepsNote = note('March 24 steps', 'status');

  // One widget per table row: a colour, a toggle, or a slider whose bounds come from LOOK_RANGES. A
  // look path with no range is a mistake in the table, so it throws while the panel is being built
  // rather than sitting there doing nothing.
  function lookField(control) {
    if (control.note) return note(control.note);
    if (control.kind === 'color') return color({ label: control.label, path: control.path });
    // One picker for a whole crown: it sets the body colour and steps the dark, light and accent leaves
    // off it, then the per-shade pickers in Look · plants are refreshed to show what it wrote.
    if (control.kind === 'leaves') {
      return color({
        label: control.label,
        path: control.path,
        onChange: () => {
          const keys = control.path.split('.');
          const colours = keys.slice(0, -1).reduce((node, key) => node?.[key], CFG);
          if (!colours) return;
          Object.assign(colours, leafRampFrom(colours[keys[keys.length - 1]]));
          panel.refresh();
        },
      });
    }
    if (control.kind === 'bool') return toggle({ label: control.label, path: control.path });
    const range = lookRange(control.path);
    if (!range) throw new Error(`look control "${control.label}" has no range for ${control.path}`);
    return slider({
      label: control.label,
      path: control.path,
      min: range[0],
      max: range[1],
      step: control.step ?? 0.01,
      decimals: control.decimals ?? 2,
    });
  }

  // Every look control comes from the table: the group it belongs to, its label, the CFG path it
  // writes and the widget it needs. The range is read from LOOK_RANGES by that same path, so a slider
  // cannot offer a value the pass that clamps cannot honour.
  const lookGroups = new Map();
  for (const control of LOOK_CONTROLS) {
    let group = lookGroups.get(control.group);
    if (!group) {
      group = panel.group(control.group);
      lookGroups.set(control.group, group);
    }
    group.add(lookField(control));
  }
  // The step count is not a control but a reading, so it is added to its group after the table.
  lookGroups.get('Look · shafts')?.add(stepsNote);

  // The step count the march settled on, read off the chain twice a second, beside what the frame is
  // actually drawn at — so a resolution change can be seen rather than guessed at.
  if (post) {
    const resolutionNote = note('', 'status');
    lookGroups.get('Look · resolution')?.add(resolutionNote);
    setInterval(() => {
      const { width, height } = post.size;
      const megapixels = (width * height) / 1e6;
      const ratio = stage ? stage.ratio.toFixed(2) : '—';
      resolutionNote.textContent =
        `Buffer ${width}×${height} · ${megapixels.toFixed(1)} Mpx · ratio ${ratio} · haze ${post.marchType}`;
      const count = post.steps;
      const floor = post.stepFloor;
      const fps = Math.round(post.fps || 0);
      const label = `March ${count} steps · ${fps} fps`;
      stepsNote.textContent = count <= floor ? `${label} · floor` : label;
      stepsNote.style.color = count <= floor ? '#e0a34a' : '';
    }, 250);
  }

  // Dev cards: no wait, no fight needed. R and the deck click draw too while this is on.
  const bump = (k) => () => { CFG.cards.dev ??= {}; CFG.cards.dev[k] = (CFG.cards.dev[k] ?? 0) + 1; };
  // The cards' light (room.js fireActive): firing a key lights that card on the blade and nothing else, with no wait
  // and nothing cast. The number under each drawn card is its key.
  const fireCard = (slot) => () => globalThis.__cardsDev?.fire(slot);
  panel.group('Cards (dev)').add(
    toggle({ label: 'Free draw (no wait)', path: 'cards.devFree' }),
    button({ label: 'Draw 1 (R)', tone: 'wide', onClick: bump('draw') }),
    button({ label: 'Fill hand', tone: 'wide', onClick: bump('fill') }),
    button({ label: 'Discard last', tone: 'wide', onClick: bump('discardLast') }),
    button({ label: 'Discard all', tone: 'wide', onClick: bump('discardAll') }),
    note('Light a drawn card on the blade by hand (in game: keys 1, 2, 3). Nothing casts and nothing buffs, and there is no wait: the card\'s element, its colour and its effect go on the blade for its own imbue, and pressing again refreshes it.'),
    button({ label: 'Card 1', onClick: fireCard(0) }),
    button({ label: 'Card 2', onClick: fireCard(1) }),
    button({ label: 'Card 3', onClick: fireCard(2) }),
    button({ label: 'Put every light out', tone: 'wide', onClick: () => globalThis.__cardsDev?.clear() }),
    segmented({ label: 'Equipped special', path: 'cards.special', options: [{ label: 'None', value: null }, ...(CFG.cards?.specials ?? []).map((s) => ({ label: s.name, value: s.id }))] }),
  );

  // Every ported kit ability, fired on the hero (game/vfx.js devFire). Pick the element above with Preview element.
  const fire = (kind, name) => () => globalThis.__vfxDev?.(kind, name);
  const ULTS = ['auto', 'rift', 'inferno', 'strikes', 'tidal', 'tornado', 'glacier', 'bloom', 'collapse', 'storm', 'gale', 'dash', 'singularity', 'meteor', 'nova', 'volley'];
  const BUFFS = ['power', 'guard', 'haste', 'regen', 'focus'];
  const STATUSES = ['burn', 'shock', 'soak', 'chill', 'poison', 'bleed', 'curse', 'stun', 'slow', 'vulnerable', 'weaken', 'root'];
  panel.group('Abilities (dev)').add(
    note('Fires on the hero, aimed where it faces. Element comes from Effects → Preview element (or your cards). Statuses land on the last thing you hit — hit a dummy first.'),
    ...['shoot', 'pierce', 'bash', 'cast'].map((k) => button({ label: k, onClick: fire(k) })),
    note('Specials (ult styles; auto = the element\'s own). In game: hold G to charge, let go to fire. The panel buttons charge 1 s and fire.'),
    segmented({ label: 'G key style', path: 'vfx.kit.ultStyle', options: ULTS.map((u) => ({ label: u, value: u })) }),
    ...ULTS.map((u) => button({ label: u, onClick: fire('ult', u) })),
    note('Buffs on the hero'),
    ...BUFFS.map((n) => button({ label: n, onClick: fire('buff', n) })),
    note('Statuses / debuffs on the last target'),
    ...STATUSES.map((n) => button({ label: n, onClick: fire('status', n) })),
    button({ label: 'Clear statuses', tone: 'wide', onClick: fire('clear') }),
    button({ label: 'Death on last target (respawns)', tone: 'wide', onClick: fire('death') }),
  );

  panel.group('Effects').add(
    // The VFX kit (src/vfx/, game/vfx.js): the sweep, the hit and the look, as the Style Lab handed them over.
    slider({ label: 'Sweep reach (blade lengths)', path: 'vfx.kit.sweepReach', min: 0.8, max: 3, step: 0.05, decimals: 2 }),
    toggle({ label: 'Status rings on the floor', path: 'vfx.kit.statusFloor' }),
    toggle({ label: 'Status glow outline on the model', path: 'vfx.kit.statusRim' }),
    toggle({ label: 'Sweep stops at blade tip', path: 'vfx.kit.sweepExact' }),
    toggle({ label: 'Round blade trail', path: 'vfx.kit.roundTrail' }),
    slider({ label: 'Blade edge line', path: 'vfx.kit.edge', min: 0, max: 1.5, step: 0.05, decimals: 2 }),
    slider({ label: 'Edge line width', path: 'vfx.kit.edgeWidth', min: 0.01, max: 0.15, step: 0.005, decimals: 3 }),
    slider({ label: 'Trail smoothing', path: 'vfx.kit.trailSmooth', min: 0, max: 0.8, step: 0.05, decimals: 2 }),
    toggle({ label: 'Fixed arc trails (ignore blade)', path: 'vfx.kit.arcTrail' }),
    slider({ label: 'Arc span (deg, 0 = move\'s)', path: 'vfx.kit.arcSpan', min: 0, max: 300, step: 5, decimals: 0 }),
    slider({ label: 'Arc height', path: 'vfx.kit.arcHeight', min: 0.3, max: 1.8, step: 0.05, decimals: 2 }),
    slider({ label: 'Arc time (s)', path: 'vfx.kit.arcTime', min: 0.05, max: 0.4, step: 0.01, decimals: 2 }),
    // Preview any element on the hero without a card for it; 'cards' goes back to what the hand carries.
    segmented({ label: 'Preview element', path: 'vfx.kit.preview', options: ['cards', 'energy', 'fire', 'lightning', 'water', 'wind', 'ice', 'poison', 'dark', 'light', 'sand'].map((v) => ({ label: v, value: v })) }),
    segmented({ label: 'Preview merge', path: 'vfx.kit.previewMerge', options: ['none', 'fire', 'lightning', 'water', 'wind', 'ice', 'poison', 'dark', 'light', 'sand'].map((v) => ({ label: v, value: v })) }),
    button({ label: 'Fire special (ult)', tone: 'wide', onClick: () => { CFG.vfx.kit.ultFire = (CFG.vfx.kit.ultFire ?? 0) + 1; } }),
    // The blade carries the hand's effects only while a card is lit (cards/actives.js): firing a card's key lights
    // that card for its own `active.imbue`, the special lights the whole hand, and these set the default time,
    // switch the special's light on or off, or light every card and put them all out by hand.
    toggle({ label: 'Special imbues the blade', path: 'ult.imbueOn' }),
    slider({ label: 'Default imbue (s)', path: 'ult.imbue', min: 0, max: 20, step: 0.5, decimals: 1 }),
    slider({ label: 'Special area / level', path: 'ult.levelRadius', min: 0, max: 1, step: 0.05, decimals: 2 }),
    button({ label: 'Light the whole hand', onClick: () => globalThis.__bladeDev?.imbue(Number(CFG.ult?.imbue ?? 8)) }),
    button({ label: 'Put it out', onClick: () => globalThis.__bladeDev?.clear() }),
    slider({ label: 'Sweep life (s)', path: 'vfx.kit.sweepLife', min: 0.3, max: 3, step: 0.05, decimals: 2 }),
    slider({ label: 'Trail life (s)', path: 'vfx.kit.trailLife', min: 0.05, max: 0.6, step: 0.01, decimals: 2 }),
    slider({ label: 'Blade aura', path: 'vfx.kit.bladeAura', min: 0, max: 1, step: 0.05, decimals: 2 }),
    slider({ label: 'Card smoke', path: 'vfx.kit.cardSmoke', min: 0, max: 1.5, step: 0.05, decimals: 2 }),
    // A buff or debuff landing on a body: smoke in its colour (the default), the kit's own envelope round the
    // model, or nothing on the body at all.
    segmented({ label: 'Buff on a body', path: 'vfx.kit.buffLook', options: [{ label: 'smoke', value: 'smoke' }, { label: 'kit', value: 'kit' }, { label: 'off', value: 'off' }] }),
    // One size for every word on screen: the damage numbers and the words over a body (a buff, a debuff, a hit's
    // tag). Above 1 is bigger everywhere at once, and a crit still reads bigger than a plain hit.
    slider({ label: 'Word size (×)', path: 'vfx.kit.say', min: 0.6, max: 3, step: 0.05, decimals: 2 }),
    // The circles' leaf shapes (petals): off, because they read as flower petals lying on the floor, not as light.
    toggle({ label: 'Leaf shapes in circles', path: 'vfx.kit.petals' }),
    slider({ label: 'Body aura', path: 'vfx.kit.auraStrength', min: 0, max: 1, step: 0.05, decimals: 2 }),
    slider({ label: 'Foot glow', path: 'vfx.kit.footGlow', min: 0, max: 0.6, step: 0.01, decimals: 2 }),
    slider({ label: 'Effect scale', path: 'vfx.kit.fxScale', min: 0.6, max: 2.5, step: 0.05, decimals: 2 }),
    slider({ label: 'Smoke softness', path: 'vfx.kit.smokeSoft', min: 0, max: 1, step: 0.05, decimals: 2 }),
    slider({ label: 'Embers', path: 'vfx.kit.embers', min: 0, max: 1, step: 0.05, decimals: 2 }),
    slider({ label: 'Kit hitstop (s)', path: 'vfx.kit.hitstop', min: 0, max: 0.15, step: 0.005, decimals: 3 }),
    slider({ label: 'Combo gap (s)', path: 'vfx.kit.chainGap', min: 0.2, max: 2, step: 0.05, decimals: 2 }),
    segmented({ label: 'Circles', path: 'vfx.kit.circles', options: [{ label: 'soft', value: 'soft' }, { label: 'designed', value: 'designed' }, { label: 'off', value: 'off' }] }),
    toggle({ label: 'Dash dust', path: 'vfx.dust.enabled' }),
    slider({ label: 'Dust life (s)', path: 'vfx.dust.life', min: 0.1, max: 1, step: 0.01, decimals: 2 }),
    slider({ label: 'Dust size', path: 'vfx.dust.size', min: 0.05, max: 0.6, step: 0.01, decimals: 2 }),
    slider({ label: 'Dust opacity', path: 'vfx.dust.opacity', min: 0.05, max: 1, step: 0.01, decimals: 2 }),
  );
  // What the blade is actually showing, twice a second: bare steel, or the elements it is wearing and for how long.
  {
    const bladeNote = note('', 'status');
    lookGroups.get('Effects')?.add(bladeNote);
    setInterval(() => {
      const s = globalThis.__bladeDev?.state?.();
      if (!s) { bladeNote.textContent = 'Blade: no hero yet'; return; }
      bladeNote.textContent = s.imbued
        ? `Blade lit: ${(s.cards ?? []).join(' + ') || s.elements.join(' + ')} ${s.main ?? ''} · ${s.seconds.toFixed(1)} s left`
        : `Blade bare steel · a card's key lights it for its own imbue (${Number(CFG.ult?.imbue ?? 8)} s by default)`;
    }, 250);
  }

  // Where the shrine and the dummies stand: the pieces of the world that are placed by hand. The shrine's
  // piece moves with the slider and the summit rebuilds after it settles; a dummy moves at once.
  createPlacementLab({ panel, dummies, hub: () => (rooms?.hub ?? null) });


  panel.group('Time').add(
    segmented({
      label: 'Speed',
      path: 'time.scale',
      options: [
        { label: '10%', value: 0.1 },
        { label: '25%', value: 0.25 },
        { label: '50%', value: 0.5 },
        { label: '100%', value: 1 },
      ],
    }),
    note('Slow motion scales movement, moves and the camera together.'),
  );

  const presets = createPresets({
    refresh: () => {
      clampLook();
      panel.refresh();
      cameras.sync();
    },
  });
  panel.group('Presets').add(presets.element);

  // The debug time control and the meters (debug/), handed over by main.js once the players exist.
  let feelTime = null;
  const feelGroup = panel.group('Feel meters');
  const feelStatus = note('Running', 'status');
  feelGroup.add(
    toggle({ label: 'Show meters', path: 'debug.meters' }),
    feelStatus,
    button({ label: 'Pause / resume (P)', tone: 'wide', onClick: () => feelTime?.toggle() }),
    button({ label: 'Step 1 tick (.)', tone: 'wide', onClick: () => feelTime?.step(1) }),
    button({ label: 'Step 10 ticks', tone: 'wide', onClick: () => feelTime?.step(10) }),
    note('Ticks are 60 Hz game ticks; 0 is an answer drawn on the frame of the press or hit. press: seen is the first visible change of the body, start the tick the move began in logic (* pressed during another move). hit: flash, pose against the body\'s own root, push of the body. move: startup, active, recovery ticks as played, hitstop ticks, the ticks it hit on, total. Slow motion is the Time group.'),
  );

  let feelLab = null;
  function feel({ time, players }) {
    feelTime = time;
    feelLab = createFeelLab({ panel, players, notify: () => {} });
    // The clip slots last, so they sit under the Feel groups they belong to and fill in once the rig lands.
    createClipSlotsLab({ panel });
    // What the run's settings say a card is, read back after boot: the shelf every screen draws from.
    createCardShelfLab({ panel });
    time.onChange((paused) => {
      feelStatus.textContent = paused ? 'Paused · . steps one tick' : 'Running';
    });
  }

  window.addEventListener('keydown', (event) => {
    if (event.target.closest?.('input, textarea, select')) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.code === 'Backquote') panel.toggle();
    if (event.code === 'KeyT') {
      CFG.combat.attacksEnabled = !CFG.combat.attacksEnabled;
      panel.refresh();
      stash();
    }
    if (event.code === 'KeyP') feelTime?.toggle();
    if (event.code === 'Period') feelTime?.step(1);
  });

  return { syncFly, feel };
}
