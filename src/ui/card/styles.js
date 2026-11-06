// All Card UI / HUD styles. Tokens live on .mcui so a game can lift this block as-is.
// Sizes: cards use calc(var(--k) * N), the HUD uses calc(var(--ui) * N). Design px are at 1920 x 1080.
const k = (n) => `calc(var(--k) * ${n}px)`;
const u = (n) => `calc(var(--ui) * ${n}px)`;
const LABEL = `font-family:var(--font-body);font-weight:600;font-stretch:87%;letter-spacing:.14em;text-transform:uppercase`;

// The face alone (tokens + the card): what the room's HUD injects. The Style Lab's HUD mock and page chrome
// below use bare class names (.fill, .hint, .deck, .tilt…) the room's own HUD also uses, so they stay sandbox-only.
export const CARD_FACE_CSS = `
.mcui{
  --ink-0:#0B0C0E; --ink-1:#121417; --ink-2:#1A1D21;
  --line:rgba(232,220,196,.14); --line-strong:rgba(232,220,196,.28);
  --bone:#E8DCC4; --bone-dim:#A39A88; --bone-faint:#6E685E;
  --brass:#B8925A; --brass-hi:#D9B57A;
  --gain:#9FD3A6; --deduct:#E2735C;
  --p1:#FF9A3C; --p2:#3CD6FF; --enemy:#E83A8C;
  --player:#A39A88; --player-ui:#C9BFAE;
  --font-display:'Chakra Petch','Segoe UI',system-ui,sans-serif;
  --font-body:Archivo,'Helvetica Neue',Arial,sans-serif;
  --t-fast:120ms; --t-mid:220ms; --t-slow:360ms;
  --ease-out:cubic-bezier(.2,.8,.2,1); --ease-in:cubic-bezier(.5,0,.8,.4);
  --bw:2px; --ui:1; --k:1;
  font-family:var(--font-body); font-variant-numeric:tabular-nums; color:var(--bone);
}
.mcui .mci{display:block;flex:none;stroke-width:1.5;overflow:visible}
.mcui *,.mcui *::before,.mcui *::after{box-sizing:border-box}
.mcui button{font:inherit}
.mcui [hidden]{display:none!important}

/* ───────────── the card ───────────── */
.mc-card{position:relative;flex:none;width:${k(240)};height:${k(336)};border-radius:${k(6)};color:var(--bone);font-variant-numeric:tabular-nums;
  text-align:left;user-select:none;-webkit-user-select:none}
.mc-mini{width:${k(112)};height:${k(156)};border-radius:${k(4)}}
.mc-inspect{width:${k(360)};height:${k(504)};border-radius:${k(8)}}
/* the outline: three hard bands of the card's own colours, lit from the top left. Static. */
.mc-card::before{content:"";position:absolute;inset:0;border-radius:inherit;
  background:conic-gradient(from 0deg, var(--r-main) 0deg 134deg, var(--r-deep) 134deg 155deg, var(--r-main) 155deg 314deg, var(--r-core) 314deg 335deg, var(--r-main) 335deg 360deg)}
.mc-card.mc-plain::before{background:var(--line-strong)}
/* no outline: drop the band, or its anti-aliased rim shows as pale specks at the corners */
.mc-nobw .mc-card::before,.mc-card.mc-nobw::before{display:none}
.mc-face{position:absolute;inset:var(--bw);border-radius:max(1px, calc(${k(6)} - var(--bw)));overflow:hidden;background:var(--ink-1);isolation:isolate}
.mc-mini .mc-face{border-radius:max(1px, calc(${k(4)} - var(--bw)))}
.mc-inspect .mc-face{border-radius:max(1px, calc(${k(8)} - var(--bw)))}
.mc-art{position:absolute;inset:0;background-size:cover;background-position:50% 40%;background-color:var(--ink-1)}
/* the body comes up from below over the art: smooth taper, or hard cel steps */
.mc-fade{position:absolute;inset:0;--a:28%;--b:44%;--c:52%;--d:60%;
  background:linear-gradient(to bottom, rgba(18,20,23,0) var(--a), rgba(18,20,23,.55) var(--b), rgba(18,20,23,.9) var(--c), #121417 var(--d))}
.fade-stepped .mc-fade{background:linear-gradient(to bottom, rgba(18,20,23,0) 0 var(--a), rgba(18,20,23,.42) var(--a) var(--b), rgba(18,20,23,.74) var(--b) var(--c), rgba(18,20,23,.92) var(--c) var(--d), #121417 var(--d))}
.mc-inspect .mc-fade{--a:26%;--b:39%;--c:48%;--d:56%}
.mc-mini .mc-fade{--a:28%;--b:44%;--c:55%;--d:64%}
.mc-grain{position:absolute;inset:0;background-image:var(--mc-grain);background-size:96px 96px;opacity:.05;mix-blend-mode:overlay;pointer-events:none}
.mc-txt{position:absolute;left:${k(16)};right:${k(16)};top:${k(164)};display:flex;flex-direction:column}
.mc-name{height:${k(28)};line-height:${k(28)};font-family:var(--font-display);font-style:italic;font-weight:700;white-space:nowrap;letter-spacing:.01em;color:var(--bone);
  text-shadow:0 1px 0 rgba(11,12,14,.55),0 0 ${k(10)} rgba(11,12,14,.5)}
.mc-type{display:flex;justify-content:space-between;align-items:baseline;margin-top:${k(4)};height:${k(12)};line-height:${k(12)};font-size:${k(10)};${LABEL};color:var(--bone-dim)}
.mc-no{color:var(--bone-faint);letter-spacing:.06em}
.mc-rows{display:flex;flex-direction:column;margin-top:${k(8)}}
.mc-row{display:flex;align-items:center;height:${k(22)};min-width:0}
.mc-ic{width:${k(14)};height:${k(14)};color:var(--bone-dim);margin-right:${k(8)};stroke-width:1.6}
.mc-lbl{font-size:${k(10)};line-height:${k(12)};${LABEL};color:var(--bone-dim);white-space:nowrap;overflow:hidden;min-width:0}
.mc-val{margin-left:auto;padding-left:${k(8)};display:flex;align-items:center;gap:${k(5)};font:600 ${k(15)}/${k(18)} var(--font-body);white-space:nowrap}
.gain .mc-val{color:var(--gain)} .deduct .mc-val{color:var(--deduct)}
.mc-tri{display:block;width:${k(7)};height:${k(6)};background:currentColor}
.mc-tri.up{clip-path:polygon(50% 0,100% 100%,0 100%)}
.mc-tri.dn{clip-path:polygon(0 0,100% 0,50% 100%)}
.mc-rule{height:1px;background:var(--line);margin-top:${k(8)}}
.mc-passive{margin:${k(9)} 0 0;font:400 ${k(13)}/${k(18)} var(--font-body);color:var(--bone);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.mc-passive b{font-weight:600}
.mc-flavor{margin:0;font:italic 400 ${k(12)}/${k(16)} var(--font-display);color:var(--bone-dim);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.mc-flavor.bottom{position:absolute;left:${k(16)};right:${k(16)};bottom:${k(14)}}
/* inspect */
.mc-inspect .mc-txt{left:${k(22)};right:${k(22)};top:${k(244)}}
.mc-inspect .mc-name{height:${k(40)};line-height:${k(40)}}
.mc-inspect .mc-type{margin-top:${k(6)};font-size:${k(11)};height:${k(13)};line-height:${k(13)}}
.mc-inspect .mc-rows{margin-top:${k(10)}}
.mc-inspect .mc-row{height:${k(28)}}
.mc-inspect .mc-ic{width:${k(16)};height:${k(16)};margin-right:${k(10)}}
.mc-inspect .mc-lbl{font-size:${k(11)}}
.mc-inspect .mc-val{font-size:${k(17)};gap:${k(6)}}
.mc-inspect .mc-tri{width:${k(8)};height:${k(7)}}
.mc-after{padding-left:${k(6)};font:500 ${k(11)}/${k(14)} var(--font-body);font-variant-numeric:tabular-nums;color:var(--bone-dim);white-space:nowrap}
/* What the keys do: an imbue line and a special line under the mods. The key sits in the card's own colour, the
   name in bone, the figures dim, and the whole line is one row height so the rule below it stays put. */
.mc-acts{display:flex;flex-direction:column;gap:${k(2)};margin-top:${k(10)}}
.mc-act{display:flex;align-items:baseline;gap:${k(6)};height:${k(16)};min-width:0;white-space:nowrap}
.mc-key{flex:none;min-width:${k(20)};font:700 ${k(10)}/1 'JetBrains Mono',ui-monospace,monospace;letter-spacing:.04em;color:var(--card)}
.mc-who{flex:none;font:600 ${k(11)}/${k(14)} var(--font-body);color:var(--bone)}
.mc-what{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;font:400 ${k(11)}/${k(14)} var(--font-body);color:var(--bone-dim)}
.mc-inspect .mc-rule{margin-top:${k(10)}}
.mc-inspect .mc-passive{margin-top:${k(10)};-webkit-line-clamp:6}
.mc-inspect .mc-flavor{margin-top:${k(10)};font-size:${k(13)};line-height:${k(18)}}
/* mini */
.mc-mini .mc-txt{left:${k(8)};right:${k(8)};top:${k(84)}}
.mc-mini .mc-name{height:${k(18)};line-height:${k(18)}}
.mc-mini .mc-rows{margin-top:${k(4)}}
.mc-mini .mc-row{height:${k(17)}}
.mc-mini .mc-ic{width:${k(12)};height:${k(12)};margin-right:${k(4)};stroke-width:1.67}
.mc-mini .mc-lbl{font-size:${k(10)};letter-spacing:.06em}
.mc-mini .mc-lbl.long{letter-spacing:0}
.mc-mini .mc-val{font-size:${k(11)};line-height:${k(14)};gap:${k(3)};padding-left:${k(3)};letter-spacing:-.01em}
.mc-mini .mc-tri{width:${k(6)};height:${k(5)}}
.mc-mini .passive .mc-lbl{color:var(--bone-dim)}
.mc-dia{display:block;width:${k(7)};height:${k(7)};background:var(--bone-dim);clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%);margin:0 ${k(9)} 0 ${k(2)}}
/* a card that's lifted, dragged or inspected casts the one shadow */
.mc-lifted{box-shadow:0 12px 32px rgba(0,0,0,.55)}
`;

export const CARD_TEMPLATE_CSS = CARD_FACE_CSS + `
/* ───────────── HUD ───────────── */
.hud-wrap{display:flex;flex-direction:column;gap:12px;align-items:center}
.hud-stage{position:relative;width:var(--stage-w,100%);aspect-ratio:16/9;overflow:hidden;background:#07080a;outline:1px solid var(--line);
  user-select:none;-webkit-user-select:none;touch-action:manipulation;contain:layout paint}
.hud-stage:focus-visible{outline:1px solid var(--line-strong)}
.hud-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;transition:filter var(--t-mid) var(--ease-out)}
.hud-shade{position:absolute;inset:0;pointer-events:none;background:radial-gradient(120% 90% at 50% 46%, rgba(7,8,10,0) 55%, rgba(7,8,10,.55) 100%)}
.hud-lowhp{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity 400ms var(--ease-out);
  background:radial-gradient(90% 80% at 50% 50%, rgba(11,12,14,0) 40%, rgba(11,12,14,1) 100%)}
.hud{position:absolute;inset:0;pointer-events:none;font-variant-numeric:tabular-nums;color:var(--bone)}
.mcui .lbl{font-size:${u(10)};line-height:${u(12)};${LABEL};color:var(--bone-dim);white-space:nowrap}
.hud-fade{transition:opacity var(--t-mid) var(--ease-out)}
.hud-stage.inspecting .hud-fade{opacity:0}
.hud-stage.inspecting .hud-canvas{filter:blur(8px)}
.hud-stage.inspecting .hud-bc{z-index:8}
.dia{display:inline-block;flex:none;width:${u(10)};height:${u(10)};background:currentColor;clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%)}
.kc{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-width:${u(16)};height:${u(16)};padding:0 ${u(4)};border:1px solid var(--line-strong);
  border-radius:2px;background:var(--ink-1);font:600 ${u(10)}/1 var(--font-body);color:var(--bone);letter-spacing:.04em;text-transform:uppercase}

/* bars (shared by the top-left panel, the boss bar and overhead) */
.plate{position:relative;padding:2px;background:rgba(11,12,14,.75);border-radius:1px}
.track{position:relative;overflow:hidden;background:rgba(232,220,196,.1);border-radius:1px}
.track > i{position:absolute;inset:0;transform-origin:0 50%;will-change:transform}
.track .ghost{background:rgba(232,220,196,.7)}
.track .fill{background:var(--enemy)}
.track .notch{position:absolute;top:0;bottom:0;left:auto;width:1px;background:rgba(11,12,14,.9);transform:none;inset:auto;height:100%}
.track .heal{background:#fff;opacity:0}

/* top left: you */
.hud-tl{position:absolute;left:${u(32)};top:${u(32)};display:flex;flex-direction:column;gap:${u(6)}}
.hud-tl .who{display:flex;align-items:center;gap:${u(8)};color:var(--player)}
.hud-tl .hp{display:flex;align-items:center;gap:${u(12)}}
.hud-tl .hp .track{width:${u(320)};height:${u(10)}}
.hud-tl .hp .fill{background:var(--p1)}
.hud-tl .num{display:flex;align-items:baseline;gap:${u(4)};white-space:nowrap}
.hud-tl .num b{font:600 ${u(18)}/${u(20)} var(--font-body);color:var(--bone);transition:color var(--t-mid)}
.hud-tl .num span{font:400 ${u(13)}/${u(16)} var(--font-body);color:var(--bone-dim)}
.hud-tl .st{margin-top:${u(-2)};transition:opacity 300ms;align-self:flex-start}
.hud-tl .st .track{width:${u(320)};height:${u(3)}}
.hud-tl .st .fill{background:rgba(232,220,196,.6)}
.hud-tl.low .hp .fill{animation:hpPulse 1.2s ease-in-out infinite}
.hud-tl.crit .num b{color:var(--deduct)}
@keyframes hpPulse{50%{opacity:.55}}

/* top center: boss / elite */
.hud-tc{position:absolute;left:50%;top:${u(32)};display:flex;flex-direction:column;align-items:center;gap:${u(8)};transform:translateX(-50%);transition:opacity var(--t-mid) var(--ease-out)}
.hud-tc.off{opacity:0}
.hud-tc .bname{font:600 ${u(20)}/${u(24)} var(--font-display);letter-spacing:.01em;color:var(--bone);white-space:nowrap}
.hud-tc .bname small{display:block;text-align:center;font-size:${u(10)};line-height:${u(12)};${LABEL};color:var(--bone-dim);margin-bottom:${u(2)}}
.hud-tc .bbar{position:relative}
.hud-tc .track{height:${u(10)};width:var(--bw-boss)}
.hud-tc .tick{position:absolute;top:${u(-4)};bottom:${u(-4)};width:2px;margin-left:-1px;background:var(--brass)}
.hud-tc .chips{display:flex;gap:${u(6)};margin-top:${u(2)}}
.chip{display:flex;align-items:center;gap:${u(6)};height:${u(20)};padding:0 ${u(8)} 0 0;background:rgba(11,12,14,.75);border-radius:2px;overflow:hidden}
.chip::before{content:"";align-self:stretch;width:2px;background:var(--card-ui)}
.chip .lbl{color:var(--bone)}
.chip.pop{animation:pop 200ms var(--ease-out)}
@keyframes pop{from{transform:scale(1.6)}to{transform:scale(1)}}

/* room title */
.hud-room{position:absolute;left:50%;top:${u(40)};transform:translateX(-50%);text-align:center;opacity:0;transition:opacity 500ms var(--ease-out)}
.hud-room.on{opacity:1;transition-duration:var(--t-mid)}
.hud-room b{display:block;font:600 ${u(32)}/${u(38)} var(--font-display);letter-spacing:.01em;white-space:nowrap}
.hud-room .lbl{display:block;color:var(--brass)}

/* top right: the room */
.hud-tr{position:absolute;right:${u(32)};top:${u(32)};text-align:right;display:flex;flex-direction:column;align-items:flex-end;gap:${u(2)}}
.hud-tr .foes{display:flex;align-items:baseline;gap:${u(6)}}
.hud-tr .foes b{font:600 ${u(24)}/${u(28)} var(--font-body)}
.hud-tr .clear{font:600 ${u(24)}/${u(28)} var(--font-body);color:var(--brass);letter-spacing:.08em}

/* bottom left: live stats */
.hud-bl{position:absolute;left:${u(32)};bottom:${u(40)};display:grid;grid-template-columns:repeat(2, ${u(116)});column-gap:${u(20)};pointer-events:auto}
.srow{position:relative;display:flex;align-items:center;height:${u(24)};gap:${u(8)};border-bottom:1px solid var(--line)}
.srow .mci{width:${u(14)};height:${u(14)};color:var(--bone-dim)}
.srow .lbl{flex:1}
.srow .v{display:flex;align-items:center;gap:${u(4)};font:600 ${u(15)}/${u(18)} var(--font-body);color:var(--bone)}
.srow .v .mc-tri,.srow .v .nt{width:${u(7)};height:${u(6)};flex:none}
.srow .v .mc-tri.up{background:var(--gain)} .srow .v .mc-tri.dn{background:var(--deduct)}
.srow .base{display:none;font:400 ${u(11)}/1 var(--font-body);color:var(--bone-faint)}
.hud-bl:hover .srow .base,.hud.alt .srow .base{display:inline}
.srow .flash{position:absolute;inset:0 ${u(-6)};opacity:0;pointer-events:none}
.srow .flash.g{background:var(--gain)} .srow .flash.d{background:var(--deduct)}
.srow .flash.go{animation:rowFlash 220ms var(--ease-in) forwards}
@keyframes rowFlash{0%{opacity:.28}100%{opacity:0}}

/* bottom center: slots */
.hud-bc{position:absolute;left:50%;bottom:${u(40)};transform:translateX(-50%);display:flex;gap:${u(12)}}
.slot{position:relative;width:${u(112)};height:${u(156)};border-radius:${u(4)};pointer-events:auto;cursor:pointer;--k:var(--ui)}
.slot::before{content:"";position:absolute;inset:0;border:1px solid rgba(232,220,196,.085);border-radius:inherit;background:rgba(11,12,14,.35)}
.slot .empty{position:absolute;left:50%;top:50%;width:${u(10)};height:${u(10)};margin:${u(-5)};color:var(--bone-faint);stroke-width:1.6}
.slot .holder{position:absolute;inset:0;transition:transform var(--t-fast) var(--ease-out)}
.slot .holder .mc-card{transition:box-shadow var(--t-fast)}
.slot:hover .holder,.slot.hover .holder{transform:translateY(${u(-4)})}
.slot:hover .holder .mc-card,.slot.hover .holder .mc-card{box-shadow:0 12px 32px rgba(0,0,0,.55)}
.slot:active .holder{transform:translateY(${u(-4)}) scale(.97)}
.slot .kc{position:absolute;left:50%;bottom:${u(-8)};transform:translateX(-50%);z-index:2}
.slot .flashring{position:absolute;inset:-2px;border:2px solid var(--card-ui);border-radius:${u(5)};opacity:0;pointer-events:none;z-index:1}
.slot .flashring.go{animation:ringFlash 220ms var(--ease-in) forwards}
@keyframes ringFlash{0%{opacity:1}100%{opacity:0}}
.slot .lockov{position:absolute;inset:0;border:1px solid var(--enemy);background:rgba(11,12,14,.55);border-radius:inherit;display:none;flex-direction:column;align-items:center;justify-content:center;gap:${u(6)};z-index:1}
.slot.locked .lockov{display:flex}
.slot.locked .holder{opacity:.4}
.slot.locked{cursor:not-allowed}
.slot.locked:hover .holder{transform:none}
.slot .lockov .mci{width:${u(16)};height:${u(16)};color:var(--enemy)}
.slot .lockov .lbl{color:var(--bone)}
.slot.out .holder{opacity:0}
.slot.nudge{animation:nudge 240ms var(--ease-out)}
@keyframes nudge{25%{transform:translateX(${u(-3)})}75%{transform:translateX(${u(3)})}}
.slot:focus-visible{outline:1px solid var(--brass);outline-offset:2px}

/* feed + hint above the rail */
.hud-feed{position:absolute;left:50%;bottom:${u(40 + 156 + 12)};transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:${u(4)}}
.hud-feed .msg{display:flex;align-items:center;gap:${u(8)};color:var(--bone);transition:opacity var(--t-mid) var(--ease-out),transform var(--t-mid) var(--ease-out)}
.hud-feed .msg .lbl{color:var(--bone)}
.hud-feed .msg .dia{width:${u(8)};height:${u(8)}}
.hud-feed .msg.in{opacity:0;transform:translateY(${u(4)})}
.hud-feed .msg.out{opacity:0}
.hud-feed .hint{color:var(--bone-dim)}

/* bottom right: deck */
.hud-br{position:absolute;right:${u(32)};bottom:${u(40)};display:flex;align-items:center;gap:${u(16)}}
.hud-br.raise{z-index:6}
.deck-info{display:flex;flex-direction:column;align-items:flex-end;gap:${u(3)};text-align:right}
.deck-info .cnt{display:flex;align-items:baseline;gap:${u(4)}}
.deck-info .cnt b{font:600 ${u(18)}/${u(20)} var(--font-body)}
.deck-info .cnt span{font:400 ${u(13)}/${u(16)} var(--font-body);color:var(--bone-dim)}
.deck-info .next{display:flex;align-items:center;gap:${u(6)};height:${u(16)}}
.deck-info .next.ready .lbl{color:var(--bone)}
.deck-info .next.full .lbl{color:var(--bone)}
.deck{position:relative;width:${u(104)};height:${u(146)};pointer-events:auto;cursor:pointer;--k:calc(var(--ui) * 104 / 112);--bw:1px}
.deck .layer{position:absolute;left:0;top:0}
.deck .mc-face{background:#16181c}
.deck .layer:nth-child(1){transform:translate(${u(4)},${u(4)})}
.deck .layer:nth-child(2){transform:translate(${u(2)},${u(2)})}
.deck .top{position:absolute;left:0;top:0;transition:transform var(--t-fast) var(--ease-out)}
.deck:hover .top{transform:translateY(${u(-2)})}
.deck .timer{position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.deck .timer path{fill:none;stroke:var(--brass);stroke-width:2;transition:stroke var(--t-mid)}
.deck.soon .timer path{stroke:var(--brass-hi)}
.deck.soon{animation:deckPulse 1s ease-in-out infinite}
@keyframes deckPulse{0%,100%{transform:scale(1)}15%{transform:scale(1.02)}}
.deck.ready .timer path{stroke:var(--brass-hi)}
.deck.empty .top,.deck.empty .layer{opacity:0}
.deck:focus-visible{outline:1px solid var(--brass);outline-offset:4px}
.deck.nudge{animation:nudge 240ms var(--ease-out)}

/* paths: the slot rail and the flight arc */
.hud-paths{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.hud-paths .rl{fill:none;stroke:rgba(232,220,196,.12);stroke-width:1}
.hud-paths .tick{fill:var(--bone-faint)}
.hud-paths .arc{fill:none;stroke:var(--brass);stroke-width:1;opacity:0}

/* overhead: bars, card marks, status pips */
.ov-layer{position:absolute;inset:0;transition:opacity var(--t-mid)}
.ov{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;will-change:transform,opacity;transition:opacity 300ms}
.ov .name{margin-bottom:${u(4)};color:var(--bone)}
.ov .marks{display:flex;gap:${u(3)};margin-bottom:${u(4)};height:${u(8)}}
.ov .marks i{display:block;width:${u(8)};height:${u(8)};clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%)}
.ov .marks i.on{background:var(--card-ui)}
.ov .marks i.off{background:var(--bone-faint);clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%,50% 0,50% 22%,22% 50%,50% 78%,78% 50%,50% 22%)}
.ov .marks i.pop{animation:pop 200ms var(--ease-out)}
.ov .cardnames{margin-bottom:${u(4)};color:var(--bone);opacity:0;transition:opacity var(--t-fast)}
.ov.hover .cardnames{opacity:1}
.ov .plate{position:relative}
.ov.hero .track{width:${u(88)};height:${u(8)}}
.ov.hero .fill{background:var(--p1)}
.ov.creep .track{width:${u(64)};height:${u(6)}}
.ov.elite .track{width:${u(96)};height:${u(8)}}
.ov .stam{margin-top:2px;width:${u(88)};height:${u(2)};background:rgba(232,220,196,.1);position:relative;overflow:hidden;transition:opacity 300ms}
.ov .stam i{position:absolute;inset:0;background:rgba(232,220,196,.6);transform-origin:0 50%}
.ov .sw{position:absolute;left:${u(-12)};top:50%;width:${u(6)};height:${u(6)};margin-top:${u(-3)};background:var(--sw);
  clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%,50% 0,50% 25%,25% 50%,50% 75%,75% 50%,50% 25%)}
.ov .pips{display:flex;gap:${u(3)};margin-top:${u(4)};align-self:flex-start;min-height:${u(16)}}
.pip{position:relative;width:${u(16)};height:${u(16)};color:var(--sc)}
.pip svg.ring{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg)}
.pip svg.ring circle{fill:rgba(11,12,14,.8);stroke-width:1.25}
.pip svg.ring circle.bg{stroke:rgba(232,220,196,.12)}
.pip svg.ring circle.fg{fill:none;stroke:var(--sc)}
.pip .mci{position:absolute;left:${u(2.5)};top:${u(2.5)};width:${u(11)};height:${u(11)};stroke-width:1.7}
.pip b{position:absolute;right:${u(-4)};bottom:${u(-4)};font:600 ${u(10)}/1 var(--font-body);color:var(--bone);text-shadow:1px 0 var(--ink-0),-1px 0 var(--ink-0),0 1px var(--ink-0),0 -1px var(--ink-0)}
.pips .more{align-self:center}

/* damage numbers */
.dmg{position:absolute;left:0;top:0;white-space:nowrap;display:flex;align-items:center;gap:${u(3)};will-change:transform,opacity;
  font:700 ${u(18)}/1 var(--font-body);color:var(--bone);text-shadow:1px 0 var(--ink-0),-1px 0 var(--ink-0),0 1px var(--ink-0),0 -1px var(--ink-0),1px 1px var(--ink-0),-1px -1px var(--ink-0)}
.dmg.crit{font-size:${u(26)};color:var(--player-ui)}
.dmg.crit .mci{width:${u(16)};height:${u(16)};fill:currentColor;stroke:var(--ink-0);stroke-width:1}
.dmg.dot{font-size:${u(13)};font-weight:600}
.dmg.taken{font-size:${u(20)};color:var(--enemy)}
.dmg.heal{font-size:${u(15)};font-weight:600;color:var(--gain)}
.dmg.reflect{font-size:${u(15)};font-weight:600;color:var(--bone-dim)}

/* the flight layer */
.hud-fly{position:absolute;inset:0;pointer-events:none;perspective:${u(1400)};z-index:5}
.fly{position:absolute;left:0;top:0;transform-style:preserve-3d;will-change:transform;--k:var(--ui)}
.fly > .mc-card{position:absolute;left:0;top:0;backface-visibility:hidden;-webkit-backface-visibility:hidden}
.fly > .mc-back{transform:rotateY(180deg)}
.fly.lift > .mc-card{box-shadow:0 12px 32px rgba(0,0,0,.55)}

/* hover preview */
.hud-prev{position:absolute;left:0;top:0;pointer-events:none;opacity:0;transition:opacity var(--t-fast) var(--ease-out);z-index:4;--k:var(--ui)}
.hud-prev.on{opacity:1}
.hud-prev .mc-card{box-shadow:0 12px 32px rgba(0,0,0,.55)}

/* inspect */
.insp{position:absolute;inset:0;pointer-events:none;z-index:7}
.insp-dim{position:absolute;inset:0;background:var(--ink-0);opacity:0;transition:opacity var(--t-mid) var(--ease-out)}
.insp.open{pointer-events:auto}
.insp.open .insp-dim{opacity:.6}
.insp-group{position:absolute;left:0;top:0;display:flex;align-items:center;gap:${u(48)}}
.insp-card{position:relative;width:${u(360)};height:${u(504)};perspective:${u(1200)};--k:var(--ui)}
.insp-card .tilt{position:absolute;inset:0;transform-style:preserve-3d;will-change:transform}
.insp-card .tilt > .mc-card{position:absolute;left:0;top:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;box-shadow:0 12px 32px rgba(0,0,0,.55)}
.insp-card .tilt > .mc-back{transform:rotateY(180deg)}
.insp-panel{width:${u(400)};display:flex;flex-direction:column;opacity:0;transform:translateX(${u(12)});transition:opacity var(--t-mid) var(--ease-out),transform var(--t-mid) var(--ease-out)}
.insp.open .insp-panel.on{opacity:1;transform:none}
.insp-panel .lbl{font-size:${u(10)};line-height:${u(12)}}
.insp-panel .slotlbl{display:flex;align-items:center;gap:${u(8)};color:var(--brass)}
.insp-panel .slotlbl .dia{width:${u(8)};height:${u(8)};background:var(--brass)}
.insp-panel .slotlbl .lbl{color:var(--brass)}
.insp-panel .pfull{margin:${u(12)} 0 0;font:400 ${u(15)}/${u(22)} var(--font-body);color:var(--bone)}
.insp-panel .pfull b{font-weight:600}
.insp-panel .flav{margin:${u(8)} 0 0;font:italic 400 ${u(13)}/${u(18)} var(--font-display);color:var(--bone-dim)}
.insp-panel h4{margin:${u(24)} 0 ${u(4)};font-size:${u(10)};line-height:${u(12)};${LABEL};color:var(--bone-dim);font-weight:600}
.wt{display:grid;grid-template-columns:${u(14)} minmax(0,1fr) auto ${u(14)} auto ${u(76)};column-gap:${u(10)};align-items:center}
.wt > *{height:${u(28)};display:flex;align-items:center;border-bottom:1px solid var(--line)}
.wt .mci{width:${u(14)};height:${u(14)};color:var(--bone-dim);height:${u(28)};border:0;box-sizing:content-box;border-bottom:1px solid var(--line)}
.wt .n{font:600 ${u(15)}/1 var(--font-body);color:var(--bone);justify-content:flex-end}
.wt .n.after{color:var(--bone-dim)}
.wt .arr{color:var(--bone-faint)} .wt .arr .mci{border:0;width:${u(14)};height:${u(14)}}
.wt .d{justify-content:flex-end;gap:${u(5)};font:600 ${u(15)}/1 var(--font-body)}
.wt .d.gain{color:var(--gain)} .wt .d.deduct{color:var(--deduct)}
.wt .d .mc-tri{width:${u(7)};height:${u(6)}}
.wt .none{grid-column:1 / -1;color:var(--bone-faint);font:400 ${u(13)}/1 var(--font-body)}
.ys{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));column-gap:${u(16)}}
.ys > div{display:flex;align-items:center;gap:${u(6)};height:${u(26)};font:400 ${u(13)}/1 var(--font-body);color:var(--bone-dim);border-bottom:1px solid var(--line)}
.ys > div .mci{width:${u(12)};height:${u(12)};stroke-width:1.67}
.ys > div .a{font-size:${u(10)};${LABEL};flex:1}
.ys > div .v{color:inherit}
.ys > div.touched{color:var(--bone)}
.ys > div.touched::after{content:"";width:${u(5)};height:${u(5)};background:var(--card-ui);clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%);order:-1;margin-right:${u(-2)}}
.ys > div:not(.touched)::after{content:"";width:${u(5)};order:-1;margin-right:${u(-2)}}
.ibtns{display:flex;flex-direction:column;gap:${u(12)};margin-top:${u(24)}}
.ibtn{all:unset;box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;gap:${u(12)};height:${u(40)};padding:0 ${u(14)} 0 ${u(16)};border-radius:2px;cursor:pointer;
  font-size:${u(11)};line-height:1;${LABEL};letter-spacing:.16em;transition:background var(--t-fast)}
.ibtn.primary{background:var(--bone);color:var(--ink-0)}
.ibtn.primary .kc{background:transparent;border-color:rgba(11,12,14,.35);color:var(--ink-0)}
.ibtn.primary:hover{background:#F3EAD6}
.ibtn.secondary{border:1px solid var(--line-strong);color:var(--deduct)}
.ibtn.secondary:hover{background:var(--ink-2)}
.ibtn:focus-visible{outline:1px solid var(--brass);outline-offset:2px}
.insp-panel .hint2{margin-top:${u(12)};color:var(--bone-faint);white-space:normal}

/* ───────────── lab chrome around the scene ───────────── */
#cards.mcui{max-width:1600px}
.mcui .sec{display:flex;flex-direction:column;gap:16px}
.mcui .sec-head{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:8px 20px;width:100%}
.mcui .sec-head h2{margin:0;font:italic 700 20px/1.1 var(--font-display);letter-spacing:.03em;text-transform:uppercase;color:var(--bone)}
.mcui .sec-head p{margin:0;color:var(--bone-dim);font-size:13px;max-width:72ch}
.mcui .eyebrow{font-size:10px;line-height:12px;${LABEL};color:var(--brass)}
.mcui .lb{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px;height:32px;padding:0 12px;border:1px solid var(--line-strong);border-radius:2px;
  font-size:11px;line-height:1;${LABEL};letter-spacing:.16em;color:var(--bone);background:transparent;transition:background var(--t-fast)}
.mcui .lb:hover{background:var(--ink-2)}
.mcui .lb[aria-pressed="true"]{background:var(--bone);color:var(--ink-0);border-color:var(--bone)}
.mcui .lb:focus-visible{outline:1px solid var(--brass);outline-offset:2px}
.mcui .lb .kc{--ui:1;background:transparent}
.mcui .lb[aria-pressed="true"] .kc{color:var(--ink-0);border-color:rgba(11,12,14,.35)}
.mcui .lbseg{display:inline-flex;align-items:center;gap:0}
.mcui .lbseg .lb{border-radius:0;margin-left:-1px}
.mcui .lbseg .lb:first-of-type{border-radius:2px 0 0 2px;margin-left:0}
.mcui .lbseg .lb:last-of-type{border-radius:0 2px 2px 0}
.mcui .lbseg > span{font-size:10px;${LABEL};color:var(--bone-dim);margin-right:10px}
.hud-ctl{display:flex;flex-wrap:wrap;gap:8px 8px;align-items:center;justify-content:center;width:var(--stage-w,100%)}
.hud-ctl .sep{width:1px;height:20px;background:var(--line);margin:0 6px}
.hud-note{width:var(--stage-w,100%);display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;font-size:10px;line-height:14px;${LABEL};color:var(--bone-faint)}
.hud-note b{color:var(--bone-dim);font-weight:600}

/* showcase */
.show2{display:grid;grid-template-columns:minmax(0,1fr) 360px;gap:24px;align-items:stretch}
@media (max-width:980px){.show2{grid-template-columns:minmax(0,1fr)}}
.turn{position:relative;height:640px;overflow:hidden;outline:1px solid var(--line);cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;
  background:radial-gradient(70% 60% at 50% 45%, #16181c 0%, #0c0d10 100%)}
.turn.dragging{cursor:grabbing}
.turn:focus-visible{outline:1px solid var(--brass)}
.turn .pivot{position:absolute;inset:0;display:grid;place-items:center;perspective:1600px}
.turn .spin{position:relative;width:360px;height:504px;transform-style:preserve-3d;will-change:transform}
.turn .spin > .mc-card{position:absolute;left:0;top:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;box-shadow:0 12px 32px rgba(0,0,0,.55)}
.turn .spin > .mc-back{transform:rotateY(180deg)}
.turn .floorline{position:absolute;left:24px;right:24px;bottom:56px;height:1px;background:var(--line)}
.turn .cap{position:absolute;left:24px;right:24px;bottom:22px;display:flex;justify-content:space-between;font-size:10px;${LABEL};color:var(--bone-faint);pointer-events:none}
.turn .nav{position:absolute;left:20px;top:20px;display:flex;gap:6px}
.turn .nav2{position:absolute;right:20px;top:20px;display:flex;gap:6px}
.sheet{display:flex;flex-direction:column;gap:0;background:var(--ink-1);outline:1px solid var(--line);padding:22px 22px 20px;min-width:0}
.sheet .t{font:italic 700 28px/1.1 var(--font-display);margin:6px 0 2px}
.sheet .sub{display:flex;justify-content:space-between;font-size:10px;${LABEL};color:var(--bone-dim)}
.sheet h4{margin:20px 0 6px;font-size:10px;line-height:12px;${LABEL};color:var(--bone-faint);font-weight:600}
.sheet .r{display:flex;align-items:center;gap:8px;height:28px;border-bottom:1px solid var(--line);font-size:13px}
.sheet .r .mci{width:14px;height:14px;color:var(--bone-dim)}
.sheet .r .l{flex:1;font-size:10px;${LABEL};color:var(--bone-dim)}
.sheet .r .x{display:flex;align-items:center;gap:5px;font-weight:600;font-size:15px}
.sheet .r.gain .x{color:var(--gain)} .sheet .r.deduct .x{color:var(--deduct)}
.sheet .r .mc-tri{--k:1}
.sheet p{margin:0;font-size:13px;line-height:19px;color:var(--bone)}
.sheet p b{font-weight:600}
.sheet p.fl{font:italic 400 13px/18px var(--font-display);color:var(--bone-dim)}
.sheet .sw{display:flex;gap:6px;flex-wrap:wrap}
.sheet .sw span{display:flex;align-items:center;gap:6px;font-size:10px;${LABEL};color:var(--bone-dim);letter-spacing:.08em}
.sheet .sw i{display:block;width:14px;height:14px;border-radius:2px;outline:1px solid var(--line)}
.sheet .grow{flex:1}
.sizes2{display:flex;flex-wrap:wrap;gap:32px 40px;align-items:flex-end;justify-content:center;padding:28px 24px 24px;background:var(--ink-1);outline:1px solid var(--line)}
.sizes2 figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:12px}
.sizes2 figcaption{font-size:10px;line-height:12px;${LABEL};color:var(--bone-faint)}
.sizes2 figcaption b{color:var(--brass);font-weight:600}
.cgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(244px,1fr));gap:28px 16px;justify-items:center}
@media (min-width:1360px){.cgrid{grid-template-columns:repeat(5,minmax(0,1fr))}}
.cbtn{all:unset;cursor:pointer;display:flex;flex-direction:column;gap:10px;align-items:stretch;border-radius:6px;transition:transform var(--t-fast) var(--ease-out)}
.cbtn:hover{transform:translateY(-3px)}
.cbtn:hover .mc-card{box-shadow:0 12px 32px rgba(0,0,0,.55)}
.cbtn:focus-visible{outline:1px solid var(--brass);outline-offset:6px}
.cbtn .cap{display:flex;align-items:center;gap:6px;font-size:10px;line-height:12px;${LABEL};color:var(--bone-faint)}
.cbtn .cap .dia{--ui:.8;color:transparent}
.cbtn .cap .sel{visibility:hidden}
.cbtn[aria-current="true"] .cap{color:var(--brass)} .cbtn[aria-current="true"] .cap .sel{visibility:visible}
.cbtn[aria-current="true"] .cap .dia{color:var(--brass)}
.strip{display:grid;grid-template-columns:repeat(auto-fill,112px);gap:12px 10px;justify-content:center;padding:24px 20px;background:var(--ink-1);outline:1px solid var(--line)}
@media (min-width:1300px){.strip{grid-template-columns:repeat(10,112px)}}
.strip .cbtn{gap:0}
.strip .cbtn[aria-current="true"]{outline:1px solid var(--brass);outline-offset:4px}
.rset{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:24px;background:var(--ink-1);outline:1px solid var(--line);padding:22px}
@media (max-width:900px){.rset{grid-template-columns:minmax(0,1fr)}}
.rset .ctls{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:12px 28px;align-content:start}
.rset .ctls h3{display:none}
.rset .ctl{font-size:13px}
.rset .art{display:flex;flex-direction:column;gap:12px}
.rset .art p{margin:0;color:var(--bone-dim);font-size:13px;line-height:19px}
.rset .art .grp{display:flex;gap:8px;flex-wrap:wrap}
.icsheet{display:flex;flex-wrap:wrap;gap:6px;padding:16px;background:var(--ink-1);outline:1px solid var(--line)}
.icsheet div{display:flex;flex-direction:column;align-items:center;gap:8px;width:88px;padding:10px 0;color:var(--bone)}
.icsheet .pair{display:flex;gap:10px;align-items:center}
.icsheet .s16{width:16px;height:16px}
.icsheet .s12{width:12px;height:12px;stroke-width:1.67}
.icsheet .s32{width:32px;height:32px;stroke-width:1.2}
.icsheet span{font-size:9px;${LABEL};color:var(--bone-faint);letter-spacing:.08em}
.turn .nav .mci{width:14px;height:14px}
.turn .nav [data-n="-1"] .mci{transform:scaleX(-1)}
.rset .ctl{color:var(--bone)}
.rset .ctl input[type=range]{accent-color:var(--brass);margin:8px 0 0}
.rset .ctl input[type=checkbox]{width:18px;height:18px;margin:0;accent-color:var(--brass)}
.rset .ctl select{background:#0f1115;color:var(--bone);border:1px solid var(--line-strong);font:500 12px/1 var(--font-body);padding:6px 8px}
@media (prefers-reduced-motion:reduce){.cbtn,.cbtn:hover{transition:none;transform:none}}
`;

let done = false;
// `faceOnly`: the card face without the lab's HUD mock and page chrome (the room). The sandbox takes it all.
export function injectStyles({ faceOnly = false } = {}) {
  if (done) return;
  done = true;
  const s = document.createElement('style');
  s.id = 'mcui-css';
  s.textContent = faceOnly ? CARD_FACE_CSS : CARD_TEMPLATE_CSS;
  document.head.appendChild(s);
  // the 3% grain tile, made once
  const c = document.createElement('canvas'); c.width = c.height = 96;
  const x = c.getContext('2d'), im = x.createImageData(96, 96);
  let seed = 7; const r = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < im.data.length; i += 4) { const v = (r() * 255) | 0; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
  x.putImageData(im, 0, 0);
  document.documentElement.style.setProperty('--mc-grain', `url(${c.toDataURL()})`);
}
