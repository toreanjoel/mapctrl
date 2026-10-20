# Phase 1 — build report

[Phase index](../README.md#phase-1) · [Project README](../../README.md) · [Spec](../../SPEC.md) · Status: closed

| | |
| --- | --- |
| Project | mapctrl (`nullhaven`) |
| Phase | 1 — test scene, combat, mouse aim |
| Commit | `ff1452ac2849701fbeae275612393ec2b3cf825c` (`ff1452a`) |
| Branch | `main` (first commit; Phaser scaffold discarded, not yet pushed) |
| Score recorded | 2026-10-20, by nullrouter |
| Score source | [`score-f2d0bcef.svg`](./score-f2d0bcef.svg) |

## Score

| Metric | Value |
| --- | --- |
| Total cost | **$0.93** |
| Tokens | 17.0M |
| Turns | 366 |
| Read per written | 50:1 |
| Cost per M output | $2.81 |
| Cost per 100 lines | $0.01 |

### Where the money went

| Bucket | Cost |
| --- | --- |
| Output | $0.41 |
| Uncached input | $0.18 |
| Cache reads | $0.17 |
| Model switches | $0.16 |
| **Total (rounded in source)** | **$0.92 / $0.93** |

### Which models

| Model | Calls | Cost |
| --- | --- | --- |
| `ollama/deepseek-v4.1-flash` | 101 | $0.74 |
| `claude-opus-5-5` | — | $0.19 |

Priced at list prices; subscription and nullrouter per-call records.

> The 101 is recorded in the source as a bare count after the model name
> (`ollama/deepseek-v4.1-flash:101`); read it as calls, not turns — the
> source labels only the 366 as turns.

## Scope delivered

Phase 1 tracked the spec ahead of its own milestone order: M1 was built and
approved, M2 (Look lab) was **deferred**, M3 (combat) was pulled forward, and
the mouse-aim layer was added on top of it.

- **M1 — scene.** Toon room 24×16 on a 2 m grid with a 4 m gate, follow camera
  at 16 m / 55°, constant 2.5 px outlines, hero locomotion (walk 3.6 / run 7
  m/s, dash, jump), collapsible lab panel with live sliders.
- **Lab.** Camera group (pitch, FOV, distance, lag, look-ahead, ortho, free-fly),
  Time group (10/25/50/100%), presets with A/B keys, JSON import/export to file,
  settings persisted to local storage and restored at boot, Reset to spec.
- **Aim.** Cursor projected onto the floor, reticle in team colour, aim assist
  0–30°, turn-toward sweep instead of snap, dash direction from held input with
  cursor only as fallback, gamepad right stick.
- **M3 — combat.** Move runner with frame data, full Vagrant moveset (light
  1–2–3, heavy, dash-strike), hitstop, camera shake, damage numbers, wobble,
  dummies with an armoured variant, DPS readout, Combat feel group, attacks
  master toggle.
- **Footwork during attacks.** Attacks no longer root the hero: the held
  direction carries him through startup, active and recovery at the new
  `combat.attackMove` scale (default 1 = full walk/run speed, 0 = the old
  rooted feel), and starting a move no longer zeroes momentum, so the scripted
  travel adds on top of whatever the player is already doing. Dash is excluded
  because its travel is its whole movement. Slider under Combat feel; recorded
  in the spec's movement rules and changelog.
- **VFX.** Single-pass slash ribbon across the full arc, flat soft dust quads
  for the dash, sword rest pose moved in front of the body.

## Repository

| | |
| --- | --- |
| Files in commit | 76 |
| Insertions | 8,060 |
| `src/` | 44 ES modules, 3,329 lines |
| `SPEC.md` | 580 lines |
| `build.mjs` | 68 lines (bundles + duplicate-symbol guard) |
| `index.template.html` | 210 lines |
| `index.html` | 3,481 lines, generated, committed |
| `assets/` | 7.9 MB reference PNGs |

Largest modules: `ui/` 675 lines, `core/` 579, `characters/` 331, `vfx/` 290,
`combat/` 281, `camera/` 234, `render/` 224, `world/` 192, `shaders/` 91,
`lights/` 25, `assets/` 31, root (`main.js`, `config.js`) 376.

## Notes

- The Phaser commit `7fa25f7` on `origin/main` is still present on GitHub and
  untouched; the local commit is unrelated history. Pushing replaces it only
  with `--force`, which was agreed but not yet run.
- `.nullrouter/` is git-ignored, so the score SVG is copied into this folder to
  keep the source data with the report.
- Cost per 100 lines ($0.01) is as recorded by the scorer; the scorer's line
  base is not documented, so it is reported rather than recomputed.
- Movement during attacks departs from the spec's Death's Door "committed
  attacks" feel reference. It is a lab scale rather than a fixed rule, so the
  earlier rooted feel is one slider away (`attackMove: 0`).

## Commits

| Commit | Subject | Files |
| --- | --- | --- |
| `ff1452a` | feat: phase 1 — M1 scene, M3 combat, mouse aim | 76, +8,060 |
| `902e349` | docs: phase 1 cost report with build commit | 2, +94 |
| `cb2acf4` | docs: README and phase index | 3, +166 |
| `8c858a5` | docs: one folder per phase in reports/ | 4, +32 |
| `6b87bb7` | feat: keep the hero moving during attacks | 6, +41 |

This report is written against `ff1452a` and committed in `902e349`. `cb2acf4` added the root
README and the phase index. `8c858a5` moved this report to `reports/phase-1/README.md` with its
score SVG alongside; the commit that follows it records that hash. Full list in
[the phase index](../README.md#phase-1-commits).

`6b87bb7` came after the phase closed: attacks no longer root the hero, and the scale is a
Combat feel slider. It is recorded by the commit that follows it.

