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
#ov-top .vitals .col { display: flex; flex-direction: column; gap: 5px; }
#ov-top .vitals .bar { width: 168px; height: 6px; background: rgba(232, 228, 220, 0.14); overflow: hidden; }
#ov-top .vitals .bar b { display: block; height: 100%; background: linear-gradient(90deg, #d8d3c9, #f6f3ec); transition: width 0.15s; }
#ov-top .vitals .bar.arm, #ov-top .vitals .bar.stam { height: 2px; }
#ov-top .vitals .bar.arm b { background: #8fb4cc; }
#ov-top .vitals .bar.stam b { background: #b9c48e; }
#ov-top .vitals .bar.stam.broken b { background: var(--ov-down); }
#ov-top .vitals .bar.bare { display: none; }
#ov-top .vitals .num { font-size: 11px; letter-spacing: 0.12em; color: var(--ov-dim); font-variant-numeric: tabular-nums; }
#ov-top .vitals .num b { color: var(--ov-ink); font-weight: 400; }
#ov-top .vitals .num em { font-style: normal; color: #8fb4cc; margin-left: 10px; }
#ov-top .foes { position: absolute; top: 26px; right: 30px; display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
#ov-top .foes .row { display: flex; align-items: center; gap: 10px; font-size: 11px; letter-spacing: 0.2em; color: var(--ov-ink); }
#ov-top .foes .ov-dia { --d: 16px; }
#ov-top .foes .ov-dia i { width: 4px; height: 4px; transform: rotate(45deg); background: var(--ov-ink); }
#ov-top .foes .rule { width: 118px; height: 1px; background: linear-gradient(90deg, transparent, var(--ov-line)); }
#ov-top .foes .sub { font-size: 9px; letter-spacing: 0.18em; color: var(--ov-faint); text-transform: uppercase; }
body.battle #hud { top: 92px; opacity: 0.55; }

/* ---- the bottom band (src/ui/cardHud.js, src/ui/statColumn.js) -------------------------------- */
#cards { position: fixed; inset: 0; pointer-events: none; z-index: 8; font-family: inherit; }
#cards.hidden { display: none; }
#cards .band {
  position: absolute;
  left: 26px;
  right: 30px;
  bottom: 18px;
  display: flex;
  align-items: flex-end;
}
/* The thin rule the whole band hangs on: stats to hand, hand to deck. */
#cards .rule { flex: 1 1 40px; height: 1px; margin: 0 14px 40px; background: var(--ov-line); min-width: 24px; }
#cards .rule.left { background: linear-gradient(90deg, var(--ov-line), var(--ov-line) 80%, rgba(232,228,220,0.12)); }
#cards .rule.right { background: linear-gradient(90deg, rgba(232,228,220,0.12), var(--ov-line) 20%, var(--ov-line)); }

/* The stat column: icon, name, number, and what the hand has done to it. */
#cards .stats {
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 2px 18px 6px 0;
  border-right: 1px solid var(--ov-line);
  cursor: pointer;
  min-width: 112px;
}
#cards .stats .s { display: grid; grid-template-columns: 16px minmax(34px, auto) auto auto; align-items: center; gap: 0 8px; font-size: 11px; letter-spacing: 0.14em; color: var(--ov-dim); }
#cards .stats .s svg { width: 15px; height: 15px; color: var(--ov-dim); }
#cards .stats .s b { font-weight: 400; color: var(--ov-ink); font-variant-numeric: tabular-nums; letter-spacing: 0.04em; }
#cards .stats .s em { font-style: normal; font-size: 9px; letter-spacing: 0.04em; font-variant-numeric: tabular-nums; }
#cards .stats .s.up em, #cards .stats .s.up svg { color: var(--ov-up); }
#cards .stats .s.down em, #cards .stats .s.down svg { color: var(--ov-down); }
#cards .stats:hover .s b { color: #fff; }

/* The hand's cards and the deck: src/ui/cardStyle.js. */
#cards .hand { pointer-events: auto; display: flex; gap: 14px; align-items: flex-end; }

#cards .hint {
  position: absolute;
  left: 50%;
  bottom: 146px;
  transform: translateX(-50%);
  font-size: 9px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--ov-faint);
  opacity: 0;
  transition: opacity 0.2s;
}
#cards .hint.on { opacity: 1; }
#cards .ticker {
  position: absolute;
  left: 50%;
  bottom: 164px;
  transform: translateX(-50%);
  font-size: 10px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--ov-ink);
  opacity: 0;
  transition: opacity 0.6s;
}
#cards .ticker.show { opacity: 1; transition: opacity 0.12s; }
#cards .ticker.hurt { color: var(--ov-down); }
#cards .ticker.draw { color: #ffd9a8; }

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
