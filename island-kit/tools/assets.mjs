// The asset table from ../SPEC.md, sections 4 and 5.
// size: W × H × D metres. base: where the origin sits —
//   'bottom' bottom centre, 'top' top centre, 'rim' top centre of the outer (+Z) edge.
// tris: ceiling. far: ceiling of the *_far.glb export, if one is listed. tex: base colour size.
// sink: metres meant to sit below y = 0 (rocks). clipAbove: drop triangles wholly above this
// fraction of the height (a modelled flame the spec draws in code). rotY: degrees to turn the
// raw model so its front faces +Z.

export const ASSETS = {
  // Set A: floating island kit
  cliff_straight:   { size: [5, 6, 3], base: 'rim', tris: 4000, far: 1200 },
  // The sheet's "Cliff edge" piece, laid round the rim in the hub.
  cliff_edge:       { size: [5, 4.4, 3], base: 'bottom', tris: 6000, align: true, matchRef: 'cliff_edge' },
  cliff_corner_out: { size: [5, 6, 3], base: 'rim', tris: 4500, far: 1400 },
  cliff_corner_in:  { size: [5, 6, 3], base: 'rim', tris: 4500, far: 1400 },
  cliff_broken:     { size: [5, 6, 3], base: 'rim', tris: 5000, far: 1500 },
  underside:        { size: [54, 34, 54], base: 'top', tris: 25000, far: 6000, tex: 2048 },
  island_small:     { size: [8, 10, 8], base: 'top', tris: 2000 },
  // The two far islands made in the reference's style (a ruined tower and crimson trees on a columned
  // underside), darkened a little so the haze takes them to silhouettes.
  island_tower:     { size: [12, 22, 12], base: 'bottom', tris: 4000, grade: { brightness: 0.75, saturation: 0.8 } },
  island_ruin:      { size: [12, 22, 12], base: 'bottom', tris: 4000, grade: { brightness: 0.75, saturation: 0.8 } },
  island_medium:    { size: [14, 16, 14], base: 'top', tris: 3000 },
  island_large:     { size: [22, 24, 22], base: 'top', tris: 4000 },
  tower_watch:      { size: [4, 12, 4], base: 'bottom', tris: 3000, far: 600 },
  tower_bell:       { size: [4, 14, 4], base: 'bottom', tris: 3500, far: 700 },
  shrine_small:     { size: [3, 4, 3], base: 'bottom', tris: 2500, far: 500 },
  obelisk:          { size: [1.5, 6, 1.5], base: 'bottom', tris: 1000, far: 200 },
  roots_hanging:    { size: [3, 4, 0.8], base: 'top', tris: 1500 },
  vines_hanging:    { size: [2.5, 5, 0.6], base: 'top', tris: 1500 },
  rock_large:       { size: [2.5, 1.8, 2.2], base: 'bottom', tris: 3000, sink: 0.3 },
  rock_small:       { size: [0.8, 0.5, 0.7], base: 'bottom', tris: 600, sink: 0.1 },

  // Set B: shrine top set — stone kit
  // B1 without its banner (the sheet's wall, banner painted out): the curtain round the shrine.
  wall_plain:       { size: [4, 3.2, 1.2], base: 'bottom', tris: 5000, align: true, matchRef: 'wall_straight' },
  wall_corner:      { size: [2.5, 3.5, 2.5], base: 'bottom', tris: 3500 },
  wall_broken:      { size: [4, 2.5, 1.5], base: 'bottom', tris: 3500 },
  pillar:           { size: [1.1, 4.6, 1.1], base: 'bottom', tris: 3000, matchRef: 'pillar' },
  arch:             { size: [4, 4.6, 1], base: 'bottom', tris: 3000 },
  arch_ruined:      { size: [4, 4, 1], base: 'bottom', tris: 3000 },
  stairs:           { size: [3, 0.8, 1.6], base: 'bottom', tris: 1200 },
  platform:         { size: [4, 0.4, 4], base: 'top', tris: 1500 },
  path_a:           { size: [2, 0.15, 2], base: 'top', tris: 400 },
  path_b:           { size: [2, 0.15, 2], base: 'top', tris: 400 },
  path_c:           { size: [2, 0.15, 2], base: 'top', tris: 400 },
  path_d:           { size: [2, 0.15, 2], base: 'top', tris: 400 },
  rubble:           { size: [1.6, 0.6, 1.4], base: 'bottom', tris: 1000 },

  // Set B: props
  portal_frame:     { size: [10.8, 9, 3], base: 'bottom', tris: 20000, tex: 2048, align: true, matchRef: 'portal_frame', matchStrength: 0.7 },
  brazier_lit:      { size: [0.9, 1.4, 0.9], base: 'bottom', tris: 2500, clipAbove: 0.86, matchRef: 'brazier_lit', matchStrength: 0.7 },
  brazier_unlit:    { size: [0.8, 1.4, 0.8], base: 'bottom', tris: 1200 },
  banner:           { size: [1, 3, 0.1], base: 'top', tris: 400 },
  statue:           { size: [1, 2.6, 1], base: 'bottom', tris: 4000, matchRef: 'statue' },
  crate:            { size: [0.8, 0.8, 0.8], base: 'bottom', tris: 300 },
  // B19 + B20 as the sheet draws them, side by side in one model: the crate and the barrel.
  crate_barrel:     { size: [1.6, 0.9, 0.9], base: 'bottom', tris: 700 },
  barrel:           { size: [0.6, 0.9, 0.6], base: 'bottom', tris: 400 },
  chest:            { size: [1, 0.7, 0.6], base: 'bottom', tris: 600 },
  sign:             { size: [0.6, 1.25, 0.6], base: 'bottom', tris: 1200 },
  // The hub reference's cap-stone grave marker, re-painted from its close view.
  marker_cap:       { size: [0.7, 1.15, 0.7], base: 'bottom', tris: 1500, matchRef: 'marker_cap' },
  // The sheet's rocks: a boulder with smaller ones round it.
  rocks:            { size: [2.2, 1.7, 2.0], base: 'bottom', tris: 2500, matchRef: 'rocks' },

  // Set B: foliage
  tree_gold:        { size: [5, 6.5, 5], base: 'bottom', tris: 6000 },
  bush_red:         { size: [1.9, 1.3, 1.9], base: 'bottom', tris: 2000, grade: { saturation: 0.85, brightness: 0.85 } },
  bush_yellow:      { size: [1.9, 1.3, 1.9], base: 'bottom', tris: 2000, grade: { saturation: 0.72, brightness: 0.85, hue: 14 } },
  bush_green:       { size: [1.9, 1.3, 1.9], base: 'bottom', tris: 2000, grade: { saturation: 0.62, brightness: 0.8, hue: 18 } },
  flowers_white:    { size: [0.4, 0.35, 0.4], base: 'bottom', tris: 150 },
  flowers_yellow:   { size: [0.4, 0.35, 0.4], base: 'bottom', tris: 150 },
  grass_tall:       { size: [0.5, 0.7, 0.5], base: 'bottom', tris: 120 },
  grass_short:      { size: [0.4, 0.3, 0.4], base: 'bottom', tris: 80 },
};
