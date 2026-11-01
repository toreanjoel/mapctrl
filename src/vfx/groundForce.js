// The ground's answer to a blow: one ring of force pushed into the turf wherever an impact lands.
//
// A fight reads light when the hit only moves the thing that was hit. A heavy one reads heavy because the
// WORLD takes it — the turf gives under the body, the ground smoke is blown out of the way, the grass bends
// away from the point and springs back, and the trees round it lean a moment later. So every impact calls
// here: a cut landing on an enemy, an enemy's blow landing on the hero, that blow stopped dead on the guard
// or turned by a perfect deflect, and a body going down. It is the same ring every time, differing only in
// force — no second effect, no flash, nothing that says "this blow was different" except how far it reaches.
//
// It answers on the world's clock, not the bodies': hitstop freezes the two bodies, not the grass and not the
// smoke. The ring therefore opens on the very tick the blow stops, over a frozen pose — the pause is the blow
// landing, and this is what it costs the ground. `CFG.ground` holds every number; the kinds of impact and
// their weights are `CFG.ground.force`.
//
// The ring reaches the trees and bushes for free: the hub's canopies read the same gust field the blades do
// (hub/windlink.js), so a body dropping in the grass bends the boughs over it as well.

import { CFG } from '../config.js';
import { smokeStir, stirImpact } from '../render/smokeStir.js';

export function createGroundForce({ grass, dust, groundAt = () => 0 }) {
  // One impact at (x, z): `kind` picks its weight out of CFG.ground.force ('hit', 'heavy', 'hurt', 'block',
  // 'deflect', 'fall', 'settle'), or `force` gives it directly. Returns the ring's radius in metres (0 when
  // nothing was pushed), so a caller — or a check — can see how far the ground answered.
  function at({ x = 0, z = 0, kind = 'hit', force = null, reach = 1 } = {}) {
    const cfg = CFG.ground ?? {};
    if (cfg.on === false) return 0;
    const scale = Math.max(0, Number(cfg.strength ?? 1));
    const weight = Math.max(0, Number(force ?? cfg.force?.[kind] ?? 1)) * scale;
    if (weight <= 0) return 0;

    // The ring grows with the weight, but slowly — a finisher reaches about half again as far as a light cut,
    // so a heavier blow reads as further and harder rather than as a different effect. `reach` is the one
    // multiplier a caller may add (a bigger body lands a wider ring than a blade does).
    const size = Math.min(2, weight);
    const radius = Math.max(0.5, Number(cfg.radius ?? 2.6) * Math.max(0, Number(cfg.reach ?? 1)) * reach * (0.6 + 0.4 * size));

    // The grass: a gust with no front (arc 360), so the blades are pushed straight out from the point and the
    // ones close in sink as they go. The gust's own (1 - t)² pulse is the spring back; nothing here holds
    // them down. A heavy impact adds the wider, weaker second ring: the thump running out through the field.
    const bend = weight * Number(cfg.grass ?? 0);
    if (grass && bend > 0) {
      grass.gust({ x, z, radius, strength: bend, arc: 360 });
      const [wideRadius, wideForce] = Array.isArray(cfg.wide) ? cfg.wide : [1.55, 0.45];
      if (weight >= 1.2 && Number(wideRadius) > 0) {
        grass.gust({ x, z, radius: radius * Number(wideRadius), strength: bend * Number(wideForce), arc: 360 });
      }
    }

    // The ground smoke: the same ring, shoved out from the point the blow landed on. One stamp, so it costs
    // what a footstep costs, and it is the smoke's own dial (`CFG.smoke.stir.slash`) that sets how far a
    // stamped ring travels, so this follows every other shove in the room.
    const smoke = Number(cfg.smoke ?? 0);
    if (smoke > 0) stirImpact(smokeStir(), { x, z, radius, strength: weight, scale: smoke });

    // And a breath of dust off the turf, on the ring's inner edge, drifting outward: the only thing here that
    // is drawn rather than a field, and the reason the ring reads as ground and not as wind.
    const dustCfg = CFG.vfx?.dust ?? {};
    const puffs = dustCfg.enabled === false ? 0 : Math.round(Number(cfg.dust ?? 0) * Math.min(1.8, weight));
    if (dust && puffs > 0) {
      const sizeOf = Number(dustCfg.size ?? 0.26) * (1.4 + 0.6 * size) * (0.8 + Math.random() * 0.4);
      for (let i = 0; i < puffs; i += 1) {
        const a = (i / puffs) * Math.PI * 2 + Math.random() * 0.9;
        const out = radius * (0.3 + Math.random() * 0.3);
        const px = x + Math.sin(a) * out;
        const pz = z + Math.cos(a) * out;
        dust.puff({
          x: px,
          y: groundAt(px, pz),
          z: pz,
          // A puff's drift is -dir, so pointing `dir` at the centre lets its dust blow outward, away from
          // the blow, as the smoke and the blades do.
          dirX: -Math.sin(a),
          dirZ: -Math.cos(a),
          size: sizeOf,
          speed: 0.45 + 0.3 * size,
        });
      }
    }
    return radius;
  }

  return { at };
}
