# Phase 9 — The shrine and the deck

[Phase index](../README.md#phase-9) · [Project README](../../README.md) · [Spec](../../SPEC.md) · Status: closed for report, 2026-10-30

| | |
| --- | --- |
| Project | mapctrl (`nullhaven`) |
| Phase | 9, the shrine and the deck: the camera's edge, turning by degrees, force in the ground, the robed shrine at the summit's east lawn, and the cards a run is made of |
| Branch | `main` |
| Scored | $1.13 · 44.3M tokens · 672 turns · 13 delivered at $0.087 each. [Source](./score-5988fead.svg) |
| Ledger | [`s09`](../../sessions/index.md) — `overrun`, closed |
| Video | [`phase-9.mov`](./phase-9.mov) — 68 MB, in this folder |
| Checks | `build` 132 modules · `verify` 28/28 · `panel-check` 245/245 · `cards-check` 62/62 · `deck-check` 36/36 · `creep-check` 0 errors · `hub-smoke` ok |
| Snapshot | `score-5988fead.svg` |

Phase 9 gave the run something to be made of. The room had a fight in it and no reason to have one; now it
has a shrine you build a body at, twenty cards you carry in, and a clock that hands them to you while
something is trying to kill you. Two feel threads came with it — the camera no longer lets the ground's edge
into frame, and the body turns to the cursor instead of snapping to it — and one of them undid an earlier
idea on the way (the draw-rate limit, below).

## What changed

```mermaid
flowchart LR
  L["The lip<br/>camera focus clamped"] --> W["Walk down,<br/>scene holds still"]
  G["Ground force<br/>one ring per blow"] --> H["hit · heavy · block · hurt · fall"]
  T["Turning<br/>deadzone · delay · rate · cone"] --> A["aim, then feet"]
  S["The shrine<br/>robe at 12.85 m, east lawn"] --> M["base card + 20 of 30"]
  M --> D["deck · face down"]
  D --> C["30 s clock<br/>one card, base + 3"]
  C --> P["pools · pace · damage"]
  P --> N["bars over the heads"]
```

### The fight's edges

| Part | Where | What it does |
| --- | --- | --- |
| Camera clamp | `src/camera/clamp.js`, `follow.js` | the follow focus is held inside the summit, so the focus stops 16.54 m from the middle and the frame's bottom edge stays on the turf (26.2 m against a lip at ~27 m) while the body walks on to 25 m |
| Turning | `src/core/turn.js`, `hero.js` | the body turns to the cursor through a 6° deadzone, a 50 ms hold, an eased climb to 900 °/s and a 150° cone it can only leave on its feet; `0` rate is the old snap |
| Ground force | `src/vfx/groundForce.js` | every impact — cut landing, heavy, blocked blow, a blow taken, a body going down — leaves one ring in the turf: blades bend, smoke is stamped, dust lifts. Weighted per kind: hit 0.85, heavy 1.7, block 1.3, hurt 1.0, fall 2.2 |
| Nameplates | `src/ui/nameplates.js` | the base card's sigil, the armour pool and health float over the hero (162 × 44 px on screen, bars 96 × 8); health over each Creep (146 × 35, bars 76 × 8) |

The ground ring runs on the world's clock, not the bodies', so it opens *through* a hitstop freeze: the pause
is the blow stopping, the turf moving is what it cost. A blocked blow rings wider than a landed one, because
the blade doesn't move and all of the force goes into the ground.

### The cards

| Part | Where | What it does |
| --- | --- | --- |
| Pool | `src/cards/pool.js`, `labels.js` | 4 base cards and 30 pool cards as plain data: every pool card adds to some stats and takes from others, in four suits (blade, ward, step, ash). Editable without touching anything that plays |
| Stats | `src/cards/stats.js` | one sum, three lines: `from` (the base card's absolute line), `add` (the hand), `total` (what the fight plays). Clamped |
| Deck | `src/cards/deck.js` | 20 cards face down; base card alone at the top, one card every 30 s, up to base + 3; full hand with cards left means putting one under the deck and the 30 s starts again |
| Battle | `src/game/battle.js`, `vitals.js` | arms the deck at the shrine, wakes the clock on aggro, re-sums the line on every draw and put-back, and runs two pools: armour spent before health, DEF taken off each blow first |
| Screen | `src/ui/shrineMenu.js` | the player-facing deck builder — four bases on the left with the deck's running totals under them, the pool on the right, twenty exactly or it will not close |
| Hand and deck | `src/ui/cardHud.js` | hand at the bottom left, the deck hard into the bottom right, both half off screen and lifting whole on hover |
| One card | `src/ui/cardView.js` | click any card: it comes up in the middle of the screen, leans with the cursor, prints this card's mods against the body after it, and the game holds still while you read. The put-back lives there |
| Shrine | `src/world/hub/altar.js`, `layout.js` | the summit's own robed figure (`island-kit/glb/statue.glb`) at 4.6× — 12.85 m on a 4.4 m slate plinth — at (7, 3) on the east lawn, facing the middle, two braziers, a light at the hem |

| Base card | HP | ATK | SPD | DEF | ARM |
| --- | --- | --- | --- | --- | --- |
| The Vagrant | 80 | 10 | 100% | 0 | 0 |
| The Warden | 108 | 8 | 92% | 2 | 18 |
| The Binder | 68 | 14 | 102% | 0 | 4 |
| The Reaver | 74 | 11 | 112% | 0 | 0 |

`CFG.cards` is `handSize: 3`, `drawSeconds: 30`, `deckSize: 20`, `seed: 7`; `CFG.altar` holds the shrine's
spot, scale, station, reach and glow. The VFX hooks (`onDraw`, `onTick`, `onDiscard`, `vfx`) are named and
empty on every card.

### Asked for in play

| Asked for | What changed |
| --- | --- |
| A lower frame rate for the style, drawing every second frame | built (`core/frameGate.js`, `feel.drawHz`) and **undone** at the user's word: the impact pauses were the thing worth keeping, and a skipped draw swallowed them. The gate is deleted; hitstop stays where it was |
| Force on the ground so a heavy thing reads as heavy | `groundForce.js`, one ring per impact, weighted per kind, on the world's clock |
| Turning should not be instant | `turn.js` with five settings; an attack still takes the aim at once, and the cone is replanted by it |
| Don't let the lip of the world into frame | the focus is clamped; the hero keeps walking with the scene held |
| A massive shrine in the open field, bottom right | the robed statue at 4.6×, on the east lawn, grass to its hem, nothing planted within 6.61 m |
| Cards that are actually stats on the body | `from` + `add` = `total`, read by the two pools, the pace and every cut's damage |
| Health and armour over the heads, larger | nameplates with the base card's sigil; bars roughly doubled |
| Cards that look like cards | hand and pile half off screen, hover lift, click to hold one up and lean it with the cursor, game paused |
| Explain the mechanic | README **The cards** section, seven steps; `TUNING_GUIDE.md` and `FEEL_NOTES.md` updated |

### The shrine's spot, measured

The island's own south-east corner is not the bottom right of the picture. The follow camera looks north at 55°
from 16 m back, so the ground it can see stops about 6.7 m south of the body; a shrine at 19.6 m out projects
to ndc 2.2 — behind the camera. The spot is therefore the east lawn of the court, and it is held to three
things by check rather than by eye:

| Held to | Measured |
| --- | --- |
| In shot at the play camera | ndc **0.69, −0.39**, plinth across 0.42 → 0.99 of the frame |
| On grass, off the path | court lawn, `tile_grass`, 7.1 m from the path |
| Clear of planting | nearest trunk 10.7 m, bush 13.2 m, tombstone 8.5 m, boulder 5.1 m; bush, boulder, slab and tombstone held outside 6.61 m |
| Whole in the menu camera | station 18.5 m: plinth −0.93 → hood 0.98 |

## Checks

| Command | Result |
| --- | --- |
| `node build.mjs` | 132 modules, 1058.9 kB |
| `node tests/feel/verify.mjs` | 28/28, no page errors |
| `node .nullrouter/tools/panel-check.mjs` | 245/245 — every slider points at a live value, both panels walked |
| `node .nullrouter/tools/cards-check.mjs` | 62/62 — pool shape, base + hand = total, put-back takes the line off, attack and pace follow the total |
| `node .nullrouter/tools/deck-check.mjs` | 36/36 — the real page: shrine opens on `E`, 20 picked, Creep aggros, second card 30 s later, hand fills to 4, a click puts one under, the camera stays 16.6 m out while the body walks to 25 m |
| `node .nullrouter/tools/ground-ring-check.mjs` | every impact pushes its ring: hit 1.96 m, block 2.91 m, hurt 2.60 m, fall 5.24 m, smoke on each |
| `node .nullrouter/tools/creep-check.mjs` | 0 errors |
| `node .nullrouter/tools/hub-smoke.mjs` | ok (2 missing character models, pre-existing) |

Also added and green: `altar-frame.mjs`, `altar-screen.mjs`, `altar-spot.mjs`, `altar-neighbours.mjs` — where
a shrine at any spot lands in the frame, and what is planted near it. The harness renders through software GL,
so frame rate on a real screen is still not judged here.

## Score

[Score card](./score-5988fead.svg) · N° 5988FEAD · MAPCTRL · BUILD · 2026-10-29 · list prices, subscription.

| | |
| --- | --- |
| Total spend | **$1.13** |
| Tokens | 44.3M · 672 turns |
| Read per written | 123:1 |
| $ per M output | $3.18 |
| $ per 100 lines | $0.02 |
| $ per turn | $0.0017 |
| $ per delivered | **$0.087** (13 delivered, 7 carried) |

Where the money went:

| Bucket | Spend | Share |
| --- | --- | --- |
| output | $0.43 | 38% |
| cache reads | $0.43 | 38% |
| uncached input | $0.28 | 25% |

Which models:

| Model | Spend | Share |
| --- | --- | --- |
| `ollama/deepseek-v4.1-flash` | $1.13 | 100% |

### What cost more than it should have

- **The frame gate that was thrown away.** The draw-rate limit was built (its own module, a config key, a
  lab control, a guide row, a rebuilt bundle) before the user said the pauses were the point and the stutter
  was wrong. The reversal was cheap to do and expensive to have asked for: a question about *what* the pause
  was would have cost one turn.
- **The shrine's spot, three times.** It was sited by eye at the island's south-east corner, which is behind
  the camera; moved to the court's east lawn, where a bush clump stood within 4 m; and only then measured, at
  which point `altar-frame.mjs` showed the projection and the open ring was made a rule. Two moves were spent
  on what one probe would have given.
- **Cheap by comparison:** the card pool and labels (plain data), the ground rings (one call site, five
  weights), and the nameplates, which reused the card HUD's drawing.
- **$1.13 over a $1.00 cap** for the best $/delivered in the series, $0.087 against phase 8's $1.68. Nearly all
  of the spend is output at flash prices; the work was data and DOM rather than simulation, which is why it
  came in an order of magnitude under the feel pass.

## Ledger

`s09` in [`sessions/index.md`](../../sessions/index.md), booked measured at $1.13 over 672 turns and closed
`overrun` (over the $1.00 cap).

| Session | Goal | Spend / cap | Turns | $/turn | Delivered | $/delivered | Carried | Verdict | State |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `s09` | phase 9: the shrine and the deck — the lip clamp, turning by degrees, ground force, the robed shrine, the 30-card pool, the deck clock, the stats line, nameplates and the card screens | $1.13 / $1.00 | 672 | 0.002 | 13 | $0.087 | 7 | overrun | closed |

Delivered: the camera clamp, turning by degrees with its five settings, the ground force rings, the shrine at
4.6× on the east lawn with its clearing, the shrine screen, the four bases and thirty pool cards as data, the
stats line (`from` + `add` = `total`) driving pools, pace and damage, the deck and its 30 s clock, the hand and
pile as cards, a card held up and leaned with the game held, the larger bars and sigil over the bodies, the
mechanic written into the README, and the card and deck check suites. Carried: the seven items under
**Still open**.

## Still open

- **Rounds.** No round start, no round end. The agreed shape is a round opening with the base card alone and
  the first draw 30 s in; nothing has been built for it.
- **Enemy drops.** The cards a Creep might drop are not spawned, not pickable and not in the pool as loot.
- **Objectives.** Leaving the scene is meant to need the objectives on your cards done. Objectives are a
  separate card type and are not built; the deck is stats only.
- **Card VFX.** `onDraw`, `onTick`, `onDiscard` and `vfx` are named and empty on every card — the effects the
  user will add are not there.
- **Card art.** A card is a frame, a suit, a name and its stats. There is no artwork in the hand or in the
  view.
- **The Creep at (6, −4)** stands inside the shrine's doorstep: walking up to build a deck aggros it, and
  `deck-check` has to walk the hero out of the leash. Its spot wants moving, or the reach narrowing.
- **Not checked here:** frame rate on a real screen, and how the cards read at 1280 × 720.

## Snapshot checklist

- [x] Score card copied from nullrouter into this folder.
- [x] Report written: what was built, checks, score, ledger, still open.
- [x] `s09` booked, logged and closed measured; `sessions/index.md` rendered.
- [x] Phase row in [`reports/README.md`](../README.md#phase-9), and the root README updated (status,
      milestones, phase table, controls, layout, notes).
- [x] `SPEC.md` milestone note and changelog updated.
- [x] Video in this folder (`phase-9.mov`).
- [x] Checks run: `build`, `verify`, `panel-check`, `cards-check`, `deck-check`, `creep-check`, `hub-smoke`.
- [x] Committed and pushed to `main`.
- [x] Commit table filled.

## Commits

| Commit | Subject |
| --- | --- |
| `528c250` | feat: the shrine and the deck — lip clamp, turning by degrees, ground force, robed shrine, base cards, pool, deck clock |
| `ff9257d` | chore: update the system settings |
| `d5e2e10` | docs: add the phase 9 report, the video, book s09, update the docs |

`528c250` carries the code, the rebuilt bundle and the three feel docs. `d5e2e10` carries this report, the
68 MB video, the score card, the ledger row and the phase rows. The commit that fills this table cannot name
itself, since its hash only exists once it lands. All three were made on `main` and pushed to
`origin/main` (GitHub warns the video is over its 50 MB recommendation, under its 100 MB limit; the phase 7
and 8 videos are the same).
