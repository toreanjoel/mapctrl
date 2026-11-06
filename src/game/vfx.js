// The game's side of the VFX kit (src/vfx/, the Style Lab engine): one runtime for the room, every body attached
// to it, and the fight's events turned into kit calls. The kit never reads combat or cards; this file is the only
// place the two meet. Colours come from the cards: an element card's hex is its element's palette (roles() in
// ui/card/colour.js), and a build with no element card swings in the blend of what it carries.

import * as THREE from 'three';
import * as Kit from '../vfx/index.js';
import { CFG } from '../config.js';
import { roles } from '../ui/card/colour.js';
import { resolveSpecial, specialRadius } from '../cards/specials.js';
import { actives } from '../cards/actives.js';
import { STATUSES } from '../cards/shelf.js';
import { dots } from './dot.js';
import { afflict } from './afflict.js';

// Elements the kit draws but no card owns (energy is the no-element look): their palettes come from settings.
const ENEMY_HEX = '#E83A8C';
const _contact = new THREE.Vector3();
const _centre = new THREE.Vector3();

// The kit's names for a card's element: the card says it (`vfx` on cards/starter.js), the kit may not have it
// yet, in which case the energy shape plays in the card's colours.
export function kitElement(el) {
  return el && Kit.CEL_ELEMENTS[el] ? el : 'energy';
}

/** The elements a hand carries, heaviest first: [primary, ...merges], with each one's card hex. */
export function elementsOf(cards = []) {
  const seen = new Map();
  for (const card of cards) {
    if (card?.kind !== 'element' || !card.vfx || seen.has(card.vfx)) continue;
    seen.set(card.vfx, card);
  }
  return [...seen].map(([element, card]) => ({ element, hex: card.hex, onHit: card.onHit ?? null, ult: card.ult ?? null }));
}

// A palette from a card's hex, and two palettes blended `t` of the way from the first to the second. `hex` keeps
// the sRGB trio too, so a blended palette can itself be blended again.
// Card colours are softened before they are drawn (`vfx.kit.soften`, 0 = as printed): a neon green or an electric
// blue at full strength reads harsh against the room, so saturation comes down a little and the brightest tones
// are kept off pure white. The card's face keeps its printed colour; only the effects are calmed.
const _hsl = { h: 0, s: 0, l: 0 };
function soften(hex, k, cap) {
  if (!(k > 0) || typeof hex !== 'string') return hex;
  const c = new THREE.Color(hex);
  c.getHSL(_hsl);
  c.setHSL(_hsl.h, _hsl.s * (1 - k), Math.min(_hsl.l, cap));
  return '#' + c.getHexString();
}
const palOf = (hex) => {
  const k = Number(CFG.vfx?.kit?.soften ?? 0.3);
  const r = roles(hex);
  return Kit.resolve({ ...r, core: soften(r.core, k * 0.6, 0.9), main: soften(r.main, k, 0.72), deep: soften(r.deep, k * 0.8, 0.5) });
};
export function mixPal(a, b, t) {
  const mix = (x, y) => [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t];
  const hex = { ...a.hex };
  for (const k of ['core', 'main', 'deep']) {
    if (!a.hex?.[k] || !b.hex?.[k]) continue;
    hex[k] = '#' + new THREE.Color(a.hex[k]).lerp(new THREE.Color(b.hex[k]), t).getHexString();
  }
  return { core: mix(a.core, b.core), main: mix(a.main, b.main), deep: mix(a.deep, b.deep), hex };
}

/**
 * The blade's colour when a hand carries more than one element card: every one of them, but NOT in equal parts —
 * the list arrives newest-lit first (cards/actives.js litCards), and the card whose key was pressed last takes the
 * larger share, so pressing another card changes the blade there and then instead of leaving it the mix it was.
 * Two cards are 0.65 / 0.35, three 0.5 / 0.3 / 0.2. The elements' own shapes and hits still play in their own
 * colours — this is only what the blade and its trail wear.
 */
const BLADE_SHARE = [[1], [0.65, 0.35], [0.5, 0.3, 0.2]];
export function bladePalette(hexes = []) {
  const list = hexes.filter(Boolean).slice(0, 3);
  if (!list.length) return null;
  const share = BLADE_SHARE[list.length - 1] ?? list.map(() => 1 / list.length);
  // folded one colour at a time, each mixed in by its own share of everything folded so far: with 0.5 / 0.3 / 0.2
  // that is 0.375 for the second and 0.2 for the third, and the result is exactly w0·c0 + w1·c1 + w2·c2
  let pal = null, sum = 0;
  for (let i = 0; i < list.length; i += 1) {
    const w = Math.max(0, share[i] ?? 0);
    pal = pal ? mixPal(pal, palOf(list[i]), w / (sum + w)) : palOf(list[i]);
    sum += w;
  }
  return pal;
}

export function createVfx({ scene, camera, groundAt = () => 0 }) {
  const cfg = () => CFG.vfx.kit ?? {};
  const vfx = new Kit.VFX(scene).useLights(3);
  // The game owns the camera: its own shake, kick and punch move it, so the kit's are off and only its
  // light, time and screen effects are used.
  vfx.shakeEnabled = false;
  const fb = new Kit.Feedback(vfx);
  // The game draws its own damage numbers (vfx/damageNumbers.js) from the real damage; the kit's statuses are
  // visual only here, so their tick numbers would be made up. They are silenced.
  fb.number = () => {};
  const actors = new Set();
  // The first hero's element sets the kit's look uniforms (they are global in the kit, as in the lab).
  let lead = null;

  const fromSettings = (el) => {
    const k = cfg();
    const p = el !== 'energy' && k.elements?.[el] ? k.elements[el] : k.palette;
    return Kit.resolve(p ?? { core: '#f2fdff', main: '#55d6ff', deep: '#1d4fe0' });
  };
  const fromHex = palOf;

  let saidCss = null;
  function applySettings() {
    fb.status.floor = cfg().statusFloor ?? false;
    fb.status.rim = cfg().statusRim ?? false;
    // A buff on a body: smoke in its colour (the default), the kit's own envelope round the model, or nothing on
    // the body at all. The envelope is the one that looks like a second skin on a character.
    fb.status.buffLook = cfg().buffLook ?? 'smoke';
    const k = cfg();
    // Every word over a body at `say` times the size it was written at, and the circles' leaf shapes off unless
    // the panel asks for them (vfx.kit.petals).
    fb.tagScale = Math.max(0.4, Number(k.say ?? 2.3));
    // The CSS side of the same number: the damage numbers read `--say` (vfx/damageNumbers.js sets it too), and it
    // is written once per value, not once per frame.
    if (saidCss !== fb.tagScale && typeof document !== 'undefined') {
      document.documentElement.style.setProperty('--say', String(fb.tagScale));
      saidCss = fb.tagScale;
    }
    Kit.CIRCLE_STYLE.petals = k.petals === true;
    if (k.dust) Kit.setDust(k.dust);
    if (k.ink) Kit.setInk(k.ink);
    Kit.CIRCLE_STYLE.mode = k.circles ?? 'soft';
    // Nothing in the kit is meant to be huge. `fxScale` is the one size the specials and casts are built at (the
    // numbers in effects/ult.js are metres times it), and it stays close to 1 so a special is a burst of light and
    // grit, not a firestorm. The embers are a handful of small ones, never a column of sparks.
    Kit.FX_SCALE.value = k.fxScale ?? 1.0;
    Kit.STYLE.uSmoke.value = k.smokeSoft ?? 0.75;
    Kit.EMBER.amount = k.embers ?? 0.18;
    Kit.EMBER.size = k.emberSize ?? 0.7;
    // Flames are drawn at a share of the kit's own size (kit.flameScale). The kit's fire cards are built for a
    // spell going off on its own; here a special burns at the floor for a moment, it does not billow.
    const fs = Math.max(0, Number(k.flameScale ?? 1));
    for (const [name, base] of [['flame', 1.5], ['burst', 1], ['tongue', 1]]) {
      const u = vfx.layers[name]?.material?.uniforms?.uSizeScale;
      if (u) u.value = base * fs;
    }
    for (const a of actors) tune(a);
  }

  // The per-body values the lab sets on its aura and blade.
  function tune(a) {
    const k = cfg();
    if (a.aura) {
      // The kit's own body aura (a column of light round the whole body, a foot pool, wisps) is off unless the
      // panel asks for it (kit.bodyAura): it is not what this game looks like. The aura a body does wear is the
      // lit card's smoke (effects/auraSmoke.js), which does not answer `strength` — so the flare below stays live,
      // and a hit, a stage of the charge or an imbue surges that smoke without the column coming back.
      const on = k.bodyAura ?? false;
      a.aura.strength = on ? (k.auraStrength ?? 0.5) : 0;
      a.aura.outlineWidth = k.outlineWidth ?? 0.022;
      a.aura.poolStrength = on ? (k.footGlow ?? 0.12) : 0;
      // how much card smoke there is round the body while something is lit (kit.cardSmoke, 0..1.5)
      if (a.aura.smoke) a.aura.smoke.amount = Math.max(0, Number(k.cardSmoke ?? 1));
    }
    if (a.blade) {
      // A bare blade has no sheath, no shed shapes and no embers; the hand's elements show only while a card is
      // lit (cards/actives.js, refreshBlade). `sheathWidth` is how far the element sits off the steel (1 is the
      // kit's own table, and the kit's own table is small): the element clings to the blade instead of burning
      // around it in a cloud, and `bladeAura` is how much of it there is.
      a.blade.sheathStrength = a.state.imbued ? (k.bladeAura ?? 0.22) : 0;
      // and the small marks the element leaves on the steel (vfx/effects/wear.js): a trickle of tiny particles,
      // so a lit card shows which element it is and not only its colour
      a.blade.wearStrength = a.state.imbued ? (k.wear ?? 1) : 0;
      a.blade.sheath?.setScale(k.sheathWidth ?? 0.6);
      for (const s of a.blade.sheaths ?? []) s.setScale(k.sheathWidth ?? 0.6);
      a.blade.trail.life = k.trailLife ?? 0.18;
      a.blade.trail.reach = k.sweepReach ?? 1.8;
      // the sweep and trail stop at the real tip: no random reach, no element overshoot
      a.blade.trail.exactReach = k.sweepExact ?? false;
      a.blade.arcMode = k.arcTrail ?? false;
      a.blade.pivot = (k.roundTrail ?? false) ? a.obj : null;
      a.blade.smoothing = k.trailSmooth ?? 0;
      a.blade.trail.u.uEdge.value = k.edge ?? 0.8;
      a.blade.trail.u.uEdgeW.value = k.edgeWidth ?? 0.05;
      a.blade.trail.sweepLife = k.sweepLife ?? 1.5;
      a.blade.hitstopTime = k.hitstop ?? 0.055;
      a.blade.shakeAmount = 0;
    }
  }

  // A body's palettes: its cards' hexes for the elements it carries, its build colour for energy.
  function palettes(state) {
    return (el) => {
      if (el === 'energy') return state.energyHex ? fromHex(state.energyHex) : fromSettings('energy');
      const hex = state.hexes.get(el);
      return hex ? fromHex(hex) : fromSettings(el);
    };
  }

  // A special's colour: its own card's, and nothing else. The other cards in the hand neither tint it nor join it.
  function specialPals(a) {
    const hex = a.state.special?.hex;
    if (!hex) return a.pals;
    const base = fromHex(hex);
    return () => base;
  }

  function attachTo(object, { weapon = null, aura = true, radius = null, height = null, energyHex = null } = {}) {
    const state = { hexes: new Map(), energyHex, key: '' };
    const a = Kit.attach(vfx, object, { element: 'energy', pals: palettes(state), weapon, feedback: fb, aura, radius, height });
    a.state = state;
    actors.add(a);
    tune(a);
    return a;
  }

  // A body's actor, attached the first time the fight touches it: creeps and dummies are not known in advance.
  function actorOf(body) {
    if (!body) return null;
    if (body.vfxActor) return body.vfxActor;
    const object = body.object ?? body.group;
    if (!object) return null;
    // radius measured off the model (the collider ring is wider than the body), so the status particles hug it
    body.vfxActor = attachTo(object, { aura: false, radius: null, height: body.height ?? null, energyHex: body.vfxHex ?? ENEMY_HEX });
    return body.vfxActor;
  }

  /**
   * The hero: attached once its model has a hand to hold the blade by (characters/vagrantModel.js), so the
   * sweep follows the real sword. `blade` is the fist-local base and tip of the blade.
   */
  function attachHero(body, rig) {
    const hand = rig.userData.hand;
    if (body.vfxActor || !hand) return body.vfxActor ?? null;
    const length = Number(CFG.vagrant.blade?.length ?? 0.95);
    const grip = Number(CFG.vagrant.blade?.grip ?? 0.1);
    body.vfxActor = attachTo(rig, {
      weapon: { object: hand, base: [0, length * (0.3 - grip), 0], tip: [0, length * (1 - grip), 0] },
      energyHex: body.vfxHex ?? null,
    });
    lead ??= body.vfxActor;
    return body.vfxActor;
  }

  /**
   * What a body carries: its element cards (primary first) and its build colour for the no-element look. Nothing
   * is lit by itself: the blade is bare steel until a card's own imbue runs (cards/actives.js) — a key press lights
   * that one card, the special lights the whole hand — and the blade then wears every card that is lit, in the
   * blend of their colours.
   */
  function carry(body, cards, buildHex = null) {
    const a = body?.vfxActor;
    if (!a) return;
    // The hand itself, kept even when nothing about it changed: what is lit is looked up by card id every frame.
    a.state.cards = cards ?? [];
    const els = elementsOf(a.state.cards);
    // What F fires (cards/specials.js resolveSpecial): the pinned card, else the equipped one, else nothing. Its colour
    // tints the blade and its style is the burst the charge releases.
    const special = resolveSpecial({
      pinned: CFG.cards?.pinned ?? null,
      special: CFG.cards?.special ?? null,
      pool: CFG.cards?.pool ?? [],
      specials: CFG.cards?.specials,
    });
    const key = els.map((e) => e.element + e.hex).join() + '|' + (buildHex ?? '') + '|' + (special?.id ?? '');
    if (key === a.state.key || a.state.previewKey) return;
    a.state.key = key;
    // The equipped special card (cards/specials.js): never drawn, and the only thing G fires.
    a.state.special = special;
    a.state.hexes = new Map(els.map((e) => [kitElement(e.element), e.hex]));
    // What the cards carry: each card's on-hit effect (all of them land), and the first card's special.
    a.state.onHit = [...new Set(els.map((e) => e.onHit).filter(Boolean))];
    a.state.ult = els.find((e) => e.ult)?.ult ?? null;
    // An element the kit has no shape for keeps its colour but draws as energy.
    for (const e of els) if (kitElement(e.element) === 'energy') a.state.energyHex = e.hex;
    if (!els.some((e) => kitElement(e.element) === 'energy')) a.state.energyHex = buildHex;
    const kinds = [...new Set(els.map((e) => kitElement(e.element)))];
    a.state.els = els;
    a.state.kinds = kinds;
    // A new card drawn mid-imbue shows at once: what is lit decides the blade, not the hand.
    refreshBlade(a);
  }

  // A bare blade: no element, no sheath, no shed shapes. Its swing trail still draws, in plain grey steel.
  const STEEL = palOf('#C6C9CE');

  /** The cards lit on a body (cards/actives.js) as blade entries: what the blade should be wearing now. */
  function litEls(a) {
    // A previewed element (dev panel) stands in for a lit card and owns the blade while it is picked.
    if (a.state.previewKey) return (a.state.kinds ?? []).map((element) => ({ element, hex: null }));
    return actives.litCards(a.state.cards ?? []).map((card) => ({ element: card.vfx ?? 'energy', hex: card.hex ?? null }));
  }

  /**
   * Wear what is lit: the blade, its trail and the aura take the lit cards' elements and the blend of their
   * colours, and with nothing lit they go back to bare steel. Only rebuilds when the set changes, because setting
   * a palette restarts the blade's shed shapes.
   */
  function refreshBlade(a) {
    if (!a?.blade) return;
    const els = litEls(a);
    const key = els.map((e) => `${e.element}${e.hex ?? ''}`).join('|');
    if (key === a.state.bladeKey) return;
    a.state.bladeKey = key;
    a.state.imbued = els.length > 0;
    // The lit card's aura: smoke round the body in the blend (effects/auraSmoke.js through the Aura), on while
    // anything is lit and off when the last light goes. Turning it on where it was off is an imbue, and that has
    // its own little rainbow pulse on the floor (effects/imbue.js) — the moment the card lands, not a timer.
    const wasLit = a.state.auraOn === true;
    a.state.auraOn = els.length > 0;
    a.aura?.setCard?.(a.state.auraOn);
    if (a.state.auraOn && !wasLit) {
      const at = a.obj?.getWorldPosition(new THREE.Vector3());
      if (at) Kit.imbuePulse(vfx, { at, radius: Math.max(0.7, Number(a.radius ?? 0.4) + 0.5) });
    }
    // the sheath, the shed shapes and the embers only exist while something is lit (tune reads `imbued`)
    tune(a);
    if (!els.length) {
      a.blade.setElement('energy', STEEL);
      a.blade.setPalette(STEEL);
      a.aura?.setElement('energy', STEEL);
      return;
    }
    // every lit card at once, the one pressed last heaviest (bladePalette): the newest card is what the blade is
    // asked for, and the older lights stay on as merges under it until their own clocks run out
    const kinds = [...new Set(els.map((e) => kitElement(e.element)))];
    a.setElements(kinds[0] ?? 'energy', kinds.slice(1));
    const blend = bladePalette(els.map((e) => e.hex));
    if (blend) {
      a.blade.setPalette(blend);
      a.aura?.setElement(kinds[0], blend);
    }
  }

  /** Light every element card in the hand for `seconds`, except `skip` (the pinned card); 0 puts them all out. */
  function imbue(body, seconds = 8, skip = null) {
    const a = actorOf(body);
    if (!a) return 0;
    const s = Math.max(0, Number(seconds) || 0);
    actives.lightAll(a.state.cards ?? [], s, s > 0 ? skip : null);
    refreshBlade(a);
    return s;
  }

  /** Seconds the longest-lit card on a body still has to run; 0 when its blade is bare. */
  function imbued(body) {
    const a = actorOf(body);
    return actives.litCards(a?.state?.cards ?? []).reduce((m, card) => Math.max(m, actives.litFor(card)), 0);
  }

  /** What a blade is showing right now, for the dev panel: bare steel or which cards are lit, and the colour. */
  function bladeState(body) {
    const a = actorOf(body);
    if (!a?.blade) return null;
    const on = Boolean(a.state.imbued);
    const lit = on ? actives.litCards(a.state.cards ?? []) : [];
    return {
      imbued: on,
      seconds: imbued(body),
      cards: lit.map((card) => card.id),
      elements: [...new Set(litEls(a).map((e) => kitElement(e.element)))],
      main: a.blade.pal?.hex?.main ?? null,
      sheath: a.blade.sheathStrength ?? 0,
    };
  }

  /** A swing starts; `heavy` for finishers. */
  function swing(body, { heavy = false, facing = null, arc = null } = {}) {
    const a = body?.vfxActor;
    if (!a) return;
    // A cut within `chainGap` seconds of the last is the next in the string; `k` climbs with it.
    const gap = Number(cfg().chainGap ?? 0.9);
    a.state.combo = vfx.time - (a.state.lastSwing ?? -Infinity) < gap ? (a.state.combo ?? 0) + 1 : 0;
    a.state.lastSwing = vfx.time;
    a.swing(heavy ? 1 : Math.min(1, a.state.combo / 3), { heavy });
    // Arc trails (kit.arcTrail, on by default): the cut draws as a clean arc about the body, one blade long,
    // alternating side to side through the string, instead of following the clip's own wobbly path.
    const k = cfg();
    if (a.blade && a.blade.arcMode && facing !== null) {
      const len = Number(CFG.vagrant.blade?.length ?? 0.95);
      const rTip = Number(k.arcRadius ?? 0.35 + len * 0.9);
      a.blade.arc({
        center: Kit.fx(a.obj.getWorldPosition(_centre)),
        facing,
        span: ((Number(k.arcSpan) > 0 ? Number(k.arcSpan) : Number(arc ?? 150)) * (heavy ? 1.25 : 1) * Math.PI) / 180,
        rTip,
        rBase: Math.max(0.05, rTip - len * 0.7),
        height: Number(k.arcHeight ?? 1.0),
        drop: heavy ? Number(k.arcDrop ?? 0.25) : 0,
        dur: Number(k.arcTime ?? 0.12) * (heavy ? 1.3 : 1),
        dir: a.state.combo % 2 === 0 ? 1 : -1,
      });
    }
  }

  /**
   * A blow landed (combat/resolve.js payload). The game flashes and freezes the bodies itself; this is the
   * kit's hit grammar — cut lines, sparks, the element's hit, the splat, the statuses.
   */
  function hit({ attacker, target, def, crit = false }) {
    const a = actorOf(attacker);
    const t = actorOf(target);
    if (!a || !t) return;
    const power = crit ? 'crit' : def?.hit === 'heavy' ? 'heavy' : 'light';
    const h = Math.max(0.6, Number(target.height ?? t.height ?? 1.6));
    t.obj.getWorldPosition(_centre).setY(h * 0.6);
    // The contact point: on the target's near side, along the line from the attacker.
    const from = a.obj.getWorldPosition(_contact).setY(_centre.y);
    const dir = from.sub(_centre).setY(0);
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
    dir.normalize();
    const contact = _centre.clone().addScaledVector(dir, Number(target.radius ?? t.radius ?? 0.4));
    if (a.blade) {
      a.blade.hit({ center: _centre.clone(), radius: t.radius, contact, strength: power === 'light' ? 1 : power === 'heavy' ? 1.25 : 1.45 });
    } else {
      Kit.hitAt(vfx, { contact, center: _centre.clone(), radius: t.radius, dir: dir.clone().negate(), elements: a.elements(), pals: a.pals, power });
    }
    a.aura?.flare(power === 'light' ? 0.4 : 0.8);
    a.state.lastTarget = t;
    // Only what is on the blade lands: the cards that are lit are the cards whose effects a blow leaves, so a bare
    // blade hits plain, one lit card lands its own effect and three land all three. A previewed element (dev panel)
    // stands in for the lit cards and brings the kit's own effect for it.
    if (a.state.previewKey || a.state.imbued) {
      const effects = a.state.previewKey
        ? a.elements().filter((el) => el !== 'energy').map((el) => Kit.ELEMENT_STATUS[el])
        : [...new Set(actives.litCards(a.state.cards ?? []).map((card) => card.onHit).filter(Boolean))];
      for (const type of effects) if (type) fb.status.apply(t.target, type, { dur: 3, dps: 0 });
      // and what each one DOES to the body: slow, stun, freeze, amplify (game/afflict.js)
      for (const type of effects) if (type) afflict.land(target, type, { from: attacker });
      // and the cards' own damage over time (game/dot.js): each lit card's `dps`, for its status's seconds. The
      // kit's statuses are the look of it; this is the number.
      if (!a.state.previewKey) {
        for (const card of actives.litCards(a.state.cards ?? [])) {
          if (!card.onHit || !(Number(card.dps) > 0)) continue;
          const spec = STATUSES[card.onHit];
          dots.apply(target, { status: card.onHit, dps: Number(card.dps), seconds: Number(spec?.seconds ?? 3), hex: card.hex });
        }
      }
    }
    // A crit is a white flash and the blade's own ring on the floor. No screen-space bubble: the kit's refraction
    // pass bends the whole screen, which reads as a flat, rainbow-edged disc over an angled floor.
    if (crit) vfx.screenFlash(a.pal().core, 0.3, 0.06);
  }

  // The last boon a body took: its word, colour and clock, for the dev handle (room.js mapctrl.look).
  let lastBoon = null;
  /**
   * A boon: the specials that land on the body that fired them (cards/specials.js, kind 'buff' — a heal, armour,
   * one of the kit's buffs). It is worn, not swung, so nothing of it touches the blade: an outline on the model in
   * its own colour for as long as the buff is real, the same smoke a lit card wears, and `word` — what just happened,
   * at the size a status word is read at. The numbers are the room's (room.js boonRelease); this is the look.
   */
  function boon(body, special, word = '') {
    const a = actorOf(body);
    if (!a?.obj) return false;
    const pal = special?.hex ? palOf(special.hex) : a.pal();
    // the outline stays for as long as the buff does; a heal or a plate lasts a moment, so it gets four seconds
    const own = Number(special?.dur ?? 0);
    const dur = own > 0 ? Math.max(2, own) : 4;
    fb.status.wrap(a.target, pal, { dur, word });
    a.aura?.flare?.(0.6);
    lastBoon = { id: special?.id ?? null, name: special?.name ?? null, word, hex: pal.hex?.main ?? null, dur, at: vfx.time };
    return true;
  }

  /** The last boon a body took: its word, colour and clock, for the dev handle (room.js mapctrl.look). */
  function boonState() {
    return lastBoon ? { ...lastBoon } : null;
  }

  /** Put a card's effect on a body (room.js: what a card's active leaves where it lands). */
  function status(body, type, opts = {}) {
    const a = actorOf(body);
    if (!a || !type) return;
    fb.status.apply(a.target, type, { dur: 3, dps: 0, ...opts });
  }

  /** A bolt jumping body to body (a shock's discharge, game/afflict.js): `bodies` in the order it jumps. */
  function zap(bodies, hex = '#B9C8FF') {
    const pts = bodies.map((b) => actorOf(b)?.obj?.getWorldPosition(new THREE.Vector3()).setY(1.1)).filter(Boolean);
    if (pts.length > 1) Kit.chain(vfx, palOf(hex), pts, { dur: 0.3 });
  }

  /** A word over a body (the kit's own tags): F pressed with nothing behind it, and the like. */
  function tag(body, text, opts = {}) {
    const a = actorOf(body);
    const at = a?.obj?.getWorldPosition(new THREE.Vector3());
    if (at) fb.tag(at, text, opts);
  }

  /** A body fell: its death style from what killed it. */
  function die(body, causes = null, onDone) {
    const a = body?.vfxActor;
    if (!a) return;
    fb.status.clear(a.id);
    a.die(causes ?? ['energy'], onDone);
  }

  /** A body left the room for good: its actor goes with it. */
  function forget(body) {
    const a = body?.vfxActor;
    if (!a) return;
    a.dispose();
    actors.delete(a);
    body.vfxActor = null;
  }

  // Every frame, after the bodies have moved: the kit's clock, then each blade sampled where it is now.
  function update(dt) {
    // The panel writes CFG live; reading it every frame is a handful of assignments.
    applySettings();
    vfx.camera = camera();
    Kit.applyLook(cfg().looks?.[lead?.element ?? 'energy']);
    preview();
    // The kit's floor is the ground under the lead hero (vfx/space.js): on a hill its specials, circles and
    // casts land on the hill, not at sea level under it.
    if (lead) {
      lead.obj.getWorldPosition(_contact);
      const g = Number(groundAt(_contact.x, _contact.z)) || 0;
      Kit.SPACE.y += (g - Kit.SPACE.y) * Math.min(1, dt * 12);
      if (Math.abs(g - Kit.SPACE.y) > 2) Kit.SPACE.y = g;
    }
    vfx.update(dt);
    // Every blade takes what is lit this frame: a card's light runs out (cards/actives.js, ticked by the room) and
    // the blade drops back a card, or to bare steel when the last one goes.
    for (const a of actors) {
      refreshBlade(a);
      a.update(vfx.time, vfx.dt);
    }
  }

  /**
   * A card's active (cards/actives.js, room.js): that card's own element cast at a point `reach` down the facing
   * line — its element and its colour, not the body's primary one, so Ember and Frost do different things — then
   * whatever the game does there. `onHit(at, element)` fires when the cast lands, `delay` seconds later.
   */
  function cast(actorOrBody, { dir, reach = 4.5, delay = 0.35, onHit = null, element = null, hex = null } = {}) {
    const a = actorOrBody?.vfxActor ?? actorOrBody;
    if (!a?.obj) return null;
    const d = dir?.clone?.() ?? new THREE.Vector3(0, 0, 1);
    d.setY(0);
    if (d.lengthSq() < 1e-6) a.obj.getWorldDirection(d).setY(0);
    d.normalize();
    const at = a.point(0).addScaledVector(d, Math.max(0.5, Number(reach) || 4.5));
    const el = element ? kitElement(element) : null;
    const pal = hex ? palOf(hex) : null;
    a.cast({ at, delay, ...(el ? { elements: [el], pals: pal ? () => pal : a.pals } : {}) });
    if (onHit) vfx.after(delay, () => onHit(at, el ?? a.elements()[0] ?? 'energy'));
    return at;
  }

  // Dev: the panel's element preview and special button (ui/lab.js), on the lead hero only.
  let ultSeen = null;
  function preview() {
    const a = lead, k = cfg();
    if (!a) return;
    const want = k.preview && k.preview !== 'cards' ? k.preview : null;
    const merge = want && k.previewMerge && k.previewMerge !== 'none' && k.previewMerge !== want ? [k.previewMerge] : [];
    const key = want ? want + '+' + merge.join() : null;
    if (key !== (a.state.previewKey ?? null)) {
      a.state.previewKey = key;
      if (want) {
        // A preview stands in for a lit card: its element owns the blade until the pick goes back to "cards".
        a.state.kinds = [want, ...merge];
        refreshBlade(a);
      } else {
        a.state.key = null;
        a.setElements('energy', []);
        refreshBlade(a);
      }
    }
    const u = k.ultFire ?? 0;
    if (ultSeen === null) ultSeen = u;
    if (u !== ultSeen) { ultSeen = u; a.ult(); }
  }

  // Dev: fire any ported ability on the lead hero (ui/lab.js "Abilities (dev)"). Debuffs and statuses land on
  // the last body the hero hit, or the hero when nothing has been hit yet.
  function devFire(kind, name) {
    const a = lead;
    if (!a) return;
    const dir = a.obj.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
    const at = a.point(0).addScaledVector(dir, 3);
    const foe = a.state.lastTarget ?? a;
    const els = a.elements();
    switch (kind) {
      case 'ult': {
        const h = ultCharge(a, name);
        // the same as the room's own special (room.js): the burst, and the hand's elements lit on the blade
        imbue(a, Number(CFG.ult?.imbue ?? 8));
        vfx.after(Number(a.state.special?.charge ?? 1.0), () => h.release({
          dir,
          ground: { radius: specialRadius(a.state.special, h.stage, CFG.ult?.levelRadius) },
          onHitPoint: (p, el, last) => hooks.ultHit?.(p, last, h.stage),
        }));
        break;
      }
      case 'shoot': a.shoot({ dir, power: 'heavy' }); break;
      case 'pierce': a.pierce({ dir }); break;
      case 'bash': a.bash({ dir }); break;
      case 'cast': a.cast({ at }); break;
      case 'buff': fb.status.apply(a.target, name, { dur: 4, dps: 0 }); break;
      case 'status': fb.status.apply(foe.target, name, { dur: 4, dps: 0 }); break;
      case 'clear': fb.status.clear(a.id); fb.status.clear(foe.id); break;
      case 'death': if (foe !== a) foe.die(els, () => { foe.spawn(); }); break;
    }
  }
  globalThis.__vfxDev = devFire;
  // The game's answer to a special's hit point (room.js): the damage. Set by the room.
  const hooks = { ultHit: null };

  // A special on a body: it charges (stage pops) until `release({ dir, onHitPoint })` fires it. `style`
  // 'auto' (or the panel's kit.ultStyle) means the equipped special card's own style, else the element's.
  function ultCharge(actorOrBody, style = null, { move = null } = {}) {
    const a = actorOrBody?.vfxActor ?? actorOrBody;
    if (!a?.obj) return null;
    // the panel's pick, else the equipped special card's own, else the first element card's, else the element's
    const chosen = style ?? cfg().ultStyle ?? 'auto';
    const pick = chosen !== 'auto' ? chosen : (a.state.previewKey ? 'auto' : a.state.special?.style ?? a.state.ult ?? 'auto');
    const s = a.state.special;
    // the lead card's own element only: the others are not merged into its colour, they fire their own specials
    const leadCard = (a.state.cards ?? []).find((card) => card?.id === (s?.source ?? CFG.cards?.pinned));
    // the ult is the pinned card's alone: the rest of the hand never stacks its specials on it
    const extras = [];
    return Kit.chargeUlt(vfx, {
      anchor: a.obj,
      elements: a.state.previewKey ? a.elements() : [kitElement(leadCard?.vfx ?? 'energy')],
      extras,
      pals: specialPals(a),
      aura: a.aura,
      move,
      style: pick,
      radius: a.radius,
      height: a.height,
      // the card's own timing: its hold spread over its stages (the kit counts stages, not seconds)
      stages: Math.max(1, Math.floor(Number(s?.stages ?? 3))),
      stageTime: Math.max(0.05, Number(s?.charge ?? 1) / Math.max(1, Math.floor(Number(s?.stages ?? 3)))),
    });
  }

  // A lit card's aura shows its element on the ground where it reaches (room.js passiveField calls this a few
  // times a second per lit element card): small beats of the same pieces the special's aftermath uses.
  function areaBeat(element, hex, at, radius) {
    if (!at) return;
    Kit.areaBeat(vfx, kitElement(element), fromHex(hex ?? '#FFFFFF'), new THREE.Vector3(at.x, 0, at.z), radius);
  }

  applySettings();
  return { vfx, hooks, ultCharge, areaBeat, cast, imbue, imbued, bladeState, status, tag, zap, boon, boonState, attachHero, carry, swing, hit, die, forget, update, applySettings, actorOf };
}
