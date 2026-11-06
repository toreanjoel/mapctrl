import { fx } from '../space.js';
import { circleFx } from '../circles.js';
import { lin } from '../palette.js';

// A card lit: the little rainbow pulse.
//
// One small effect, played the moment a card's light takes the blade (a key, a special, an enemy's own), so the
// hand can see the imbue land without reading a timer. It is a pulse on the FLOOR, never a screen-space bubble:
// a room with an angled floor turns a full-screen ring into a disc pasted over the picture, while a circle drawn
// on the ground leans with it (the same reason the specials' rings are circles).
//
//   imbuePulse(vfx, { at: new THREE.Vector3(), radius: 0.8 });
//
// Six arcs of a slightly different hue, drawn in order round the body and expanding together: read as a rainbow
// without a shader, and as the card's own light once the eye has followed it out to the smoke.

export const HUES = ['#ff4d6d', '#ffa64d', '#ffe94d', '#4dff9c', '#4dc9ff', '#b46dff'];

export function imbuePulse(vfx, { at = null, radius = 0.8, hues = HUES } = {}) {
  if (!at) return [];
  const p = fx(at.clone()).setY(0.016);
  const R = Math.max(0.4, Number(radius) || 0.8);
  const out = [];
  hues.forEach((hex, i) => {
    const pal = { core: lin('#ffffff'), main: lin(hex), deep: lin(hex) };
    out.push(circleFx(vfx, pal, p, {
      layers: [{ type: 'arcs', r: 0.9, w: 0.026, count: 2, span: 0.42, taper: 0.9, tone: 0.9, phase: i / hues.length, spin: 0.3 }],
      radius: [R * 0.55, R * 1.4], dur: 0.42, draw: 0.05, out: 0.22, intensity: 0.9, y: 0.016,
    }));
  });
  return out;
}
