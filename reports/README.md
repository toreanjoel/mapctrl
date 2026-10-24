# Phase index

One entry per phase. Each entry links the report, then lists every commit the phase produced,
in order, and the state the phase closed in. This file is the answer to "what happened at the
end of phase N".

## Layout

One folder per phase, named `phase-N`, holding everything that phase produced:

```
reports/
  README.md           this index
  phase-1/
    README.md         the phase report
    score-f2d0bcef.svg  raw score data the report quotes
  phase-2/
    README.md         the phase report
    score-e58e33f3.svg  raw score data the report quotes
  phase-3/
    README.md         the phase report (3a characters, 3b environment)
    score-82e93b0c.svg  raw score data for 3b
    showcase.png      asset lineup, front view
    showcase-iso.png  asset lineup, isometric view
```

A new phase adds `phase-N/README.md` and one row to the table below. Anchors `#phase-N` and
`#phase-N-commits` stay stable so old links keep working.

| Phase | Report | Commits | Closed |
| --- | --- | --- | --- |
| [1](#phase-1) | [phase-1/](./phase-1/) | 4 | 2026-10-21 |
| [2](#phase-2) | [phase-2/](./phase-2/) | 7 | 2026-10-21 |
| [3](#phase-3) | [phase-3/](./phase-3/) | 4 | 3b scored 2026-10-23; 3a open |

---

## Phase 1

**M1 room, camera and movement · M3 attacks and hit feel · mouse aim**
Closed 2026-10-21 · [report](./phase-1/) · [back to top](#phase-index)

### Phase 1 commits

| Commit | Subject | Files |
| --- | --- | --- |
| `ff1452a` | feat: phase 1 — M1 scene, M3 combat, mouse aim | 76, +8,060 |
| `902e349` | docs: phase 1 cost report with build commit | 2, +94 |
| `cb2acf4` | docs: README and phase index | 3, +166 |
| `8c858a5` | docs: one folder per phase in reports/ | 4, +32 |
| `6b87bb7` | feat: keep the hero moving during attacks | 6, +41 |

`ff1452a` is the whole project as first committed: `SPEC.md`, the 25 reference views, 44
modules, the generated `index.html`, and the settings export. `902e349` added the cost report
quoting it, and `cb2acf4` added the root README and this index. `8c858a5` moved the phase 1
report and its score SVG into `phase-1/` so later phases get their own folders. That last
commit is named in the commit after it, since a commit cannot contain its own hash.
`6b87bb7` is the first change after the phase closed: attacks stopped rooting the hero, with
the scale as a lab slider, so the earlier feel is available at 0.

### Phase 1 state

- **Scene** — 24×16 m room on a 2 m grid, 55° camera at 16 m with 0.12 s lag, WASD walk 3.6 /
  run 7 m/s, Shift to run, dash 4.5 m in 0.15 s on a 0.35 s cooldown.
- **Combat** — Vagrant 3-hit combo (110° / 110° / 200°), hold-for-heavy, dash-strike, cancel
  window, hitstop, shake, damage numbers, armored dummy at half damage, 3 s DPS readout.
- **Aim** — facing always follows the cursor, swept at 10 rad/s; attacks snap to the cursor
  with 12° assist; dash follows held direction first.
- **Lab** — Movement, Aim, Camera, Time, Input, Effects, Combat feel, Presets; collapsible,
  live, saved to localStorage, export/import JSON.
- **Score** — $0.93, 17.0M tokens, 366 turns. [Source](./phase-1/score-f2d0bcef.svg).

### Phase 1 carried forward

- M2 Look lab, plus the frame-rate/draw-call readout and screenshot button.
- Block and jump are bound but have no move; attacks-on/off is a testing toggle only.
- Co-op becomes networked share/join rather than same-screen; the second-keyboard scheme in
  `core/input.js` is dead weight to remove at M5.
- `origin/main` `7fa25f7` (Phaser) untouched; force-push still pending.

---

## Phase 2

**M2 Look lab · post chain, atmosphere, bloom, tilt-shift, grade · shading, outlines · panel and presets · fps/draw-call readout and screenshot**
Closed 2026-10-21 · [report](./phase-2/) · [back to top](#phase-index)

### Phase 2 commits

| Commit | Subject | Files |
| --- | --- | --- |
| `7c8104b` | spec: post-skeleton | 5, +339 |
| `a4adc17` | spec: haze-by-depth | 6, +371 |
| `5e49b73` | spec: volumetric-cones | 13, +2,053 |
| `c6d92bd` | feat: add the look lab post chain | 17, +2,476 |
| `fbe4fe9` | chore: add the room texture set | 43, binaries |
| `13bf418` | chore: add settings update and the session ledger | 6, +327 |
| `84f1f4d` | docs: add the phase 2 report | 6, +329 |
| `17aad20` | docs: close the session ledger | 4, +59 −14 |

Three commits carry one goal each, cut at goal boundaries; `c6d92bd` carries goals 4 to 10 in one
piece — bloom, tilt-shift, grade, shading and outlines, the look panel, the two presets, the
readout and capture, and the rewritten phase-1 checks. `fbe4fe9` is the room texture set, committed
unused. `64eea89` (settings export) and `ce92ead` (phase-1 video) landed between the phases and
belong to the phase-1 record.

### Phase 2 state

- **Chain** — scene into an offscreen target, then atmosphere → bloom → tilt-shift → grade, the
  last pass owning the canvas and the sRGB encode; eight draws a frame. A failed allocation falls
  back to the plain render once, loudly.
- **Atmosphere** — `THREE.Fog` replaced by depth fog read from the scene target's depth texture,
  plus two volumetric cones (key and brazier) marched in view space with drifting noise, adaptive
  steps 24 down to a floor of 12, the key cone shadow-aware so dummies and the hero cut holes in it.
- **Image** — half-size separable bloom with the threshold converted from display to linear;
  tilt-shift keeping the fighting plane sharp and blurring above and below; one full-size grade
  (exposure, contrast, saturation, temperature, tint, vignette, grain).
- **Materials** — toon count, three bands and softness on a ramp texture rewritten in place (no
  recompile); outline width, colour and on/off through one shared material.
- **Lab** — 52 look controls in 8 groups from one table with bounds in `LOOK_RANGES`; single-open
  accordion; every value saved and restored.
- **Presets** — Bright and Gloom as complete look patches, loaded in one click. Gloom measured at
  floor 33/255, far wall 23, dummy cloth 107, outline 27 levels under the floor.
- **Readout** — fps and draw calls at 2 Hz from the same meter the step budget spends, and a
  screenshot button that redraws then reads.
- **Checks** — six commands, 354 assertions. `harness.mjs` and `bundle.check.mjs` were rebuilt this
  phase: both now assert, and neither is a snapshot any more.
- **Score** — $2.02, 56.3M tokens, 1,014 turns, $0.0020 a turn. [Source](./phase-2/score-e58e33f3.svg).
  The captured cost is roughly double the $1.00 session cap; the ledger is closed, verdict
  `overrun`, 8 delivered at $0.25 each and 8 carried.

### Phase 2 carried forward

- **Lighting surfaces from a beam** — the atmosphere pass lights the air, never a surface; a beam
  that throws light on the floor or on a body is M7 work.
- **The pillars face away from the brazier**, so their visible faces stay out of the orange. Deferred
  with the lighting question, not a bug.
- **Frame rate** — about 55 fps at the user's view, inside the step budget's 50–58 dead band, so the
  march returns nothing there. Heaviest: the atmosphere march, then the tilt-shift.
- **M7 look pass** — Bright and Gloom are lab presets, not the game's look; no shipping preset, no
  VFX or decal atlases.
- Block, jump and parry are still bound with no move; the second-keyboard scheme in `core/input.js`
  is dead weight to remove at M5.
- `origin/main` `7fa25f7` (Phaser) untouched; force-push still pending.

---

## Phase 3

**Models · 3a characters (not started) · 3b environment: nature, ground and room assets in Blender**
3b scored 2026-10-23 · [report](./phase-3/) · [back to top](#phase-index)

### Phase 3 commits

| Commit | Subject | Files |
| --- | --- | --- |
| `7951df5` | chore: add the seamless ground tiles | 18, binaries |
| `5cb2aa9` | chore: book session s03 | 2, +72 −2 |
| `767f794` | docs: add the phase 3 report | 7, +203 −2 |

The record commit after these fills in this table, so it is named in the commit after it.

### Phase 3 state

- **Where it was built** — a live Blender session on a second machine (Ryzen 9 7945HX, 96 GB,
  RX 7900 XTX), driven through MCP for Blender, with nullrouter in non-spec execution mode on
  `claude-opus-5-5`.
- **Nature** — tree, dead tree, reeds, bush, log and stump, boulders.
- **Ground** — six 2×2 m wrapping tiles, plus seamless 1024 px colour, height and normal images in
  `assets/ground/tiled/`.
- **Room** — broken pillar, brazier, banner, gate arch, rubble; floor, wall and wall-trim tiles.
- **Showcase** — a `Showcase` scene laying every asset along a path of the ground tiles, front and
  isometric cameras.
- **Score** — $8.72, 23.4M tokens, 241 turns, $0.036 a turn. [Source](./phase-3/score-82e93b0c.svg).
  Ledger `s03` closed, verdict `overrun`, 11 delivered at $0.79 each and 6 carried.

### Phase 3 carried forward

- **3a characters** — Tripo for models and animations, not used yet; rigging still to look at.
- **Export** — per-asset render views and the tile colour and height textures are not exported.
- **Look** — ground tiles not signed off; floor cracks and wall moss missing.
- **Game** — nothing wired in; `src/world/room.js` still builds the floor from flat boxes.
- **Tooling** — raise the MCP step limits before 3a.
- **The .blend** lives only on the Blender machine; save it before anything else.
