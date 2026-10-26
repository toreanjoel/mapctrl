# Island kit: asset spec for Tripo

This file is complete in itself. It breaks one reference image into separate 3D assets. Each asset is generated in
Tripo, exported as a GLB, and later loaded by a three.js game. Write one Tripo prompt per asset from its brief here,
keep to the sizes and budgets, and name the files as listed.

## 1. The target

The target image is `Autumnal Shrine Island Asset Showcase.png` (1536×1024) at the repo root. It is a hub scene: a
floating island at dusk with a shrine on top.

| Area | What the image shows |
|---|---|
| Island | Round, flat-topped, floating. The top edge is ringed with broken stone blocks. The sides are stacked squared stone blocks, dark blue-grey, with moss along the top |
| Below and beyond | Blue-grey mist wraps the base. Distant islands and ruined towers are faint silhouettes in the haze |
| Portal | A tall stone arch at the back centre with a blue swirling glow. It sits in stone walls with red banners either side, and lit braziers on pedestals flank it |
| Ruins | Broken walls and pillars along the back rim, with rubble at their feet |
| Path | Wide pale flagstones from the front edge to the portal. The edges break into the grass with loose stones |
| Trees | Big crimson trees with dense round crowns, mostly on the rim, and one gold tree near the portal |
| Bushes | Red, yellow and green, along the path and the rim |
| Flowers | White and yellow, in thick patches through the grass, densest beside the path |
| Grass | Olive green with an ochre autumn tint, in tall and short tufts |
| Scattered pieces | Small upright stones, statues, and lit braziers or lanterns beside the path |
| Rocks | Grey boulders at the rim |
| Light | Dusk: cool blue overall, warm orange pools under each fire, blue light from the portal |

The style is stylised, hand-painted low-poly fantasy: chunky readable shapes, bevelled stone blocks, clean
silhouettes, painted colour rather than photo texture.

```mermaid
flowchart TB
    subgraph Top[Shrine top set, biome-specific]
        P[Portal frame + walls + banners] --- B[Braziers, statues, signs]
        T[Trees, bushes] --- F[Flower and grass clumps]
        K[Path tiles, pillars, arches, rubble]
    end
    subgraph Kit[Floating island kit, reused everywhere]
        C[Cliff rim: straight, outer, inner, broken] --> U[Underside rock mass]
        R[Hanging roots and vines] --> C
        L[Large and small rocks]
    end
    subgraph Far[Distance]
        I[Small, medium, large islands] --- W[Watch tower, bell tower, shrine, obelisk]
    end
    Top --> Kit
    Kit -. haze .- Far
```

## 2. How the game sees these assets

| Fact | Value | What it means for the asset |
|---|---|---|
| Units | 1 unit = 1 metre | Export at real size. Do not normalise to 1 m |
| Scale ruler | The player character is 1.8 m tall | Doors, steps and props are sized to this |
| Summit | Irregular round top, radius about 27 m | The cliff rim runs about 170 m around it |
| Camera | Perspective, 40° field of view, 55° pitch down, 16–24 m from the player, looking north (−Z) | Tops and fronts matter most. Undersides of top-set props are never seen |
| Shading | Toon shading with three light bands and a 2.5 px dark outline | Only the base colour texture is used. Do not bake light, shadow or strong AO into it (keep AO lighter than about 20%). Big flat colour areas read best |
| Wind | One shared wind in code bends foliage by height above the base | Foliage stands upright with its base at the origin. Do not rig or animate |
| Collision, fog, glow, fire | All done in code | No collision meshes, no lights, no particles, no emissive fire geometry beyond the brazier bowl's coals |

### Export rules (every asset)

- GLB, Y up, metres, transforms applied, scale 1.
- **Front faces +Z** (towards the camera). Rim pieces: the outside face is +Z.
- **Origin = base point** given in each brief. Most are bottom centre at ground contact (y = 0).
- One root node, named exactly as the file without `.glb` (e.g. `cliff_straight`).
- One material where possible, two at most (e.g. stone + glow). No lights, cameras or animation.
- Texture: base colour 1024², 2048² only where the brief says. Normal map optional. PBR roughness/metal are ignored.
- Watertight-enough to look solid from above. No floating bits that don't touch the main mass, except where the brief asks (hanging vines).
- Triangle counts are **ceilings**. Use Tripo's low-poly/retopology output and stay under them.

## 3. Palette

Sampled from the image's swatches; base colour textures should sit on these.

| Material | Hex | | Accent | Hex |
|---|---|---|---|---|
| Stone | `#4F596C` | | Slate | `#445164` |
| Stone (dark) | `#28354F` | | Navy | `#1F283D` |
| Stone (highlight) | `#686675` | | Ochre | `#896E53` |
| Brass / metal | `#886C54` | | Orange | `#B65A2F` |
| Wood | `#594540` | | Crimson | `#782131` |
| Grass | `#59624F` | | Dark green | `#374238` |
| Dirt | `#5D4C4B` | | Cream | `#D9CECC` |
| | | | Grey | `#766D6B` |

Foliage colours already used in the game, so match them:

| Use | Hex |
|---|---|
| Crimson leaf: dark / body / lit edge / accent | `#7A1320` / `#BF2A25` / `#E8702E` / `#F09A38` |
| Bark | `#AE8A6C` |
| Flower gold / cream / orange | `#F2B630` / `#F4F1E8` / `#E8913A` |

The swatches above are dark because they were painted for dusk. The game lights them, so a texture may run up to
about one band lighter, never darker.

## 4. Set A: floating island kit

Reused for every hub and arena. Only the top changes per biome, so these must carry no biome colour except moss.

Columns: **Size** is W × H × D in metres. **Base** is where the origin sits. **Tris** is the ceiling. **Count** is
how many the hub places. **Far** is the distant version, if one is needed.

| # | File | Brief | Size | Base | Tris | Count | Far |
|---|---|---|---|---|---|---|---|
| A1 | `cliff_straight.glb` | Rim segment of stacked squared stone blocks, dark blue-grey, moss and a turf lip draped over the top edge. Tiles seamlessly left/right: the profile at x = ±2.5 is identical | 5 × 6 × 3 | Top centre of the outer edge, where turf meets the drop (y = 0, rock hangs below) | 4k | ~24 | 1.2k |
| A2 | `cliff_corner_out.glb` | Outer corner, turning 30° outward. Same block language, ends match A1 | 5 × 6 × 3 | As A1 | 4.5k | ~6 | 1.4k |
| A3 | `cliff_corner_in.glb` | Inner corner, turning 30° inward. Ends match A1 | 5 × 6 × 3 | As A1 | 4.5k | ~4 | 1.4k |
| A4 | `cliff_broken.glb` | A1 with a bite out of the top: fallen blocks, a lower lip, exposed soil. Ends match A1 | 5 × 6 × 3 | As A1 | 5k | ~6 | 1.5k |
| A5 | `underside.glb` | Tapered floating rock mass under the island, not a perfect cone: big rock layers, broken ledges, a few roots and hanging vines, ending in an off-centre point. Only its silhouette is seen. 2048² texture | 54 × 34 × 54 | Top centre (y = 0 is the underside of the rim) | 25k | 1 | 6k |
| A6 | `island_small.glb` | Distant island: rock mass like A5, small grassy top with 2–3 crimson tree blobs | 8 × 10 × 8 | Top centre of the grass | 2k | 4–6 | — |
| A7 | `island_medium.glb` | Distant island with a ruined wall stub on top | 14 × 16 × 14 | As A6 | 3k | 2–4 | — |
| A8 | `island_large.glb` | Distant island with a flat top for a tower (A9/A10 placed separately) | 22 × 24 × 22 | As A6 | 4k | 1–2 | — |
| A9 | `tower_watch.glb` | Ruined watch tower, square, top broken off, one window. Separate, placed on islands | 4 × 12 × 4 | Bottom centre | 3k | 1–3 | 600 |
| A10 | `tower_bell.glb` | Broken bell tower, open belfry arch, bell missing or hanging askew | 4 × 14 × 4 | Bottom centre | 3.5k | 1–2 | 700 |
| A11 | `shrine_small.glb` | Small roofed stone shrine | 3 × 4 × 3 | Bottom centre | 2.5k | 1–3 | 500 |
| A12 | `obelisk.glb` | Weathered stone obelisk on a stepped plinth | 1.5 × 6 × 1.5 | Bottom centre | 1k | 1–4 | 200 |
| A13 | `roots_hanging.glb` | A curtain of roots hanging from the rim, thick at the top, thinning to tips | 3 × 4 × 0.8 | Top centre (attach point) | 1.5k | ~16 | — |
| A14 | `vines_hanging.glb` | Hanging vines with small dark-green leaves | 2.5 × 5 × 0.6 | Top centre (attach point) | 1.5k | ~16 | — |
| A15 | `rock_large.glb` | Grey boulder, faceted, plane-cut faces, a little moss on top | 2.5 × 1.8 × 2.2 | Bottom centre; the bottom 0.3 m is meant to sink into turf | 3k | ~12 | — |
| A16 | `rock_small.glb` | Small grey rock, same language | 0.8 × 0.5 × 0.7 | As A15, sinks 0.1 m | 600 | ~40 | — |

Rim notes:

- The summit outline is irregular, so the rim is laid as A1–A4 segments round it with corners where it turns. All
  four must share one block height rhythm and one top-edge height so any two can sit side by side.
- The rim's back face (−Z, towards the island centre) is hidden by turf: leave it open or rough, it is never seen.
- A5 starts where the rim segments stop. Its top edge sits about 6 m below the turf and is wider than the summit by
  about 1 m, so no gap shows between them.
- Distant islands are placed at many scales (0.5×–2×) in the haze below and beyond; keep their silhouettes distinct
  from each other.

## 5. Set B: shrine top set

Everything on top of the island in this biome (autumn shrine). Grass and flower clumps are repeated thousands of
times in code, so their budgets are tiny.

### Stone kit

| # | File | Brief | Size | Base | Tris | Count |
|---|---|---|---|---|---|---|
| B1 | `wall_straight.glb` | Ruined stone wall section, squared blocks, mossy top, uneven crown | 4 × 3.5 × 1 | Bottom centre, wall runs along X | 3k | ~8 |
| B2 | `wall_corner.glb` | 90° corner, both arms 2 m from the corner post | 2.5 × 3.5 × 2.5 | Bottom of the corner post | 3.5k | ~3 |
| B3 | `wall_broken.glb` | B1 collapsed to a stub on one end, blocks fallen at its foot | 4 × 2.5 × 1.5 | As B1 | 3.5k | ~6 |
| B4 | `pillar.glb` | Square stone pillar, plinth and cap, chipped | 0.9 × 4 × 0.9 | Bottom centre | 1.2k | ~6 |
| B5 | `arch.glb` | Whole stone arch, opening 2.4 m wide × 3.4 m high | 4 × 4.6 × 1 | Bottom centre | 3k | 1–2 |
| B6 | `arch_ruined.glb` | B5 with one side of the crown fallen | 4 × 4 × 1 | Bottom centre | 3k | 1–2 |
| B7 | `stairs.glb` | Four broad stone steps, 0.2 m risers | 3 × 0.8 × 1.6 | Bottom centre of the lowest step's front edge | 1.2k | 1–2 |
| B8 | `platform.glb` | Flagstone platform slab with a bevelled rim | 4 × 0.4 × 4 | Top centre (top surface at y = 0) | 1.5k | 1–2 |
| B9–B12 | `path_a.glb` … `path_d.glb` | Pale flagstone patches: A a full 2×2 m patch, B a patch with one stone missing, C a ragged edge piece with stones breaking into grass, D loose single stones. Stones 0.05 m proud, 0.15 m thick | 2 × 0.15 × 2 | Top centre (top at y = 0) | 400 each | ~60 total |
| B13 | `rubble.glb` | A pile of 5–8 broken blocks | 1.6 × 0.6 × 1.4 | Bottom centre | 1k | ~12 |

### Props

| # | File | Brief | Size | Base | Tris | Count |
|---|---|---|---|---|---|---|
| B14 | `portal_frame.glb` | Monumental stone arch, the shrine's centre: carved block arch set in a wall mass, steps up to it. Opening 4.6 m wide × 6.8 m high. **The opening is left empty**: the blue swirl is drawn in code. 2048² texture | 10.8 × 9 × 2.5 | Bottom centre of the opening, threshold at y = 0 | 30k | 1 |
| B15 | `brazier_lit.glb` | Stone pedestal with a brass bowl full of glowing coals. Flames are added in code: model the coals only | 0.8 × 1.4 × 0.8 | Bottom centre | 1.2k | 2–4 |
| B16 | `brazier_unlit.glb` | B15 with cold ash, no glow | 0.8 × 1.4 × 0.8 | Bottom centre | 1.2k | 0–2 |
| B17 | `banner.glb` | Crimson cloth banner with a gold emblem, on a short iron rod. Flat cloth, slight folds; a little thickness so it shades | 1 × 3 × 0.1 | Top centre of the rod (hang point) | 400 | 2 |
| B18 | `statue.glb` | Hooded robed figure in weathered stone on a plinth, hands folded | 1 × 2.6 × 1 | Bottom centre | 4k | 2 |
| B19 | `crate.glb` | Wooden crate, iron corners | 0.8 cube | Bottom centre | 300 | 2–4 |
| B20 | `barrel.glb` | Wooden barrel, iron hoops | 0.6 × 0.9 × 0.6 | Bottom centre | 400 | 2–4 |
| B21 | `chest.glb` | Closed wooden chest, brass trim | 1 × 0.7 × 0.6 | Bottom centre | 600 | 1 |
| B22 | `sign.glb` | Small upright marker stone with a carved face, no letters | 0.5 × 1.2 × 0.3 | Bottom centre | 300 | ~8 |

### Foliage

| # | File | Brief | Size | Base | Tris | Count |
|---|---|---|---|---|---|---|
| B23 | `tree_crimson.glb` | Big crimson tree: short thick twisting trunk, dense round crown of clumped leaf masses, lit orange on the upper edges | 6 × 7.2 × 6 | Bottom centre of the trunk | 6k | ~6 |
| B24 | `tree_gold.glb` | Same build as B23, crown gold/ochre (`#F09A38` body, `#E8913A` shadow) | 5 × 6.5 × 5 | As B23 | 6k | 1 |
| B25 | `bush_red.glb` | Round bush of the crimson leaf, no visible stem | 1.6 × 1.2 × 1.6 | Bottom centre | 800 | ~15 |
| B26 | `bush_yellow.glb` | As B25, gold/ochre | 1.6 × 1.2 × 1.6 | Bottom centre | 800 | ~12 |
| B27 | `bush_green.glb` | As B25, dark green `#374238` with olive highlights | 1.6 × 1.2 × 1.6 | Bottom centre | 800 | ~13 |
| B28 | `flowers_white.glb` | Clump of 6–10 small cream flowers on thin stems | 0.4 × 0.35 × 0.4 | Bottom centre | 150 | ~600 |
| B29 | `flowers_yellow.glb` | As B28, gold | 0.4 × 0.35 × 0.4 | Bottom centre | 150 | ~600 |
| B30 | `grass_tall.glb` | Tuft of 8–12 tall blades, olive with ochre tips | 0.5 × 0.7 × 0.5 | Bottom centre | 120 | ~800 |
| B31 | `grass_short.glb` | Tuft of short blades | 0.4 × 0.3 × 0.4 | Bottom centre | 80 | ~1500 |

Foliage notes:

- Trees and bushes: one mesh is fine. Keep the crown's outline lumpy, not a smooth ball, because the outline pass
  draws its silhouette.
- Flowers and grass: no ground disc under them; blades and stems only. Their sway is added in code.
- The sheet's "cliff edge" and "rocks" are covered by A1–A4 and A15–A16.

## 6. Tripo prompts

Write each prompt from its brief, then add the shared style line. Template:

```text
<asset brief from the table>, <size> metres, stylised hand-painted low-poly fantasy game asset,
chunky bevelled shapes, clean silhouette, flat painted colours (<palette hexes>), no baked lighting,
no ground plane, single object, centred, front facing
```

Example, A1:

```text
Straight floating-island cliff segment, 5 m wide 6 m tall 3 m deep, stacked squared dark blue-grey stone
blocks, moss and a turf lip draped over the top edge, tiles left and right seamlessly, stylised hand-painted
low-poly fantasy game asset, chunky bevelled shapes, flat painted colours (#4F596C, #28354F, #59624F),
no baked lighting, no ground plane, single object, front facing
```

After generation: retopologise to the triangle ceiling, set the origin to the base point, rotate so the front faces
+Z, scale to the size, name the root node, export GLB. The **Far** versions are a second export at the lower
ceiling, named `<file>_far.glb`.

## 7. Delivery

```text
island-kit/
  SPEC.md            this file
  glb/               every asset, named as in the tables (A1–A16, B1–B31, plus *_far.glb)
  preview/           optional: one PNG per asset from the front at 45° down
```

Checklist per asset:

- [ ] Named as in the table, root node the same name
- [ ] Metres, Y up, front +Z, origin at the base point
- [ ] Under the triangle ceiling (and the Far version, if listed)
- [ ] One material (two at most), base colour on the palette, no baked light
- [ ] Rim pieces A1–A4 tile with each other

## 8. Not in this set

- The portal's blue swirl, fire, smoke, fog, mist, glow and lighting: all drawn in code.
- Collision, wind animation and see-through cover: code.
- The layout. Where pieces go is decided in the game, not here.
- Floor symbols, rune circles, houses or villages.
