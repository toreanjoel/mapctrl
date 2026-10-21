# Phase 2 — Look lab

[Phase index](../README.md#phase-2) · [Project README](../../README.md) · [Spec](../../SPEC.md) · Status: closed

| | |
| --- | --- |
| Project | mapctrl (`nullhaven`) |
| Phase | 2 — M2 Look lab: chain, atmosphere, bloom, tilt-shift, grade, shading, panel, presets, readout |
| Commit | `c6d92bd` (`feat: add the look lab post chain`), with the assets, chores and this report after it |
| Branch | `main` |
| Score recorded | 2026-10-21, by nullrouter |
| Score source | [`score-e58e33f3.svg`](./score-e58e33f3.svg) |

## Score

| Metric | Value |
| --- | --- |
| Total cost | **$2.02** |
| Tokens | 56.3M |
| Turns | 1,014 |
| Read per written | 77:1 |
| Cost per M output | $2.80 |
| Cost per 100 lines | $0.04 |

### Against phase 1

| | Phase 1 | Phase 2 |
| --- | --- | --- |
| Total | $0.93 | **$2.02** |
| Tokens | 17.0M | 56.3M |
| Turns | 366 | 1,014 |
| Read per written | 50:1 | 77:1 |
| Cost per M output | $2.81 | $2.80 |
| Cost per turn | $0.0025 | $0.0020 |
| Cost per 100 lines | $0.01 | $0.04 |
| Shipped | 6 items | 10 goals |

Three times the tokens bought twice the money: cost per turn fell, because most of the spend
went into reading a growing tree and into long debugging turns, not into writing it. What
that bought is a post chain and a tuning surface, not volume of code — the phase added about
4,850 lines against phase 1's 8,060, at four times the cost per line.

### Where the money went

| Bucket | Cost |
| --- | --- |
| Output | $0.95 |
| Cache reads | $0.55 |
| Uncached input | $0.32 |
| Model switches | $0.21 |
| **Total (rounded in source)** | **$2.03 / $2.02** |

### Which models

| Model | Calls | Cost |
| --- | --- | --- |
| `ollama/deepseek-v4.1-flash` | 101 | $1.73 |
| `claude-opus-5-5` | — | $0.30 |

Priced at list prices; subscription and nullrouter per-call records. The 101 is recorded in the
source as a bare count after the model name (`ollama/deepseek-v4.1-flash:101`); as in phase 1,
read it as calls, not turns — only the 1,014 is labelled turns.

## Scope delivered

Ten goals, in order, chain first so every later effect had somewhere to go. The phase-2 working
spec lived goal by goal in `.nullrouter/specs/spec-e58e33.md` and is not in the repository.

| Goal | What it shipped | Confirmed by |
| --- | --- | --- |
| 1 post-skeleton | target set, one copy pass, fallback to the plain render | browser: frame at phase-1 brightness, resize clean |
| 2 haze-by-depth | `scene.fog` gone; fog from the depth texture, `CFG.room` colour and density | browser: slider live, resize stays put |
| 3 volumetric-cones | key and brazier cones, per-emitter strength, adaptive march with a floor of 12 | browser: both beams; step count and fps in the panel |
| 4 bloom-and-tilt-shift | half-size separable bloom; tilt-shift band keeping the fighting plane sharp | browser: bloom after the unit fix, blur band |
| 5 grade-and-vignette | last pass: exposure, contrast, saturation, temperature, tint, vignette, grain | measurements and 206 assertions; judged in use through the presets |
| 6 shading-and-outlines | toon count, three bands and softness; outline width, colour, on/off | browser: all five respond with no stall |
| 7 look-panel | one control table, bounds from `LOOK_RANGES`, the six missing controls | browser: groups, rim light, shadow softness |
| 8 presets-bright-and-gloom | two complete look presets, measurable at both ends | browser: Gloom and Bright from the panel, no reload |
| 9 readout-and-capture | fps and draw calls at 2 Hz; a screenshot button | browser: readout ~55 fps, PNG downloads |
| 10 phase-1-holds | phase-1 checks rewritten to assert, and the bundle check rebuilt | `harness.mjs` 46, `bundle.check.mjs` 14 |

### The image

- **Chain.** The frame is drawn into an offscreen target, then atmosphere → bloom → tilt-shift →
  grade, the last pass owning the canvas and the sRGB encode. Nothing else calls
  `renderer.render`; a failed allocation falls back to the plain render and says so once.
- **Atmosphere.** Fog by depth from the scene target's depth texture, then two cones marched in
  view space with a drifting noise offset. The key cone tests the key light's shadow map, so the
  hero and the dummies cut a hole in the beam. The march steps adapt to the frame rate, 24 down
  to a floor of 12.
- **Bloom.** Threshold converted from display to linear before it reaches the shader, then a
  separable Gaussian at half size, added back over the frame.
- **Tilt-shift.** A centre band stays sharp; above and below blur at half size and composite back
  through the band mask, so the fighting plane never leaves full resolution.
- **Grade.** Halo, exposure and white balance in linear light; encode; then contrast pivoting at
  mid-grey, saturation, vignette and grain on display values.
- **Shading.** The toon ramp is one 128-texel texture rewritten in place — a band change
  recompiles nothing. Outlines share one material, so width and colour are uniform writes and
  off drops every hull.

### The lab

52 look controls in 8 groups (shading, outlines, lights, fog, shafts, bloom, depth of field,
grade), built from one table, with every bound read from `LOOK_RANGES` so a slider cannot offer a
value its pass will not honour. Panels are a single-open accordion. Two presets, **Bright** and
**Gloom**, each a complete 48-path look patch — no camera, movement or combat value — loadable in
one click and persistent through a reload.

Gloom is the milestone check and it is measured, not asserted: floor 33 of 255, the wall behind an
8 m dummy 23, dummy cloth 107, the hero's tunic 22 and wraps 123, the outline 6 and 27 levels
under the floor, the magenta glow at 69 chroma. Bright lifts the floor to 75.

## What the browser found

Every one of these was invisible to the code reading, and each cost a turn or two to measure.

| Symptom | Cause | Lesson kept in a check |
| --- | --- | --- |
| The whole frame was dark | the copy pass wrote linear values to an sRGB canvas | whichever pass reaches the canvas owns the encode |
| No shafts at all | the march ray was never scaled by `-z`, so the cone sat 2 m from the camera | a ray from the near plane is not a direction |
| A white disc across the floor | an 18° cone aimed at the world origin flooded the fighting plane | saturating add, and width is a control |
| Dummies unlit by the fire | the brazier was haze only — a cone never lights a surface | a glow on a dummy is the `PointLight`, not the pass |
| The cone leaned away from the dummies | the lean was hardcoded to the room centre | lean aims at `brazierAim` |
| A hard dot at every emitter | the cone is a mathematical point at its origin | apex fade over 15% of the reach |
| Bloom did nothing | the shader thresholded linear values against a display number; the whole room sits below display 0.74 | any brightness control converts on the way in |
| Copies of the dummies in Gloom | taps spaced 0.4 of the reach apart, threshold per tap | separable blur, taps `reach/16` apart |
| The tilt-shift did nothing | reach counted in texels, so it shrank as the buffer grew | reach is a share of the height |
| Tilt-shift blurred the halo | bloom ends on a half-size buffer and the next pass adopted it | a pass advances the frame only if it ends full size |
| Screenshots came out blank | the canvas was read outside the draw's task | capture redraws, then reads |

Two measurements made the difference between a guess and a fix: the photometry table behind the
bloom threshold, and the halo profile that showed a 7-pixel flat run turning into a 1-pixel
gradient. Five small tools under `.nullrouter/tools/` now reprint those numbers on demand
(`shaft-coverage`, `bloom-photometry`, `halo-profile`, `dof-band`, `gloom-readability`).

## Where the spec was departed from

- **Goal 10's test was amended.** As written it named two commands that verified nothing:
  `harness.mjs` printed numbers from a stub bundle and `bundle.check.mjs` was a stale copy of the
  phase-1 bundle that died on `import 'three'`. Both were rewritten to assert; the goal's `test:`
  line was corrected in the spec first.
- **Tilt-shift writes the full frame** instead of a half-size target, and never reads the depth
  texture. A half-size output would upscale the sharp band it exists to keep crisp; a tilt-shift
  band is screen-space by definition.
- **Shadow softness is shadow-map size.** three r170's `PCFSoftShadowMap` steps its taps by one
  texel and ignores `shadow.radius`, so a radius slider would have been a dead control.
- **A rim light was added**, which the goal table did not name: it was the cheapest way to give
  Gloom an edge without touching the surfaces, and it is hidden at zero intensity so the shipped
  image is unchanged.
- **Ranges were capped by measurement**: fog density at 0.08 (0.2 is flat void) and bloom radius
  at 6 (at 8 the rim scallops by 4.9 display levels).
- **Files outside the named `touches:`** had to change: `ui/lab.js` in goals 4 and 5, `main.js`
  and `ui/fields.js` in goal 6, `lights/lights.js` in goal 7. The per-frame sync hooks live in
  `main.js` because that is the only place that sees panel writes *and* preset loads *and*
  restored settings.

## Repository

| | |
| --- | --- |
| Files changed (tracked, since `6753a8e`) | 20, +4,604 / −214 |
| New modules not yet added | 2, +248 (`core/patch.js`, `render/passes/grade.js`) |
| `src/` | 52 ES modules, 5,611 lines |
| `index.html` | 5,774 lines, 194.8 kB, generated |
| `index.template.html` | 233 lines |
| `SPEC.md` | 582 lines |
| `build.mjs` | 68 lines (bundles + duplicate-symbol guard) |
| `mapctrl-settings.json` | 8.0 kB export, now carrying the `post` group |
| `assets/room/` | prop sheets and reference views (brazier, gate arch, pillar, rubble, banner) |

New modules: `render/post.js` 295, `render/targets.js` 62, `render/passes/atmosphere.js` 437,
`render/passes/bloom.js` 215, `render/passes/dof.js` 221, `render/passes/grade.js` 215,
`core/patch.js` 33, `core/fps.js` 29.

Largest groups: `render/` 1,783 lines, `ui/` 934, `core/` 642, `characters/` 336, `vfx/` 290,
`combat/` 281, `camera/` 234, `world/` 192, `shaders/` 91, `lights/` 76, `assets/` 31, root
(`main.js`, `config.js`) 721.

## Checks

Six commands, 354 assertions, all green. Each resolves the repo root from its own path, so any
working directory works.

| Command | Asserts | |
| --- | --- | --- |
| `node check.mjs` | panel bindings: every slider and colour path exists in `CFG`, HUD readout, capture wiring, toon ramp facts, no second fps meter | 23 |
| `node post.check.mjs` | chain order and stage buffers, target sizes and half-size rounding, fog branch, march and step floor, bloom and dof kernels, grade clamping and ordering, capture | 206 |
| `node look.check.mjs` | 52 controls in 8 groups, ranges ordered with defaults inside, no duplicate path, all 34 goal-table controls, every ranged value has a control, every look value is read by a module | 23 |
| `node settings.check.mjs` | persistence through a refresh, export/import deep-equal, presets complete and in range, Gloom's eight readability rules | 42 |
| `node harness.mjs` | sprint 7.00 m/s, walk 3.60, dash 4.50 m over 0.15 s on a 0.35 s cooldown, hitstop, trauma and decay, damage and knockback | 46 |
| `node bundle.check.mjs` | `three` the only bare import, script parses, all 52 modules present, no duplicate top-level name, `renderer.render` only in `post.js`, import map pinned, artifact newer than its sources | 14 |

The last two were rebuilt this phase. `harness.mjs` now simulates the hero, the moveset, hitstop
and the resolver against a `Vector3` stub instead of printing measurements; `bundle.check.mjs` now
validates the built `index.html` instead of being a stale copy of it. Both were mutation-tested —
a wrong `runSpeed`, a wrong dash distance, a wrong decay rate, a relative import, a duplicate name,
a stray `renderer.render`, a moved import map and a stale artifact each fail them.

## Notes

- `.nullrouter/` is git-ignored, so the score SVG is copied into this folder to keep the source
  data with the report. The phase-2 spec is likewise out of the repository
  (`.nullrouter/specs/spec-e58e33.md`); `SPEC.md` remains the design record for the room and the
  game, and carries one changelog row for this phase.
- **The build landed as one commit.** Goals 4 to 10 were in the working tree when the phase was
  written up; they were committed afterwards, in phase 1's order: the build, the assets, the
  chores, this report, and this record.
- **The clip** is `phase-2.mov`, 81 MB, in this folder and in the report commit. The fixed-shot
  comparison of Bright and Gloom was judged in the browser at the user's own camera (fov 40,
  16 m), which is not the shipped default (59, 19 m); take any later capture at one or the other
  and say which.
- **Frame rate.** The user reads about 55 fps at their view. That sits inside the step budget's
  dead band (50–58), so the march holds the full 24 steps and returns nothing; at 60 Hz it means
  roughly one frame in twelve is missed. The heaviest items are the atmosphere march (~50M
  fetches at 1080p) and the separable tilt-shift (two half-size draws over ~60% of the frame).
- **Cost of the lab is paid every frame.** Bloom and tilt-shift each cost two draws; the chain is
  eight draws per frame against phase 1's one. The readout now shows it.
- The sessions ledger is closed: `s02` books **$2.02 against a $1.00 cap**, 1,014 turns, **8
  delivered** at $0.25 each and **8 carried**, verdict `overrun`. The spend is split $1.73 on the
  main model and $0.29 on escalation, 14% of the total against a 25% soft cap. The score's own
  table is rounded in source, so it reads $2.03 in one place and $2.02 in the other; the ledger
  takes $2.02, the figure the headline uses. `sessions/index.md` carries both sessions and a
  $2.95 total.
- Unchanged and still deferred: lighting a surface *from* a beam is M7 work; the pillars' visible
  faces point away from the brazier, so they stay dark in the orange; block, jump and parry are
  bound but have no move (M5).

## Assets

The room texture set arrived after the phase closed and is committed here, unused. Nothing in
`src/` reads it yet: the room is still `render/primitives.js` and flat palette colours.

| File | Size | What it is | Measured |
| --- | --- | --- | --- |
| `room/floor/floor.png` | 1024² RGB | one 2×2 m floor tile | wraps continuously — the edge columns are identical — but carries a border vignette, 42 of 255 at the rim against 61 at the centre, so tiling reads as a grid. Random 90° rotation per tile breaks the repetition the vignette otherwise betrays |
| `room/wall/wall_bricks.png` | 1024×779 RGB | wall bodies | seamless both ways: 2.31 across the left/right wrap against 2.52 interior, 2.73 top/bottom against 2.27 |
| `room/wall/wall_trim.png` | 764×1024 RGB | repeats horizontally; its top band caps each wall | band is rows 0–191 of 1024, 18.7% of the height: cap `#606064` to row 122, shadow gap to 139, brass strip `#614D33` to 191, brick body `#35373B` below |
| `room/banner/banner.png` | 650×1024 RGBA | cloth on a 1×3 m plane | 56% opaque, content reaches every edge; aspect 0.635 against the plane's 0.333, so mapping it straight stretches it 1.9× across |
| `room/{brazier,gate_arch,pillar_broken,rubble}/*.png` | 1024² RGB ×4 | orthographic front, back, right and top views | flat `#838383` background, zero variance, no alpha — needs keying or a mask, not a plain billboard |
| `ground/` (5.5M), `nature/` (4.4M), `Fantasy Ruins Prop Orthographic Asset Sheet.png` | | for later | outside the room |

**Coals stay paler than the hero.** The brazier's hottest 0.5% reads `#E6B876`, and the constraint
is that it stays paler gold than Player 1's amber `#FF9A3C` — more green and more blue at the same
red. `CFG.lights.brazierColor` `#FFB066` already satisfies it, B 102 and G 176 against the amber's
60 and 154; a texture-driven coal should face the same test rather than be sampled blindly.

## Commits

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

The first three are cut at goal boundaries; `c6d92bd` carries goals 4 to 10 in one piece, because
they were built in a single stretch and never separated cleanly. `fbe4fe9` is the room texture set,
committed unused. `13bf418` holds the browser's settings export and the session ledger, and
`17aad20` closes it — the spend, the eight delivered items and the eight carried forward.

`64eea89` (settings export) and `ce92ead` (phase-1 video) landed between phase 1's close and this
phase's first goal, and belong to the phase-1 record.
