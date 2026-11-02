# Phase 4 — Kit in the game

[Phase index](../README.md#phase-4) · [Project README](../../README.md) · [Spec](../../SPEC.md) · Status: closed, scored 2026-10-24

| | |
| --- | --- |
| Project | mapctrl (`nullhaven`) |
| Phase | 4 — the phase 3b environment exported as one kit and built into the arena |
| Branch | `main` |
| Session | `s04` |
| Score recorded | 2026-10-24, by nullrouter |
| Score source | [`score-ef7f7685.svg`](./score-ef7f7685.svg) |

Phase 4 gets the models into the game. The Blender environment from phase 3b is exported as one
GLB, and the arena is built from it in place of the flat-box placeholder. This is a first layout
to get real data in; the room will be rearranged later. Characters come next.

[Video: the kit arena in the game](./phase-4.mov)

**Where this sits in the plan.** After M2 the build order changed to models first: the
environment for the main scene (M6a, phase 3b models and this phase), then the characters (M6b,
next). Enemies and hazards (M4) have not started and come after the characters. See the build
order in the [spec](../../SPEC.md#test-scene-build-plan).

## What was built

| Part | What it does |
| --- | --- |
| Kit export | `assets/mapctrl_kit.glb` (14 MB, 20 named pieces) from `assets/mapctrl.blend` with the "MapCtrl Kit" preset |
| Loader | `src/world/kit.js` fetches the GLB once, zeroes each named piece into a template, drops the file's lights and cameras |
| Layout | `src/world/kitLayout.js`: 12 × 8 floor of 2 m tiles, slate centre, cobble lane from the gate to the ledge, grass, moss and gravel at the edges; walls; props; nature |
| Room | `src/world/kitRoom.js` clones every piece at its modelled size (walls 2.6 m, arch 2.65 m) and returns its collision set |
| Collision | `src/world/measure.js` measures boxes from the placed pieces: wall footprints, the arch split around its lane, pillar shafts only (debris is walkable), the fallen pillar as one low box |
| Room switch | `src/world/rooms.js` and a Room control in the lab switch between the kit and the placeholder room, each with its own collision |
| Void edge | `src/world/collide.js` now drops the player off the south ledge and respawns them at the gate |
| Camera yaw | a Yaw slider in the lab's Camera group turns the follow camera (±180° in 15° steps); movement turns with it |

The layout follows a painted reference of the finished arena: arch centred with a banner each
side, three standing pillars and one fallen, a brazier in each corner, nature hugging the walls.
The east and west walls stay full height, where the reference shows them low and broken; that is
left for the rearrange.

## How it was made

- **Harness:** nullrouter, spec mode for the room goal, then plain execution for the fixes and the
  layout.
- **Model:** `claude-opus-5-5`, as in phase 3, picked because of how well it handles asset work.
  From the next phase the technical execution moves to `deepseek-v4.1-flash` as an experiment,
  with Opus kept for asset generation.
- **Score cards:** the nullrouter score cards were hard to read, so they were redesigned in
  nullrouter during this phase. Every phase's card now uses the new layout: phases 1–3 were
  redrawn from their original figures, unchanged. This card shows the booked $5.55; nullrouter's
  live figure for this chat kept growing afterwards with the docs and commits.

## What cost more than it should have

| Issue | What happened | Fix for next time |
| --- | --- | --- |
| Acceptance check | nullrouter joined every backticked name in the acceptance table into one command (`assets/mapctrl_kit.glb && node build.mjs && index.html`), which failed with exit 126 | keep only runnable commands in backticks in the check column |
| Goal in the wrong place | the room goal sat under *Open questions*, so its own test was never found and the run fell back to the table | keep goals under *Goals* |
| Locked sections | stale open questions contradicted the goal, but the sections were locked and could not be unlocked from the TUI or the visual tools; several plan turns went round on it before the spec file was edited by hand | needs an unlock path in nullrouter |
| Pieces missing | the loader skipped any piece with more than one material (it loads as a group, not a mesh), so only the boulders and dead tree showed; the earlier "20/20" was claimed without loading the file | check the real load, not a headless stand-in |
| Syntax slip | a stray brace in the layout edit broke the page (`Illegal return statement`) | syntax-check every edited file before handing back |
| Serving | `npx serve` did not serve here; `python3 -m http.server` did | both now in the README |

## Score

| Metric | Value |
| --- | --- |
| Total cost | **$5.55** |
| Tokens | 16.5M |
| Turns | 212 |
| Read per written | 96:1 |
| Cost per M output | $32.59 |
| Cost per 100 lines | $0.31 |

### Against earlier phases

| | Phase 1 | Phase 2 | Phase 3b | Phase 4 |
| --- | --- | --- | --- | --- |
| Total | $0.93 | $2.02 | $8.72 | **$5.55** |
| Tokens | 17.0M | 56.3M | 23.4M | 16.5M |
| Turns | 366 | 1,014 | 241 | 212 |
| Read per written | 50:1 | 77:1 | 108:1 | 96:1 |
| Cost per M output | $2.81 | $2.80 | $40.73 | $32.59 |
| Cost per turn | $0.0025 | $0.0020 | $0.036 | $0.026 |

Cheaper than 3b and far cheaper per line ($0.31 against $8.15), since the output is code in the
repository rather than geometry in Blender. Still well above phases 1 and 2, which ran on the
flash model. New context is the largest bucket: each spec goal and each reopen starts a fresh
session that reads the project again.

### Where the money went

| Bucket | Cost |
| --- | --- |
| New context | $2.30 |
| Cache reads | $1.61 |
| Output | $1.59 |
| Uncached input | $0.06 |
| **Total** | **$5.55** |

No compactions and no model-switch cost this phase.

### Which models

| Model | Calls | Cost |
| --- | --- | --- |
| `claude-opus-5-5` | — | $5.30 |
| `ollama/deepseek-v4.1-flash` | 101 | $0.25 |

Priced at list prices; subscription and nullrouter per-call records. As before, the 101 is a bare
count after the model name in the source; read it as calls.

### Ledger

`s04` books **$5.55 against a $1.00 cap**, 212 turns, **9 delivered** at $0.62 each and **5
carried**, verdict `overrun`. Escalation — everything off the main model — is $0.25, 5% of the
spend against the 25% soft cap. The $1.00 cap is kept so the row compares with `s01` to `s03`.
`sessions/index.md` now carries four sessions and a $17.22 total, 34 delivered at $0.51 each.

## Still open

- Room layout is a first pass; the rearrange is still to come, including low, broken east and west
  walls like the reference.
- The void fall only drops and respawns; no health loss or knockback (M4, after the characters).
- The 247k-triangle tree is kept as it is unless the frame rate drops; the frame rate with the kit
  has not been measured.
- An old saved lab look can hold the previous brazier colour; Presets → Reset defaults restores
  #FFE2A8.

## Snapshot checklist

- [x] Score taken, SVG copied here, tables filled.
- [x] Video added to this folder (`phase-4.mov`).
- [x] `s04` booked and closed in `sessions/index.md`.
- [x] Phase row and commits in `reports/README.md`.
- [x] Commits listed below.

## Commits

| Commit | Subject | Files |
| --- | --- | --- |
| `4792e03` | chore: add the environment kit | 2, binaries |
| `52b5001` | feat: build the arena from the environment kit | 15, +1,454 −153 |
| `634b0de` | chore: add settings update and book session s04 | 3, +180 −83 |
| `a627f5a` | docs: add the phase 4 report | 7, +235 −19 |

The record commit after these fills in this table, so it is named in the commit after it.
