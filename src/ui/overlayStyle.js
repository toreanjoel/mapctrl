// The fight's overlay in one look: thin pale lines, diamond badges, dark glass panels and small spaced capitals.
// Everything the fight draws over the world takes it — the bars over the bodies, the vitals and the foe count in
// the top corners, the stat column, the hand and the deck along the bottom, the lines that join them, and the card
// held up in the middle.
//
// Augments are a pale green and deducts a muted red everywhere, so a card that does both reads as both.

import { CARD_CSS } from './cardStyle.js';

const CSS = `
:root {
  --ov-ink: #e8e4dc;
  --ov-dim: #9a978f;
  --ov-faint: #5f5d58;
  --ov-line: rgba(232, 228, 220, 0.34);
  --ov-glass: rgba(14, 14, 16, 0.62);
  --ov-up: #a9c98f;
  --ov-down: #d0716a;
  --ov-foe: #c9433c;
}

/* ---- a diamond badge: a square turned 45 degrees with its content turned back ------------------ */
.ov-dia {
  position: relative;
  display: inline-grid;
  place-items: center;
  flex: 0 0 auto;
  width: var(--d, 22px);
  height: var(--d, 22px);
}
.ov-dia::before {
  content: '';
  position: absolute;
  inset: 14%;
  transform: rotate(45deg);
  border: 1px solid var(--ov-line);
  background: var(--ov-glass);
}
.ov-dia > * { position: relative; }
.ov-dia svg { width: 52%; height: 52%; color: var(--ov-ink); }

/* ---- the bars over the bodies (src/ui/nameplates.js) ------------------------------------------- */
#nameplates { position: fixed; inset: 0; pointer-events: none; z-index: 7; }
#nameplates .plate {
  position: absolute;
  left: 0;
  top: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  transition: opacity 0.15s;
  will-change: transform;
}
#nameplates .plate .ov-dia { --d: 28px; }
#nameplates .plate .ov-dia i {
  width: 7px;
  height: 7px;
  transform: rotate(45deg);
  background: var(--ov-ink);
}
#nameplates .plate.foe .ov-dia i { background: var(--ov-foe); }
#nameplates .plate .pools { display: flex; flex-direction: column; gap: 3px; }
#nameplates .plate .bar {
  display: block;
  width: 128px;
  height: 9px;
  /* No box and no outline: the empty part of the bar is a faint wash of the bar's own colour. */
  background: rgba(232, 228, 220, 0.14);
  overflow: hidden;
}
#nameplates .plate.foe .bar { background: rgba(201, 67, 60, 0.16); }
#nameplates .plate.foe .bar.hp { width: 104px; }
#nameplates .plate .bar b { display: block; height: 100%; width: 100%; transition: width 0.12s linear; }
#nameplates .plate .bar.hp b { background: linear-gradient(90deg, #cfcac0, #f4f1ea); }
#nameplates .plate.foe .bar.hp b { background: linear-gradient(90deg, #8e2723, var(--ov-foe)); }
#nameplates .plate .bar.arm { height: 3px; }
#nameplates .plate .bar.arm b { background: #8fb4cc; }
#nameplates .plate .bar.arm.bare { display: none; }
#nameplates .plate .bar.stam { height: 3px; }
#nameplates .plate .bar.stam b { background: #b9c48e; }
#nameplates .plate .bar.stam.broken b { background: var(--ov-down); }
#nameplates .plate .bar.stam.broken { opacity: 0.6; }

/* ---- the top corners (src/ui/topOverlay.js) ----------------------------------------------------- */
#ov-top { position: fixed; inset: 0 0 auto 0; height: 0; pointer-events: none; z-index: 8; }
#ov-top.hidden { display: none; }
#ov-top .vitals { position: absolute; top: 22px; left: 26px; display: flex; align-items: center; gap: 12px; }
#ov-top .vitals .ov-dia { --d: 40px; }
#ov-top .vitals .col { display: flex; flex-direction: column; gap: 5px; width: 184px; }
#ov-top .vitals .bar { width: 100%; height: 6px; background: rgba(232, 228, 220, 0.14); overflow: hidden; }
#ov-top .vitals .bar b { display: block; height: 100%; background: linear-gradient(90deg, #d8d3c9, #f6f3ec); transition: width 0.15s; }
#ov-top .vitals .bar.arm, #ov-top .vitals .bar.stam { height: 2px; }
#ov-top .vitals .bar.arm b { background: #8fb4cc; }
#ov-top .vitals .bar.stam b { background: #b9c48e; }
#ov-top .vitals .bar.stam.broken b { background: var(--ov-down); }
#ov-top .vitals .bar.bare { display: none; }
/* One line, three fields, each on its own column: the numbers never wrap and never push each other along. */
#ov-top .vitals .num {
  display: flex;
  align-items: baseline;
  gap: 4px;
  height: 15px;
  font-size: 12px;
  letter-spacing: 0.12em;
  color: var(--ov-dim);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
#ov-top .vitals .num b { width: 44px; text-align: right; color: var(--ov-ink); font-weight: 400; }
#ov-top .vitals .num i { width: 52px; font-style: normal; }
#ov-top .vitals .num em { flex: 1 1 auto; font-style: normal; text-align: right; color: #8fb4cc; }
#ov-top .vitals .num em.bare { color: var(--ov-faint); }
#ov-top .foes { position: absolute; top: 26px; right: 30px; display: flex; align-items: center; gap: 10px; }
#ov-top .foes .row { display: flex; align-items: center; gap: 10px; font-size: 12px; letter-spacing: 0.2em; color: var(--ov-ink); white-space: nowrap; }
#ov-top .foes .ov-dia { --d: 17px; }
#ov-top .foes .ov-dia i { width: 4px; height: 4px; transform: rotate(45deg); background: var(--ov-ink); }
#ov-top .foes .label { width: 92px; text-align: right; font-variant-numeric: tabular-nums; }
#ov-top .foes .rule { width: 100px; height: 1px; background: linear-gradient(90deg, transparent, var(--ov-line)); }
body.battle #hud { top: 92px; opacity: 0.55; max-width: 300px; }
body.battle #hud > div { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* ---- the bottom band (src/ui/cardHud.js, src/ui/statColumn.js) -------------------------------- */
#cards { position: fixed; inset: 0; pointer-events: none; z-index: 8; font-family: inherit; --hand-w: 150px; --hand-h: 209px; }
#cards.hidden { display: none; }
/* Three columns, the two sides the same width: the hand sits in the middle of the screen whatever it holds. */
#cards .band {
  position: absolute;
  left: 26px;
  right: 30px;
  bottom: 18px;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: end;
  column-gap: 22px;
}

/* The stat column: icon, name, number, and what the hand has done to it — one row each, in fixed columns. */
#cards .stats {
  grid-column: 1;
  justify-self: start;
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 2px 0 6px;
  cursor: pointer;
  width: 256px;
}
#cards .stats .s {
  display: grid;
  grid-template-columns: 19px 104px 58px 50px;
  align-items: center;
  gap: 0 8px;
  height: 21px;
  font-size: 14px;
  letter-spacing: 0.14em;
  color: var(--ov-dim);
  white-space: nowrap;
}
#cards .stats .s svg { width: 18px; height: 18px; color: var(--ov-dim); }
#cards .stats .s span { overflow: hidden; text-overflow: ellipsis; text-transform: uppercase; }
#cards .stats .s b { text-align: right; font-weight: 400; color: var(--ov-ink); font-variant-numeric: tabular-nums; letter-spacing: 0.04em; }
#cards .stats .s em { font-style: normal; font-size: 12px; text-align: right; letter-spacing: 0.04em; font-variant-numeric: tabular-nums; }
#cards .stats .s.up em, #cards .stats .s.up svg { color: var(--ov-up); }
#cards .stats .s.down em, #cards .stats .s.down svg { color: var(--ov-down); }
#cards .stats:hover .s b { color: #fff; }

/* The hand's cards and the deck: src/ui/cardStyle.js. The hand stands between two rules drawn to its middle — the
   same line the top corners rule their headings with. */
#cards .pile { grid-column: 3; justify-self: end; }
#cards .mid {
  grid-column: 2;
  justify-self: center;
  align-self: end;
  display: flex;
  align-items: flex-end;
  gap: 18px;
  min-width: 0;
}
#cards .mid .rule {
  flex: 0 1 auto;
  width: 92px;
  min-width: 0;
  align-self: center;
  height: 1px;
  background: linear-gradient(90deg, transparent, var(--ov-line));
}
#cards .mid .rule.right { background: linear-gradient(90deg, var(--ov-line), transparent); }
#cards .hand { pointer-events: auto; display: flex; align-items: flex-end; gap: 14px; padding-top: 24px; }

`;

let installed = false;

export function installOverlayStyle() {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  const style = document.createElement('style');
  style.id = 'overlay-style';
  style.textContent = CSS + CARD_CSS;
  document.head.append(style);
}
