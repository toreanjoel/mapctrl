# Phase 8 — The feel pass

[Phase index](../README.md#phase-8) · [Project README](../../README.md) · [Spec](../../SPEC.md) · Status: closed
for report, 2026-10-29

| | |
| --- | --- |
| Project | mapctrl (`nullhaven`) |
| Phase | 8, the feel pass: the Vagrant's movement, combo, roll, string and guard, and the hit feedback, rebuilt on a fixed tick and tuned in play |
| Branch | `feel-pass` |
| Scored | $26.87 · 62.2M tokens · 421 turns · 16 delivered at $1.68 each. [Source](./score-0939f263.svg) |
| Ledger | [`s08`](../../sessions/index.md) — `overrun`, closed |
| Video | [`phase-8.mov`](./phase-8.mov) — the feel pass in play, 74 MB |
| Checks | `build` 118 modules · `verify` 28/28 · `playtest` no errors |
| Snapshot | `score-0939f263.svg` |

Phase 8 made the fight feel right instead of adding to it. The simulation now runs on a fixed 60 Hz tick
that each body counts on its own clock, so a hit freezes only the two bodies in it. Every move is a block of
data played by one runner. The combo, roll, string and guard were then reworked one request at a time while
the user played. The work ran as eight steps of its own (0 to 7, in [`FEEL_NOTES.md`](../../FEEL_NOTES.md));
this report is the whole of it as one project phase.

## What changed

```mermaid
flowchart LR
  T["Fixed 60 Hz tick<br/>verified at 60 / 120 / 144"] --> C["Per-body clocks<br/>hitstop freezes attacker + target"]
  C --> M["Moves as data<br/>one runner, cancels, buffers"]
  M --> R["Resolver + reactions<br/>enemy reacts on the contact tick"]
  R --> F["Feedback<br/>punch, shake, 2-tick flash"]
  M --> V["Vagrant<br/>3-cut combo · roll · string · guard"]
  F --> L["Tuning lab<br/>timeline, presets, B = Original"]
  V --> L
  L --> Q["verify 28 · playtest · measure"]
```

### The core

| Part | Where | What it does |
| --- | --- | --- |
| Fixed tick | `src/core/fixedStep.js` | 60 Hz simulation at any refresh rate; the drawn frame interpolates between ticks |
| Body clocks | `src/core/bodyTime.js`, `hitstop.js` | each body counts its own ticks; hitstop holds the attacker and the target, not the world |
| Moves | `src/combat/moves.js`, `moveset.js` | startup / active / recovery in ticks, cancel windows, travel, magnet, lead ticks for overlap |
| Resolver | `src/combat/resolve.js`, `react.js` | hits land through one path; the struck body reacts on the contact tick, knockback after its hitstop |
| Feedback | `src/camera/punch.js`, `src/vfx/flash.js` | camera punch and shake with a screen-shake accessibility slider; flash 2 ticks white, 2 fading |
| Blade trail | `src/vfx/bladeTrail.js`, `src/shaders/bladeTrail.js` | the swipe follows the real blade in the fist, 0.20 s |
| Lab | `src/ui/feelLab.js`, `src/feel/feelPresets.js`, `src/debug/*` | per-move timeline, attack switches, guard group, Snappy and Original presets, overlay and meters |
| Tests | `tests/feel/` | `verify` (28 checks), `playtest`, `measure` with baseline and after results, frame strips |

### The Vagrant, as it plays now

| Action | Input | Numbers |
| --- | --- | --- |
| Run | WASD | 4.98 m/s (was 3.73); stride swing ×1.4, knees ×1.1; strafe 0.95, backpedal 0.80 |
| Combo | click left | horizontal 5/2/12 and overhead 4/2/12 in random order (never the same opener twice running), then the low spin finisher 10/3/20; the next cut starts 6 ticks early and blends out of the last |
| String | hold left 18 ticks | the click's cut, then the string: 22-tick draw, 6 m skip in 5 ticks through enemies (untouchable), release ×2.4 with 12 hitstop and slow-mo |
| Guard | hold right | the sword arm alone lifts the blade flat across the body; stops blows within 150° of the front; 0.45 pace, no sprint |
| Roll | Space | 22 ticks, untouchable 1–12, attack from 16, the held direction; rolls through enemies and out the far side |

Buffers are 10 ticks for an attack and 8 for the roll. The backhand, the lunge and the kick are gone from
the config, lab, HUD, presets and tests. `E` does nothing now.

### Asked for in play

| Asked for | What changed |
| --- | --- |
| Faster, longer run | 3.73 → 4.98 m/s, thighs swing ×1.4 about their mean so the stride covers ~19% more ground |
| Roll through enemies | the roll phases through enemies only; one it ends inside carries it out the far side at roll pace (−2.14 → +1.43 m past a Creep) |
| Better-looking cuts | trail on the real blade; standing cuts use the clip's legs, running cuts keep the run; longer follow-through |
| Three cuts, not five | horizontal + overhead in random order, then the finisher; per-cut on/off switches |
| No snap between cuts | 6-tick overlap with the wind-up spread over lead + startup; a twin clip per cut so a repeat blends into itself. Blade tip rises 1.22 → 2.44 → 1.43 m smoothly |
| Grass and smoke along the skip | gusts every 2 m along the path as well as at the landing |
| String on the left button | hold the attack key 18 ticks; the click's cut still comes out first |
| A block on the right button | the guard: one arm up, blade horizontal, front blows only; the body does not spin while moving with it |

## Checks

| Command | Result |
| --- | --- |
| `node build.mjs` | 118 modules, 943.1 kB |
| `node tests/feel/verify.mjs` | 28/28, no page errors |
| `node tests/feel/playtest.mjs` | roll ×8 directions faced and returned to the cursor; combo on dummy and Creep 6 hits, light1 → end of finisher 91 ticks (1.52 s); roll out of the second cut 1 tick after the press; held string 7 hits down the dummy row; no errors |

The harness renders through software GL, so frame rate can't be judged here; draw calls and time per tick
are the performance numbers (0.64 ms a tick, from 0.74). The before/after table is in
[`FEEL_NOTES.md`](../../FEEL_NOTES.md#before-and-after).

## Score

[Score card](./score-0939f263.svg) · N° 0939F263 · MAPCTRL · BUILD · 2026-10-29 · list prices, subscription.

| | |
| --- | --- |
| Total spend | **$26.87** |
| Tokens | 62.2M · 421 turns |
| Read per written | 151:1 |
| $ per M output | $65.83 |
| $ per 100 lines | $0.23 |
| $ per turn | $0.064 |
| $ per delivered | **$1.68** (16 delivered, 8 carried) |

Where the money went:

| Bucket | Spend | Share |
| --- | --- | --- |
| cache reads | $12.18 | 45% |
| output | $8.03 | 30% |
| new context | $6.65 | 25% |
| uncached input | $0.01 | 0% |

Which models:

| Model | Spend | Share |
| --- | --- | --- |
| `claude-opus-5-5` | $26.86 | 100% |
| `ollama/deepseek-v4.1-flash` | $0.01 | 0% |

### What cost more than it should have

- **One long conversation.** The whole pass ran as a single session, long enough to be summarised at the
  context cap. Every turn re-read a large context, so cache reads are the biggest bucket at 45%, and read
  per written climbed from 93:1 to 151:1.
- **Opus for everything.** The flash model took $0.01. The playtest rounds (run, roll, cuts, string, guard)
  each needed a probe, a change and a re-measure in the built page, all on the expensive model.
- **The clips, not the code.** Most rework was about making Mixamo clips read in-engine without Blender:
  holding and stepping frames, twin clips for blends, a held frame plus a wrist turn for the guard. Each was
  measured with a probe in `.nullrouter/tools/` before it was kept.
- **Cheap by comparison:** removing the backhand, the lunge and the kick, the per-cut switches, and moving
  the string onto a held left button.

## Ledger

`s08` in [`sessions/index.md`](../../sessions/index.md), booked measured at $26.87 over 421 turns and closed
`overrun`.

| Session | Goal | Spend / cap | Turns | $/turn | Delivered | $/delivered | Carried | Verdict | State |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `s08` | phase 8: the feel pass — fixed tick, per-body hitstop, data moves, three-cut combo, roll, string, guard, tuning lab, verify suite | $26.87 / $1.00 | 421 | 0.064 | 16 | $1.68 | 8 | overrun | closed |

Delivered: the fixed tick, per-body clocks and hitstop, moves as data, the resolver and reactions, camera
punch and shake, the flash, the tuning lab and presets, the verify and playtest suites, the faster run, the
roll, the three-cut combo with blending, the blade trail, the travel gusts, the held string, the guard, and
the research notes and tuning guide. Carried: the eight items under **Still open**.

## Still open

- **Strafe and backpedal clips.** Strafing is the hips twisted under the chest, and backpedalling is the run
  in reverse; a 4-way blend wants new clips (the shopping list in `FEEL_NOTES.md`).
- **The foot-slide meter** records nothing for the forward run.
- **The roll clip plays twice as fast** as it was made (22 ticks against 43).
- **The skip uses the old 360 spin clip.** A dash-slash clip is on the shopping list.
- **A blocked Creep swing** stops the blow but the Creep doesn't recoil or stagger.
- **The Creep's shake** is small for a 4.5 m body, and the finisher travels 2.5 m in its wind-up.
- **The right-hand panel's contents** are undecided.
- **Not checked here:** frame rate on a real screen, and the Mixamo licence for commercial use.
- **No Blender.** Clips are retimed, held and stepped in-engine only; new clips come from a separate
  Tripo/Mixamo session.

## Snapshot checklist

- [x] Score card copied from nullrouter into this folder.
- [x] Report written: what was built, checks, score, ledger, still open.
- [x] `s08` booked, logged and closed measured; `sessions/index.md` rendered.
- [x] Phase row in [`reports/README.md`](../README.md#phase-8), and the root README updated (status,
      milestones, phase table, controls, layout).
- [x] `SPEC.md` milestones and changelog updated.
- [x] Video in this folder.
- [x] Checks run: `build`, `verify`, `playtest`.
- [x] Committed and pushed.
- [x] Commit table filled.

## Commits

| Commit | Subject |
| --- | --- |
| `f38e4d4` | feat: the feel pass — fixed tick, per-body hitstop, three-cut combo, roll, string, guard, tuning lab |
| `c4f04c0` | chore: update the system settings |
| `b36126b` | docs: add the phase 8 report, the video, book `s08`, update the docs |

`f38e4d4` carries the code, the rebuilt bundle, the tests and the three feel docs. `b36126b` carries this
report, the video, the ledger row and the phase rows. The commit that fills this table cannot name itself,
since its hash only exists once it lands. All three were made on `feel-pass` and fast-forwarded into `main`.
