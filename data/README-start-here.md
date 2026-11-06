# MapCtrl VFX handoff — start here

Everything from the Style Lab that your game needs, in the order you use it.

## What's in here

| folder | what it is | who uses it |
|---|---|---|
| `prompts/phase1-engine-and-cards.md` | The brief for your coding agent: put the VFX engine and the card look into the game. Your current settings are already filled in at the end. | Paste first |
| `prompts/phase2-vfx-director.md` | The brief for the VFX director: freeze any moment, draw on it, get the effect made and replayed in place. | Paste after phase 1 is done and checked |
| `skill/topdown-anime-vfx/SKILL.md` | The skill: the look, the rules, the building blocks, the review loop. | Install in the game repo so every agent session follows it |
| `engine/vfx/` | The VFX engine itself (three.js r160+). `engine/vfx/CATALOG.md` lists every effect and rule; `node engine/vfx/check-catalog.mjs` checks it is current. | Copy into the game |
| `settings/vfx-settings.json` | The settings the lab uses now (palettes, looks, strengths, effect scale, circles, special style, camera pull-out, card look). | The game loads it at boot |
| `cards/` | The card look: renderer, card UI, data, colours, icons. Source to port into the game's HUD. | Phase 1, section 5 |
| `references/` | The reference frames (Chosen by Odin, Slash Zero, Blade of Wiz, the swing sheet). | Copy to `vfx-review/refs/` in the game |
| `lab/` | The Style Lab: `style-lab.html` opens on its own in a browser (needs internet for three.js); `src/` + `build.mjs` rebuild it. | For you to compare and tweak; for the agent as a working example |
| `tools/` | `probe.mjs` (error check), `capture.mjs` (headless screenshots at game times), `contact-sheet.py` (labelled review sheets). | The agent's review loop |

## Steps

1. **Put the files in the game repo.**
   - `engine/vfx/` → `vfx/` (or wherever the repo keeps engine code)
   - `skill/topdown-anime-vfx/` → `.claude/skills/topdown-anime-vfx/` (a project skill, so it loads in every session on the repo)
   - `references/` → `vfx-review/refs/`
   - `settings/vfx-settings.json`, `cards/` and `tools/` → anywhere sensible; phase 1 tells the agent to fit them into the game's own settings and HUD
2. **Phase 1.** Open a Claude Code session on the game repo and paste `prompts/phase1-engine-and-cards.md`. It builds test scenes first, then wires the engine into combat and cards, and checks its own captures. Play it, give feedback, and let it fix.
3. **Check phase 1 is really in.** Every character goes through `attach()`, cards point at a style and colours, recipes and settings load from data, `node vfx/check-catalog.mjs` passes, and the capture script works.
4. **Phase 2.** In a new session, paste `prompts/phase2-vfx-director.md`. It builds the recorder, capture mode, drawing, capture bundles, the `make-vfx` command, instant reload and replay, and the library of captures by game phase.
5. **Use it.** In a dev build, press the capture key at any moment, draw, then run `make-vfx <capture folder>` in a Claude Code session on the repo.

## Notes

- To rebuild the lab: copy `engine/vfx/` to `lab/vfx/` (`lab/fx/` is the sandbox tab's older particle layer, used only by the lab), run `npm install` in `lab/`, then `node build.mjs`. That writes `dist/index.html` (CDN three.js) and `dist/test.html` (local three.js, for the tools).
- The tools use `puppeteer-core` and need a Chrome or Chromium: set `CHROME=/path/to/chrome` and `LAB_ROOT=/path/to/folder/with/dist`.
- Your own smoke system: phase 1's settings have `smokeSoft`; the engine's `puff` particle layer is the place to plug it in.
- Software rendering in headless captures shows weaker glow than a real GPU; judge bloom in the game itself.
