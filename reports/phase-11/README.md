# Phase 11 — The card template in the HUD

[Phase index](../README.md#phase-11) · [Project README](../../README.md) · [Spec](../../SPEC.md) · Status: report only, 2026-11-04

| | |
| --- | --- |
| Project | mapctrl (`nullhaven`) |
| Phase | 11 — spec-bb55cb goals 1 and 2 (the mode router, the card sandbox, the card template in the HUD), then the UI pass the user drove by hand on the HUD, the hand, the shrine and the opened card |
| Commit | `7ccc42d` (goal 1), `67fff32` (goal 2); the UI pass is **uncommitted** in the working tree as the spec's out-of-scope line asks |
| Branch | `main` |
| Scored | $3.63 · 27.8M tokens · 510 turns · 5 delivered at $0.73 each. [Source](./score-bb55cb67.svg) |
| Ledger | [`s11`](../../sessions/data/s11.json) — `overrun`, closed |
| Video | [`phase-11.mov`](./phase-11.mov) — 66 s, 36 MB, the card system and the HUD, recorded by the user (re-encoded from 132 MB to sit under GitHub's 100 MB limit) |
| Checks | `build` 171 modules · `modes` 27/27, no page errors · `smoke` no page errors · `name-collide` clean |
| Snapshot | `score-bb55cb67.svg` (and `score-bb55cb67.png` at 2×, the one posted), `data/` — the score, the checks and the commits as text |
| Posted | On X, 2026-11-06, with the video and the score card |

The Style Lab's card went into the game and then the user took it apart in play. Two of the spec's five goals
landed: the page became three places (`?mode=cards`, `?mode=vfx` behind a boot note, and the room), and the room's
hand, deck back and opened card stopped being the old trading-card frame and became the template — one card
look in three sizes, art painted on a canvas, no three.js in it at all. What followed was twenty-odd turns of
the user looking at it and saying what was wrong, and none of those turns were a goal: icons at 300 × 150 px,
outlines nobody asked for, empty hand slots read as cards, a shrine that zoomed, a card that panned with a white
glow, and a "put under deck" button with no cut corners. That pass is the phase's second half and the reason the
report exists at all.

```mermaid
flowchart LR
  q["?mode=" ] --> m["core/mode.js"]
  m -->|cards| s["sandbox/cards.js<br/>turntable · art upload · style controls"]
  m -->|vfx| n["boot note<br/>not built (goal 3)"]
  m -->|room, or unknown| r["room.js<br/>startRoom()"]
  s --> t["ui/card/<br/>card · data · colour · icons · art · styles"]
  r --> h["ui/card/hud.js<br/>hand · deck · inspect · full art"]
  h --> t
  t --> c["CFG.cards.style<br/>cel art · levels · ink · outline"]
```

## What changed

### The page is three places

| Part | Where | What it does |
| --- | --- | --- |
| Mode router | `src/core/mode.js` | reads `?mode=` before anything is built: `cards` opens the sandbox, `vfx` says it is not built yet, anything else boots the room. An unknown value boots the room and leaves a boot note, the way `configName.js` does |
| `src/main.js` | same | is now only that branch. The room moved whole into `src/room.js` as `startRoom()`, with `bootConfig` and `loadShelf` left behind so the room and the sandbox read the same settings file and the same card set |
| Card sandbox | `src/sandbox/cards.js`, `turntable.js`, `cardStyleControls.js` | every card in the run's own set at full, mini and inspect size, each one's blank back, a turntable that turns the selected card under the pointer (space flips it), and an art upload that runs through the card's own filter. `window.sandbox` is its handle |
| Style | `CFG.cards.style` | `celArt`, `levels`, `ink`, `border`, `fade`, `statIcons` — what the lab sliders write and the template reads |

### The template

`src/ui/card/` is a port of `data/mapctrl-style-lab-source/src/card-ui/`, adapted to three 0.170's game by
taking three out of it entirely: `card.js` builds the element, `data.js` turns a game card into the record the
element is filled from, `colour.js` the OKLab blend, `icons.js` the sprites, `art.js` paints the picture on a
canvas, `styles.js` the CSS.

| Part | What it does |
| --- | --- |
| `hud.js` | the bridge: a shelf card plus the body's line → the template's record and face, so the HUD and the sandbox draw the same card from the same code |
| Hand | mini faces at k = 126 / 112, 176 × 245 px each, a 92 px rule to the fan's middle on either side |
| Deck | the template's back at the hand's size, count and wait on its left, filling as the wait runs down |
| Opened card | the inspect face, capped to a third of the window's width, opened with no white glow and a gentler lean while the pointer pans it |
| Full art | `src/ui/card/fullArt.js` — the card's picture to the edges of the screen, its name and text along the bottom, on a button at the top right |
| Landing figures | each mod row ends in where it leaves the body (`ATTACK SPEED −20% → 100%`), from `cardRecord(card, no, line)` and `bodyStatOf` in `cards/labels.js` |
| Splits | `CARD_FACE_CSS` is what the room injects; `CARD_TEMPLATE_CSS` (page chrome for the sandbox) stays out of the room, because it styles bare names the room already uses |

## The UI pass

Everything below came from the user looking at the page, one complaint per turn, and is in the working tree
uncommitted.

| Complaint | What it was | What it is now |
| --- | --- | --- |
| "icons are massive" | the two turntable arrows drew at the SVG default, 300 × 150 px: the lab sized them inline and the port dropped that line | 14 px, the previous arrow flipped in CSS, and the lab's page base styles (box-sizing, the page's button font, `[hidden]`, the form controls) brought across and kept to the sandbox's own scope |
| "white little parts on the corners" | the edge of the coloured outline band showing at the cut corners of the `::before` | outline defaults to 0 and the band is switched off at 0 |
| "cards have borders when the third is drawn" | the hand-full amber outline ringing every card | gone; hovering draws no outline either |
| "space between the hand cards" · "hand larger" · "stats bigger" | no gaps, 126 px cards, 11 px stat text | 14 px apart, 176 × 245, 13 px text, the bottom-left stat rows on one line each |
| "no empty slots" | placeholders drawn as dim cards, read as real ones | the hand is only what has been drawn |
| "like it is, no leaning if there is 1 drawn" | one fixed fan | one card upright and centred, two at ±4°, three or more fanning by `min(7, 3.2 + n × 0.9)` degrees about the middle |
| "shrine needs the cards larger, maybe 4 columns" | three columns of small faces | four columns at 196 × 273 (`SHRINE_K`), the shrine's own scrim and hairlines, no camera zoom when it opens |
| "the vagrant at the top right" | the hero's name on the overlay | removed |
| "I don't want all the text, just the card" | the opened card sat over the whole HUD | the card alone, with Full art for the picture |
| "the border of put under deck is missing diagonal lines" | the cut corners had no line along them | `clip-path` cuts two corners and an `::after` in two pieces draws the line |

## Checks

| Check | Result | What it proves |
| --- | --- | --- |
| `build` | 171 modules, 1411.4 kB | the sources join and the bundle parses |
| `modes` | 27/27, no page errors | every card at 240 × 336, 360 × 504 and 112 × 156, each back, the turntable's turn and reset, an upload through the filter and removed again, and no room built behind the sandbox |
| `smoke` | no page errors | the room still boots and the fight still plays with the template in the HUD |
| `name-collide` | clean | one scope in the bundle |

Not run at close: `deck-check`, `overlay-check`, `panel-check`, `hub-smoke`, `creep-check`. None of them touches
the modes, the template or this pass. `modes.mjs` covers the cards half only — the `?mode=vfx` half is goal 3's
to add.

## Score

[Score card](./score-bb55cb67.svg) · N° BB55CB67 · MAPCTRL · BUILD · 2026-11-04 · list prices, subscription.

| | |
| --- | --- |
| Total spend | **$3.63** |
| Tokens | 27.8M · 510 turns |
| Read per written | 134:1 |
| $ per M output | $17.56 |
| $ per 100 lines | $0.01 |
| $ per turn | $0.0071 (2.8× the phase-1 baseline) |
| $ per delivered item | **$0.73** (5 delivered, 3 carried) |

Where the money went:

| Bucket | Spend | Share |
| --- | --- | --- |
| cache reads | $1.29 | 36% |
| new context | $1.13 | 31% |
| output | $1.06 | 29% |
| uncached input | $0.15 | 4% |

Which models:

| Model | Spend | Share |
| --- | --- | --- |
| `claude-opus-5-5` | $3.07 | 85% |
| `ollama/deepseek-v4.1-flash` | $0.56 | 15% |

Two goals at $1.82 each, or five items at $0.73. The difference is the UI pass: the turns that were not goals
were the cheapest work of the phase and the only part of it the user actually asked for in the room.

### What cost more than it should have

- **Borders, four times.** An amber outline on a full hand, then a default outline, then specks at the cut
  corners, then an outline on hover. Each was a guess at a selector answered in one turn. The outline is one
  variable — `--mc-outline` — and reading what drew it once, before the first fix, would have ended it.
- **Icon size, and the page's base styles.** Both were lost in the same port: the lab sized the arrows inline
  and styled `*`, `button` and `[hidden]` at the page level, and neither came across. A template is not its
  markup; it is the markup and the page it was written against.
- **Placeholders in the hand read as cards.** The fan was modelled with empty slots, which the user took for
  drawn cards and disliked twice. Drawing only what exists is both simpler and what a hand is.
- **Fixing at the wrong level.** The held-up card was capped by a scale factor first and still came out too
  wide, because the card's own width, not its scale, was what the window was telling it. The second fix was one
  line: a third of the width.
- **The report came last.** The score was in `.nullrouter/` before this folder existed. A phase report is the
  one artefact that cannot be derived afterwards from a session nobody recorded.

## Ledger

[`s11`](../../sessions/data/s11.json) — one session for the phase, as the spec's goal list runs them:
$3.63 against a $1.00 cap, 510 turns at $0.0071, 5 delivered at $0.73 each, verdict `overrun`.

| Session | Spend / cap | Turns | $/turn | Delivered | $/delivered | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| `s10` | $13.11 / $1.00 | 2,129 | 0.0062 | 13 | $1.01 | overrun |
| **`s11`** | **$3.63 / $1.00** | **510** | **0.0071** | **5** | **$0.73** | **overrun** |

A quarter of the night before it in spend and a quarter of its turns, at 28% fewer dollars a delivered item.
What it did not buy: three of its own spec's five goals, and any commit for the pass the user drove.

## Still open

- **Goal 3 · VFX sandbox** — `?mode=vfx`: a dark floor, a dummy, an element picker, click and drag to cast, a
  tuning panel and an overlay. `mode.js` knows the mode and only prints a boot note for it.
- **Goal 4 · Sword VFX with a card-blended aura** — the reference blade trail, slash and aura beside the
  current effects behind a lab toggle; the aura's border blends the hexes of the slotted cards.
- **Goal 5 · Low-life grade** — a pure curve from the health ratio to extra saturation and grain, eased over
  time, pushed into `render/passes/grade.js`; `tests/lowlife.mjs` does not exist yet.
- **The UI pass is uncommitted** — ten files and two new ones in the working tree. The spec puts committing
  out of scope this phase; the next session inherits the tree as it stands.

## Snapshot checklist

- [x] The score copied into this folder, with its numbers as text in `data/score.txt`.
- [x] The ledger booked and closed (`s11`), and quoted above.
- [x] Every check re-run at close and copied into `data/checks.txt`.
- [ ] The UI pass committed — out of scope this phase, on purpose.
- [x] `phase-11.mov` — recorded by the user, 66 s, re-encoded from 132 MB to 36 MB so it fits GitHub's file limit, in this folder.
- [x] Posted on X on 2026-11-06, with `phase-11.mov` and `score-bb55cb67.png`.

## Commits

| Commit | Time | What it did | Files |
| --- | --- | --- | --- |
| `7ccc42d` | 03:03 | spec: Modes and card sandbox — goal 1 | 13, +23,181 / −21,066 |
| `67fff32` | 03:29 | spec: Card template in the HUD — goal 2 | 12, +3,454 / −2,911 |
| — | — | the UI pass, **uncommitted** at close | 10, +1,154 / −852 |
| — | — | this report | — |

`index.html` is rebuilt in both commits, which is most of the line count. The full list with the per-file
detail is in [`data/commits.txt`](./data/commits.txt).

At close: 179 modules in `src/`, 33,974 lines, 171 modules in the bundle at 1411.4 kB.
