# Feel pass · research and target numbers

Phase 1 of the feel pass. All frame counts are 60 Hz ticks. "Src" points at the list at the bottom; numbers
marked *practice* are common studio practice rather than a published figure, and are there to be measured
against, not trusted.

## What the sources agree on

1. **Hitstop sells contact, and it scales with weight.** Sakurai treats hitstop as the main carrier of
   impact: freeze both bodies, shake the one that was *hit* (not the attacker), keep the hitbox where it was,
   and size the shake to camera distance [1][2]. Light hits a few frames, heavy hits roughly double.
2. **The target answers on the contact frame.** Every source on juice (Jonasson & Purho [4], Nijman [5],
   Swink [6]) puts the response on the same frame as the cause; a reaction one beat late reads as a miss.
   Our baseline answers 147 ticks late, so this is the biggest single win (FEEL_NOTES, root cause).
3. **Shake is short, directional and stacked with something else.** Nijman: shake along the hit direction,
   briefly, with a small camera kick and a held frame; random noise for long reads as earthquake [5].
4. **Buffers are short.** Fighting games buffer 4–10 frames (SF6: 4 early + the frame itself, 7 for dashes;
   Smash Ultimate ~9) [7][8]. Action games run longer because chains are less precise, but past ~12 a
   buffer starts to feel like lag ("I didn't press that").
5. **Dodges are cheap and fully protected while short.** Hades' dash is invulnerable for its whole length
   and leads straight into a dash attack; attacking drops the protection [3]. The sequel's thinner cancels
   drew player complaints — cancels are a feel feature, not a detail [3].
6. **Animation is retimed, not just sped up.** Hold the anticipation, compress the strike to 1–3 frames,
   overshoot in follow-through, ease only the settle; stepped playback ("on twos") through the strike
   makes it read harder (*practice*; Swink's "polish" chapter [6], Sakurai on frame rates [1]).

## Where the research differs from the brief's defaults

| Item | Brief | Pick | Why |
| --- | --- | --- | --- |
| Input buffer | 10–12 | **10** (attacks), **8** (roll) | Upper end of fighting-game practice; 12 on roll causes accidental double-rolls (*practice*). |
| Finisher hitstop | 10–12 | **10** + 4-tick global 0.5× slowdown | 12 frozen ticks on top of a 10-tick startup pushes the chain past the 1 s target. |
| Roll i-frames | 2–12 | **1–12** | Brief's 2 leaves the first tick vulnerable; Hades protects from the start [3]. Roll total 22. |
| Cancel into next hit | end of hitstop | **end of hitstop, and not before tick active+1 on a whiff** | A whiff has no hitstop; without the floor a whiffed chain becomes a 7-tick spam. |
| Turn to mouse | instant / ≥1440°/s | **instant** (rate 0 = snap), option 2160°/s | Mouse aim is the player's hand; any lag reads as drift. Baseline is ~1000°/s. |
| Strafe / backpedal | 0.95 / 0.85 | **0.95 / 0.80** | Backpedal under mouse aim is the "kite" move; a slightly bigger cost keeps facing forward worth it (*practice*). |
| Material flash | 1–2 | **2** at full white, then 2 fading | One tick vanishes at 144 Hz render interpolation; the fade keeps it readable under the toon ramp (baseline showed the 2-tick pink barely reads). |

Everything else in section 6 of the brief stands.

## Final target defaults

| Item | Target |
| --- | --- |
| Press → first visible change (move, attack, roll, turn) | ≤ 1 tick |
| Hit → target's first visible reaction | 0 ticks (≤ 1) |
| Time to top run speed / to stop | 0.08 s / 0.067 s (already met; keep) |
| Turn to mouse | instant |
| Strafe / backpedal multiplier | 0.95 / 0.80 |
| Blends: locomotion / into attack / hit to hit / attack → locomotion | 7 / 1 / 2 / 5 |
| Slash 1 · 2 · 3 · finisher (startup / active / recovery) | 5/2/12 · 4/2/12 · 6/2/14 · 10/3/20 |
| Kick | 7 / 3 / 16 |
| Spin | 8 startup, 3 ticks per hit ×3, 16 recovery |
| Hitstop: light / hit 2 / hit 3 / finisher / kick / spin per hit | 4 / 5 / 6 / 10 / 7 / 2 |
| Target vibration during hitstop | ±3 cm along hit direction, flips every tick, decays to 0 |
| Knockback | on hitstop end; light 0.4 m, finisher 1.6 m, kick 2.2 m, over 6 ticks ease-out |
| Squash pop | 0.9/1.1 scale on the hit tick, back in 6 ticks |
| Flash | 2 ticks white + 2 fading |
| Shake: light / finisher | 5 ticks, 4 cm / 9 ticks, 12 cm; along the hit; zoom punch −4 % FOV on finisher and kick (shipped at 5 cm and 14 cm after playing it; FEEL_NOTES Phase 4) |
| Input buffer | 10 attacks, 8 roll |
| Cancel into next hit | end of hitstop (whiff: active + 1) |
| Cancel into roll | end of active |
| Roll | 22 total, invulnerable 1–12, attacks from 16 |
| Chain 1 → finisher, buffered, on a target | ≤ 1.1 s (baseline 2.28 s) |

## Techniques to take

- **Per-entity time scale** for hitstop (mixer `update(dt * scale)` and timers on the same scale), replacing
  the global freeze, so the target can vibrate while the attacker holds.
- **Fixed 60 Hz sim**, accumulator with render interpolation; frame data then means the same at 120/144 Hz.
- **Retime segments per phase** on the existing clips, with stepped sampling (hold each sampled pose 2 ticks)
  through the strike — no re-keying, per the no-Blender rule.
- **Additive flinch** on the Creep so a hit lands on any state at tick 0 without a pose snap.
- **Lower/upper-body split** with a bone mask once strafe clips exist; until then, the attack plays full body
  and movement during attacks is limited to the lunge.
- **Locomotion rate = speed / clip stride speed**, everywhere, to kill foot slide (baseline 13–14 %).

## Animation needs (for the Claude Tripo/Mixamo session)

Interim fallbacks are mirrored or reversed run playback; these are the clips that replace them. Mixamo,
"Without Skin", 30 fps, **In Place**, onto the existing Vagrant rig (Mixamo's licence permits commercial
use in games). Drop in `assets/anim/source/`.

| Clip (Mixamo name) | For |
| --- | --- |
| Strafe Left / Strafe Right (sword and shield set, or "Standard Run" strafes) | strafe |
| Running Backward | backpedal |
| Jog Forward Diagonal Left/Right, Jog Backward Diagonal Left/Right | 8-way (optional) |
| Stand To Roll / Sprinting Forward Roll | roll (only if mirrored current roll reads wrong) |

## Sources

1. Sakurai's hitstop techniques, via [GoNintendo](https://www.gonintendo.com/contents/13581-sakurai-s-latest-game-dev-video-features-8-hit-stop-techniques) and [Nintendo Wire](https://nintendowire.com/news/2022/12/12/this-week-in-sakurai-12-5-12-11-fine-tuning-hit-stop-and-cheating-the-system/)
2. Sakurai's Famitsu column on hitstop, [Source Gaming translation](https://sourcegaming.info/2015/11/11/thoughts-on-hitstop-sakurais-famitsu-column-vol-490-1/)
3. Hades dash behaviour: [Hades wiki](https://hades.fandom.com/wiki/Unblockable), [PC Gamer on Hades II](https://pcgamer.com/games/action/if-youre-struggling-with-hades-2s-small-changes-dont-worrytheyll-click) (community sources, not Supergiant)
4. Jonasson & Purho, "Juice it or lose it" (GDC Europe 2012 talk)
5. Jan Willem Nijman, "The Art of Screenshake" (INDIGO 2013 talk)
6. Steve Swink, *Game Feel* (2008)
7. [SF6 game data](https://srk.shib.live/w/Street_Fighter_6/Game_Data)
8. [SmashWiki, Buffer](https://www.ssbwiki.com/Buffer)
