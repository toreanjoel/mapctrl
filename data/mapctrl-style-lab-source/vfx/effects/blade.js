import * as THREE from 'three';
import { bladeGlow, WeaponTrail, setBands } from '../energy.js';
import { slashArc } from '../meshes.js';
import { dust, fade, EMBER, emberParticle } from './common.js';

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _tmp = new THREE.Vector3();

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
    this.setPalette(pal);
    vfx.add(this);
  }

  setPalette(pal) {
    this.pal = pal;
    setBands(this.glow.u, pal);
    setBands(this.trail.u, pal);
    this.shed?.stop();
    this._embers();
    // Energy shed from the blade while it moves. Spawned in world space with no
    // inherited velocity, so it hangs in the air behind the swing.
    this.shed = this.vfx.emit({
      layer: 'ribbon', follow: this.tipObj, rate: 0, duration: Infinity,
      shape: { type: 'sphere', radius: 0.1 },
      velocity: { mode: 'radial', speed: [0.1, 0.35], up: [0.1, 0.3] },
      inherit: 0.08,
      particle: { life: [0.55, 0.85], size: [0.035, 0.06], color: [[0, pal.core], [0.25, pal.main], [1, pal.deep]], drag: 1.6, turbulence: 0.6, alpha: [[0, 0], [0.12, 0.7], [1, 0]] },
    });
  }

  _embers() {
    this.embers?.stop();
    this.embers = this.vfx.emit({
      layer: 'ember', follow: this.tipObj, rate: 0, duration: Infinity,
      shape: { type: 'sphere', radius: 0.12 },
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
    this.glow.u.uTime.value = time;
    this.glow.u.uFlare.value = this.flare;
    this.glow.u.uI.value = this.level * (0.85 + 0.15 * Math.sin(time * 9)) + this.flare * 0.6;
    this.trail.update(time);
    const sp = this.tipVel.length();
    this.shed.rate = sp > 3 ? Math.min(90, sp * 5) * this.level : 3 * this.level;
    if (this.embers) this.embers.rate = (sp > 3 ? Math.min(28, sp * 1.6) : 1.5) * this.level * EMBER.amount;
    return true;
  }

  /**
   * Contact with an object.
   * @param center  Vector3: the object's axis at contact height
   * @param radius  object radius (meters)
   * @param contact Vector3 on the object's surface
   */
  hit({ center, radius, contact, strength = 1 }) {
    const vfx = this.vfx, pal = this.pal;
    vfx.hitstop(this.hitstopTime * strength);
    vfx.shake(this.shakeAmount * strength);
    this.flare = 1;

    const v = this.tipVel.clone();
    const d = contact.clone().sub(center).setY(0);
    if (d.lengthSq() < 1e-6) d.set(0, 0, 1);
    d.normalize();
    const dir = Math.sign(d.z * v.x - d.x * v.z) || 1;
    const tangent = new THREE.Vector3(d.z, 0, -d.x).multiplyScalar(dir); // direction the swing travels around the object
    const swingDir = v.lengthSq() > 1e-4 ? v.clone().normalize() : tangent.clone();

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

    // 2. Flow splits around the object: wisps and shards shoot past both sides,
    //    most of them in the swing direction.
    const around = (t, n) => {
      vfx.emit({
        layer: 'ribbon', follow: contact, burst: n,
        shape: { type: 'sphere', radius: 0.08 },
        velocity: { mode: 'cone', dir: t, angle: 0.3, speed: [1.5, 3.5] },
        particle: { life: [0.5, 0.8], size: [0.045, 0.075], color: [[0, pal.core], [0.3, pal.main], [1, pal.deep]], drag: 2.2, turbulence: 0.5, alpha: [[0, 0.9], [1, 0]] },
      });
    };
    around(tangent, Math.round(14 * strength));
    around(tangent.clone().negate().addScaledVector(d, 0.3).normalize(), Math.round(5 * strength));
    vfx.emit({
      layer: 'shard', follow: contact, burst: Math.round(12 * strength),
      velocity: { mode: 'cone', dir: tangent.clone().addScaledVector(d, 0.6).normalize(), angle: 0.6, speed: [6, 12] },
      particle: { life: [0.14, 0.26], size: [0.05, 0.09], color: [[0, pal.main], [1, pal.deep]], drag: 9, alpha: fade },
    });
    vfx.emit({ layer: 'star', follow: contact, burst: 1, particle: { life: 0.1, size: 0.95 * strength, rotation: Math.random() * 0.5, color: pal.main, sizeCurve: [[0, 0.6], [0.25, 1], [1, 0.2]], alpha: fade } });

    // 3. Energy peels off the blade itself and keeps flying in the swing direction.
    const [base, tip] = this.segment(new THREE.Vector3(), new THREE.Vector3());
    for (let i = 0; i < 6; i++) {
      _tmp.lerpVectors(base, tip, 0.25 + (i / 5) * 0.75);
      vfx.emit({
        layer: 'ribbon', follow: _tmp.clone(), burst: 2,
        velocity: { mode: 'cone', dir: swingDir, angle: 0.35, speed: [1, 2.5] },
        particle: { life: [0.5, 0.8], size: [0.04, 0.065], color: [[0, pal.core], [0.3, pal.main], [1, pal.deep]], drag: 2, turbulence: 0.5, alpha: [[0, 0.85], [1, 0]] },
      });
    }

    // 4. Embers scatter off the contact and drift up
    vfx.emit({
      layer: 'ember', follow: contact, burst: Math.round(10 * strength * EMBER.amount),
      shape: { type: 'sphere', radius: 0.1 },
      velocity: { mode: 'cone', dir: tangent.clone().addScaledVector(d, 0.5).setY(0.4).normalize(), angle: 0.9, speed: [1.2, 3.2] },
      particle: emberParticle(pal, { life: [1.2, 2.2], rise: 0.5, flow: 0.4, drag: 1.4 }),
    });

    // 5. A little dust where the object meets the ground.
    vfx.emit({
      layer: 'puff', follow: new THREE.Vector3(contact.x, 0.15, contact.z), burst: 4,
      shape: { type: 'disc', radius: 0.2 },
      velocity: { mode: 'cone', dir: tangent.clone().setY(0.4).normalize(), angle: 0.8, speed: [0.4, 1.1] },
      particle: { life: [0.8, 1.2], size: [0.3, 0.5], sizeCurve: [[0, 0.5], [0.3, 1], [1, 1.05]], color: dust(), drag: 2.5, alpha: fade },
    });
  }
}
