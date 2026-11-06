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
  phase-2/
    README.md         the phase report
    score-e58e33f3.svg  raw score data the report quotes
  phase-3/
    README.md         the phase report (3a characters, 3b environment)
    score-82e93b0c.svg  raw score data for 3b
    showcase.png      asset lineup, front view
    showcase-iso.png  asset lineup, isometric view
  phase-4/
    README.md         the phase report (kit in the game)
    score-ef7f7685.svg  raw score data the report quotes
    phase-4.mov       the kit arena in the game
  phase-5/
    README.md         the phase report (the playable pass)
    costs.json        what each system costs to run, measured (not money — that is the ledger)
    score-d8a195e4.svg  raw score data the report quotes
    phase-5.mov       the playable pass in the game
  phase-6/
    README.md         the phase report (A: the hub generated from seeds; B: the reference look,
                      the Tripo island kit and the melee Vagrant)
    phase-6.mov       the reference hub and the melee Vagrant in the game
    closeup-vs-reference.jpg   the door close-up beside the reference sheet's
    overview-vs-reference.jpg  the hub overview beside the reference sheet's
    vagrant-in-map.jpg         Vagrant idle, running, cutting and rolling in the map
  phase-7/
    README.md         the phase report (one Creep: Tripo model, Mixamo clips, brain, hit feedback)
    score-7dfc2755.svg  raw score data the report quotes
    phase-7.mov       the Creep in the hub
  phase-8/
    README.md         the phase report (the feel pass: fixed tick, per-body hitstop, combo, roll,
                      string, guard, tuning lab, verify suite)
    score-0939f263.svg  raw score data the report quotes
    phase-8.mov       the feel pass in play
  phase-9/
    README.md         the phase report (the shrine and the deck: the lip clamp, turning, ground force,
                      the robed shrine, the pool, the deck clock, the stats line, the card screens)
    score-5988fead.svg  raw score data the report quotes
    phase-9.mov       the shrine, the deck and the card screens (68 MB)
  phase-10/
    README.md         the phase report (twenty goals in one night: clip slots, the config, the guard,
                      the turn, the swing's frame, the deflect, breath, the body, the cards as data,
                      the enemy line, grass and wind, placement, the VFX pass, the cut, the overlay)
    score-8efe453a.svg  raw score data the report quotes
    data/             the night as text: commits with dates, the checks and their results, the goals
                      goal by goal, the score read off the card, the diffstat
    phase-10.mov      the night in play, 50 s (82 MB)
  phase-11/
    README.md         the phase report (the card template in the HUD: the mode router, the card
                      sandbox, the template in the hand, the deck and the opened card, full art,
                      and the UI pass the user drove by hand)
    score-bb55cb67.svg  raw score data the report quotes
    score-bb55cb67.png  the score card at 2×, as posted on X
    data/             the score, the checks and the commits as text
    phase-11.mov      the card system and the HUD in play, 66 s (36 MB)
```

A new phase adds `phase-N/README.md` and one row to the table below.

**Closing a phase always covers all of these together.** When a phase is scored or its report is
asked for, every item is done, not just the report:

1. Copy the score SVG from `.nullrouter/` into `phase-N/` and fill the report's score tables.
2. Write `phase-N/README.md`: what was built, what cost more than it should have, score, ledger,
   still open, snapshot checklist.
3. Book and close the session in the ledger with `.nullrouter/tools/session.mjs` (`new`, `log`,
   `close`, `index`), so `sessions/index.md` and `sessions/data/sNN.json` gain the row, then quote
   it in the report's Ledger section.
4. Add the phase entry here, and update the root `README.md` (status, milestones, phase table) and
   `SPEC.md` (milestones, changelog).
5. Fill the commit tables once committed. Anchors `#phase-N` and
`#phase-N-commits` stay stable so old links keep working.

| Phase | Report | Commits | Closed |
| --- | --- | --- | --- |
| [1](#phase-1) | [phase-1/](./phase-1/) | 5 | 2026-10-21 |
| [2](#phase-2) | [phase-2/](./phase-2/) | 8 | 2026-10-21 |
| [3](#phase-3) | [phase-3/](./phase-3/) | 3 | 3b scored 2026-10-23; 3a open |
| [4](#phase-4) | [phase-4/](./phase-4/) | 4 | scored 2026-10-24 |
| [5](#phase-5) | [phase-5/](./phase-5/) | 3 | scored 2026-10-24 |
| [6](#phase-6) | [phase-6/](./phase-6/) | 2 | report only, 2026-10-27 · `s06` unmeasured (Claude Code + Opus) |
| [7](#phase-7) | [phase-7/](./phase-7/) | 3 | scored 2026-10-28 · $5.43, `s07` `hit` |
| [8](#phase-8) | [phase-8/](./phase-8/) | 3 | scored 2026-10-29 · $26.87, `s08` `overrun` |
| [9](#phase-9) | [phase-9/](./phase-9/) | 3 | closed for report 2026-10-30 · $1.13, `s09` `overrun` |
| [10](#phase-10) | [phase-10/](./phase-10/) | 34 | closed for report 2026-11-02 · $13.11, `s10` `overrun` · video 50 s |
| [11](#phase-11) | [phase-11/](./phase-11/) | 2 | closed for report 2026-11-04 · $3.63, `s11` `overrun` · UI pass uncommitted by design · video 66 s |
| [12](#phase-12) | [phase-12/](./phase-12/) | 0 | closed for report 2026-11-06 · $55.17, `s12` `overrun` · whole phase uncommitted · no video |

---

<a id="phase-12"></a>
## Phase 12

**The VFX engine in the game**
Closed for report 2026-11-06 · [report](./phase-12/) · ledger [`s12`](../sessions/data/s12.json) ·
[back to top](#phase-index)

Two of spec-86703e's four goals, then the longest pass the user has driven. The Style Lab's engine went in under
`src/vfx/` behind one bridge (`src/game/vfx.js`), and the old aura and slash smear came out. Then every pinned
card's special was played in the room and reshaped until it read right. The tide wave became a whirlpool, and the
tornado became the room's own smoke turning in a narrow rope. The storm got forked bolts that re-strike and
lightning that crawls the floor. The fire floor became an ember bed under patches of flame. Statuses act on bodies
(`afflict.js`), every special hit leaves the card's burn, and creeps take ring slots and attack tokens round the
hero. Only the pinned card ever plays. $55.17 over 2,616 turns in one context bought 16 items at $3.45 each: the
dearest phase, and the most to see.

```mermaid
flowchart LR
  pin["pinned card"] --> charge["ultCharge · aim ring"]
  charge --> rel["ult.js · 15 styles"]
  rel --> hit["room.ultHit<br/>damage · burn · statuses"]
  rel --> linger["linger.js<br/>aftermath · spots"]
  linger --> burn["room.burnField"]
```

### Phase 12 state

- **Engine:** `src/vfx/` has 52 modules and 10,626 lines, with `CATALOG.md` green (17 statuses, 15 styles,
  10 deaths). It is imported only through its namespace. The game owns hitstop, shake, flash and numbers.
- **Specials:** inferno, Cinder volley, glacier, gale, Dune tornado, rift, throughline, whirlpool, storm, and the
  buff specials. The charge runs 0.8 → 1.4 s with the disc at 2.2 → 3.7 m. Placed styles aim at the cursor,
  clamped to the card's reach.
- **Bodies:** card burn on every hit, aftermath burn inside the fire's spots, statuses in `game/afflict.js`, and
  the creep ring in `combat/creepMind.js`. The pool has 27 cards.
- **Open:** goal 3 (captures against the refs) and goal 4 (the VFX director). The wind special's bad colour is
  guarded, not found. `cards-check` is stale against the 27-card pool, two dead files remain, and nothing is
  committed.

<a id="phase-12-commits"></a>
### Phase 12 commits

None. The phase is in the working tree: 35 changed files, 6 deleted, 61 new in `src/` and `tools/`
([detail](./phase-12/data/commits.txt)).

---

<a id="phase-11"></a>
## Phase 11

**The card template in the HUD**
Closed for report 2026-11-04 · [report](./phase-11/) · [video](./phase-11/phase-11.mov) · ledger
[`s11`](../sessions/data/s11.json) · [back to top](#phase-index)

Two of spec-bb55cb's five goals, then twenty turns of the user taking the result apart. The page became three
places — the room, `?mode=cards` and a `?mode=vfx` that says it is not built — and the room's hand, deck back and
opened card stopped being the old trading-card frame and became the Style Lab's card, ported into
`src/ui/card/` with no three.js in it. What followed was not planned: icons at 300 × 150 px because the lab sized
them inline and the port dropped the line, outlines nobody asked for at four corners, empty hand slots read as
cards, a shrine that zoomed and fanned its cards in white, a held-up card that panned with a glow. All of that is
in the working tree uncommitted, as the spec's scope asks.

```mermaid
flowchart LR
  q["?mode="] --> m["core/mode.js"]
  m -->|cards| s["sandbox/cards.js<br/>grid · turntable · art upload"]
  m -->|room or unknown| r["room.js"]
  s --> t["ui/card/<br/>one template"]
  r --> h["ui/card/hud.js<br/>hand · deck · inspect · full art"]
  h --> t
```

### Phase 11 state

- **Modes** — `?mode=` is read before anything is built: `cards` is the sandbox, `vfx` prints a boot note and
  opens the room, anything else is the room. `src/main.js` is only that branch; the room moved whole to
  `src/room.js`, with the settings file and the card set loaded once for both pages.
- **Template** — `src/ui/card/` (`card`, `data`, `colour`, `icons`, `art`, `styles`) plus `hud.js`, `fullArt.js`;
  the hand's faces at 176 × 245 with a 92 px rule to the fan's middle, the deck's back, the inspect face capped
  to a third of the window, and full art on a button at the top right. Outline defaults to 0.
- **Sandbox** — `src/sandbox/cards.js`, `turntable.js`, `cardStyleControls.js`: every card at 240 × 336,
  360 × 504 and 112 × 156, each back, a turn, a reset and an upload through the card's filter, on
  `CFG.cards.style` (cel art, levels, ink, border, fade, stat icons).
- **Fight** — untouched. The hand's fan follows the count (one card upright, two at ±4°, more fanning about
  the middle), and no empty slot waits beside a drawn card.
- **Checks** — `build` 171 modules, 1411.4 kB · `modes` 27/27, no page errors · `smoke` no page errors ·
  `name-collide` clean.
- **Open** — spec goals 3, 4 and 5 (the VFX sandbox, the sword VFX behind a lab toggle, the low-life grade);
  `modes.mjs` covers the cards half only; the UI pass is uncommitted; the video is in.
- **Score** — $3.63, 27.8M tokens, 510 turns, $0.0071 a turn and $0.73 a delivered item.
  [Source](./phase-11/score-bb55cb67.svg). Ledger `s11` closed, verdict `overrun`, 5 delivered and 3 carried.

<a id="phase-11-commits"></a>
### Phase 11 commits

| Commit | Time | Subject |
| --- | --- | --- |
| `7ccc42d` | 03:03 | spec: Modes and card sandbox |
| `67fff32` | 03:29 | spec: Card template in the HUD |
| — | — | the UI pass, uncommitted at close: 10 files, +1,154 / −852 |
| — | — | this report, named in the commit after it |

---

<a id="phase-10"></a>
## Phase 10

**Twenty goals in one night**
Closed for report 2026-11-02 · [report](./phase-10/) · video 50 s · ledger
[`s10`](../sessions/data/s10.json) · [back to top](#phase-index)

Spec `spec-8efe45` put twenty goals in a row and asked for them in one night, one session per goal, each in a
fresh terminal. Thirteen landed, two are partial, one waits on clips only the asset session can bring, one
was deferred by the user and three were never started. The night rebuilt the cards from the author's sheet — one body and one stat line,
twenty cards, every one of them +5 points and −2 of deducts, a colour per card blended in OKLab into one build
colour that the aura, the cut, the smoke and the hit light all read — and then rebuilt what the fight shows:
a guard that runs on breath and breaks, a blow that plays on the body, a creep's swing that lands on the frame
its own clip puts the hand through, and a grass field that answers a body until it has sunk away.

```mermaid
flowchart LR
  subgraph got[Landed]
    g1["1-2 clip slots<br/>named config"]
    g2["3-6 guard pose, turns<br/>swing frame, deflect"]
    g3["7-8 breath<br/>the body reacts"]
    g4["9-12 cards, enemy lines<br/>grass, wind, placement"]
    g5["15 VFX pass, the smear"]
    g6["overlay: cards, deck<br/>corners, dev tools"]
  end
  subgraph left[Left]
    l1["13 sit at the shrine<br/>needs clips"]
    l2["14 better run<br/>deferred"]
    l3["16 particles · 17 distance<br/>19 loader · 20 signal cards"]
  end
  got --> left
```

### Phase 10 state

- **Score** — $13.11, 168.0M tokens, 2,129 turns, $0.0062 a turn and $1.01 a delivered goal.
  [Source](./phase-10/score-8efe453a.svg). Ledger `s10` closed, verdict `overrun`, 13 delivered and 6 carried.
  Opus is 75 % of the spend; cache reads are 43 % and output 32 %.
- **Cards** — no bases and no classes; one 100 hp body, twenty cards of +5/−2 in percent of the holder's own
  line, no stat under 25 %, DR capped at 60 %; element 3 / effect 2 / stat 1 blended in OKLab with the chroma
  restored; slots by tier (creep 0, card creep 2, elite 3, boss 4–6).
- **Fight** — breath 100 spent by block 14, deflect 2, blow 16, cut 7, finisher 12, roll 12, refilled 14/s
  after 2 s; the guard breaks at zero and locks the blade 20 ticks; a deflect window of 12 ticks from the key;
  the creep's blow on its clip's contact frame (left hand, frame 39 of 75).
- **Look** — the old slash, its ribbon and two shaders are deleted; the cut is three additive bands off the
  blade tip's last 190 ms; one aura per body (a ground ring by default); the overlay follows the reference
  sheet — diamonds, thin lines, green gains and red deducts, a trading-card frame for hand, deck and the
  opened card, and one switch for the dev tools.
- **Checks** — `build` 159 modules, `panel-check` 297/297, `boot-config-check` 32/32, `clipslot-check` 16/16,
  `turn-check` 8/8, and `cards`, `vfx`, `stamina`, `hero-death`, `deflect`, `creep-swing-tick`,
  `enemy-deck`, `grass` and `overlay` all green.
- **Open** — `deck-check` already failed before the night's last commits (its shrine pick never arms a
  deck; the overlay pass adds `overlay-check`, which does cover the hand and the deck); the real knockdown,
  get-up, sit and run clips are the asset session's; particles, distance, loader and the signal cards are
  untouched. Six gaps that no goal covered are written into `.nullrouter/tasks.md`.

### Phase 10 commits

34 in order over one night, `84f43ff..967c470`. The full list with dates and messages is in
[`phase-10/data/commits.txt`](./phase-10/data/commits.txt); the report reads them as one session.

| Commit | Time | What it did |
| --- | --- | --- |
| `d05e207` | 17:23 | feat: load the hero's clips by role, as clip slots |
| `4a7f8c6` | 17:30 | feat: boot from a named config file, and say when it cannot |
| `9f69268` | 17:47 | feat: the guard's hand comes down to the chest, and a let-go button lets go |
| `041551a` | 17:52 | Run and sprint turn gradually: the feet ease toward the keys instead of snapping 45° |
| `1e7409d` | 18:00 | feat: the Creep's swing lands on its clip's contact frame, through the resolver |
| `304357e` | 18:08 | Creep swing lands on the swinging hand's pass (frame 39, left), and a blocked blow costs the pools nothing |
| `1f83edf` | 18:17 | Perfect deflect: a guard raised with the blow coming turns it and throws the Creep out of its swing |
| `843093d` | 20:58 | config files: mapctrl-settings.json -> settings.json, drop theme-cinematic |
| `5b1439a` | 20:59 | Revert the config rename: keep mapctrl-settings.json, its name as the user had it |
| `ee8bb16` | 21:11 | Stamina: the guard's breath, spent by blocks and deflects, the guard breaking on empty |
| `f6d851d` | 21:28 | The hero shows a blow: a react clip over the whole body, a stagger on a heavy hit, and going down and getting up; a landed blow takes a third of th… |
| `4856921` | 21:42 | Card authoring: the card set is settings data — bases, pool, suits and the deck a run starts with are read from CFG.cards, checked before play, and… |
| `4e711f6` | 21:52 | goal 10: enemy line — types, levels, and the cards each foe draws |
| `0fbacf3` | 22:09 | Panel: chapters, nav chips and a find box, so a group is two clicks away |
| `b692575` | 22:16 | goal 11: grass and wind on the Creep — its press follows the body down until it has sunk away, and each swing throws a wind-up gust and a blow on t… |
| `116e2b5` | 22:33 | goal 6 recheck: deflect holds on scaled enemy lines, costs less breath than a block |
| `5741a8a` | 22:35 | stamina: the deflect window counts from the key, so a guard recovering from a break cannot turn a blow nobody pressed for |
| `0a3f0d3` | 22:40 | The guard can run out: refill waits longer than a swing, blocks cost a fifth, Creep swings every 3.1 s |
| `6389f9e` | 22:52 | A cut spends the breath too, and a frame that goes black names its cause |
| `bd9da92` | 23:00 | Stamina: the wait comes down to 2 s and the refill slows, and the roll is paid for out of the pool |
| `aad3b7c` | 23:05 | hero: an empty pool costs the guard, not the limbs — rolling and swinging stay free of breath |
| `47ff386` | 23:13 | Cards: a speed mod no longer NaNs the body; a guard break refuses the roll |
| `126d8e9` | 23:29 | Goal 12: shrine and dummy positions set by hand (panel placement groups, hub rebuild on the spot signature, live dummy moves) |
| `78cb285` | 23:47 | Placement moves live, and a panel drag survives a refresh from a named config |
| `e22471f` | 00:10 | Cards: one body, the twenty-card pool, the build's colour, slots and tiers |
| `6e4377f` | 00:34 | vfx pass: neutral shapes tinted by the build's colour, one aura per body |
| `f0a3950` | 00:44 | Build indicator: one additive ring on the ground, no shapes worn by default |
| `71e2d30` | 00:55 | Slash VFX: three-band blade smear and a card ramp that colours it |
| `e05c270` | 01:06 | One slash: the smear follows the blade tip; the fall topples and the knockdown/get-up slots are in |
| `4c0aeed` | 01:19 | The smear is timed by the age of the blade's own reads: a swipe on every tick of the cut, filled in across a fast strike, and not a stroke across t… |
| `bbd84d4` | 01:27 | Cards: put any card back at any time; the cut is one blend; the roll shakes the room's smoke |
| `42410aa` | 02:30 | The overlay is the reference's style, cards are trading cards, and the blade's swipe is the blade's own path |
| `233a57a` | 02:31 | Phase 10: the session report, its score card and the data behind it |
| `967c470` | 02:32 | Phase 10: the video is in, and the report says so |


---

<a id="phase-9"></a>
## Phase 9

**The shrine and the deck**
Closed for report 2026-10-30 · [report](./phase-9/) · [video](./phase-9/phase-9.mov) · ledger
[`s09`](../sessions/data/s09.json) · [back to top](#phase-index)

The room had a fight in it and nothing to make one out of. Phase 9 added the thing you build a body at: the
summit's robed figure grown to 12.85 m on the court's east lawn, a screen where you choose one of four base
cards and twenty of thirty pool cards, and a deck that sits face down until something turns on you, then hands
you a card every 30 s up to base + 3. The cards are not a list of numbers: the base card is the body, the hand
is summed onto it every draw and taken off every put-back, and the pools, the pace and every cut's damage read
that sum. Hand and deck are drawn as cards now, half off screen, and holding one up stops the game while you
read it. Two feel repairs came with it: the camera's focus is clamped so the world's lip can't enter the frame,
and the body turns to the cursor through a deadzone, a delay and a cone instead of snapping. An earlier idea
in the phase — drawing every second frame for a stutter — was built and then removed at the user's word, since
the pauses it swallowed were the point.

### Phase 9 state

- **Shrine** — `statue.glb` at 4.6× (12.85 m) on a 4.4 m plinth at (7, 3), two braziers, a hem light; held to
  ndc 0.69 / −0.39 at the play camera and to an open 6.61 m ring with grass to the stone.
- **Cards** — four bases, thirty pool cards in four suits, `from` + `add` = `total` in `cards/stats.js`; the two
  pools, `paceScale()` and `attackScale()` all read the total.
- **Deck** — `handSize 3`, `drawSeconds 30`, `deckSize 20`; asleep until aggro; a put-back goes under the deck
  and restarts the 30 s.
- **Screens** — shrine screen (twenty exactly or it will not close), hand bottom left, pile bottom right,
  hover lift, one card held up and leaned with the game paused.
- **Bodies** — bars and the base sigil over the hero (162 × 44 px), health over each Creep (146 × 35).
- **Feel** — camera focus clamped to 16.54 m; turning at 900 °/s with a 6° deadzone, 50 ms hold, 150° cone;
  one ground ring per impact (hit 1.96 m, block 2.91 m, hurt 2.60 m, fall 5.24 m).
- **Checks** — `build` 132 modules, `verify` 28/28, `panel-check` 245/245, `cards-check` 62/62,
  `deck-check` 36/36, `creep-check` 0 errors, `hub-smoke` ok.
- **Open** — rounds, enemy card drops, objectives as a card type, card VFX and art, the Creep standing in the
  shrine's reach, frame rate on a real screen.

<a id="phase-9-commits"></a>
### Phase 9 commits

| Commit | Subject |
| --- | --- |
| `528c250` | feat: the shrine and the deck — lip clamp, turning by degrees, ground force, robed shrine, base cards, pool, deck clock |
| `ff9257d` | chore: update the system settings |
| `d5e2e10` | docs: add the phase 9 report, the video, book s09, update the docs |

---

## Phase 8

**The feel pass**
Closed for report 2026-10-29 · [report](./phase-8/) · [video](./phase-8/phase-8.mov) · ledger
[`s08`](../sessions/data/s08.json) · [back to top](#phase-index)

No new content, all feel. The simulation moved onto a fixed 60 Hz tick with a clock per body, so hitstop
freezes only the attacker and the target, and every move became data on one runner with cancel windows and
input buffers. On top of that, the Vagrant was retuned while the user played it. The run is faster with a
wider stride. The roll follows the held direction and goes through enemies. The combo is three cuts that
blend into each other. Holding the attack key throws the string, and holding the right button raises a
one-arm guard. A tuning lab, two presets and a verify suite keep it measurable.

### Phase 8 state

- **Core** — `fixedStep.js`, `bodyTime.js`, per-target hitstop; resolver and reactions on the contact tick;
  camera punch and shake with an accessibility slider; 2-tick flash.
- **Vagrant** — run 4.98 m/s; combo horizontal 5/2/12 + overhead 4/2/12 in random order, then finisher
  10/3/20, 6-tick overlap; string on a held left (18 ticks); guard on the right button, front 150°; roll 22
  ticks, untouchable 1–12, through enemies. Backhand, lunge and kick removed.
- **Effects** — blade trail on the real blade; grass and smoke gusts along a move's travel.
- **Lab** — per-move timeline, attack switches, guard group, Snappy and Original presets (`B` swaps);
  settings v19.
- **Checks** — `build` 118 modules, `verify` 28/28, `playtest` no errors.
- **Open** — strafe/backpedal clips, roll clip speed, a dash-slash clip for the skip, no recoil on a blocked
  Creep swing, frame rate on a real screen.

<a id="phase-8-commits"></a>
### Phase 8 commits

| Commit | Subject |
| --- | --- |
| `f38e4d4` | feat: the feel pass — fixed tick, per-body hitstop, three-cut combo, roll, string, guard, tuning lab |
| `c4f04c0` | chore: update the system settings |
| `b36126b` | docs: add the phase 8 report, the video, book `s08`, update the docs |

---

## Phase 7

**One Creep in the hub**
Closed for report 2026-10-28 · [report](./phase-7/) · [video](./phase-7/phase-7.mov) · ledger
[`s07`](../sessions/data/s07.json) · [back to top](#phase-index)

One enemy, end to end. The Creep is the stone golem from the user's Tripo account, auto-rigged in Mixamo on
the Standard Skeleton and given five clips there (idle, walk, attack, hit, death), converted to GLB in headless
Chromium and built into the hub at three times the Vagrant's height. It stands in the east corner until a hero
comes within seven metres, walks them down, swings, flinches on a heavy cut or on a cut that lands on its arm,
and on its last point of health plays its death clip, sinks through the floor and stands up again six seconds
later. Hits land exactly as they do on a dummy, because the enemy is a target in `combat/resolve.js` like the
dummies are. The grass parts round it and the smoke opens a lane as it walks, through one `bodies()` list, so
the next enemy gets both for free.

### Phase 7 state

- **Creep** — 4.5 m at scale 3, 120 health, aggro 7 m, leash 16 m, swing reach 3 m, respawn 6 s. One instance,
  in the hub's east corner. Its clips start on the frame they are asked for, so a kill happens on the hit.
- **Feedback** — flash, damage numbers, hitstop and shake unchanged from the dummies, plus the heavy-only
  flinch so a light combo does not freeze the body in a restarting hit clip.
- **Effects** — `grass.js` takes four enemy bodies with a radius and a push; the smoke is stirred by the same
  bodies at 1.6× the hero's strength.
- **Attack key** — the hold-to-lunge is gone from `hero.js`, the panel and `CFG`; left click is a single cut.
- **Dummies** — moved from the west edge at `z −3` to the open lawn at `z 4, 7, 10`, so the grass grows round
  them.
- **Checks** — `build` 107 modules, `hub-smoke` 0 errors, `creep-check` 0 errors, `panel-check` 83/83,
  `creep-assets-check` 6/6 real downloads.
- **Open** — no path finder (the body slides on collision), the sink is the only death style (no dissolve, no
  per-death dispose and rebuild), and `CFG.creep` has no panel rows yet (settings still v14).

<a id="phase-7-commits"></a>
### Phase 7 commits

| Commit | Subject |
| --- | --- |
| `bee90eb` | feat: one Creep in the hub — Tripo golem, Mixamo clips, brain, hit feedback, grass and smoke |
| `e2d06e6` | chore: update the system settings |
| `d64dd27` | docs: add the phase 7 report, the video, book `s07`, update the docs |

---

## Phase 6

**The hub scene, matched to the reference, with a melee Vagrant**
Report only, closed 2026-10-27 · [report](./phase-6/) · [video](./phase-6/phase-6.mov) · ledger
[`s06`](../sessions/data/s06.json) unmeasured · [back to top](#phase-index)

Two parts, one phase. **A** made the courtyard a mountain summit generated from seeds: ground, cliff, depths,
grass, flowers, trees, bushes, rocks, walls, gate and path, in the project's own engine. **B** took that hub
to the reference sheet: its layout, its stone and props modelled in Tripo and colour-matched to the sheet,
its dusk look, smoke and depth. B also made Vagrant melee-only: a Tripo model rigged on the Mixamo skeleton,
playing Mixamo's one-handed melee clips at their own speed. B ran in Claude Code on Opus outside
nullrouter, so `s06` is booked unmeasured: no dollar figure, and kept out of the series totals. There is no
score card.

### Phase 6 state

- **Hub** — the reference layout. Tripo kit pieces in `island-kit/glb/` replace the generated stand-ins as
  they load; the path is one painted texture; smoke, depth haze and far islands round the island.
- **Vagrant** — the rigged model in `assets/vagrant/`, 13 Mixamo clips, a four-cut combo plus leap, spin, kick
  and roll. No shooting.
- **Blender kit** — still the base room under the hub; its removal is open.
- **Checks** — world 26/26, panel 84/84, portal 13/13, shrine and hub-smoke clean; collide, depths, gate and
  walls fail, all from before part B.

<a id="phase-6-commits"></a>
### Phase 6 commits

| Commit | Subject |
| --- | --- |
| `878a761` | feat: the reference hub, the Tripo island kit, and a melee Vagrant |
| `a82ba44` | docs: add the phase 7 report, a Claude Code + Opus session snapshot |

A third commit merges the phase 7 write-up into phase 6, books `s06` and adds the video. It can't name itself,
since its hash only exists once it lands.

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

**M2 Look lab · post chain, atmosphere, bloom, tilt-shift, grade · shading, outlines · panel and presets · fps/draw-call readout and screenshot**
Closed 2026-10-21 · [report](./phase-2/) · [back to top](#phase-index)

### Phase 2 commits

| Commit | Subject | Files |
| --- | --- | --- |
| `7c8104b` | spec: post-skeleton | 5, +339 |
| `a4adc17` | spec: haze-by-depth | 6, +371 |
| `5e49b73` | spec: volumetric-cones | 13, +2,053 |
| `c6d92bd` | feat: add the look lab post chain | 17, +2,476 |
| `fbe4fe9` | chore: add the room texture set | 43, binaries |
| `13bf418` | chore: add settings update and the session ledger | 6, +327 |
| `84f1f4d` | docs: add the phase 2 report | 6, +329 |
| `17aad20` | docs: close the session ledger | 4, +59 −14 |

Three commits carry one goal each, cut at goal boundaries; `c6d92bd` carries goals 4 to 10 in one
piece — bloom, tilt-shift, grade, shading and outlines, the look panel, the two presets, the
readout and capture, and the rewritten phase-1 checks. `fbe4fe9` is the room texture set, committed
unused. `64eea89` (settings export) and `ce92ead` (phase-1 video) landed between the phases and
belong to the phase-1 record.

### Phase 2 state

- **Chain** — scene into an offscreen target, then atmosphere → bloom → tilt-shift → grade, the
  last pass owning the canvas and the sRGB encode; eight draws a frame. A failed allocation falls
  back to the plain render once, loudly.
- **Atmosphere** — `THREE.Fog` replaced by depth fog read from the scene target's depth texture,
  plus two volumetric cones (key and brazier) marched in view space with drifting noise, adaptive
  steps 24 down to a floor of 12, the key cone shadow-aware so dummies and the hero cut holes in it.
- **Image** — half-size separable bloom with the threshold converted from display to linear;
  tilt-shift keeping the fighting plane sharp and blurring above and below; one full-size grade
  (exposure, contrast, saturation, temperature, tint, vignette, grain).
- **Materials** — toon count, three bands and softness on a ramp texture rewritten in place (no
  recompile); outline width, colour and on/off through one shared material.
- **Lab** — 52 look controls in 8 groups from one table with bounds in `LOOK_RANGES`; single-open
  accordion; every value saved and restored.
- **Presets** — Bright and Gloom as complete look patches, loaded in one click. Gloom measured at
  floor 33/255, far wall 23, dummy cloth 107, outline 27 levels under the floor.
- **Readout** — fps and draw calls at 2 Hz from the same meter the step budget spends, and a
  screenshot button that redraws then reads.
- **Checks** — six commands, 354 assertions. `harness.mjs` and `bundle.check.mjs` were rebuilt this
  phase: both now assert, and neither is a snapshot any more.
- **Score** — $2.02, 56.3M tokens, 1,014 turns, $0.0020 a turn. [Source](./phase-2/score-e58e33f3.svg).
  The captured cost is roughly double the $1.00 session cap; the ledger is closed, verdict
  `overrun`, 8 delivered at $0.25 each and 8 carried.

### Phase 2 carried forward

- **Lighting surfaces from a beam** — the atmosphere pass lights the air, never a surface; a beam
  that throws light on the floor or on a body is M7 work.
- **The pillars face away from the brazier**, so their visible faces stay out of the orange. Deferred
  with the lighting question, not a bug.
- **Frame rate** — about 55 fps at the user's view, inside the step budget's 50–58 dead band, so the
  march returns nothing there. Heaviest: the atmosphere march, then the tilt-shift.
- **M7 look pass** — Bright and Gloom are lab presets, not the game's look; no shipping preset, no
  VFX or decal atlases.
- Block, jump and parry are still bound with no move; the second-keyboard scheme in `core/input.js`
  is dead weight to remove at M5.
- `origin/main` `7fa25f7` (Phaser) untouched; force-push still pending.

---

## Phase 3

**Models · 3a characters (not started) · 3b environment: nature, ground and room assets in Blender**
3b scored 2026-10-23 · [report](./phase-3/) · [back to top](#phase-index)

### Phase 3 commits

| Commit | Subject | Files |
| --- | --- | --- |
| `7951df5` | chore: add the seamless ground tiles | 18, binaries |
| `5cb2aa9` | chore: book session s03 | 2, +72 −2 |
| `767f794` | docs: add the phase 3 report | 7, +203 −2 |

The record commit after these fills in this table, so it is named in the commit after it.

### Phase 3 state

- **Where it was built** — a live Blender session on a second machine (Ryzen 9 7945HX, 96 GB,
  RX 7900 XTX), driven through MCP for Blender, with nullrouter in non-spec execution mode on
  `claude-opus-5-5`.
- **Nature** — tree, dead tree, reeds, bush, log and stump, boulders.
- **Ground** — six 2×2 m wrapping tiles, plus seamless 1024 px colour, height and normal images in
  `assets/ground/tiled/`.
- **Room** — broken pillar, brazier, banner, gate arch, rubble; floor, wall and wall-trim tiles.
- **Showcase** — a `Showcase` scene laying every asset along a path of the ground tiles, front and
  isometric cameras.
- **Score** — $8.72, 23.4M tokens, 241 turns, $0.036 a turn. [Source](./phase-3/score-82e93b0c.svg).
  Ledger `s03` closed, verdict `overrun`, 11 delivered at $0.79 each and 6 carried.

### Phase 3 carried forward

- **3a characters** — Tripo for models and animations, not used yet; rigging still to look at.
- **Export** — per-asset render views and the tile colour and height textures are not exported.
- **Look** — ground tiles not signed off; floor cracks and wall moss missing.
- **Game** — nothing wired in; `src/world/room.js` still builds the floor from flat boxes.
  *Done in [phase 4](#phase-4): the arena is now built from the kit.*
- **Tooling** — raise the MCP step limits before 3a.
- **The .blend** lives only on the Blender machine; save it before anything else.

---

## Phase 4

**M6a environment models, in the game · the 3b environment exported as one GLB and built into the arena · camera yaw**

Models now come before enemies: M6a (environment) is done, M6b (characters) is next, and M4
(enemies and hazards) has not started.
Scored 2026-10-24 · [report](./phase-4/) · [back to top](#phase-index)

### Phase 4 commits

| Commit | Subject | Files |
| --- | --- | --- |
| `4792e03` | chore: add the environment kit | 2, binaries |
| `52b5001` | feat: build the arena from the environment kit | 15, +1,454 −153 |
| `634b0de` | chore: add settings update and book session s04 | 3, +180 −83 |
| `a627f5a` | docs: add the phase 4 report | 7, +235 −19 |

The record commit after these fills in this table, so it is named in the commit after it.

### Phase 4 state

- **Kit** — `assets/mapctrl_kit.glb`, 20 named pieces, loaded once at run time; the page is now
  served, not opened from disk.
- **Room** — 12 × 8 floor with a cobble lane from gate to ledge, trim and panel walls at modelled
  height with the arch centred, three pillars and one fallen, four corner braziers, two banners,
  nature hugging the walls.
- **Collision** — measured from the placed pieces; the south ledge drops and respawns the player.
- **Lab** — Room switch (kit or placeholder) and a camera Yaw slider; movement turns with the camera.
- **Score** — $5.55, 16.5M tokens, 212 turns, $0.026 a turn. [Source](./phase-4/score-ef7f7685.svg).
  Score cards redesigned in nullrouter this phase for readability; every phase's card now uses it. Ledger `s04` closed, verdict
  `overrun`, 9 delivered at $0.62 each and 5 carried.

### Phase 4 carried forward

- **Layout** — first pass only; the rearrange, including low broken side walls, is still to come.
- **Characters** — next. Technical execution moves to `deepseek-v4.1-flash` as an experiment;
  Opus stays for asset generation.
- **Void** — fall and respawn only; health loss and knockback are M4, which comes after the characters.
- **Performance** — frame rate with the kit unmeasured; the 247k-triangle tree kept unless it is slow.

---

## Phase 5

**The playable pass · machine gun and roll · the charged bolt · smoke as a moving volume · wind,
portal, ground, sky and camera**

Feel work in place of new milestones: the shooting, the roll, the effects and the look that M3
and M7 had parked, plus the room and ground the kit left rough. M6b (characters) still comes
next, and M4 (enemies) still waits on it. Part of the pass was an Opus pass the user ran
themselves, which added some of the post-processing, particles, effects, shooting, shake and
zoom; it sits inside the opus money line.
Scored 2026-10-24 · [report](./phase-5/) · [score](./phase-5/score-d8a195e4.svg) ·
[video](./phase-5/phase-5.mov) · [cost data](./phase-5/costs.json) · [back to top](#phase-index)

### Phase 5 commits

The pass landed in three commits: the code and the rebuilt bundle, the settings export with the
`s05` ledger, then the report with the video and the score card. The record commit after these
fills in this table, so it is named in the commit after it.

| Commit | Subject | Files |
| --- | --- | --- |
| `6fb4ffb` | feat: the playable pass — pulse gun, roll, charged bolt, smoke volume | 53, +10,582 −649 |
| `255db34` | chore: add settings update and book session s05 | 3, +433 −145 |
| `b33e4b0` | docs: add the phase 5 report | 7, +550 −14 |

### Phase 5 state

- **Shooting** — the sword is gone. LMB is a pulse gun: 14.3 pulses a second, 3 damage, no magazine
  and no reload, since the interval is the only thing between shots; E or the right button winds up
  and fires the charged bolt, power scaling speed, size, damage and light from 0.28 to 1. Both go
  through the resolver.
- **Panel** — one `Shooting` group holds both weapons side by side: the gun's shot, the gun's
  pulse, the bolt's charge and the bolt's flight, each a labelled half. The charged bolt's own
  numbers are sliders for the first time, and its damage is edited here rather than in the move.
- **Movement** — Space rolls: a forward somersault, 3.8 m over 0.42 s, knees tucked. It replaces
  the dash. The gun comes up level to fire and falls back to the carry when the trigger is let go.
- **Hit feedback** — a hit body flashes pink and fades back to its own colour; numbers are 21 px
  and pop.
- **Smoke** — a 3D volume with holes and a rolling lid, marched front to back, holding mass and
  velocity in a 128 × 96 grid, so walking opens a lane with a ridge along its edge and the flow
  keeps travelling after it stops. Nothing moves it but bodies, shots and wind.
- **World** — portal in the north arch, north wall filled either side of it, a 29 m ground apron
  each side with grass, one wall course at 2.60–2.68 m, no gates and no gaps. Battleground and its
  trees deleted.
- **Costs** — the frame is 73.5M of work, 17% of what it was before the quality levers; 7 point
  lights, 24 bolts of which 3 are lit, 96 gun pulses, one instanced draw for bolt and charge FX,
  30,000 blades at 7.0 / m². [Data](./phase-5/costs.json).
- **Checks** — nine with totals, 266 assertions, plus `grass-check`, `floor-check` and
  `lean-check`. The build is clean.
- **Not seen running by the harness** — no browser and no GLSL compiler here. Two shader faults
  were caught in the user's browser and fixed (a float times an integer constant, three panel
  sliders with no range). The last build, after the magazine and reload were removed, has not been
  confirmed running.
- **Score** — $11.46, 148.6M tokens, 1,627 turns, $0.0070 a turn and $0.82 a delivered item.
  [Source](./phase-5/score-d8a195e4.svg). Ledger `s05` closed, verdict `overrun`, 14 delivered and
  8 carried. Escalation is 29% of the spend, the first phase over the 25% soft cap: opus carried
  71%, the user's own Opus pass on post, particles, shooting, shake and zoom included.
- **Video** — [`phase-5.mov`](./phase-5/phase-5.mov), 19.7 s of the pass being played, shot by the
  user at 1920 × 1000 and 60 fps.

### Phase 5 carried forward

- **The bolt is fired by a move** — its damage is the move's, scaled by charge, so the frames stay
  under `Move · Shot` while the damage now sits under `Shooting`. If the move framework goes, the
  damage has to follow it into the bolt.
- **Effects → Slash is dead** — no move carries a hitbox any more, so nothing spawns a swing.
- **Dummies has one button** — reset, plus a note. Armour and the DPS window want sliders.
- **Two readings unconfirmed** — "remove the walls" as removing their height, "move to the
  centre" as centring the ground rather than the camera framing.
- **Tuning** — the first felt pass is in; the bolt, the smoke and the camera kick are still
  expected to move with play.
- **Before this phase** — the room rearrange, low broken side walls, void edge without health
  loss; M6b characters and M4 enemies not started.
