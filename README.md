# MapCtrl

A real-time, top-down, Hades-style co-op action game for 1–2 players, built one test room at a
time in three.js until movement and combat feel right. The room runs in a browser with no
install; `index.html` is generated from the ES modules in `src/`.

| | |
| --- | --- |
| Spec (source of truth) | [`SPEC.md`](./SPEC.md) |
| Phase index | [`reports/README.md`](./reports/README.md) |
| Latest phase | [Phase 3 — Models](./reports/phase-3/) |
| Scene | `index.html` — generated, do not edit |
| Status | Phase 3b (environment models) scored; 3a (characters) not started. M1, M2 and M3 built; M4 is next. |

## Milestones

```mermaid
flowchart LR
  M1["M1 room, camera, movement<br/>done"] --> M3["M3 attacks and hit feel<br/>done"]
  M3 --> M2["M2 Look lab<br/>done"]
  M2 --> M4["M4 enemies and hazards<br/>next"]
  M4 --> M5["M5 heroes, co-op, moves"]
  M5 --> M6["M6 models and animation"]
  M6 --> M7["M7 effects and final look"]
```

M3 was built before M2 so combat could be felt first, and M2 followed with the frame-rate /
draw-call readout and the screenshot button it had been parked with. Per-milestone checks live in
[the build plan](./SPEC.md#test-scene-build-plan).

## Run

```bash
npx serve .          # scene, from the project root so assets/ resolves
node build.mjs       # rebuild index.html from src/ + index.template.html
```

Open the printed URL rather than the file directly — browsers block model loading from
`file://`. Drop a GLB into `assets/<character>/` and the scene picks it up on reload;
otherwise each character uses its placeholder body.

## Controls

| Action | Player 1 | Player 2 | Gamepad |
| --- | --- | --- | --- |
| Move | WASD | Arrow keys | Left stick |
| Walk / run | default / hold Shift | hold Shift | stick past 85% |
| Aim | mouse | — | Right stick |
| Attack | left click, hold for heavy | — | X / Square |
| Dash-strike | right click | — | Y / Triangle |
| Dash | Space | Numpad 0 | A / Cross |
| Jump | C | Numpad Enter | RB |
| Block | U | Numpad 4 | LB |
| Hide panel | `` ` `` | | |

Every number behind these binds is a slider in the panel, and the whole state saves to
localStorage plus JSON export/import.

## Layout

```
SPEC.md               the spec, exported as Markdown
index.html            generated bundle, committed
index.template.html   page shell, styles, import map
build.mjs             joins src/ + template into index.html
src/                  ES modules, all tunables in config.js
  assets/             model paths and the GLB loader seam
  camera/             rig, follow, free-fly
  characters/         hero body, Vagrant stats
  combat/             move framework, moveset, hitboxes, resolve
  core/               devices, input, aim, time, hitstop, settings, patch, fps
  lights/             key, fill and brazier, all live from the panel
  render/             toon and outline materials, primitives, stage
    passes/           post chain: atmosphere, bloom, tilt-shift, grade
    post.js           the chain's order; the only canvas writer
  shaders/            slash, dust, outline GLSL
  ui/                 panel, fields, presets, lab, hud
  vfx/                slashes, dust, damage numbers, flash
  world/              room, collision
assets/<character>/   reference views, then models; assets/room/ for props
reports/phase-N/       one folder per phase: report and its score data
```

## Phases

Each phase ends with a report and a commit list. [`reports/README.md`](./reports/README.md) is
the index: one entry per phase, with its commits and the state the phase closed in.

| Phase | What it built | Report | End of phase |
| --- | --- | --- | --- |
| 1 | M1 scene, M3 combat and hit feel, mouse aim | [report](./reports/phase-1/) | [commits](./reports/README.md#phase-1) |
| 2 | M2 Look lab: post chain, atmosphere, bloom, tilt-shift, grade, panel and presets | [report](./reports/phase-2/) | [commits](./reports/README.md#phase-2) |
| 3 | Models: 3b environment in Blender (nature, ground, room); 3a characters to come | [report](./reports/phase-3/) | [commits](./reports/README.md#phase-3) |

## Notes

- `index.html` is generated and committed so the scene opens without a build step; edit
  `src/`, then run `node build.mjs`, which also aborts on duplicate top-level names.
- `.nullrouter/` (session memory, score data) is git-ignored; anything a report needs from it
  is copied into that phase's folder under `reports/`.
- `origin/main` still holds the original Phaser scaffold `7fa25f7`; the local history is
  unrelated and the force-push that would replace it has not been run.
