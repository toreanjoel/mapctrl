# Phase 3 — Models

[Phase index](../README.md#phase-3) · [Project README](../../README.md) · [Spec](../../SPEC.md) · Status: 3b scored 2026-10-23; 3a open

| | |
| --- | --- |
| Project | mapctrl (`nullhaven`) |
| Phase | 3 — 3D models, in two parts: **3a characters** and **3b everything else** |
| Branch | `main` |
| Session | `s03` — phase 3b only; 3a has no spend yet |
| Score recorded | 2026-10-23, by nullrouter |
| Score source | [`score-82e93b0c.svg`](./score-82e93b0c.svg) |

Phase 3 is split in two because the two halves use different tools and will be scored apart.
3b, the environment, is the part built so far. It is booked as the third session, `s03`.

![Showcase](./showcase.png)

![Showcase, isometric](./showcase-iso.png)

*The asset lineup: every non-character asset side by side along a path made of the six ground
tiles. Room pieces in front, nature behind. Front and isometric views, rendered in Blender, EEVEE, 1920×1080.*

## 3a — Characters

Not started. No character has been modelled in Blender, on purpose.

- **Plan:** Tripo for the character models and their animations. Rigging still to be looked at.
- **Not used yet:** Tripo has not been run on anything in this project.
- **Characters in scope:** `binder`, `creep`, `vagrant`, `warden`.

## 3b — Everything else

Every non-character asset, drawn as geometry in Blender from the painted reference views.
Blender is the export source for all non-character game assets.

### How it was made

- **Harness:** nullrouter in **non-spec mode** — plain execution mode, no goal-by-goal spec as in
  phases 1 and 2.
- **Blender bridge:** MCP for Blender drove a live
  Blender session: Python run in the scene, then renders looked at to compare against the refs.
  Thank you to its creator — the whole environment set was built through it.
- **Machine:** Blender ran on a second machine, not the one running the harness:

| | |
| --- | --- |
| CPU | AMD Ryzen 9 7945HX |
| Memory | 96 GB |
| GPU | AMD Radeon RX 7900 XTX |

### What was built

| Group | Assets | Notes |
| --- | --- | --- |
| Nature | tree, dead tree, reeds, bush, log and stump, boulders | dead tree is one 3,610-face mesh, 6.3 m, matched to front and top refs |
| Ground | cobblestone, dirt, grass, gravel, moss, mud | 2×2 m tiles that wrap at the edges, toon materials |
| Room props | broken pillar, brazier, banner, gate arch, rubble | each matched to its front, back, right and top refs |
| Room surfaces | floor flagstones, wall bricks, wall trim | 2×2 m wrapping tiles; the trim carries the cap stones and brass band |

The six ground tiles also exist as seamless 1024 px images with height and normal maps in
`assets/ground/tiled/`, made from the painted refs by `.nullrouter/tools/ground_tiles.py`.

### Fixed on the way

| Found | Fix |
| --- | --- |
| Pillar's brass band sat on the floor; three rocks 60 m away | band raised to 0.9 m with its plate; rocks reparented in place |
| Brazier pale tan, coals white and inside the bowl | dark bronze, orange embers heaped above the rim, rivets added |
| Banner carried a horns-and-skull emblem the ref does not have | diamond, disc and spikes from the ref, cream border on the point |
| Gate arch a flat fan over plain brick stacks | rebuilt: side walls, stepped piers with brass plates, brass-lined arch, keystone |
| Floor was four square slabs | irregular flagstones over dark grout, with pebbles |
| Wall and trim bricks hidden behind their backing; trim offset 56 m | bricks brought forward and rebuilt in courses; trim moved back |

### Still open

- Ground tile look not yet signed off.
- Floor slabs have no cracks; wall bricks have no moss.
- Per-asset render views and the tile colour and height textures are not exported yet.
- None of it is in the game: `src/world/room.js` still builds the floor from flat boxes.
  *Done in [phase 4](../phase-4/), which builds the arena from the exported kit.*

### To change next time

- **Raise the MCP step limits.** Long Blender runs hit the per-call step limit and the overall
  step limit; one call dropped the connection mid-run. Both need raising before 3a.

## Score

3b only. 3a has not started and has no spend.

| Metric | Value |
| --- | --- |
| Total cost | **$8.72** |
| Tokens | 23.4M |
| Turns | 241 |
| Read per written | 108:1 |
| Cost per M output | $40.73 |
| Cost per 100 lines | $8.15 |

### Against phases 1 and 2

| | Phase 1 | Phase 2 | Phase 3b |
| --- | --- | --- | --- |
| Total | $0.93 | $2.02 | **$8.72** |
| Tokens | 17.0M | 56.3M | 23.4M |
| Turns | 366 | 1,014 | 241 |
| Read per written | 50:1 | 77:1 | 108:1 |
| Cost per M output | $2.81 | $2.80 | $40.73 |
| Cost per turn | $0.0025 | $0.0020 | $0.036 |
| Shipped | 6 items | 10 goals | 11 items |

Fewer tokens than phase 2 cost four times as much, because the model changed: phases 1 and 2 ran
almost entirely on `deepseek-v4.1-flash` through the spec loop, and 3b ran on `claude-opus-5-5`
in non-spec mode, chosen on purpose for visual work. Read per written is the highest yet — most
turns read a rendered image back to compare against a reference. Cost per 100 lines means little
here: the output is geometry in a live Blender session, not lines in the repository.

### Where the money went

| Bucket | Cost |
| --- | --- |
| Cache reads | $3.59 |
| Output | $2.62 |
| New context | $1.73 |
| Compactions | $0.62 |
| Model switches | $0.13 |
| Uncached input | $0.03 |
| **Total** | **$8.72** |

### Which models

| Model | Calls | Cost |
| --- | --- | --- |
| `claude-opus-5-5` | — | $8.39 |
| `ollama/deepseek-v4.1-flash` | 101 | $0.19 |
| `claude-sonnet-5-5` | — | $0.14 |

Priced at list prices; subscription and nullrouter per-call records. As before, the 101 is a bare
count after the model name in the source; read it as calls.

### Ledger

`s03` books **$8.72 against a $1.00 cap**, 241 turns, **11 delivered** at $0.79 each and **6
carried**, verdict `overrun`. Escalation — everything off the main model — is $0.33, 4% of the
spend against the 25% soft cap. The $1.00 cap was sized for the spec loop on a flash model; it
was kept so the row compares with `s01` and `s02`, not because it fit this run.
`sessions/index.md` now carries three sessions and an $11.67 total.

## Snapshot checklist

For the end-of-phase snapshot:

- [x] `showcase.png` and `showcase-iso.png` (1920×1080, cameras `SC_cam` and `SC_iso` in the
      `Showcase` scene) are in this folder.
- [ ] Save the `.blend`. The showcase is the scene named `Showcase`; F12 re-renders it.
- [x] Score taken, SVG copied here, tables filled.
- [x] `s03` in `sessions/index.md`; phase row in `reports/README.md`.
- [x] Commits listed below.

## Commits

| Commit | Subject | Files |
| --- | --- | --- |
| `7951df5` | chore: add the seamless ground tiles | 18, binaries |
| `5cb2aa9` | chore: book session s03 | 2, +72 −2 |
| `767f794` | docs: add the phase 3 report | 7, +203 −2 |

The record commit after these fills in this table, so it is named in the commit after it.
