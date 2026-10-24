# Phase 5 — The playable pass

[Phase index](../README.md#phase-5) · [Project README](../../README.md) · [Spec](../../SPEC.md) · Status: closed, 2026-10-24

| | |
| --- | --- |
| Project | mapctrl (`nullhaven`) |
| Phase | 5 — a gun and a roll, the charged bolt, a smoke volume that moves, wind and sky |
| Branch | `main` |
| Session | `s05`, closed |
| Score recorded | 2026-10-24, taken by the user, recorded here |
| Score source | [`score-d8a195e4.svg`](./score-d8a195e4.svg) |
| Video | [`phase-5.mov`](./phase-5.mov) — 19.7 s, 1920 × 1000 at 60 fps, HEVC, 33 MB |
| Cost data | [`costs.json`](./costs.json) — what each system costs to run, measured. Money is not here: the ledger [`sessions/data/s05.json`](../../sessions/data/s05.json) owns it |

Phase 5 turns the room from a model with a combat prototype in it into the thing the game is
meant to be: something you can play badly and enjoy. The sword is gone. The attack key is now a
machine gun, the alternate key is a charged bolt, the dash is a roll, the smoke is a moving
volume instead of a flat pattern, and the ground, grass, portal, sky and camera all answer it.

The phase is written up here and **scored**: $11.46 for 148.6M tokens over 1,627 turns, the
largest and the most efficient-per-output phase so far. It overran the $1.00 cap tenfold, and the
report says where that went.

[Video: the playable pass in the game](./phase-5.mov)

**Where this sits in the plan.** M6b (characters) is still not started; this pass is the feel
work that M3 and M7 had parked — the shooting, the roll, the effects and the look — done in
place of new milestones rather than inside them. M4 (enemies and hazards) still waits on the
characters. See the build order in the [spec](../../SPEC.md#test-scene-build-plan).

## What was built

### Shooting

| Part | What it does |
| --- | --- |
| Pulse gun | `src/combat/gun.js` and `gunPlan.js`: LMB held fires one pulse every `gun.interval` (0.07 s, 14.3 a second) at `gun.damage` (3). No magazine and no reload — the interval is the only thing between shots, so a held trigger is a stream that never runs dry |
| Pulses, not bullets | each round is a visible pod, `gun.size` 11 cm, flying `gun.speed` 40 m/s over `gun.range` 16 m, with a tracer and a burst where it lands; it can be walked out of, and a miss can be seen to miss |
| Pierce | `gun.pierce` 1 — a pulse stops on the body it hits; raised, it carries on through |
| Charged bolt | the alternate key (E, or the right button) is held to wind up over `combat.charge.time` 0.9 s and released to fire the bolt; power runs from `charge.min` 0.28 at a tap to 1, and speed, size, damage and light all scale with it |
| Bolt | `src/combat/bolts.js`, `boltPlan.js`: 8.9 cm head at full charge at 30 m/s, a real point light, a tracer, a flare, sparks, 3 fragments on a body hit, embers when it runs out of range |
| Light budget | 24 bolts in the pool, 3 carry a light at once, 7 point lights in the whole scene, glow mesh casts no shadow |
| Resolver | both routes go through `combat/resolve.js`; gun hits are damage × 1, bolt hits damage × power |
| One group | the panel's `Shooting` group holds both weapons side by side: the gun's shot, the gun's pulse, the bolt's charge and the bolt's flight, each a labelled half. The bolt's own numbers are sliders for the first time |
| Damage, once | the bolt's damage is `moves.vagrant.shot.damage`, scaled by the charge it was released at, and it is edited in the Shooting group; `Move · Shot` keeps the frames and the step in |
| Damage | the dummy flashes pink (`combat.hitFlash` #FF5FA8) and fades back to its own colour; numbers are bigger (21 px) and pop |

### Movement

| Part | What it does |
| --- | --- |
| Roll | Space: a forward somersault around the hips, 3.8 m over 0.42 s, knees tucked, 0.3 s untouchable, 0.45 s cooldown, 0.2 s wish memory. It replaces the dash |
| Gun pose | the gun is held in the right hand; the arm comes up level while firing and falls back to the carry once the trigger is let go |

### World and effects

| Part | What it does |
| --- | --- |
| Smoke volume | `render/passes/atmosphere.js`, `smokePlan.js`, `smokeStir.js`: 3D value noise at (x, y, z), three octaves, marched front to back in 24 steps so billows have insides; holes cut from the bottom, a lid that rolls with the same field |
| It moves like water | the stir grid holds mass and velocity and advects both — semi-Lagrangian backtrace, drag, viscosity, diffusion, and a slow relax home only at the end. A push takes mass out of its footprint and piles a ridge just outside it |
| Who moves it | bodies walking and rolling, gunfire, bolts, the charge wind, and nothing else. Left alone it does not drift at all |
| Clearing | a walked lane holds 26% of its smoke with a 127% ridge along the edge; 70% is still clear at 6 s and it has fully returned a minute later |
| Charge wind | one steady held vortex on the grass, spiralling in; the tail now curls along the spiral instead of ending in a straight stroke, which is what made the old one look stiff |
| Portal | stands in the north arch, flows and collides, and goes nowhere |
| Room | north wall filled either side of the portal, one wall course at 2.60–2.68 m, a 29 m ground apron each side with grass on it, no gates and no gaps |
| See-through | `render/xray.js`: `xrayMaterial` patches on the room's props and walls, the south wall never culled |
| Sky | `lights/daynight.js`, `skycurve.js`: time of day drives the key light and the haze strength (0.60 at midnight, 0.24 at noon) |

### Tooling

- `.nullrouter/tools/` gains `gun-check.mjs`, `look-range-check.mjs`, `panel-check.mjs`,
  `bolt-check.mjs`, `smoke-check.mjs` rewritten for the volume and the fluid, `wind-check.mjs` and
  `grass-check.mjs` for the blade layer.
- `panel-check.mjs` reads the lab's sliders and walks each one's CFG path: a slider that points at
  a value which does not exist, or that opens off the end of its own bounds, fails before the
  panel is ever built. `gun-check.mjs` steps the trigger itself: the rate at 30, 60 and 144 fps,
  ten seconds held without running dry, every tap firing once, and the per-frame cap on a stall.
- The pure-number modules (`boltPlan`, `smokePlan`, `smokeStir`, `floorPlan`, `gusts`, `gunPlan`)
  carry no three.js, so a node check can import them.
- Settings migrate at version 6: values whose meaning changed (the old smoke and bolt numbers, the
  old gun rate, and the dropped magazine and reload) are dropped on load so the new defaults apply.

## How it was made

- **Harness:** nullrouter, plain execution mode for the whole pass, with the panel used as the
  test rig rather than the browser console.
- **A second Opus pass, by the user.** Part of the phase was an Opus pass the user ran directly,
  which added some of the post-processing, the particles and effects, the shooting, and the camera
  shake and zoom. It is inside the opus money line and the delivered list, and it is why the model
  split is the most even in the series.
- **Nothing has been seen running here.** No browser and no GLSL compiler were available, so the
  shaders were reviewed by reading. Two shader compile errors were caught in the user's browser
  and fixed: an integer constant multiplied by a float (`smoke * smokeDensity * 2`), and a
  missing panel range behind three smoke sliders. Both are the kind of fault only running finds,
  which is why the pass closed on "open `index.html`" rather than on a passing check.
- **Feel not yet judged.** The bolt, the smoke and the camera kick are all tuned from numbers
  and reading. They are expected to move once played.

## What cost more than it should have

| Issue | What happened | Fix for next time |
| --- | --- | --- |
| Shader never compiled | the smoke shader shipped with `* 2` and no GLSL compiler was ever run over it, so the whole page came up black | a headless shader compile belongs in the check list if the pass is not going to be opened |
| Panel built but unranged | three smoke sliders were added to the table without a `LOOK_RANGES` entry, so the panel threw while building | `look-range-check.mjs` walks the look table and `panel-check.mjs` walks every slider's own path; both fail before the panel is built |
| Two shooting systems | the gun and the bolt grew separately, so the charged shot's projectile numbers sat in `config.js` with no panel group, while every gun number had one | **fixed** — one `Shooting` group, both halves labelled, every bolt number a slider |
| Dead effect section | the Effects → Slash sliders control a swing ribbon that no move spawns any more, since no move carries a hitbox | hide or remove the group; it is a leftover of the sword |
| Cached build twice | the rebuilt bundle was not what the browser ran, so a fixed bug looked unfixed | say "hard reload" in the hand-back, every time |
| Built, then deleted | the gun shipped with a 30-round magazine, a reload key, an ammo readout and a magazine that dropped out of the arm's pose; the next brief said no magazine at all, so all of it came out in the same phase | ask what gates a shot before building a gate around it |
| Two rounds of shot design | the trigger was a machine gun with a magazine, then a stream of visible pulses, then interval-only with no magazine; each change rewrote the plan, the pose, the HUD, the panel, the settings migration and the check | the shot is cheap to change and the ceremony around it is not: keep the magazine, the readout and the reload out of the build until the gate is settled |

## Score

Taken by the user on 2026-10-24. [Source SVG](./score-d8a195e4.svg).

| Metric | Value |
| --- | --- |
| Total cost | **$11.46** |
| Tokens | 148.6M |
| Turns | 1,627 |
| Read per written | 135:1 |
| Cost per M output | $10.50 |
| Cost per 100 lines | $0.09 |
| `$` per delivered item | $0.82 |

### Against earlier phases

| | Phase 1 | Phase 2 | Phase 3b | Phase 4 | Phase 5 |
| --- | --- | --- | --- | --- | --- |
| Total | $0.93 | $2.02 | $8.72 | $5.55 | **$11.46** |
| Tokens | 17.0M | 56.3M | 23.4M | 16.5M | **148.6M** |
| Turns | 366 | 1,014 | 241 | 212 | **1,627** |
| Read per written | 50:1 | 77:1 | 108:1 | 96:1 | **135:1** |
| Cost per M output | $2.81 | $2.80 | $40.73 | $32.59 | **$10.50** |
| Cost per 100 lines | — | — | $8.15 | $0.31 | **$0.09** |
| Cost per turn | $0.0025 | $0.0020 | $0.036 | $0.026 | **$0.0070** |

The most expensive phase in absolute money and the cheapest per unit of output. 148.6M tokens is
8.6× phase 4 and nearly three times phase 2, the previous record, but the output bought per
dollar is three times better than phase 4 and far better than 3b: this pass wrote code,
shaders and prose continuously, where 3b spent its money rendering geometry in Blender.

Cost per turn fell to $0.0070 from $0.026 because most of the 1,627 turns ran on the flash model.
Read per written, 135:1, is the highest of any phase: the work was largely reading the existing
gun, bolt, smoke, wall and panel code in order to change it, and the two shader faults meant
reading the same shader twice more.

### Where the money went

| Bucket | Cost |
| --- | --- |
| Output | $4.05 |
| Cache reads | $3.97 |
| New context | $2.25 |
| Uncached input | $0.77 |
| Model switches | $0.42 |
| **Total** | **$11.46** |

Output and cache reads are within 2% of each other, which is what a long pass over a large
codebase looks like: nearly as much paid to re-read the tree as to write the changes. Model
switches cost $0.42, the first phase to bill for them — the split between opus and the flash
model is the most even in the series.

### Which models

| Model | Calls | Cost |
| --- | --- | --- |
| `claude-opus-5-5` | — | $8.11 |
| `ollama/deepseek-v4.1-flash` | — | $3.21 |
| `claude-sonnet-5-5` | — | $0.14 |

Priced at list prices; subscription and nullrouter per-call records. The score card gives no
call counts this time, so the column is empty rather than guessed. The user's own Opus pass on
the post chain, particles, effects, shooting, shakes and zoom is inside the opus line.

### Ledger

`s05` books **$11.46 against a $1.00 cap**, 1,627 turns, **14 delivered** at $0.82 each and
**8 carried**, verdict `overrun`. Escalation — everything off the main model — is $3.35, **29% of
the spend against the 25% soft cap**, the first phase to break the share: the plan after `s04`
was to move technical execution to `deepseek-v4.1-flash`, and it partly did, but opus still
carried 71%. `sessions/index.md` now carries five sessions, **$28.68** in total, 48 delivered at
$0.60 each and 33 carried.

## What everything costs to run

Not money — the frame. Figures from `.nullrouter/tools/perf-budget.mjs` and `kit-tris.mjs`,
which model the frame from `CFG` rather than a browser, and from the checks' own measurements.
Machine-readable copy in [`costs.json`](./costs.json), which is the only machine-readable
record of the frame. The money tables above are the ledger's and are not copied there: the
totals, turns, tokens, model split and the delivered and carried counts all live in
[`sessions/data/s05.json`](../../sessions/data/s05.json), and the score block in `costs.json`
holds only the measures the ledger cannot derive — the per-unit figures, the buckets and the
escalation share.

| Thing | Figure |
| --- | --- |
| Bundle | `index.html` 442.2 kB, 78 modules |
| Source | 11,251 lines in `src/`; this phase adds 21 modules and 3,718 lines, and changes 29 existing files, +1,559 / −293 |
| Kit | 371,510 triangles, 20 pieces, 73 primitives, 14 MB GLB; the tree is 247,310 of those triangles |
| Blades | 30,000 blades at 7.0 / m² over 4,298 m²; 19,096 (64%) at the near detail level |
| Frame work | 73.5M — 17% of the 433.4M the frame cost before the quality work; the three levers that bought it are the 1.5 resolution cap, the haze at half size and the blade detail distance |
| Haze march | half frame, 56.0M texture fetches; 24 steps down to a floor of 12 |
| Raster work | 17.5M |
| Post chain | 8 draws a frame (atmosphere → bloom → tilt-shift → grade) |
| Smoke grid | 128 × 96 cells over 32 × 24 m — 12,288 cells, uploaded as one texture |
| Smoke coverage | 35% of the frame at the bottom, 43% in the middle, 46% at the top, from the 55° camera |
| Bolt pool | 24 bolts, 3 lit at once, 1 instanced draw for all bolt and charge effects |
| Gun pool | 96 pulses, 1 instanced draw |
| Scene lights | 7 point lights in total |
| Panel | 173 controls, 102 of them Look in 16 groups, every one of them saving to localStorage |

## Still open

- **The last build has not been reported on.** The user opened the page during the pass and found
  both shader faults, and played it well enough to score it, but the build after the magazine and
  reload were removed has not been confirmed running.
- **The bolt is still fired by a move.** Its damage is the move's, scaled by power, which is why
  the frames sit under `Move · Shot` and the damage under `Shooting`. If the move framework goes,
  the damage has to follow it into the bolt.
- **Effects → Slash is dead.** No move carries a hitbox any more, so nothing spawns a slash. The
  group should go, or the roll should own the effect.
- **Dummies has one button.** Reset, and a note pointing at the DPS readout. Armour and the DPS
  window are config-only; they want sliders of their own.
- **Two readings of the brief are unconfirmed:** "remove the walls" was taken as removing their
  height, and "move to the centre" as centring the ground rather than the camera framing.
- **Tuning continues.** The first felt pass is in; the bolt, the smoke and the camera kick are
  still expected to move with play.
- **Phase 4 leftovers still open:** the room rearrange, low broken side walls, and the void edge
  dropping without health loss. M6b characters and M4 enemies not started.
- **Committed.** 50 files under `src/` — 29 changed and 21 new — plus the bundle, settings, docs
  and the video, in four commits listed below.

## Snapshot checklist

- [x] Score taken, SVG copied here, money tables filled.
- [x] Video added to this folder.
- [x] `s05` booked and closed in `sessions/index.md`.
- [x] Phase row and score in `reports/README.md`.
- [x] Commits listed below, and the commit table in the reports index.
- [ ] Last build opened in a browser, no shader errors.

## Commits

| Commit | Subject | Files |
| --- | --- | --- |
| `6fb4ffb` | feat: the playable pass — pulse gun, roll, charged bolt, smoke volume | 53, +10,582 −649 |
| `255db34` | chore: add settings update and book session s05 | 3, +433 −145 |
| `b33e4b0` | docs: add the phase 5 report | 7, +550 −14 |

A fourth commit records these three in this table and in the reports index, so it can only name
itself after it lands.
