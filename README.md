# MapCtrl

A real-time, top-down, Hades-style co-op action game for 1–2 players, built one test room at a
time in three.js until movement and combat feel right. The room runs in a browser with no
install; `index.html` is generated from the ES modules in `src/`.

![The Vagrant on the stone path through the hub, between lit braziers, statues and autumn trees](docs/images/hub.jpg)

| A hand of cards | The shrine |
| --- | --- |
| ![The Vagrant on the path with a hand of three cards drawn: Second Wind, Momentum and Ember](docs/images/cards.jpg) | ![The shrine screen: the Vagrant's base card and the deck's cards with their stats](docs/images/shrine.jpg) |

| | |
| --- | --- |
| Spec (source of truth) | [`SPEC.md`](./SPEC.md) |
| Phase index | [`reports/README.md`](./reports/README.md) |
| Latest phase | [Phase 12 — The VFX engine in the game](./reports/phase-12/) |
| Scene | `index.html` — generated, do not edit |
| Status | Phase 12 (spec-86703e's first two goals: the Style Lab's VFX engine in `src/vfx/` and the old aura and smear out, the engine wired into the blade and the cards — then the pass the user drove special by special: inferno and its burning floor, the Cinder volley, glacier, gale, the Dune tornado as the room's own smoke, rift, throughline, the whirlpool, the storm, and the buff specials; card burn, statuses that act, and the creep ring) closed for report on 2026-11-06 — scored $55.17 over 2,616 turns, 16 items delivered at $3.45 each, ledger `s12` `overrun`, uncommitted. M1, M2, M3, M6a and M6b built; M3 re-tuned; M4 has one Creep. |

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
  M4 -.-> K["Cards and the shrine<br/>phase 9, unplanned"]
  K -.-> M7
```

M3 was built before M2 so combat could be felt first, and M2 followed with the frame-rate /
draw-call readout and the screenshot button it had been parked with. After M2 the models came
first: the environment for the main scene, then the characters. M4 opened in phase 7 with the
Creep, the first enemy in the room; traps, hazards and the full attack telegraph are still to
come. Per-milestone checks live in
[the build plan](./SPEC.md#test-scene-build-plan). Phase 9 added something the milestone list did not have —
the shrine and the cards a run is built from — because the room had a fight in it and no reason to have one.

## Run

```bash
python3 -m http.server   # scene, from the project root so assets/ resolves (or npx serve .)
node build.mjs           # rebuild index.html from src/ + index.template.html
```

Open the printed URL rather than the file directly — browsers block model loading from
`file://`, and the arena is built from `assets/mapctrl_kit.glb` at run time. The lab's Room
control switches back to the placeholder room; Camera → Yaw turns the view. Drop a GLB into `assets/<character>/` and the scene picks it up on reload;
otherwise each character uses its placeholder body.

The page has three modes, picked before anything is built: no `?mode=` is the room, `?mode=cards` is the card
sandbox (every card in the run's set at full, mini and inspect size, each back, a turntable, an art upload and
the card style sliders), and `?mode=vfx` is the effects sandbox, which is not built yet — it says so and opens
the room. An unknown value opens the room and leaves a note in the corner.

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
| The shrine | `E` at the shrine, `E` or `Esc` to leave | — | — |
| Hold a card up | click a card in the hand | — | — |
| Put a card back | the button on the held-up card | — | — |
| A/B feel preset | B | | |
| Hide panel | `` ` `` | | |

Every number behind these binds is a slider in the panel, and the whole state saves to
localStorage plus JSON export/import. A press starts a cut; holding the attack key 18 ticks throws the
string after it, and the guard is up for as long as the right button is held. The shrine screen and a card
being read both take your hands away: no swinging at a menu, and the game holds still while a card is up.

## The cards

A run is a **base card** plus a **deck of twenty**, chosen at the shrine, and what you draw mid-fight
changes what the body is while the fight lasts. You leave the scene when the objectives on your cards
are done (objectives are a separate card type, not built yet).

**The base card is the character, and the hand is added to it.** Three lines are kept apart, in one place
(`cards/stats.js`), and every screen prints from them:

| Line | What it is |
| --- | --- |
| `from` | the base card's own absolute line — HP, ATK, SPD, DEF, ARM |
| `add` | the sum of the cards **in the hand**, in the same units (`spd` is percent points on the base's pace) |
| `total` | `from` + `add`, clamped — **this is the body the fight plays**: its two pools, its pace, and the damage behind every cut |

So a drawn card is never a number in a list: it is a change to the base card, shown as one. The base card in
the hand reads `HP 110 +2` — the body as it stands, with what the hand has done to it — and every drawn card
reads `HP +12 → 110`, where holding it leaves the body. Putting a card back under the deck takes its line off
again, in the same tick. The three readers of `total` are `game/vitals.js` (the HP and ARM pools), the hero's
`paceScale()` and `attackScale()` (every cut's damage in `combat/resolve.js`).

| Step | What happens | Where |
| --- | --- | --- |
| 1. Build | Walk to the shrine — the robed figure standing twelve metres tall in the open field at the bottom right of the summit — and press `E`. Pick one of four **base cards**, then twenty of the thirty pool cards. Twenty exactly, or the screen will not close. | `ui/shrineMenu.js` |
| 2. Arm | The base card is your floor: absolute **HP**, **ATK**, **SPD** and **DEF**, and an **ARM** pool. Every pool card trades: it adds to some of those and takes from others, so a deck is a shape, not a ladder. Arming fills both pools to the base's line. | `cards/pool.js`, `cards/stats.js` |
| 3. Wait | The deck sits face down at the bottom right and the clock is asleep. It only wakes when something turns on you — a Creep leaving its idle for the chase. | `game/battle.js` |
| 4. Draw | From that moment the base card stands alone in your hand (bottom left) and one card comes up **every 30 s**, up to a full hand of **base + 3**. Every card in hand is live: the moment it is drawn its line is summed into the base card, and the pools, the pace and the damage move with it. | `cards/deck.js`, `game/battle.js` |
| 5. Cut | With the hand full and cards left under the deck, you must put one back before another can come up. It goes to the **bottom** of the deck, so it is the last one you will see again, and the 30 s starts over — that is the whole decision: is this card worse than 30 s? | `cards/deck.js` |
| 6. Read | Click any card in the hand to hold it up in the middle of the screen, leaning with the cursor, and the game stops while you read it. A drawn card shows its own mods against the body's line after it; the base card shows the line the fight is played from. The put-back is offered there. | `ui/cardView.js` |
| 7. Take it | A blow that gets past the guard comes off **armour** first and only then **health**; **DEF** is taken off each blow before either pool. The hero's bars, their numbers and the base card's sigil float over their head (`ui/nameplates.js`); so does a Creep's health over the Creep. | `game/vitals.js` |

The numbers are `CFG.cards` (`handSize: 3`, `drawSeconds: 30`, `deckSize: 20`, `seed`), the card shelf is
`src/cards/pool.js` — plain data, so cards can be edited, added or loaded from a file without touching
anything that plays — and the shrine's own spot, scale and reach are `CFG.altar`. The VFX hooks
(`onDraw`, `onTick`, `onDiscard`, `vfx`) are named and empty on every card, waiting for the effects.

## Layout

```
SPEC.md               the spec, exported as Markdown
index.html            generated bundle, committed
index.template.html   page shell, styles, import map
build.mjs             joins src/ + template into index.html
src/                  ES modules, all tunables in config.js
  main.js             reads ?mode= and picks a page; room.js is the room itself
  assets/             model paths and the GLB loader seam
  camera/             rig, follow, free-fly, punch and shake
  characters/         hero body, Vagrant stats, the Creep's model and clips
  cards/              the base cards and the pool, the deck and its 30 s clock, the stats a hand adds up to
  game/               the fight as the cards see it: the deck armed, the two pools, what a blow costs
  combat/             move runner, moveset, resolve, reactions; the dummies and the Creeps
  feel/               the Snappy and Original feel presets
  debug/              feel overlay, meters, time control (pause, step, slow-mo)
  core/               devices, input, aim, fixed tick, body clocks, hitstop, settings, patch, fps, turning
  lights/             key, fill and brazier from the panel; day/night and its sky curve
  render/             toon and outline materials, primitives, stage, xray
    passes/           post chain: atmosphere (fog and the smoke volume), bloom, tilt-shift, grade
    post.js           the chain's order; the only canvas writer
    smokePlan.js      the smoke field and its stride, in plain numbers
    smokeStir.js      the mass-and-velocity grid that makes smoke move
  shaders/            slash, dust, outline GLSL
  sandbox/            ?mode=cards: the card grid, its turntable and the style sliders (no room, no post)
  ui/                 panel, fields, presets, lab, hud; the shrine screen, the hand, one card held up, the
                      bars over the bodies
    card/             the Style Lab's card template: the element, its record, the blend, the icons, the art
                      painted on a canvas, and full art. DOM and cards only — no three.js
  vfx/                bolts, the charge wind, glow, dust, damage numbers, flash, blade trail, ground force
  world/              kit loader, layout and room; the hub's shrine, ground, grass, wind, portal, collision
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
| 9 | The shrine and the deck: the camera's lip clamp, turning by degrees, ground force per impact, the 12.85 m robed shrine, four base cards and thirty pool cards, the deck and its 30 s clock, the stats line that is the body, nameplates, the hand and deck as cards | [report](./reports/phase-9/) · [video](./reports/phase-9/phase-9.mov) | [commits](./reports/README.md#phase-9) |
| 10 | Twenty goals in one night (spec-8efe45): clip slots and boot from a file, the guard's pose, the gradual run turn, the Creep's blow on its clip's contact frame, the perfect deflect, breath as a pool, the body's flinch, stagger and fall, the cards rebuilt as twenty +5/−2 cards with a blend of colour, enemy lines and decks, grass and wind to a dying body, shrine and dummy placement, the VFX pass and the three-band cut, and the overlay after the reference sheet | [report](./reports/phase-10/) · [video](./reports/phase-10/phase-10.mov) | [commits](./reports/README.md#phase-10) |
| 11 | The card template in the HUD (spec-bb55cb goals 1–2): `?mode=` splits the page into the room, the card sandbox and a vfx mode still to come; the Style Lab's card ported to `src/ui/card/` and fed by the run's own shelf, then worn by the hand, the deck back and the opened card; full art on the held-up card. Plus the pass the user drove by hand: the corner rules, the hand's fan and spacing, the shrine four columns wide with no camera zoom, and the opened card alone on the screen | [report](./reports/phase-11/) · [video](./reports/phase-11/phase-11.mov) | [commits](./reports/README.md#phase-11) |
| 12 | The VFX engine in the game (spec-86703e goals 1–2): the Style Lab's engine under `src/vfx/` behind one bridge, the old aura and smear removed, element looks on the blade, and only the pinned card's special playing. Then every special reshaped in the room — the burning floor in patches, the volley, glacier, gale, a tornado made of the room's smoke, rift, throughline, a whirlpool in place of the tide wave, a storm with forked re-striking bolts — plus card burn, statuses in `afflict.js` and the creep ring | [report](./reports/phase-12/) | [commits](./reports/README.md#phase-12-commits) |

## Notes

- `index.html` is generated and committed so the scene opens without a build step; edit
  `src/`, then run `node build.mjs`, which also aborts on duplicate top-level names.
- `.nullrouter/` (session memory, score data) is git-ignored; anything a report needs from it
  is copied into that phase's folder under `reports/`.
- Closing a phase means the score, the report, the session ledger in `sessions/` and these docs
  together; the checklist is in [`reports/README.md`](./reports/README.md#layout).
- Phase 12 is scored: $55.17 over 2,616 turns, 242.3M tokens, 16 items delivered at $3.45 each, ledger
  `s12` `overrun` ([score](./reports/phase-12/score-86703e47.svg)). It ran the first two goals of `spec-86703e`,
  putting the Style Lab's VFX engine into the game and wiring it to the blade and the cards. The rest of the phase
  was the user playing each special in the room and having it rebuilt until it read right. It is the most expensive
  phase in the series (41% of the ledger) because it ran as one context: cache reads were 46% of the bill and
  compactions 10%. Goals 3 and 4 (captures against the refs, the VFX director) were not started, and nothing is
  committed.
- Phase 11 is scored: $3.63 over 510 turns, 27.8M tokens, 5 items delivered at $0.73 each, ledger
  `s11` `overrun` ([score](./reports/phase-11/score-bb55cb67.svg)). It ran the first two goals of
  `spec-bb55cb` — the mode router, the card sandbox, the Style Lab's card template in the hand, the deck and
  the opened card — and then the UI pass the user drove by hand, turn by turn, which is most of the phase and
  all of what they asked for. Goals 3, 4 and 5 (the VFX sandbox, the sword VFX behind a toggle, the low-life
  grade) were not started; the pass itself is uncommitted, as the spec's scope asked.
- Phase 10 is scored: $13.11 over 2,129 turns, 168.0M tokens, 13 goals delivered at $1.01 each, ledger
  `s10` `overrun` ([score](./reports/phase-10/score-8efe453a.svg)). It ran the twenty goals of `spec-8efe45`
  goal by goal in one session: thirteen landed, two are partial, one waits on clips only the asset session
  can bring and one was deferred. It is the most expensive delivered item in the series, 11.6× phase 9 —
  the night rebuilt whole systems (cards, breath, the react clips, the overlay) rather than adding to them.
- Phase 9 is scored: $1.13 over 672 turns, 44.3M tokens, 13 delivered at $0.087 each, ledger `s09`
  `overrun` ([score](./reports/phase-9/score-5988fead.svg)). It is the cheapest delivered item in the series
  by an order of magnitude: the work was cards and DOM rather than simulation, and it ran entirely on
  `ollama/deepseek-v4.1-flash`. Two moves of the shrine were spent before anyone measured where it landed on
  screen; `altar-frame.mjs` is the probe that should have come first. The phase [video](./reports/phase-9/phase-9.mov)
  is in the report folder.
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
- `origin/main` now carries this history through phase 10, phases 8 to 10 included (`feel-pass` fast-forwarded
  into `main`), and everything is pushed as far as `967c470`.
  It was earlier fast-forwarded from `eef7a9a` to `f114475` (phase 7), so the
  original Phaser scaffold `7fa25f7` is no longer on the branch. `backup/phase3-coauthored` keeps the older
  local line.
