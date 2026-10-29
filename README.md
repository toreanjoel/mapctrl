# MapCtrl

A real-time, top-down, Hades-style co-op action game for 1–2 players, built one test room at a
time in three.js until movement and combat feel right. The room runs in a browser with no
install; `index.html` is generated from the ES modules in `src/`.

| | |
| --- | --- |
| Spec (source of truth) | [`SPEC.md`](./SPEC.md) |
| Phase index | [`reports/README.md`](./reports/README.md) |
| Latest phase | [Phase 8 — The feel pass](./reports/phase-8/) · [video](./reports/phase-8/phase-8.mov) |
| Scene | `index.html` — generated, do not edit |
| Status | Phase 8 (the feel pass: fixed 60 Hz tick, per-body hitstop, a three-cut combo, the roll, a held-attack string, a right-button guard, a tuning lab and a verify suite) closed for report on 2026-10-29 — scored $26.87 over 421 turns, 16 delivered at $1.68, ledger `s08` `overrun`. M1, M2, M3, M6a and M6b built; M3 re-tuned; M4 started with the Creep. |

## Milestones

```mermaid
flowchart LR
  M1["M1 room, camera, movement<br/>done"] --> M3["M3 attacks and hit feel<br/>done"]
  M3 --> M2["M2 Look lab<br/>done"]
  M3 -.-> F["Feel pass<br/>phase 8, M3 re-tuned"]
  M2 --> M6a["M6a environment models<br/>done, phases 3b and 4"]
  M6a --> M6b["M6b character models and animation<br/>done, phases 6 and 7"]
  M6b --> M4["M4 enemies and hazards<br/>started: one Creep"]
  M4 --> M5["M5 heroes, co-op, moves"]
  M5 --> M7["M7 effects and final look"]
```

M3 was built before M2 so combat could be felt first, and M2 followed with the frame-rate /
draw-call readout and the screenshot button it had been parked with. After M2 the models came
first: the environment for the main scene, then the characters. M4 opened in phase 7 with the
Creep, the first enemy in the room; traps, hazards and the full attack telegraph are still to
come. Per-milestone checks live in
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
| Cuts | click left (two openers in random order, then the finisher) | Numpad 1 | X / Square |
| String | hold left, or K | Numpad 2 | Y / Triangle |
| Guard | hold right, or Q / U | Numpad 4 | LB |
| Roll | Space | Numpad 0 | A / Cross |
| A/B feel preset | B | | |
| Hide panel | `` ` `` | | |

Every number behind these binds is a slider in the panel, and the whole state saves to
localStorage plus JSON export/import. A press starts a cut; holding the attack key 18 ticks throws the
string after it, and the guard is up for as long as the right button is held.

## Layout

```
SPEC.md               the spec, exported as Markdown
index.html            generated bundle, committed
index.template.html   page shell, styles, import map
build.mjs             joins src/ + template into index.html
src/                  ES modules, all tunables in config.js
  assets/             model paths and the GLB loader seam
  camera/             rig, follow, free-fly, punch and shake
  characters/         hero body, Vagrant stats, the Creep's model and clips
  combat/             move runner, moveset, resolve, reactions; the dummies and the Creeps
  feel/               the Snappy and Original feel presets
  debug/              feel overlay, meters, time control (pause, step, slow-mo)
  core/               devices, input, aim, fixed tick, body clocks, hitstop, settings, patch, fps
  lights/             key, fill and brazier from the panel; day/night and its sky curve
  render/             toon and outline materials, primitives, stage, xray
    passes/           post chain: atmosphere (fog and the smoke volume), bloom, tilt-shift, grade
    post.js           the chain's order; the only canvas writer
    smokePlan.js      the smoke field and its stride, in plain numbers
    smokeStir.js      the mass-and-velocity grid that makes smoke move
  shaders/            slash, dust, outline GLSL
  ui/                 panel, fields, presets, lab, hud
  vfx/                bolts, the charge wind, glow, dust, damage numbers, flash, blade trail
  world/              kit loader, layout and room; ground, grass, wind, portal, collision
assets/<character>/   reference views, then models; assets/room/ for props; assets/creep/ for the enemy
                      (manifest.json says what the files must be, creep-assets-check.py checks them)
tests/feel/           verify (28 checks), playtest, measure, results/ (baseline, after), strips/
reports/phase-N/       one folder per phase: report and its score data
sessions/             the capped-session ledger: index.md and data/sNN.json
FEEL_RESEARCH.md      feel pass: sources and target numbers
FEEL_NOTES.md         feel pass: step-by-step notes, before/after, animation shopping list
TUNING_GUIDE.md       every feel knob and where it lives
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
| 6 | The hub scene: generated from seeds, then matched to the reference sheet with a Tripo island kit; Vagrant melee-only with a rigged, Mixamo-animated model | [report](./reports/phase-6/) · [video](./reports/phase-6/phase-6.mov) | [commits](./reports/README.md#phase-6) |
| 7 | One Creep: the Tripo stone golem, auto-rigged in Mixamo with five clips, fought in the hub — aggro, leash, heavy-only flinch, death and respawn; enemies part the grass and shove the smoke | [report](./reports/phase-7/) · [video](./reports/phase-7/phase-7.mov) | [commits](./reports/README.md#phase-7) |
| 8 | The feel pass: fixed 60 Hz tick, per-body hitstop, moves as data, a three-cut combo that blends, roll through enemies, string on a held attack, a one-arm guard, tuning lab and verify suite | [report](./reports/phase-8/) · [video](./reports/phase-8/phase-8.mov) | [commits](./reports/README.md#phase-8) |

## Notes

- `index.html` is generated and committed so the scene opens without a build step; edit
  `src/`, then run `node build.mjs`, which also aborts on duplicate top-level names.
- `.nullrouter/` (session memory, score data) is git-ignored; anything a report needs from it
  is copied into that phase's folder under `reports/`.
- Closing a phase means the score, the report, the session ledger in `sessions/` and these docs
  together; the checklist is in [`reports/README.md`](./reports/README.md#layout).
- Phase 8 is scored: $26.87 over 421 turns, 62.2M tokens, 16 delivered at $1.68 each, ledger `s08`
  `overrun` ([score](./reports/phase-8/score-0939f263.svg)). It ran entirely on Opus, on the `feel-pass`
  branch, and cost the most of any phase: one long conversation where cache reads were 45% of the spend.
  Clips are only retimed, held or stepped in-engine (no Blender); new ones come from a separate Tripo/Mixamo
  session, listed in [`FEEL_NOTES.md`](./FEEL_NOTES.md).
- Phase 7 is scored: $5.43 over 416 turns, 31.0M tokens, 11 delivered at $0.49 each, ledger `s07`
  `hit` ([score](./reports/phase-7/score-7dfc2755.svg)). The Creep's model and clips are the first
  character assets fetched from Tripo and Mixamo rather than built in the repo:
  [`assets/creep/`](./assets/creep/) holds them and the manifest that says what they must be.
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
- `origin/main` now carries this history, phase 8 included (`feel-pass` fast-forwarded into `main`).
  It was earlier fast-forwarded from `eef7a9a` to `f114475` (phase 7), so the
  original Phaser scaffold `7fa25f7` is no longer on the branch. `backup/phase3-coauthored` keeps the older
  local line.
