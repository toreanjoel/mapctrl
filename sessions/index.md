# Sessions

One capped session per row. Spend is per-call cost, not an estimate.
Delivered = items that shipped and show in the fixed camera shot. Carried = items that did not,
and open the next session. `$/delivered` is the cost-versus-outcome measure: it is the number
worth beating, and it moves independently of `$/turn`.

| Session | Goal | Spend / cap | Turns | $/turn | Delivered | $/delivered | Carried | Verdict | State |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `s01` | phase 1: rebuild the prototype as a toon 3D action game | $0.93 / $1.00 | 366 | 0.003 | 6 | $0.15 | 6 | hit | closed |
| `s02` | phase 2: M2 look lab, then phase-2 report | $2.02 / $1.00 | 1014 | 0.002 | 8 | $0.25 | 8 | overrun | closed |
| `s03` | phase 3b: environment models in Blender (non-spec mode) | $8.72 / $1.00 | 241 | 0.036 | 11 | $0.79 | 6 | overrun | closed |
| `s04` | phase 4: environment kit in the game (M6a) | $5.55 / $1.00 | 212 | 0.026 | 9 | $0.62 | 5 | overrun | closed |
| `s05` | phase 5: the playable pass — gun, roll, charged bolt, smoke volume, wind | $11.46 / $1.00 | 1627 | 0.007 | 14 | $0.82 | 8 | overrun | closed |
| `s06` | phase 6: the hub scene matched to the reference sheet · the island kit in Tripo · Vagrant melee with a rigged Mixamo-animated model | unmeasured | — | — | 20 | — | 6 | unmeasured | closed |
| `s07` | phase 7: one Creep in the hub — Tripo model, Mixamo clips, brain, hit feedback, grass and smoke | $5.43 / $1.00 | 416 | 0.013 | 11 | $0.49 | 5 | hit | closed |
| `s08` | phase 8: the feel pass — fixed tick, per-body hitstop, data moves, three-cut combo, roll, string, guard, tuning lab, verify suite | $26.87 / $1.00 | 421 | 0.064 | 16 | $1.68 | 8 | overrun | closed |
| `s09` | phase 9: the shrine and the deck — the lip clamp, turning by degrees, ground force, the robed shrine, the 30-card pool, the deck clock, the stats line, nameplates and the card screens | $1.13 / $1.00 | 672 | 0.002 | 13 | $0.087 | 7 | overrun | closed |
| `s10` | phase 10: spec-8efe45 run goal by goal in one night — clip slots, named config, the guard, the turn, the swing's frame, the deflect, breath, the body's reactions, the cards as data with a colour per card, the enemy line, grass and wind, placement, the VFX pass, the cut off the blade tip, and the card-and-overlay pass | $13.11 / $1.00 | 2129 | 0.006 | 13 | $1.01 | 6 | overrun | closed |
| `s11` | phase 11: spec-bb55cb — the mode router, the card sandbox, the card template in the HUD, and the UI pass on the HUD, the hand, the shrine and the full-art view | $3.63 / $1.00 | 510 | 0.007 | 5 | $0.73 | 3 | overrun | closed |
| `s12` | phase 12: spec-86703e — the VFX engine in the game: the Style Lab engine in and the old vfx out, the cards and elements wired into combat, the pinned card's special rebuilt style by style, real statuses and burns, and the creeps' ring | $55.17 / $1.00 | 2616 | 0.021 | 16 | $3.45 | 7 | overrun | closed |
| **Total** | | **$134.02** | **10224** | | **122** | **$1.10** | **69** | | |

Baseline — `s01`: $0.93 over 366 turns, $0.003/turn.
Cost vs outcome — $134.02 over 11 sessions bought 122 delivered items at $1.10 each, with 69 carried forward.

Unmeasured — `s06` (Claude Code + Opus on the user's subscription, outside nullrouter): 20 delivered, 6 carried. Listed, and kept out of the totals: there is no per-call record to put a cost beside them.
