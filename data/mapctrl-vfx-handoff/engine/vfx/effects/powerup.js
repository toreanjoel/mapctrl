import * as THREE from 'three';
import { fade } from './common.js';
import { circleFx } from '../circles.js';
import { pillar } from '../pillar.js';
import { groundLight } from '../ground.js';
import { smokeP } from './elements.js';
import { FX_SCALE } from '../style.js';

const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

const lightRGB = (c) => { const m = Math.max(...c) || 1; return c.map((v) => v / m); };

/**
 * Power-up, anime style, in the element's tones:
 *   charge  – the power circle draws in under the feet (tapered arcs, ticks, petals), streaks
 *             converge on the body, the aura creeps in
 *   release – zoom punch + screen flash + hitstop; a pillar rises from the feet and tapers off
 *             upward; a short wide cylinder expands out from the feet (the foot wave); shock
 *             arcs; streak lines rising; the circle flares and stays under the character
 *   settle  – the circle and aura hold, then retract
 * Smoke and light, no symbols: coloured smoke is drawn in to the body while it charges, then
 * rolls out along the floor and climbs the light pillar on release.
 */
export function powerUp(vfx, pal, anchor, aura, { charge = 0.6, holdAura = 2.4, element = 'energy' } = {}) {
  const at = () => anchor.position.clone().setY(0);
  const dark = element === 'dark';

  // ── Charge ────────────────────────────────────────────────────────────────
  const circle = circleFx(vfx, pal, at(), { preset: 'power', radius: [2.0, 1.5], dur: charge + holdAura, draw: charge * 0.9, out: 0.35, follow: anchor, intensity: 1 });
  circleFx(vfx, pal, at(), { preset: 'charge', radius: [2.8, 0.6], dur: charge, draw: 0.15, out: 0.12, ease: (t) => t * t });
  const converge = vfx.emit({
    layer: 'streak', follow: anchor, offset: new THREE.Vector3(0, 1.0, 0), rate: 55, duration: charge * 0.9,
    shape: { type: 'shell', radius: 2.2 },
    velocity: { mode: 'radial', speed: [-8, -5.5] },
    particle: { life: [0.22, 0.3], size: [0.02, 0.035], color: [[0, pal.deep], [0.6, pal.main], [1, pal.core]], alpha: [[0, 0], [0.2, 1], [1, 1]] },
  });
  const F = FX_SCALE.value;
  const inSmoke = vfx.emit({
    layer: 'puff', follow: anchor, offset: new THREE.Vector3(0, 0.6, 0), rate: 22, duration: charge * 0.9,
    shape: { type: 'ring', radius: 2.2 * F }, velocity: { mode: 'radial', flat: true, speed: [-4.5, -3.5] },
    particle: { ...smokeP(mul(pal.deep, 0.4), { emit: pal.main, size: [0.4, 0.6].map((x) => x * F), life: [0.5, 0.6], rise: 0.6, drag: 0.3, flow: 0.3 }), alpha: [[0, 0], [0.4, 0.7], [1, 0]], sizeCurve: [[0, 1], [1, 0.4]] },
  });
  aura.set(true);
  aura.level = Math.max(aura.level, 0.05);
  aura.flare(0.3);

  // ── Release ───────────────────────────────────────────────────────────────
  vfx.after(charge, () => {
    converge.stop();
    inSmoke.stop();
    const p = at();
    vfx.hitstop(0.07);
    vfx.shake(0.5);
    vfx.zoomPunch(0.09, { inT: 0.04, hold: 0.06, outT: 0.35 });
    vfx.screenFlash(lightRGB(pal.core), 0.4, 0.07);
    vfx.distort?.(p.clone().setY(0.5), { radius: 3.5, strength: 0.05, dur: 0.45 });
    aura.flare(1);
    circle.pulse(1);
    groundLight(vfx, pal.main, p, { radius: 3.2, intensity: 0.8, dur: 0.9 });
    vfx.flash({ pos: p, color: lightRGB(pal.main), intensity: 14, dur: 0.6, radius: 7 });

    // the pillar: rises from the feet, bright at the base, tapering off upward
    pillar(vfx, pal, p, { radius: [0.35, 0.75], height: [0.3, 3.6], grow: 0.12, dur: 0.75, out: 0.35, streaks: 22, speed: 2.6, len: 0.4, taper: 1.3, intensity: 1.1, dark });
    pillar(vfx, pal, p, { radius: [0.2, 0.45], height: [0.5, 4.0], grow: 0.08, dur: 0.5, out: 0.25, streaks: 10, speed: 3.5, len: 0.5, taper: 0.9, intensity: 0.9, body: 0.5, dark });
    // (no short wide foot-wave cylinder: from above it reads as a glass plate; the smoke ring rolls out instead)
    circleFx(vfx, pal, p, { preset: 'shock', radius: [0.5, 4.2 * F], dur: 0.5, draw: 0.08, out: 0.25 });
    // smoke: a ring rolling out along the floor, and a lit column climbing the pillar
    vfx.emit({
      layer: 'puff', follow: p.clone().setY(0.2), burst: 20, shape: { type: 'ring', radius: 0.5 },
      velocity: { mode: 'radial', flat: true, speed: [4, 6.5].map((x) => x * F) },
      particle: { ...smokeP(mul(pal.deep, 0.4), { emit: pal.main, size: [0.55, 0.85].map((x) => x * F), life: [0.7, 1.0], drag: 2.6, rise: 0.25, flow: 0.3 }), alpha: [[0, 0], [0.12, 0.8], [1, 0]] },
    });
    vfx.emit({
      layer: 'puff', follow: p.clone().setY(0.3), burst: 12, shape: { type: 'disc', radius: 0.45 },
      velocity: { mode: 'none', up: [2.5, 5] },
      particle: { ...smokeP(mul(pal.main, 0.5), { emit: pal.core, size: [0.45, 0.7].map((x) => x * F), life: [0.6, 0.9], drag: 2.2, rise: 0.8, flow: 0.4 }), alpha: [[0, 0], [0.15, 0.7], [1, 0]] },
    });
    // rising streak lines up the pillar and a few motes
    vfx.emit({
      layer: 'streak', follow: p.clone().setY(0.2), burst: 22, shape: { type: 'ring', radius: 0.7 },
      velocity: { mode: 'none', up: [6, 11] },
      particle: { life: [0.25, 0.45], size: [0.025, 0.04], color: [[0, pal.core], [1, pal.main]], drag: 2, alpha: fade },
    });
    if (holdAura > 0) vfx.after(holdAura, () => aura.manual || aura.set(false));
  });
}

/**
 * Anticipation before a heavy attack: a glint at the blade tip, arcs drawing in under the
 * character, a few streaks converging on the hand, the aura leaning in. `dur` = the wind-up.
 */
export function anticipate(vfx, pal, { anchor, tip, aura, dur = 0.18 }) {
  circleFx(vfx, pal, anchor.position.clone().setY(0), { preset: 'charge', radius: [1.9, 0.9], dur: dur + 0.1, draw: 0.08, out: 0.12, follow: anchor, intensity: 0.9, ease: (t) => t * t });
  if (tip) vfx.after(dur * 0.4, () => vfx.emit({ layer: 'star', follow: tip, burst: 1, particle: { life: dur * 0.8, size: 0.55, rotation: 0.4, color: pal.core, sizeCurve: [[0, 0.1], [0.6, 1], [1, 0.3]], alpha: [[0, 1], [1, 1]] } }));
  vfx.emit({
    layer: 'streak', follow: anchor, offset: new THREE.Vector3(0, 0.9, 0), burst: 8, shape: { type: 'shell', radius: 1.3 },
    velocity: { mode: 'radial', speed: [-7, -5] },
    particle: { life: [0.14, 0.2], size: [0.018, 0.03], color: [[0, pal.main], [1, pal.core]], alpha: [[0, 0], [0.3, 1], [1, 1]] },
  });
  aura?.flare(0.35);
}
