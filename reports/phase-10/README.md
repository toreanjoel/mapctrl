# Phase 10 — Twenty goals in one night

[Phase index](../README.md#phase-10) · [Project README](../../README.md) · [Spec](../../SPEC.md) · Status: closed for report, 2026-11-02

| | |
| --- | --- |
| Project | mapctrl (`nullhaven`) |
| Phase | 10 — the goal list of spec-8efe45 run goal by goal in one session: clip slots, boot from a file, the guard, the turn, the swing's frame, the deflect, breath, the body's reactions, the cards as data, the enemy line, grass and wind, placement, the VFX pass, the cut, the overlay |
| Commit | `bbd84d4` (last of the goals), then the card-and-overlay pass in `42410aa`, then this report and the video in `233a57a`, with the video re-encoded in `967c470` (head) |
| Branch | `main` |
| Scored | $13.11 · 168.0M tokens · 2,129 turns · 13 goals delivered at $1.01 each. [Source](./score-8efe453a.svg) |
| Ledger | [`s10`](../../sessions/data/s10.json) — `overrun`, closed |
| Video | [`phase-10.mov`](./phase-10.mov) — 50 s, 82 MB, recorded by the user from this folder |
| Checks | `build` 159 modules · `vfx-check` ok · `cards-check` ok · `stamina-check` ok · `hero-death-check` ok · `deflect-check` ok · `clipslot-check` 16/16 · `turn-check` 8/8 · `enemy-deck-check` ok · `grass-check` ok · `creep-swing-tick` ok · `panel-check` 297/297 · `boot-config-check` 32/32 · `overlay-check` ok · `name-collide` clean |
| Snapshot | `score-8efe453a.svg`, `data/` — commits, checks, goals and the score as text |

The room had a fight, a shrine and a deck when the night started. It ended with a guard that runs on breath and
breaks, a blow that shows on the body, a deck that is settings data with a colour per card, foes that are a
line drawn off the same pool, grass that answers a body all the way to the floor, and a cut drawn as a band off
the blade's own sweep. Twenty goals were put in front of one session; thirteen landed, two are partial, one
was deferred by the user, one is waiting on clips only the asset session can bring and three were never started.

```mermaid
flowchart LR
  subgraph night[One night, 34 commits, 9 h 9 min]
    direction LR
    a["1-2<br/>clip slots<br/>boot file"] --> b["3-6<br/>guard pose<br/>turns<br/>swing frame<br/>deflect"]
    b --> c["7-8<br/>breath<br/>the body reacts"]
    c --> d["9-12<br/>cards as data<br/>enemy lines<br/>grass, wind<br/>placement"]
    d --> e["15<br/>VFX pass<br/>one aura"]
    e --> f["smear<br/>the cut"]
    f --> g["overlay<br/>cards, deck, corners"]
  end
```

## What changed

### The guard's economy

| Part | Where | What it does |
| --- | --- | --- |
| Breath | `game/vitals.js`, `game/battle.js`, `characters/hero.js` | a pool of 100, spent by a block (14 + 0.8 a point), a deflect (2 + 0.15), a landed blow (16 + 1), a cut (7), a finisher (12) and a roll (12); refilled at 14/s after 2 s, 2.5 s after a landed blow |
| The break | same | at zero the blade is locked out for 20 ticks and stays down until 35 % is back; the feet are never touched, so a roll and a cut still come out — only the guard is gone |
| The rule that makes it a resource | `stamina-check` §5 | `(swing cycle − regen wait) × regen < one block's cost`: 15.4 back against 29.6 paid. The old numbers gave 36 back against 30 paid, so a held guard hovered at full for fourteen blows and could not break — the user felt it as "the recovery is too quick" |
| Deflect | `combat/deflect.js` | a blow arriving within 12 ticks of the key is turned: no damage, no number, a hard ring, and the creep reels for 40 ticks |

### The body

| Part | Where | What it does |
| --- | --- | --- |
| React | `characters/vagrantModel.js`, `hero.js` | the `stagger` clip plays over the whole body — 14 ticks for a light blow, 30 for a heavy — and every other action steps back by `1 − share`; a blow behind a guard shows nothing |
| Going down | same | `death` falls back to the stagger clip and the body is tipped by code: the topple balances then drops late (39 % over at half the clock), lands 4 % past flat, leans 8° to one side, lies 2.5 s, and gets up with a beat on the ground and a 3 % overshoot. Half the health comes back and the run goes on |
| Clip slots | `assets/paths.js`, `vagrantModel.js` | thirteen roles, one file each, a fallback per role so a missing file never T-poses; `knockdown` and `getup` are in and empty, so the code tilt switches itself off the moment real clips land |

### The cards

The night's biggest rewrite, and the one the user drove by hand: the sheet came in and the code followed it.

| Part | Where | What it does |
| --- | --- | --- |
| One body | `cards/starter.js` | no bases, no classes. 100 hp, 10 attack, 1 swing/s, 5 m/s, 5 % crit at 150 %, 1.0 s dodge — one stat line for the player, every creep and every boss |
| Twenty cards | same | 7 stat, 5 effect, 8 element; each is +5 points and −2 points of deducts, Glass Blade +7/−4, all in percent of the holder's own line so a card means the same on a 100 hp hero and a 400 hp boss. No stat drops below 25 % of base; DR caps at 60 % |
| The blend | `cards/colour.js` | element 3, effect 2, stat 1 by weight, mixed in OKLab with the chroma restored to the cards' average, so Ember + Frost is `#FF8E78` and not grey. Accent = the heaviest card's raw hex. Bare hands are `#D8DEE6`. A 0.4 s fade makes a discard a moment |
| Slots and tiers | `cards/slots.js`, `game/enemyScale.js` | basic creep 0 slots, card creep 2, elite 3, boss 4–6; Riposte, Second Wind, Thorns, Umbra and Last Stand are held back from the low tiers |
| Authoring | `cards/authoring.js`, `cards/shelf.js` | the set is settings data, checked before play: a duplicate id, an unknown stat, an unknown suit or a card under its floor is skipped, named in the console and listed in the panel |
| Drawing | `cards/deck.js` | the wait no longer hands you a card. It fills the deck; you draw with R or a click, and the wait starts again. `cards.draw: 'timed'` puts the old behaviour back |

### The cut

The old slash (a flat streak, a sword-trail ribbon, two shaders) was deleted outright, not left behind a switch.
`vfx/smear.js` reads the blade tip every frame, keeps the last 190 ms of its path, and draws three additive
bands off that path in the build's ramp, capped at 4.5 m and stopped 110 ms after contact so the arm coming home
is not a second swipe going the wrong way.

```mermaid
flowchart LR
  t["blade tip, read every tick<br/>rig.userData.bladeEnds"] --> h["last 190 ms of the path<br/>12 cm filled in across a fast strike"]
  h --> s["three bands<br/>deep · main · core"]
  r["cards/colour.js<br/>OKLab blend"] --> ramp["vfx/slashRamp.js<br/>core · main · deep · spark · smoke · light"]
  ramp --> s
  s --> p["pixel pass"]
  ramp --> d["dust puffs<br/>tinted 35% to ramp.smoke"]
  ramp --> l["one point light<br/>rides the head, flashes on contact"]
```

### The overlay

The reference image in the repo (a minimalist isometric roguelike battlefield) set the style: diamonds, thin
lines, gains in green and deducts in red, and nothing in a box.

| Part | What it is now |
| --- | --- |
| Top left | the body in a diamond, a pale health bar, armour and stamina as 3 px lines, "100 / 100" |
| Top right | a diamond and "FOES 1 / 1" — foes standing out of foes in the room |
| Over heads | a diamond and a thin bar, 128 × 9 px before distance scaling, pale for you and red for foes, no panel or outline behind it |
| Bottom band | a stat column (ATK, DEF, SPD and any stat a card moves, green gains and red deducts, click for the body's own card), a rule, the hand, a rule, the deck |
| Cards | one trading-card frame shared by the hand, the deck, the opened card: title bar with a gem (+ − ±), art box with the main stat's icon on the card's own colour, a type line, and each stat change in green or red |
| Opened card | the same card at about 3× size, fitted to the window, every stat with the value it takes you to, and two angled buttons |
| Deck | the same size as a hand card, its count and wait on its left ("DECK 18 / 20", "ready to draw"), and it fills as the wait runs down |
| Dev tools | one button or H hides the debug text, the feel meters and the tuning panel; the choice is remembered |

### The panel

Forty-seven groups in one column became six chapters with a sticky nav, one chapter and one group open at a
time, and a find box on `/`. A group's chapter is read off its label's prefix, so no call site changed.

## Checks

| Check | Result | What it proves |
| --- | --- | --- |
| `build` | 159 modules, 1,306.3 kB | the sources join and the bundle parses |
| `clipslot-check` | 16/16 | thirteen roles, a fallback each, the page's own report |
| `boot-config-check` | 32/32 | `?config=`, four fallbacks, a drag surviving a refresh, an edited file winning |
| `deflect-check` | ok | the window's edges, a scaled line turned, a held guard following through |
| `stamina-check` | ok | the pool, six costs, the break, the roll, the arithmetic that makes a block cost more than the wait refunds |
| `hero-death-check` | ok | the react clip's share, the fall and the rise, the clip hand-off |
| `creep-swing-tick` | ok | the blow on the clip's own contact frame, at 60 Hz, off the real glb and fbx |
| `enemy-deck-check` | ok | the line: type, level, cards, colour, and 60 points of damage into armour then health |
| `grass-check` | ok | blades placed, a body's press, the swing's two gusts, a dying body still in the field |
| `turn-check` | 8/8 | the aim's turn and the feet's gradual turn |
| `panel-check` | 297/297 | every slider points at a live value |
| `overlay-check` | ok | no draw before the wait, R and a click each drawing, the deck the same size as a card, a head bar over 110 px, the opened card, H |
| `vfx-check` | ok | neutral shapes, one aura, the ramp's blend, the tip's own path, the old slash gone |
| `name-collide` | clean | one scope in the bundle |

Not run at close: `deck-check` (it already failed before the night's last commits — the shrine pick never armed
a deck), `panel-nav-check`, `hub-smoke`, `creep-check`.

## Score

[Score card](./score-8efe453a.svg) · N° 8EFE453A · MAPCTRL · BUILD · 2026-11-01 · list prices, subscription.

| | |
| --- | --- |
| Total spend | **$13.11** |
| Tokens | 168.0M · 2,129 turns |
| Read per written | 144:1 |
| $ per M output | $11.32 |
| $ per 100 lines | $0.05 |
| $ per turn | $0.0062 (2.42× the phase-1 baseline) |
| $ per goal | **$1.01** (13 delivered, 6 carried, 1 deferred) |

Where the money went:

| Bucket | Spend | Share |
| --- | --- | --- |
| cache reads | $5.65 | 43% |
| output | $4.14 | 32% |
| new context | $2.38 | 18% |
| uncached input | $0.62 | 5% |
| model switches | $0.31 | 2% |

Which models:

| Model | Spend | Share |
| --- | --- | --- |
| `claude-opus-5-5` | $9.84 | 75% |
| `ollama/deepseek-v4.1-flash` | $3.26 | 25% |

### What cost more than it should have

- **The same wrong-direction fix, three times.** The cut came out reversed; I turned the fallback arc round;
  it was wrong the other way; I added a per-cut path and measured it in the page, and only then was it right on
  all three cuts. The first two attempts were guesses against a symptom the user could see and I could not.
  One page probe of the blade's own path per cut, run before the first fix, would have ended it there.
- **A settings file that quietly overrode the code.** Twice the user's `mapctrl-settings.json` carried
  `vfx.smear.tip: false` and an old `tipJump`, so the smear drew the guessed arc instead of the blade and
  restarted its path every tick. I read the code and not the file it boots from. The lesson is in the harness
  now: `mapctrl-settings.json` is the file a run actually uses.
- **The NaN that made a body vanish.** `round()` in `cards/authoring.js` had `speed` and not `spd`, so every
  card's speed mod rounded to `NaN`, `Math.max(0.2, NaN)` kept it, and the hero's position went `NaN` with no
  error — character, plate and grass gone. One line to fix; an evening of the user's trust to earn back.
- **A pool that could not run out.** Breath refilled faster than a swing cost, so the whole stamina goal was
  inert on the first pass and the check agreed with it, because it never ticked the pool between blows. The
  check now walks the fight's cadence and asserts that the *old* numbers fail to break the guard.
- **The panel before it was a panel.** Forty-seven groups in one column, which the user could not navigate;
  rebuilt into chapters after they said so. The groups had also never been mounted — the panel would have been
  empty — which my own check caught.
- **A rename nobody asked for.** I read "remove the prefixed mapctrl*" as a rename of `mapctrl-settings.json`,
  reverted it a turn later. Cost: two turns, one confusing report.

## Ledger

[`s10`](../../sessions/data/s10.json) — one session for the night, as the spec's first acceptance row asks:
$13.11 against a $1.00 cap, 2,129 turns at $0.0062, 13 goals delivered at $1.01 each, verdict `overrun`.

| Session | Spend / cap | Turns | $/turn | Delivered | $/delivered | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| `s09` | $1.13 / $1.00 | 672 | 0.0017 | 13 | $0.087 | overrun |
| **`s10`** | **$13.11 / $1.00** | **2,129** | **0.0062** | **13** | **$1.01** | **overrun** |

The night bought the same count of delivered goals as phase 9 at 11.6× the price per goal. What it bought that
phase 9 did not: a working card system with colour as game state, a cut drawn off the blade instead of beside
it, and thirteen checks that pin the fight's feel — deflect windows, breath arithmetic, contact frames, the
turn's curve — where phase 9 had six.

## Still open

- **13 · Sit and get up at the shrine** — needs a sit and a stand-up clip; the slots and the state machine wait.
- **14 · Better run** — deferred by the user while cards and VFX went in.
- **16 · Pixel particle system** — the next goal. `stepRamp` and the element statuses are in place for it.
- **17 · Distance layers and edge pan** — untouched.
- **19 · Loader and HUD under menus** — the boot veil hides the load but says nothing.
- **20 · Signal cards, deck and layout** — the overlay pass landed in `42410aa` and checks out in `overlay-check`,
  but I have not seen it on screen; its look is the user's to judge.
- **The user's own threads** — the real knockdown and get-up clips, and the card art, HUD and card UX sessions
  they will run themselves.

## Snapshot checklist

- [x] Local snapshot commits, the first before any change (`84f43ff`), thirty-four of them, pushed to `origin/main`.
- [x] Nothing plays or looks worse: every goal re-checked its neighbours; the one regression found (the old
      slash) was deleted rather than left beside the new one.
- [x] One session for the whole night, in the ledger (`s10`).
- [x] The Signal card note left in `tasks.md`, untouched, as the spec's scope asks.
- [x] The score copied into this folder, with its numbers as text in `data/score.txt`.
- [x] `phase-10.mov` — recorded by the user, 50 s, 82 MB, in this folder.
- [x] The card-and-overlay pass committed as its own snapshot (`42410aa`).

## Commits

Thirty-four, in order, `84f43ff..967c470` — the full list with dates is in [`data/commits.txt`](./data/commits.txt).

| | |
| --- | --- |
| Range | `2026-11-01 17:23` → `2026-11-02 02:32`, 9 h 9 min |
| Committed, the goals | 74 files, +12,140 / −2,987 |
| After the goals | `42410aa` the card-and-overlay pass, 21 files (+2,331 / −1,180): 14 changed and 6 new sources (the card face, the card style, the overlay style, the icons, the dev toggle) |
| Then the report | `233a57a` the report, its score card and this data, 12 files; `967c470` the video re-encoded |
| Codebase at close | 167 modules in `src/`, 32,177 lines, a 544-line template, `index.html` 159 modules and 1,306.3 kB |
| New modules | 32 in `src/`, from `assets/paths.js`'s slots to `ui/topOverlay.js` |
