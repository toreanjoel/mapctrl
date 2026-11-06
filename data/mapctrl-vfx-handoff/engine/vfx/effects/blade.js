import { FX_SCALE } from '../style.js';
import * as THREE from 'three';
import { bladeGlow, WeaponTrail, setBands } from '../energy.js';
import { slashArc } from '../meshes.js';
import { dust, fade, EMBER, emberParticle } from './common.js';
import { strike, CEL_ELEMENTS } from './elements.js';
import { BladeSheath } from '../sheath.js';

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _tmp = new THREE.Vector3();
const _sa = new THREE.Vector3(), _sb = new THREE.Vector3();

/**
 * Everything that lives on the weapon. Attach to the blade's Object3D (a bone
 * or the sword mesh) and give the blade segment in its local space.
 *
 *   const fx = new BladeFX(vfx, pal, { blade: swordMesh, base: new Vector3(0.15,0,0), tip: new Vector3(1.32,0,0) });
 *   // after your animation updates, ideally several times per frame (sub-steps):
 *   fx.sample(time);
 *   // when your hit detection reports contact:
 *   fx.hit({ center, radius, contact });
 */
export class BladeFX {
  constructor(vfx, pal, { blade, base, tip }) {
    this.vfx = vfx;
    this.blade = blade;
    this.base = base.clone();
    this.tip = tip.clone();
    this.glow = bladeGlow(pal, { from: base.x, to: tip.x });
    blade.add(this.glow.group);
    this.glow.group.visible = false; // the sheath wraps the blade now (energy included)
    this.sheath = new BladeSheath(vfx, pal, 'energy');
    this.baseObj = new THREE.Object3D();
    this.baseObj.position.copy(this.base).lerp(this.tip, 0.12);
    blade.add(this.baseObj);
    this.trail = new WeaponTrail(pal);
    vfx.scene.add(this.trail.mesh);
    this.tipObj = new THREE.Object3D();
    this.tipObj.position.copy(this.tip).lerp(this.base, 0.15);
    blade.add(this.tipObj);
    this.prevTip = null;
    this.tipVel = new THREE.Vector3();
    this.flare = 0;
    this.level = 1;
    this.hitstopTime = 0.055;
    this.shakeAmount = 0.22;
    this.element = 'energy';
    this.extra = [];
    this.setPalette(pal);
    vfx.add(this);
  }

  /** 'energy' (the default kit) or one of the cel elements: fire, lightning, water, wind, ice, poison. */
  setElement(el, pal = this.pal) {
    this.element = CEL_ELEMENTS[el] ? el : 'energy';
    this.trail.setElement(this.element);
    this.sheath.setElement(this.element, pal);
    this.setPalette(pal);
  }

  /**
   * Merged elements (cards stack): the primary element keeps the trail; each merged one adds
   * its shed shapes (at 60%), takes over the sweep's rim colour, and plays its own hit on top.
   * merges = [{ element, pal }, …]
   */
  setMerges(merges = []) {
    this.merges = merges.filter((m) => m.element && m.element !== this.element && CEL_ELEMENTS[m.element]);
    const m = this.merges[0];
    // a merged element wraps the blade too, as a second, lighter sheath
    this.sheath2?.dispose();
    this.sheath2 = m ? new BladeSheath(this.vfx, m.pal, m.element, { intensity: 0.6 }) : null;
    this.trail.u.uMergeK.value = m ? 1 : 0;
    if (m) this.trail.u.uSecMain.value.set(m.pal.hex.main), this.trail.u.uSecCore.value.set(m.pal.hex.core);
    this.setPalette(this.pal);
  }

  setPalette(pal) {
    this.pal = pal;
    setBands(this.glow.u, pal);
    setBands(this.trail.u, pal);
    this.shed?.stop();
    this.embers?.stop();
    for (const x of this.extra) x.e.stop();
    this.extra = [];
    this.sheath.setPalette(pal);
    for (const m of this.merges ?? []) {
      const host = { vfx: this.vfx, pal: m.pal, tipObj: this.tipObj };
      for (const x of CEL_ELEMENTS[m.element].shed(host)) this.extra.push({ e: x.e, rate: (sp) => x.rate(sp) * 0.6 });
    }
    const E = CEL_ELEMENTS[this.element];
    if (E) {
      // the element rides on the blade: its own shapes, no generic dots
      this.extra.push(...E.shed(this));
      this.shed = this.embers = null;
    }
    // shed shapes peel off ALONG the blade (not from one floating point at the tip), only while it
    // moves: at rest the sheath carries the element, so nothing hangs in the air beside the weapon
    for (const x of this.extra) {
      x.e.o.shape = { type: 'line', to: this.baseObj, from: 0, span: 0.95, radius: 0.04 };
      const r0 = x.rate;
      x.rate = (sp) => (sp > 3 ? r0(sp) : 0);
    }
    if (E) return;
    this._embers();
    // Energy shed from the blade while it moves. Spawned in world space with no
    // inherited velocity, so it hangs in the air behind the swing.
    this.shed = this.vfx.emit({
      layer: 'ribbon', follow: this.tipObj, rate: 0, duration: Infinity,
      shape: { type: 'line', to: this.baseObj, span: 0.9, radius: 0.04 },
      velocity: { mode: 'radial', speed: [0.1, 0.35], up: [0.1, 0.3] },
      inherit: 0.08,
      particle: { life: [0.55, 0.85], size: [0.035, 0.06], color: [[0, pal.core], [0.25, pal.main], [1, pal.deep]], drag: 1.6, turbulence: 0.6, alpha: [[0, 0], [0.12, 0.7], [1, 0]] },
    });
  }

  _embers() {
    this.embers?.stop();
    this.embers = this.vfx.emit({
      layer: 'ember', follow: this.tipObj, rate: 0, duration: Infinity,
      shape: { type: 'line', to: this.baseObj, span: 0.9, radius: 0.05 },
      inherit: 0.18,
      particle: emberParticle(this.pal, { life: [1.0, 1.8], rise: 0.45, flow: 0.35, drag: 1.2 }),
    });
  }

  /** World-space blade segment right now. */
  segment(outBase = _a, outTip = _b) {
    this.blade.localToWorld(outBase.copy(this.base));
    this.blade.localToWorld(outTip.copy(this.tip));
    return [outBase, outTip];
  }

  /** Record the blade into the trail. Call after the pose updates; sub-step fast swings. */
  sample(time, dt) {
    this.blade.updateWorldMatrix(true, false);
    const [base, tip] = this.segment();
    if (this.prevTip && dt > 0) this.tipVel.subVectors(tip, this.prevTip).divideScalar(dt);
    this.prevTip = (this.prevTip ?? new THREE.Vector3()).copy(tip);
    if (this.tipVel.length() > 4) this.trail.push(base, tip, time);
  }

  update(dt, time) {
    this.flare = Math.max(0, this.flare - dt * 4);
    {
      const [b0, t0] = this.segment(_sa, _sb);
      const spd = this.tipVel.length();
      const k = (this.level * (0.75 + 0.35 * Math.min(1, spd / 8)) + this.flare * 0.6) * (this.sheathStrength ?? 1);
      this.sheath.update(b0, t0, this.tipVel, time, k);
      this.sheath2?.update(b0, t0, this.tipVel, time, k);
    }
    this.glow.u.uTime.value = time;
    this.glow.u.uFlare.value = this.flare;
    this.glow.u.uI.value = this.level * (0.85 + 0.15 * Math.sin(time * 9)) + this.flare * 0.6;
    this.trail.update(time);
    const sp = this.tipVel.length();
    if (this.shed) this.shed.rate = sp > 3 ? Math.min(90, sp * 5) * this.level : 0;
    if (this.embers) this.embers.rate = (sp > 3 ? Math.min(28, sp * 1.6) : 0) * this.level * EMBER.amount * (this.sheathStrength ?? 1);
    for (const x of this.extra) x.e.rate = x.rate(sp) * this.level * (this.sheathStrength ?? 1);
    return true;
  }

  /**
   * Contact with an object.
   * @param center  Vector3: the object's axis at contact height
   * @param radius  object radius (meters)
   * @param contact Vector3 on the object's surface
   */
  /** Call at every swing start: k = 0 for the first hit of a combo → 1 for the finisher. */
  swing(k = 0, { heavy = false } = {}) {
    this.comboK = k;
    this.heavy = heavy;
    this.trail.vary(k, { heavy });
  }

  hit({ center, radius, contact, strength = 1 }) {
    strength *= 1 + 0.18 * (this.comboK ?? 0); // later hits in a combo land harder
    const vfx = this.vfx, pal = this.pal;
    vfx.hitstop(this.hitstopTime * strength);
    vfx.shake(this.shakeAmount * strength);
    strength *= FX_SCALE.value; // drawn bigger for small characters at a far camera
    this.flare = 1;

    const v = this.tipVel.clone();
    const d = contact.clone().sub(center).setY(0);
    if (d.lengthSq() < 1e-6) d.set(0, 0, 1);
    d.normalize();
    const dir = Math.sign(d.z * v.x - d.x * v.z) || 1;
    const tangent = new THREE.Vector3(d.z, 0, -d.x).multiplyScalar(dir); // direction the swing travels around the object
    const swingDir = v.lengthSq() > 1e-4 ? v.clone().normalize() : tangent.clone();
    const E = CEL_ELEMENTS[this.element];
    const ctx = { center, radius, contact, d, dir, tangent, swingDir, strength };
    strike(vfx, pal, ctx, this.element);
    // merged elements play their own hit on top, a beat later and a little smaller
    (this.merges ?? []).forEach((m, i) => vfx.after(0.03 * (i + 1), () => CEL_ELEMENTS[m.element].hit({ vfx, pal: m.pal, tipObj: this.tipObj }, { ...ctx, strength: ctx.strength * 0.65 })));
    if (E) return E.hit(this, ctx);

    // 1. The energy wraps around the object: two arcs hugging its surface,
    //    starting at the contact point and curling the way the swing travels.
    const theta = Math.atan2(d.x, d.z);
    const wrap = (r, inner, span, width, core, delay, dur) =>
      vfx.after(delay, () => {
        const g = new THREE.Group();
        g.position.copy(center);
        g.rotation.y = theta + (dir > 0 ? span / 2 : -span / 2);
        const tilt = new THREE.Group();
        tilt.rotation.x = (Math.random() - 0.5) * 0.25;
        g.add(tilt);
        const arc = slashArc(pal, { span, radius: r, inner, width, dir, sweep: 0.35, core });
        tilt.add(arc.mesh);
        vfx.scene.add(g);
        vfx.tween(dur, (k) => (arc.u.uT.value = k), () => (arc.dispose(), g.removeFromParent()));
      });
    const R = radius;
    wrap(R + 0.42, (R + 0.04) / (R + 0.42), 3.6, 1.0, false, 0, 0.34 * strength);
    wrap(R + 0.16, (R + 0.02) / (R + 0.16), 2.8, 0.7, true, 0.025, 0.28 * strength);

    // 2. A few shards along the swing (the shared strike already adds cut lines, spark dashes and the splat)
    vfx.emit({
      layer: 'shard', follow: contact, burst: Math.round(6 * strength),
      velocity: { mode: 'cone', dir: tangent.clone().addScaledVector(d, 0.6).normalize(), angle: 0.6, speed: [6, 12] },
      particle: { life: [0.14, 0.26], size: [0.05, 0.09], color: [[0, pal.main], [1, pal.deep]], drag: 9, alpha: fade },
    });
    vfx.emit({ layer: 'star', follow: contact, burst: 1, particle: { life: 0.1, size: 0.95 * strength, rotation: Math.random() * 0.5, color: pal.main, sizeCurve: [[0, 0.6], [0.25, 1], [1, 0.2]], alpha: fade } });

  }
}
