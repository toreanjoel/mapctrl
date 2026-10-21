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
```

A new phase adds `phase-N/README.md` and one row to the table below. Anchors `#phase-N` and
`#phase-N-commits` stay stable so old links keep working.

| Phase | Report | Commits | Closed |
| --- | --- | --- | --- |
| [1](#phase-1) | [phase-1/](./phase-1/) | 4 | 2026-10-21 |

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

Not started. **M2 Look lab** — lighting, atmosphere, post-processing, materials.
Plan: [`./phase-2/`](./phase-2/). Report lands at the same path when the phase closes, commits
listed here at that point.
