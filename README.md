# MapCtrl

A real-time, top-down, Hades-style co-op action game for 1–2 players, built one test room at a
time in three.js until movement and combat feel right. The room runs in a browser with no
install; `index.html` is generated from the ES modules in `src/`.

| | |
| --- | --- |
| Spec (source of truth) | [`SPEC.md`](./SPEC.md) |
| Phase index | [`reports/README.md`](./reports/README.md) |
| Latest phase | [Phase 7 — The reference look, the island kit and a melee Vagrant](./reports/phase-7/) |
| Scene | `index.html` — generated, do not edit |
| Status | Phase 7 (the hub matched to the reference sheet, the island kit modelled in Tripo, and Vagrant melee-only with a Tripo model, Mixamo rig and clips) closed for report on 2026-10-27 — a Claude Code + Opus session, no score and no ledger. M1, M2, M3 and the environment half of M6 built; Vagrant's model (M6b) in; enemies (M4) not started. |

## Milestones

```mermaid
flowchart LR
  M1["M1 room, camera, movement<br/>done"] --> M3["M3 attacks and hit feel<br/>done"]
  M3 --> M2["M2 Look lab<br/>done"]
  M2 --> M6a["M6a environment models<br/>done, phases 3b and 4"]
  M6a --> M6b["M6b character models and animation<br/>next"]
  M6b --> M4["M4 enemies and hazards<br/>not started"]
  M4 --> M5["M5 heroes, co-op, moves"]
  M5 --> M7["M7 effects and final look"]
```

M3 was built before M2 so combat could be felt first, and M2 followed with the frame-rate /
draw-call readout and the screenshot button it had been parked with. After M2 the models came
first: the environment for the main scene, then the characters. Enemy work waits until the
characters are in. Per-milestone checks live in
[the build plan](./SPEC.md#test-scene-build-plan).

## Run

```bash
python3 -m http.server   # scene, from the project root so assets/ resolves (or npx serve .)
node build.mjs           # rebuild index.html from src/ + index.template.html
```

Open the printed URL rather than the file directly — browsers block model loading from
`file://`, and the arena is built from `assets/mapctrl_kit.glb` at run time. The lab's Room
control switches back to the placeholder room; Camera → Yaw turns the view. Drop a GLB into `assets/<character>/` and the scene picks it up on reload;
otherwise each character uses its placeholder body.

## Controls

| Action | Player 1 | Player 2 | Gamepad |
| --- | --- | --- | --- |
| Move | WASD | Arrow keys | Left stick |
| Walk / run | default / hold Shift | hold Shift | stick past 85% |
| Aim | mouse | — | Right stick |
| Pulse gun | hold left click | J | X / Square |
| Charged bolt | hold E or right click | L or K | B / Circle |
| Roll | Space | Numpad 0 | A / Cross |
| Jump | C | Numpad Enter | RB |
| Block | Q or U | Numpad 4 | LB |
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
  combat/             move framework, moveset, resolve; the machine gun and the charged bolt
  core/               devices, input, aim, time, hitstop, settings, patch, fps
  lights/             key, fill and brazier from the panel; day/night and its sky curve
  render/             toon and outline materials, primitives, stage, xray
    passes/           post chain: atmosphere (fog and the smoke volume), bloom, tilt-shift, grade
    post.js           the chain's order; the only canvas writer
    smokePlan.js      the smoke field and its stride, in plain numbers
    smokeStir.js      the mass-and-velocity grid that makes smoke move
  shaders/            slash, dust, outline GLSL
  ui/                 panel, fields, presets, lab, hud
  vfx/                bolts, the charge wind, glow, dust, damage numbers, flash
  world/              kit loader, layout and room; ground, grass, wind, portal, collision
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
| 4 | Kit in the game: the 3b environment as one GLB built into the arena, camera yaw | [report](./reports/phase-4/) | [commits](./reports/README.md#phase-4) |
| 5 | The playable pass: machine gun and roll, charged bolt, smoke as a moving volume, wind, portal, ground and sky | [report](./reports/phase-5/) | [commits](./reports/README.md#phase-5) |
| 6 | The hub scene: mountaintop ground, cliff, depths, grass and flowers, trees and bushes, rocks, walls, gate, path | [report](./reports/phase-6/) · [delivery](./HUB_CHANGES.md) | [commits](./reports/README.md#phase-6) |
| 7 | The hub matched to the reference sheet, the island kit in Tripo, Vagrant melee-only with a rigged Mixamo-animated model (Claude Code + Opus, report only) | [report](./reports/phase-7/) | [commits](./reports/README.md#phase-7) |

## Notes

- `index.html` is generated and committed so the scene opens without a build step; edit
  `src/`, then run `node build.mjs`, which also aborts on duplicate top-level names.
- `.nullrouter/` (session memory, score data) is git-ignored; anything a report needs from it
  is copied into that phase's folder under `reports/`.
- Closing a phase means the score, the report, the session ledger in `sessions/` and these docs
  together; the checklist is in [`reports/README.md`](./reports/README.md#layout).
- Phase 5 is scored: $11.46 over 1,627 turns, 148.6M tokens, 14 delivered at $0.82 each. The
  ledger row `s05` is closed and the commit list is what is left. Its cost data, what each system
  costs to run, is in [`reports/phase-5/costs.json`](./reports/phase-5/costs.json); the money is
  in the ledger, [`sessions/data/s05.json`](./sessions/data/s05.json), not in both.
- Every phase's score card uses the new, easier-to-read layout designed in nullrouter during phase
  4. The phase 1–3 cards were redrawn from their original figures by
  `.nullrouter/tools/score_card.py`; only the design changed.
- Models: phases 3 and 4 ran on `claude-opus-5-5` for its asset work. Phase 5 was the first try at
  moving technical execution to `deepseek-v4.1-flash`; it took 29% of the spend, and opus still
  carried 71%, part of that the user's own Opus pass on the look and effects.
- `origin/main` still holds the original Phaser scaffold `7fa25f7`; the local history is
  unrelated and the force-push that would replace it has not been run.
