# Phase 12 — The VFX engine in the game

[Phase index](../README.md#phase-12) · [Project README](../../README.md) · [Spec](../../SPEC.md) · Status: report only, 2026-11-06

| | |
| --- | --- |
| Project | mapctrl (`nullhaven`) |
| Phase | 12 — spec-86703e goals 1 and 2 (the Style Lab's VFX engine in, the old effects out, the engine wired into combat and cards), then a long pass the user drove special by special: every pinned card's special rebuilt or reshaped in the room, statuses that act, burns, and the creeps' ring |
| Commit | **none** — the whole phase is uncommitted in the working tree |
| Branch | `main` |
| Scored | $55.17 · 242.3M tokens · 2,616 turns · 16 delivered at $3.45 each. [Source](./score-86703e47.svg) |
| Ledger | [`s12`](../../sessions/data/s12.json) — `overrun`, closed |
| Video | none recorded |
| Checks | `build` 217 modules · `check-catalog` green · `kit-smoke` 0 bad · `afflict` all passed · three shaders compile · `name-collide` clean · `cards-check` **9 stale failures** |
| Snapshot | `score-86703e47.svg`, `data/`: the score, the checks and the working tree as text |

The Style Lab's effects engine went into the game, and the old effects (aura, slash smear, slash ramp) came out.
Then the phase became something no goal described: the user played each card's special in the room, said what was
wrong, and it was rebuilt until it read right. The tide wave became a whirlpool. The tornado stopped being rings of
puffs and became the room's own smoke turning in one narrow column. The storm got forked bolts that re-strike. The
fire floor was redone three times to close the gaps. Throughout, one rule held: only the pinned card plays. Most of
the money went here, and so did most of what the game now shows that it did not show before.

```mermaid
flowchart LR
  pin["pinned card<br/>cards/specials.js"] --> charge["ultCharge<br/>0.8 → 1.4 s · disc 2.2 → 3.7 m"]
  charge -->|placed style| aim["ultAim<br/>ring at cursor, clamped to reach"]
  charge --> rel["ult.js release<br/>15 styles"]
  aim --> rel
  rel --> hit["c.hit → room.ultHit<br/>damage · card burn · statuses"]
  rel --> well["c.well<br/>pull / blow out"]
  rel --> smoke["vfx.stir<br/>impact · line · push · spin · column"]
  rel --> linger["linger.js aftermath<br/>tint · fields · spots"]
  linger --> burn["room.burnField<br/>ground damage inside spots"]
  hit --> afflict["afflict.js<br/>slow · stun · freeze · weaken …"]
```

## What changed

### The engine in, the old effects out (goal 1)

| Part | Where | What it does |
| --- | --- | --- |
| Engine | `src/vfx/` (52 modules, 10,626 lines) | the Style Lab's engine: `VFX`, particle layers, emitters, curves, meshes, circles, storm, whirlpool, fire floor, catalog. Imported only through its namespace (`src/vfx/index.js`) |
| Bridge | `src/game/vfx.js` | the one place the game talks to the engine: actors, blade wear, `imbue`, `ultCharge` (with `cancel` and `move`), `boon`, `zap`, `refreshBlade` |
| Removed | `ui/aura.js`, `vfx/aura.js`, `auraShapes.js`, `slashRamp.js`, `slashSmear.js`, `smear.js` | staged deletions, −1,399 lines |
| Catalog | `src/vfx/CATALOG.md` + `check-catalog.mjs` | 17 statuses, 15 styles, 10 deaths, 5 circles, 9 grades, 5 recipes, 42 verbs, all listed |
| Settings | `mapctrl-settings.json` | in its own format, values only, overriding `config.js` |

### Wired into combat and cards (goal 2)

- **On the blade:** each element's look, blade wear, sheaths, floor rings and the smoke aura. An unlit blade is
  bare steel with no smoke.
- **Only the pinned card plays.** Other cards add no special, tint, light or hit, and colours never mix.
- **The charge buys size and drama, never reach.** It runs 0.8 → 1.4 s and grows the disc from 2.2 → 3.7 m.
  Placed specials aim at the cursor, clamped to the card's reach, with an aim ring (`game/ultAim.js`). A pin change
  or losing focus cancels the charge.
- **Floor smoke** answers every special through `kit.vfx.stir` (`impact`, `line`, `push`, `spin`, and now
  `column`). Its strength follows the slash setting; off means no change.

### The specials, one by one

| Card special | What it is now |
| --- | --- |
| Inferno | a wall of flame in an arc, then a burning floor. That floor is an ember bed under a dense jittered grid of flames, spread as uneven lumps grown off one another, never one disc |
| Cinder · volley | fireballs arc in, each lighting its own uneven patch where it lands. No shock circle, ground damage only inside the patches, only the last ball pauses and shakes |
| Glacier | fanned ranks of shards (ice is shards, flat three-step cel palette) |
| Gale | a turning ring of bank smoke, quick cuts all over the circle, then an X across the middle |
| Dune · tornado | the room's own volumetric smoke as one narrow turning rope (0.3 m foot → 1.2 m top), reaching down from the sky. Three near-clear wind lanes spiral up it so you see through in the gaps. It blows bodies and the floor smoke out; at the end the foot lifts and it thins away |
| Rift | one straight floor tear through the disc's centre, smoke and rubble pushed sideways, no arcs |
| Throughline | the hero really slides (`hero.slide`), with afterimages, dust, pops along the path and a sideways blast |
| Whirlpool | replaced the tide wave: a see-through bowl of greyed-blue water, spiral foam into a dark eye, a broken churn ring, enemies pulled to the eye, then a geyser |
| Storm | a near-black churning cloud with a floor shadow and slanted rain. Forked bolts strike with a dim leader, a bright strike and re-strikes at uneven times. Spider lightning crawls inside the cloud and arcs hop along the ground. The final strike lands three hits. Every lightning slam now uses these bolts |
| Buff specials | the card-colour outline, buff smoke and one floor ring, with no dev-menu bursts |

While a special and its aftermath last, fighters get outlines over the effects: warm white for you, red for
enemies.

### What the effects do to bodies

| Part | Where | What it does |
| --- | --- | --- |
| Card burn | `room.ultHit`, `ult.dotMul` | every special hit applies the card's own damage over time |
| Burning aftermath | `room.burnField`, `ult.lingerDps` | the aftermath burns what stands in it (inside the fire's spots), stopping in its last 15% |
| Statuses | `game/afflict.js` | slow, stun, freeze, weaken, amplify and the rest act on the body; they live in the game, never in the engine |
| Shared well | `c.well` | one ground force for pull (whirlpool, collapse, singularity) and blow-out (tornado) |
| Creep ring | `combat/creepMind.js` | ring slots round the hero, two attack tokens, a turned back punished |
| Pool | `cards/starter.js`, `specials.js` | 27 cards, every blast style carried by a card (`PLACED_STYLES` decides which ones aim) |

## At close

Two things the user reported in the last turns:

- **The fire floor kept gaps and always made a circle.** The aftermath without landing points burned one blob
  whose edge barely moved, and a ring of flame closed in on it. It now grows 7–12 lumps off one another and
  lights them one by one over half a second. The ember bed under them is nearly opaque, flame cells sit closer and
  15% bigger, and the flame layer holds 3,600 instead of 2,400, because the old cap had been dropping flames.
  Ground damage follows the lumps.
- **The wind special threw every frame** (`Cannot read properties of undefined (reading '0')` in a particle's
  colour). The ember, gale and dune probes all run clean on a dummy, so the bad colour comes from something only
  real enemies trigger. `gradient()` now drops a malformed colour and logs the first one it sees, so the room
  keeps running and the next report can name what sent it.

## Checks

| Check | Result | What it proves |
| --- | --- | --- |
| `build` | 217 modules, 2,076.1 kB | the sources join and the bundle parses |
| `check-catalog` | green | every registry entry is in `CATALOG.md`. It failed on `volley` until the row was added at close |
| `kit-smoke` | 43 modules, 109 exports, 0 bad | the engine loads whole, all nine elements present |
| `afflict-check` | all passed | statuses and the creep ring behave |
| shader checks | column 6,780 · whirlpool 12,414 · fire floor 5,278 px lit | the three new shaders compile and draw |
| `name-collide` | clean | one scope in the bundle |
| special probes | ember 16 blows + ground burn · gale and dune clean | the specials fire and hit in the page |
| `cards-check` | **9 failed** | stale: it still asserts the 20-card pool and its 7/5/8 split. The pool is 27 now, on purpose |

## Score

[Score card](./score-86703e47.svg) · N° 86703E47 · MAPCTRL · BUILD · 2026-11-05 · list prices, subscription.

| | |
| --- | --- |
| Total spend | **$55.17** |
| Tokens | 242.3M · 2,616 turns |
| Read per written | 173:1 |
| $ per M output | $39.67 |
| $ per 100 lines | $0.12 |
| $ per turn | $0.0211 (8.3× the phase-1 baseline) |
| $ per delivered item | **$3.45** (16 delivered, 7 carried) |

| Bucket | Spend | Share |
| --- | --- | --- |
| cache reads | $25.33 | 46% |
| output | $13.94 | 25% |
| new context | $9.96 | 18% |
| compactions | $5.28 | 10% |
| uncached input | $0.50 | 1% |
| model switches | $0.16 | 0.3% |

| Model | Spend | Share |
| --- | --- | --- |
| `claude-opus-5-5` | $52.64 | 95% |
| `ollama/deepseek-v4.1-flash` | $2.53 | 5% |

This is the most expensive phase so far: 41% of the whole ledger. It is also the one with the most to show in the
room. Each of the sixteen items is something you can watch play.

### What cost more than it should have

- **One conversation for the whole phase.** 2,616 turns in a single context. Cache reads, at 46%, are that
  context read again on every turn, and compactions cost $5.28 just to summarise it. The spec runs each goal in a
  fresh session. Doing that, and splitting the pass at each special, would have kept every context small.
- **Big files edited in place.** `ult.js` reached 1,150 lines and `room.js` grew by 652. Every special lives in
  `ult.js`, so every look at one special paid for all of them. One file per style is what the client rules ask for.
- **The fire floor, three times.** First a grid, then an ember bed under it, then denser cells, and only at
  close the flame layer's 2,400 cap, which had been silently dropping flames all along. Counting the live
  particles against the cap on the first gap report would have found it then.
- **Restyles by trial.** The tornado went from rings to a cone to a column to a narrow rope with lanes, and the
  whirlpool replaced a wave that was finished first. Each look was judged by eye in the room, one turn at a time,
  with no capture against the refs (goal 3) to settle it sooner.
- **Headless probes that cannot see the bug.** The wind crash hunt ran swiftshader probes of five minutes each
  against a dummy, while the fault needs real enemies. A guard that names the bad value was the cheap first move,
  and it came last.

## Ledger

[`s12`](../../sessions/data/s12.json) is one session for the phase: $55.17 against a $1.00 cap, 2,616 turns at
$0.0211, 16 delivered at $3.45 each, verdict `overrun`.

| Session | Spend / cap | Turns | $/turn | Delivered | $/delivered | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| `s11` | $3.63 / $1.00 | 510 | 0.0071 | 5 | $0.73 | overrun |
| **`s12`** | **$55.17 / $1.00** | **2,616** | **0.0211** | **16** | **$3.45** | **overrun** |

The ledger now stands at $134.02 over 11 measured sessions: 122 items at $1.10 each, with 69 carried. This one
session moved the series average from $0.74 to $1.10 per item.

## Still open

- **Goal 3: section 10 checks.** `tools/capture.mjs` is in, but no contact sheet has been reviewed against
  `vfx-review/refs/`.
- **Goal 4: the VFX director.** Capture key, draw, `make-vfx <folder>`, replay in place. Not started.
- **The wind special's bad colour.** The crash is guarded but its source is not found. The console now names it.
- **`cards-check`** needs updating to the 27-card pool, so its nine failures are real again.
- **Dead files.** `src/vfx/effects/around.js` and `src/vfx/wave.js` are to be deleted by hand.
- **Still on the old look:** the dash trail, dust and the build-colour glow.
- **Nothing is committed.** The phase is 35 changed files, 6 deletions and 61 new files in `src/` and `tools/`.

## Snapshot checklist

- [x] The score copied into this folder, with its numbers as text in `data/score.txt`.
- [x] The ledger booked and closed (`s12`), and quoted above.
- [x] Checks re-run at close and copied into `data/checks.txt`.
- [ ] The phase committed: not asked for.
- [ ] A video of the specials in the room: not recorded.

## Commits

| Commit | Time | What it did | Files |
| --- | --- | --- | --- |
| — | — | the whole phase, **uncommitted** at close | 35 changed (+3,078 / −319), 6 deleted (−1,399), 61 new (12,142 lines) |
| — | — | this report | — |

`index.html` is rebuilt in the tree (+20,799 / −9,194). The per-file detail is in
[`data/commits.txt`](./data/commits.txt).

At close: 228 modules in `src/`, 45,813 lines, 217 modules in the bundle at 2,076.1 kB.
