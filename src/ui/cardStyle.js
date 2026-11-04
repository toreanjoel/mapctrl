// The card frame (ui/cardFace.js), the deck and the held-up card's buttons. Every size is in em of the card's own
// font size, so one frame is the hand's card at 10 px, the deck at the same size, and the held-up card at 28 px —
// a trading card's 63:88 at every size.

export const CARD_CSS = `
.tcg {
  --line: rgba(232, 228, 220, 0.34);
  position: relative;
  box-sizing: border-box;
  width: 12.6em;
  height: 17.6em;
  padding: 0.42em;
  font-size: 10px;
  color: var(--ov-ink, #e8e4dc);
  text-align: left;
  border: 0.1em solid rgba(232, 228, 220, 0.42);
  border-radius: 0.55em;
  background:
    radial-gradient(120% 70% at 50% 0%, color-mix(in srgb, var(--tint, #8a6fa8) 20%, transparent), transparent 70%),
    linear-gradient(170deg, #1d1d21, #0d0d10 70%);
  box-shadow: 0 0.6em 1.6em rgba(0, 0, 0, 0.45), inset 0 0 0 0.06em rgba(0, 0, 0, 0.8);
  font-family: inherit;
}
.tcg-frame {
  box-sizing: border-box;
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 0.34em;
  padding: 0.38em;
  border: 0.08em solid rgba(232, 228, 220, 0.16);
  border-radius: 0.32em;
  background: rgba(8, 8, 10, 0.5);
}
.tcg-title, .tcg-type {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.4em;
  padding: 0 0.3em 0 0.6em;
  border: 0.08em solid rgba(232, 228, 220, 0.3);
  border-radius: 1em;
  background: linear-gradient(90deg, rgba(232, 228, 220, 0.13), rgba(232, 228, 220, 0.03));
}
.tcg-title { height: 1.75em; font-size: 0.92em; letter-spacing: 0.16em; text-transform: uppercase; }
.tcg-title span, .tcg-type span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tcg .gem {
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  width: 1.3em;
  height: 1.3em;
  border-radius: 50%;
  font-style: normal;
  font-size: 0.95em;
  line-height: 1;
  color: #101012;
  background: radial-gradient(circle at 35% 30%, #fff, #d7d2c8 60%, #8f8a80);
}
.tcg .gem.augment { background: radial-gradient(circle at 35% 30%, #effbe4, #a9c98f 60%, #5e7a48); }
.tcg .gem.deduct { background: radial-gradient(circle at 35% 30%, #ffe5e1, #d0716a 60%, #7c3530); }
.tcg .gem.mixed { background: linear-gradient(135deg, #a9c98f 0 50%, #d0716a 50% 100%); }
.tcg-art {
  position: relative;
  flex: 0 0 6.3em;
  display: grid;
  place-items: center;
  border: 0.08em solid rgba(232, 228, 220, 0.3);
  background:
    radial-gradient(circle at 50% 46%, color-mix(in srgb, var(--tint, #8a6fa8) 60%, transparent), transparent 62%),
    repeating-linear-gradient(135deg, rgba(232, 228, 220, 0.03) 0 0.08em, transparent 0.08em 0.6em),
    linear-gradient(180deg, #1a1a1e, #0e0e11);
  overflow: hidden;
}
.tcg-art svg {
  width: 3.4em;
  height: 3.4em;
  color: #f4f1ea;
  stroke-width: 1.15;
  filter: drop-shadow(0 0 0.5em color-mix(in srgb, var(--tint, #8a6fa8) 80%, transparent));
}
.tcg.deduct .tcg-art svg { color: #f1c9c4; }
.tcg-type { height: 1.3em; font-size: 0.6em; letter-spacing: 0.22em; text-transform: uppercase; color: var(--ov-dim, #9a978f); }
.tcg-type i { width: 0.6em; height: 0.6em; margin-right: 0.35em; transform: rotate(45deg); background: var(--tint, #8a6fa8); }
.tcg-text {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 0.3em;
  padding: 0.4em 0.5em;
  border: 0.08em solid rgba(232, 228, 220, 0.2);
  background: rgba(232, 228, 220, 0.045);
  overflow: hidden;
}
.tcg-text ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.22em; }
.tcg-text li {
  display: grid;
  grid-template-columns: 1.15em 1fr auto;
  align-items: center;
  gap: 0.4em;
  font-size: 0.74em;
  letter-spacing: 0.1em;
  color: var(--ov-dim, #9a978f);
}
.tcg-text li svg { width: 1.15em; height: 1.15em; }
.tcg-text li b { font-weight: 500; color: var(--ov-ink, #e8e4dc); font-variant-numeric: tabular-nums; letter-spacing: 0.04em; }
.tcg-text li em { font-style: normal; font-size: 0.8em; margin-left: 0.4em; color: var(--ov-faint, #5f5d58); }
.tcg-text li.up, .tcg-text li.up b, .tcg-text li.up em { color: var(--ov-up, #a9c98f); }
.tcg-text li.down, .tcg-text li.down b, .tcg-text li.down em { color: var(--ov-down, #d0716a); }
.tcg-text li.none { display: block; font-style: italic; letter-spacing: 0.06em; }
.tcg-text p { margin: auto 0 0; font-size: 0.62em; line-height: 1.45; font-style: italic; color: var(--ov-dim, #9a978f); }
.tcg.base .tcg-art { flex-basis: 4.2em; }
.tcg.base.big .tcg-text li { font-size: 0.56em; }

/* ---- in the hand ------------------------------------------------------------------------------ */
#cards .hand .tcg { cursor: pointer; transition: transform 0.16s ease-out, border-color 0.16s, box-shadow 0.16s; }
#cards .hand .tcg:hover, #cards .hand .tcg:focus-visible {
  transform: translateY(-1.2em) scale(1.06);
  border-color: rgba(232, 228, 220, 0.85);
  box-shadow: 0 1.2em 2.4em rgba(0, 0, 0, 0.55), 0 0 1.4em color-mix(in srgb, var(--tint, #8a6fa8) 35%, transparent);
  outline: none;
  z-index: 2;
}
#cards .hand .tcg.empty {
  cursor: default;
  background: rgba(12, 12, 14, 0.22);
  border: 0.1em dashed rgba(232, 228, 220, 0.2);
  box-shadow: none;
  display: grid;
  place-items: center;
}
#cards .hand .tcg.empty::after { content: ''; width: 1em; height: 1em; transform: rotate(45deg); border: 0.08em solid rgba(232, 228, 220, 0.2); }
#cards .hand .tcg.empty:hover { transform: none; }
#cards .hand.cutting .tcg:not(.empty) { border-color: rgba(255, 217, 168, 0.65); }
#cards .rule { margin-bottom: 5.4em; font-size: 10px; }
#cards .hint { bottom: 222px; }
#cards .ticker { bottom: 240px; }

/* ---- the deck: the same card, face down, with its count and its wait to its left ---------------- */
#cards .pile { pointer-events: auto; display: flex; align-items: flex-end; gap: 14px; cursor: default; }
#cards .pile .meta { display: flex; flex-direction: column; align-items: flex-end; gap: 5px; padding-bottom: 8px; text-align: right; }
#cards .pile .meta .row { display: flex; align-items: center; gap: 8px; font-size: 11px; letter-spacing: 0.24em; color: var(--ov-ink); }
#cards .pile .meta .ov-dia { --d: 14px; }
#cards .pile .meta .ov-dia i { width: 3px; height: 3px; transform: rotate(45deg); background: var(--ov-ink); }
#cards .pile .meta .count { font-size: 18px; letter-spacing: 0.12em; color: var(--ov-ink); font-variant-numeric: tabular-nums; }
#cards .pile .meta .count small { font-size: 11px; color: var(--ov-dim); }
#cards .pile .meta .under { font-size: 9px; letter-spacing: 0.2em; text-transform: uppercase; color: var(--ov-faint); }
#cards .pile.waiting .meta .under { color: #ffd9a8; }
#cards .pile .tcg.back {
  display: grid;
  place-items: center;
  background:
    repeating-linear-gradient(45deg, rgba(232, 228, 220, 0.035) 0 0.08em, transparent 0.08em 0.9em),
    repeating-linear-gradient(-45deg, rgba(232, 228, 220, 0.035) 0 0.08em, transparent 0.08em 0.9em),
    linear-gradient(170deg, #1b1b1f, #0c0c0e 70%);
  overflow: hidden;
}
#cards .pile .tcg.back .tcg-frame { position: absolute; inset: 0.42em; height: auto; background: none; }
#cards .pile .back .emblem { position: relative; width: 4.4em; height: 4.4em; display: grid; place-items: center; }
#cards .pile .back .emblem::before, #cards .pile .back .emblem::after {
  content: '';
  position: absolute;
  inset: 0;
  transform: rotate(45deg);
  border: 0.08em solid rgba(232, 228, 220, 0.4);
}
#cards .pile .back .emblem::after { inset: 1.1em; background: rgba(232, 228, 220, 0.12); }
#cards .pile .back .fill {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 0;
  background: linear-gradient(0deg, rgba(232, 228, 220, 0.12), rgba(232, 228, 220, 0.02));
  border-top: 0.08em solid rgba(232, 228, 220, 0.35);
}
#cards .pile .back .call {
  position: absolute;
  left: 50%;
  bottom: 1.4em;
  transform: translateX(-50%);
  padding: 0.45em 1em;
  font-size: 0.85em;
  letter-spacing: 0.26em;
  white-space: nowrap;
  color: #101012;
  background: var(--ov-ink, #e8e4dc);
  opacity: 0;
  transition: opacity 0.2s;
}
#cards .pile.ready { cursor: pointer; }
#cards .pile.ready .tcg.back {
  border-color: rgba(244, 241, 234, 0.95);
  animation: deck-ready 1.6s ease-in-out infinite;
}
#cards .pile.ready .back .call { opacity: 1; }
#cards .pile.ready .back .fill { border-top-color: transparent; }
#cards .pile.ready:hover .tcg.back { transform: translateY(-0.6em); }
#cards .pile .tcg.back { transition: transform 0.16s ease-out; }
@keyframes deck-ready {
  0%, 100% { box-shadow: 0 0.6em 1.6em rgba(0, 0, 0, 0.45), 0 0 0.6em rgba(244, 241, 234, 0.15); }
  50% { box-shadow: 0 0.6em 1.6em rgba(0, 0, 0, 0.45), 0 0 1.6em rgba(244, 241, 234, 0.45); }
}

/* ---- the template's face in the hand, the deck and held up (ui/card/hud.js) -------------------- */
.hcard { all: unset; position: relative; display: block; box-sizing: border-box; flex: none; border-radius: 6px; }
.hcard .hud-face, #cards .pile .back .hud-face { display: block; line-height: 0; }
#cards .hand .hcard { cursor: pointer; transition: transform 0.16s ease-out, box-shadow 0.16s; box-shadow: 0 6px 16px rgba(0, 0, 0, 0.45); }
#cards .hand .hcard:hover, #cards .hand .hcard:focus-visible {
  transform: translateY(-12px) scale(1.06);
  box-shadow: 0 12px 24px rgba(0, 0, 0, 0.55), 0 0 14px color-mix(in srgb, var(--tint, #8a6fa8) 35%, transparent);
  outline: none;
  z-index: 2;
}
#cards .hand.cutting .hcard { box-shadow: 0 0 0 1px rgba(255, 217, 168, 0.65), 0 6px 16px rgba(0, 0, 0, 0.45); }
#cards .pile .tcg.back { padding: 0; border: 0; background: none; }
#cards .pile .back .hud-face { position: absolute; inset: 0; }
#cards .pile .back .fill { z-index: 1; border-radius: 0 0 4px 4px; }
#cards .pile .back .call { z-index: 2; }
#cardview .hcard.big { border-radius: 8px; box-shadow: 0 12px 30px rgba(0, 0, 0, 0.7); overflow: hidden; }
#cardview .hcard.big .sheen {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: radial-gradient(38% 30% at var(--sheenX, 50%) var(--sheenY, 50%), rgba(255, 255, 255, 0.12), transparent 70%);
  pointer-events: none;
}

/* ---- held up (ui/cardView.js) ------------------------------------------------------------------ */
#cardview .tcg.big { font-size: clamp(16px, calc((100vh - 230px) / 17.6), 32px); border-radius: 0.5em; box-shadow: 0 1.2em 3em rgba(0, 0, 0, 0.7); overflow: hidden; }
#cardview .tcg.big .sheen {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: radial-gradient(38% 30% at var(--sheenX, 50%) var(--sheenY, 50%), rgba(255, 255, 255, 0.12), transparent 70%);
  pointer-events: none;
}
#cardview .foot {
  max-width: 560px;
  font-size: 10px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  text-align: center;
  color: var(--ov-faint, #5f5d58);
  line-height: 1.7;
}
#cardview .acts { display: flex; gap: 14px; }
#cardview .acts button {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  height: 40px;
  padding: 0 22px 0 18px;
  font: inherit;
  font-size: 11px;
  letter-spacing: 0.24em;
  text-transform: uppercase;
  color: var(--ov-ink, #e8e4dc);
  background: rgba(14, 14, 16, 0.78);
  border: 1px solid rgba(232, 228, 220, 0.38);
  clip-path: polygon(10px 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%, 0 10px);
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s, color 0.15s;
}
#cardview .acts button::before { content: ''; width: 6px; height: 6px; transform: rotate(45deg); background: currentColor; }
#cardview .acts button:hover { background: rgba(232, 228, 220, 0.14); border-color: rgba(232, 228, 220, 0.85); }
#cardview .acts button.shut { color: #101012; background: var(--ov-ink, #e8e4dc); border-color: var(--ov-ink, #e8e4dc); }
#cardview .acts button.shut:hover { background: #fff; }
#cardview .acts button.put { color: var(--ov-down, #d0716a); border-color: rgba(208, 113, 106, 0.55); }
#cardview .acts button.put:hover { background: rgba(208, 113, 106, 0.16); border-color: var(--ov-down, #d0716a); }
#cardview .acts button[hidden] { display: none; }
#cardview .note { color: var(--ov-faint, #5f5d58); font-size: 10px; letter-spacing: 0.12em; }
`;
