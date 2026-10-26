# Sessions — the $1 Session challenge

One session = one capped run: **one model, one goal, a hard cap on spend.** Sessions stack,
so the project keeps growing, but no single run gets to spend its way out of a problem.
The model and the harness stay fixed across the whole series on purpose: change either and
two sessions can no longer be compared, and comparison is the whole point of the ledger.

## What the series is

Three things at once, and the posts have to carry all three or it turns into a cost
spreadsheet:

1. **A game I always wanted.** Not a demo, not a portfolio piece, not for a market.
   Built for one player — me — with the things in it that I actually want to do:
   a swordsman with a combo I like the feel of, a room I like standing in. Every
   episode adds something *I* want to play with.
2. **How cheap can this go.** Same work, shrinking bill — measured as cost against what
   actually shipped, never cost on its own. Each session has a cap; the series is what
   happens across sessions when the cap is the constraint instead of the budget being
   open.
3. **Keeping tabs.** Spend, turns, $/turn, items delivered, items carried, what escalated
   and why. Logged as it happens, published as the receipt at the end of the post, never
   as the headline.

And underneath all three: **playing with it.** Poking a slider, feeling a combo land,
breaking the thing on purpose. The experiments happen inside the game, not in swapping
out the tools under it — the tools stay put so their bill means something.

### Rules the posts follow

- **Lead with the game.** The first thing anyone sees is the shot: what it does now
  that it did not do last episode. Cost never opens a post.
- **One session, one episode, one visible change.** Simple win first, ambitious
  second — so a session that runs out of cap still has something to show.
- **The cost is a receipt, not a hook.** Last slide or last line, same format every
  time: spent of cap, turns, $/turn against `s01`, escalation share.
- **Selfish is allowed and stated.** "I built this because I wanted to play it."
  No audience-first design, no feature voted on by a poll.
- **Cost is always paired with outcome.** Never "$0.74" on its own. Always "$0.15 per
  thing that shipped". A bill with no delivery beside it is not a finding.
- **Same camera, same tools.** One model, one harness for the whole series, so the only
  things that move between episodes are the game and the money.
- **Debt is public.** What did not finish is in the next episode's opening, paid down
  under the next cap.

| | |
| --- | --- |
| Default cap | **$1.00** per session (`config.json`) |
| Escalation allowance | up to **25%** of that spend may go to a stronger model |
| Baseline | `s01`, episode 1: $0.93 over 366 turns = **$0.003/turn** |
| Outcome baseline | episode 1: 6 items delivered for $0.93 = **$0.15 per delivered item** |
| Continuation | the previous session's *carried over* list opens the next one |
| Git | sessions never push; commits only when asked |

The cap is a number, not a vibe. Spend is logged from per-call records while the
session runs, and the ledger refuses an entry that would break the cap. Escalating
past the 25% share does not fail the run, it marks it — the useful comparison is not
*whether* a second model helps, but how little of it you can get away with.

A session that ran outside the per-call record — another harness, or a subscription with no bill per
call — is booked **unmeasured** (`new --unmeasured "why"`): it is opened and closed like any other, with what
it shipped and what it left, but `log` refuses it a cost, its row reads `unmeasured`, and it stays out of the
money totals so `$/delivered` keeps meaning what it says. `s06` (phase 6, Claude Code driving
`claude-opus-5-5` directly) is the first.

Episode 1 already happened before this ledger existed. `s01` was backfilled from
`reports/phase-1/` — $0.74 on `deepseek-v4.1-flash`, $0.19 escalated to
`claude-opus-5-5`, 366 turns, closed under the cap at $0.93 with $0.07 left. The turn
split across the two models was never recorded, so all 366 turns are booked against the
first entry; the cost is exact, the split is not. Its carried-over list is what opens
`s02`, and every session after this one is measured against it.

## Cost versus outcome

The bill alone cannot answer the question the series is asking, so every session records
two different efficiency numbers:

| | What it is | What it tells you |
| --- | --- | --- |
| `$/turn` | spend ÷ turns | how expensive the conversation was |
| `$/delivered` | spend ÷ items that shipped and show in the build | what the money actually bought |

Cheap turns that ship nothing are a worse session than an expensive one that ships three
things. Both get recorded, but only `$/delivered` is the scoreboard.

- **Delivered** — an item counts only if a player can see it or do it in the build, from
  the fixed camera. "Refactored the lighting module" is not delivered. "The room goes
  dark from the panel" is.
- **Carried** — everything that did not finish. It opens the next session's brief, so
  debt is paid down under the next cap instead of quietly dropped.
- **Verdict** — `hit`, `partial` or `miss` against the session goal, recorded at close.
  It is the first column to read in the index.

Episode 1 as the reference point: `s01` spent $0.93, delivered 6 items ($0.15 each),
carried 6, verdict `hit`. A later session beats that bar by delivering more for less —
not by spending less and shipping nothing.

## The loop

```sh
S=.nullrouter/tools/session.mjs

# open
node $S new --id s02 --goal "phase 2: M2 look lab" --model ollama/deepseek-v4.1-flash \
  --cap 1.00 --scope "src/ui/*,src/config.js,reports/phase-2/*" --stop "cap,user,browser-only"

# paste the brief into the run
node $S prompt s02

# log each call batch as you go (amount is the recorded cost, not an estimate)
node $S log s02 --cost 0.08 --turns 34 --note "fps readout + screenshot button"
node $S log s02 --cost 0.06 --turns 12 --model claude-opus-5-5 --note "stuck on bloom"

# gate anything scripted on the cap
node $S check s02 && <next turn>

# close: what shipped, what carried, did the goal land
node $S close s02 --shipped "fps readout,screenshot button,outline slider" \
  --left "bloom,light shafts,gloom preset,phase-2 report" --verdict partial --flag "bloom cost the most"
node $S index
```

## The episode template

One session = one episode = one post. Every episode carries the same five things, in
this order, because the cap will not pay for them in any other order:

1. **A small visible win.** Cheapest change that shows up in the fixed camera shot.
   Land it first: it banks a renderable clip, so the episode is publishable even if
   step 2 eats the budget and fails.
2. **One ambitious change.** The thing that might not work. It gets whatever is left,
   and if it does not finish it becomes carried-over debt, not a silent cut.
3. **The shot.** Same camera, same 10 s, same dummy. Episodes become comparable only
   because the frame never moves.
4. **The cost line.** Spend, turns, $/turn against the `s01` baseline, items delivered,
   items carried over. The sentence to land: *"$0.15 bought this."*
5. **What is next.** Straight from `close --left`.

The cap covers model spend for the session. Recording the clip is not a session cost —
it is done after the run closes, from the build.

```mermaid
flowchart LR
  A[new<br/>cap 1.00] --> B[Small win]
  B --> C{spend<br/>left?}
  C -->|yes| D[Ambitious change]
  C -->|no| G[close --left]
  D --> E[Fixed shot + cost line]
  E --> F{finished?}
  F -->|yes| G
  F -->|no, out of cap| G
  G --> H[next episode<br/>carries the debt]
```

## What a session record holds

`goal` what this run is for · `model` the one model, fixed for the series · `cap` the hard
ceiling · `escalationShare` the soft share · `scope` paths it may touch · `stop` conditions
that end the run early · `entries` one line per logged batch · `close` what shipped, what
carried over, the verdict, what was interesting.

## What `status` prints

Spend against the cap as a bar, dollars left, turns at the current rate, escalation spend
against its share, cost per turn as a multiple of the `s01` baseline, and — once the
session closes — delivered, carried and `$/delivered`. The multiple says how dear the
session was; `$/delivered` says whether it was worth it. Quote the second one.

## Where the numbers come from

`--cost` is authoritative: it is the per-call cost nullrouter already records
(list prices; phase 1 split was output $0.41, uncached input $0.18, cache reads
$0.17, model switches $0.16). `--turns` is only used for rate and remaining-turn
maths, never to price anything. A session with no log entries shows an honest zero.

## Files

| Path | What |
| --- | --- |
| `config.json` | default cap, escalation share, baseline per turn |
| `data/<id>.json` | one session: goal, scope, entries, close |
| `index.md` | generated table of every session and the running total |

The tool itself lives at `.nullrouter/tools/session.mjs` (gitignored). Copy it to
`tools/` if it should ship with the repo.
