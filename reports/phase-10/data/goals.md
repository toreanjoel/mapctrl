Phase 10 — the twenty goals of spec-8efe45, goal by goal, as the night left them.
Source of truth: the handoff under each goal in .nullrouter/specs/spec-8efe45.md.

Goal                                  State     Commit    Note
1  Backup and clip slots              done      d05e207   10 roles, fallback per role, HUD count
2  Start from a named config          done      4a7f8c6   ?config=<file>, four fallbacks, boot line
3  Block hand comes down              done      9f69268   guard pose light1 @0.55; held buttons re-read
4  Gradual sprint turns               done      041551a   feet turner, 12 rad/s, 0.09 s ease
5  Enemy swing on its frame           done      1e7409d   contact frame 20 -> then 39 (goal 5, second pass)
6  Perfect deflect staggers           done      1f83edf   window from the key, re-checked 116e2b5
7  Stamina                            done      ee8bb16   the guard's breath, breaks on empty
8  Hero stagger and death             done*     f6d851d   react clip + code-tipped fall; *real clips wait
9  Card authoring in settings         done*     4856921   *re-checked to the new sheet, e22471f
10 Enemy decks and base stats         done*     4e711f6   *re-checked: tiers, 0-6 slots, colour
11 Grass and wind on the Creature     done      b692575   press follows the body down; two swing gusts
12 Move the shrine and dummies        done      126d8e9   live drag, then the summit rebuilds
13 Sit and get up at the shrine       open      —         waiting on a sit + stand clip
14 Better run                         deferred  —         skipped at the user's word
15 VFX pass                           done      6e4377f   neutral shapes, one aura, build-coloured;
                                                        then the smear replaced the old slash (71e2d30 …)
16 Pixel particle system              open      —         not started; stepRamp waits for it
17 Distance layers and edge pan       open      —         not started
18 Health bars without the box        part      42410aa   bar without a box; the outline came off too (tasks.md line 16 ticked)
19 Loader and HUD under menus         open      —         boot has a veil, no loader text
20 Signal cards, deck and layout      part      42410aa   cards, deck and corners restyled; not seen on screen

Ticked in .nullrouter/tasks.md this night: 9 of 21.
Left open on purpose: 12, including the Signal card note the spec keeps out of scope.
