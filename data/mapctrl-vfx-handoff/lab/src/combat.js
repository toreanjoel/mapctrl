import * as THREE from 'three';
import { VFX, resolve, dash, Aura, BladeFX, ringFx, setDust, setInk, dust, groundLight, powerUp, anticipate, circleFx, EMBER, CEL_ELEMENTS, CEL_ELEMENT_NAMES } from '../vfx/index.js';
import { settings } from './settings.js';
import { DistortShader, updateDistortPass, renderEffectMask } from '../vfx/distort.js';
import { Feedback, ELEMENT_STATUS, BUFFS, DEBUFFS } from '../vfx/feedback.js';
import { die, materialize } from '../vfx/effects/death.js';
import { playAround, AROUND } from '../vfx/effects/around.js';
import { chargeUlt, STYLES } from '../vfx/effects/ult.js';
const STYLE_NAMES = { rift: 'Rift', inferno: 'Inferno wave', strikes: 'Sky strikes', storm: 'Storm', tidal: 'Tidal crash', tornado: 'Tornado', gale: 'Gale blades', dash: 'Dash cut', glacier: 'Glacier spikes', bloom: 'Toxic bloom', collapse: 'Collapse', singularity: 'Black hole', meteor: 'Meteor', nova: 'Nova' };
import { hitAt, projectile, castAt } from '../vfx/effects/attack.js';
import { zoneFx, beam, chain, ghosts } from '../vfx/effects/extra.js';
import { playRecipe, RECIPES } from '../vfx/recipe.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { applyLook, lookPanel, FX_SCALE, STYLE } from '../vfx/style.js';
import { CIRCLE_STYLE } from '../vfx/circles.js';

// Combat: stand-in fighter, sword, three stone posts. Swings go in every
// direction (horizontal, overhead, rising, diagonal) because the character is 3D.

const FLOOR_VERT = `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FLOOR_FRAG = `
uniform vec3 uA, uB, uLine; varying vec3 vW;
void main(){
  float r = length(vW.xz);
  vec3 c = mix(uA, uB, smoothstep(3.0, 14.0, r));
  vec2 g = abs(fract(vW.xz) - 0.5);
  float w = fwidth(vW.x) * 1.2;
  float line = 1.0 - smoothstep(0.5 - w, 0.5, max(g.x, g.y));
  c = mix(c, uLine, line * (1.0 - smoothstep(4.0, 12.0, r)));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

export function createCombat({ reduceMotion }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#16242a');
  scene.add(new THREE.HemisphereLight('#c9d2e6', '#2a2620', 1.6));
  const sun = new THREE.DirectionalLight('#ffffff', 1.4);
  sun.position.set(-3, 8, 4);
  scene.add(sun);
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { uA: { value: new THREE.Color('#2b4441') }, uB: { value: new THREE.Color('#1b2c2e') }, uLine: { value: new THREE.Color('#2f4a47') } },
    vertexShader: FLOOR_VERT, fragmentShader: FLOOR_FRAG,
  })));

  const camera = new THREE.PerspectiveCamera(34, 1, 0.5, 120); // near 0.5: floor marks keep depth precision on a far camera
  const camBase = new THREE.Vector3();
  // the camera pulls back while a special plays, so the whole thing is in frame
  let camDist = 15, camPull = 1, camPullTarget = 1, camPullUntil = 0;
  const pullOut = (secs) => { camPullTarget = settings.get('vfx.pullOut') ?? 1.45; camPullUntil = Math.max(camPullUntil, vfx.time + secs); };
  const look = new THREE.Vector3(0, 0.6, 0.3);
  // small bloom: only cores pushed over 1 by an element's Glow setting light up
  let composer = null, bloomPass = null, distortPass = null, W = 1, H = 1;
  function resize(w, h) {
    W = w;
    H = h;
    composer?.setSize(w, h);
    const aspect = w / h;
    camera.aspect = aspect;
    camDist = aspect < 1 ? 15 * Math.min(1.9, 0.85 / aspect) : 15;
    camBase.set(0, camDist * camPull * 0.86, camDist * camPull * 0.51).add(look); // ~60° pitch, the reference games' high 3/4 view
    camera.position.copy(camBase);
    camera.lookAt(look);
    camera.updateProjectionMatrix();
  }

  // ── stand-in body + sword ────────────────────────────────────────────────
  const root = new THREE.Group();
  scene.add(root);
  const skin = new THREE.MeshLambertMaterial({ color: '#363b47' });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.72, 8, 20), skin);
  body.position.y = 0.66;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16), skin);
  head.position.y = 1.42;
  root.add(body, head);
  body.visible = head.visible = false; // only the sword: your game brings the character
  const pivot = new THREE.Group();
  pivot.position.set(-0.3, 1.05, 0.12);
  root.add(pivot);
  const sword = new THREE.Group();
  pivot.add(sword);
  {
    const shape = new THREE.Shape();
    shape.moveTo(0.2, -0.042); shape.lineTo(1.14, -0.042); shape.lineTo(1.33, 0); shape.lineTo(1.14, 0.042); shape.lineTo(0.2, 0.042); shape.closePath();
    const bladeGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.014, bevelEnabled: false }).translate(0, 0, -0.007).rotateX(Math.PI / 2);
    const dark = new THREE.MeshLambertMaterial({ color: '#2a2d35' });
    sword.add(new THREE.Mesh(bladeGeo, new THREE.MeshStandardMaterial({ color: '#c9cfd8', metalness: 0.5, roughness: 0.3 })));
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.26), dark);
    guard.position.x = 0.19;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.2, 10).rotateZ(Math.PI / 2), dark);
    grip.position.x = 0.07;
    sword.add(guard, grip);
  }

  // ── targets ──────────────────────────────────────────────────────────────
  const TARGET_R = 0.3;
  const targets = [[-1.6, 1.6], [1.7, 1.4], [0.3, -2.6]].map(([x, z]) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(TARGET_R, TARGET_R * 1.08, 1.5, 24), new THREE.MeshLambertMaterial({ color: '#5a5f6b', emissive: '#000000' }));
    m.position.y = 0.75;
    g.add(m);
    scene.add(g);
    return { g, m, flash: 0, wob: 0, wobV: 0, id: 't' + x + z, hp: 260, dead: false };
  });

  // ── VFX, driven by settings ──────────────────────────────────────────────
  const vfx = new VFX(scene).useLights(3);
  vfx.camera = camera; // lets body-hugging effects (silhouette spawn, body auras) align to the view
  vfx.shakeEnabled = !reduceMotion;
  const fb = new Feedback(vfx);
  let numbersOn = true, buffI = 0, debuffI = 0, aroundI = 0, shotI = 0, castI = 0, zoneI = 0, beamI = 0, recipeI = 0, ultH = null;
  // the element the sword carries decides the palette for the aura, blade, trail and hits
  const elPal = (v) => resolve(v.element !== 'energy' && v.elements?.[v.element] ? v.elements[v.element] : v.palette);
  let element = settings.get('vfx.element') || 'energy';
  let pal = elPal(settings.get('vfx'));
  const aura = new Aura(vfx, pal, { root, meshes: [body, head], height: 1.62, radius: 0.28 });
  aura.set(true);
  const blade = new BladeFX(vfx, pal, { blade: sword, base: new THREE.Vector3(0.22, 0, 0), tip: new THREE.Vector3(1.33, 0, 0) });
  const playerTarget = { obj: root, radius: 0.3, height: 1.62, id: 'player' };
  // element → palette, for anything that needs a second element (merges, enemies, deaths)
  const palOf = (el) => resolve(el !== 'energy' && settings.get('vfx.elements')?.[el] ? settings.get('vfx.elements')[el] : settings.get('vfx.palette'));
  let merged = null;
  const elementsNow = () => (merged ? [element, merged] : [element]);
  /** damage a target: number, statuses for every element it carried, and the death when it runs out */
  function damage(t, amount, { crit = false, els = elementsNow(), at = null } = {}) {
    if (t.dead) return;
    const p = at ?? t.g.position.clone().setY(1.2);
    fb.number(p, amount, { crit });
    const tgt = { obj: t.g, mesh: t.m, radius: TARGET_R, height: 1.5, id: t.id };
    for (const el of els) fb.status.apply(tgt, ELEMENT_STATUS[el] ?? 'bleed', { dur: 3, dps: 6 });
    t.hp -= amount;
    if (t.hp > 0) return;
    t.dead = true;
    fb.status.clear(t.id);
    die(vfx, t.g, { causes: els, pals: palOf, height: 1.5, onDone: () => {
      t.g.visible = false;
      vfx.after(1.6, () => { t.g.visible = true; t.hp = 260; t.dead = false; materialize(vfx, t.g, { pal: palOf(els[0]) }); });
    } });
  }
  function applySettings() {
    const v = settings.get('vfx');
    element = v.element || 'energy';
    pal = elPal(v);
    if (aura.element !== element) aura.setElement(element, pal);
    else aura.setPalette(pal);
    if (blade.element !== element) blade.setElement(element, pal);
    else blade.setPalette(pal);
    merged = v.merge && v.merge !== 'none' && v.merge !== element ? v.merge : null;
    blade.setMerges(merged ? [{ element: merged, pal: palOf(merged) }] : []);
    setDust(v.dust);
    if (v.ink) setInk(v.ink);
    aura.strength = v.auraStrength ?? 0;
    blade.sheathStrength = v.bladeAura ?? 0.35;
    CIRCLE_STYLE.mode = v.circles ?? 'soft';
    FX_SCALE.value = v.fxScale ?? 1.35;
    STYLE.uSmoke.value = v.smokeSoft ?? 0.75;
    aura.outlineWidth = v.outlineWidth;
    aura.poolStrength = v.footGlow;
    blade.trail.life = v.trailLife;
    blade.trail.reach = v.sweepReach ?? 1.8;
    blade.trail.sweepLife = v.sweepLife ?? 1.5;
    blade.hitstopTime = v.hitstop;
    blade.shakeAmount = v.shake;
    EMBER.amount = v.embers;
    EMBER.size = v.emberSize;
  }
  applySettings();
  settings.on('vfx', applySettings);

  // ── swing controller (stands in for animation clips) ─────────────────────
  // a: blade yaw around the hand (forward = 3π/2). t: blade elevation (+ up).
  const F = Math.PI * 1.5;
  const REST = { a: 3.55, t: -0.6 };
  const COMBOS = [
    [ // sweeping: right-to-left, left-to-right, spin
      { a0: 2.5, a1: 6.9, t0: 0.42, t1: -0.12, wind: 0.13, strike: 0.1, hold: 0.07, lunge: 0.22 },
      { a0: 6.9, a1: 2.5, t0: -0.18, t1: 0.32, wind: 0.11, strike: 0.1, hold: 0.07, lunge: 0.18 },
      { a0: 4.4, a1: 4.4, t0: 0.06, t1: 0.06, wind: 0.17, strike: 0.24, hold: 0.12, lunge: 0.32, spin: true },
    ],
    [ // vertical: overhead cut, rising cut, diagonal, overhead slam into the ground
      { a0: F + 0.15, a1: F + 0.05, t0: 1.35, t1: -0.55, wind: 0.14, strike: 0.1, hold: 0.07, lunge: 0.2 },
      { a0: F - 0.1, a1: F + 0.1, t0: -0.85, t1: 1.25, wind: 0.11, strike: 0.1, hold: 0.07, lunge: 0.12 },
      { a0: 3.2, a1: 6.2, t0: 1.05, t1: -0.55, wind: 0.12, strike: 0.11, hold: 0.07, lunge: 0.18 },
      { a0: F, a1: F, t0: 1.5, t1: -0.95, wind: 0.2, strike: 0.12, hold: 0.16, lunge: 0.3, slam: true },
    ],
  ];
  let comboIdx = 0;
  const pose = { ...REST };
  const ctrl = { queue: [], cur: null, phase: '', pt: 0, from: null, recover: 1, hitSet: new Set(), lungeFrom: new THREE.Vector3(), yaw0: 0, fwd: new THREE.Vector3(), checkHits: false };
  const lerp = (a, b, k) => a + (b - a) * k;
  const outCubic = (k) => 1 - Math.pow(1 - k, 3);
  const forward = () => new THREE.Vector3(Math.sin(root.rotation.y), 0, Math.cos(root.rotation.y));

  function slamGround() {
    const [, tip] = blade.segment(new THREE.Vector3(), new THREE.Vector3());
    const p = tip.clone().setY(0);
    vfx.hitstop(blade.hitstopTime * 1.2);
    vfx.shake(blade.shakeAmount * 1.6);
    aura.flare(0.7);
    vfx.zoomPunch(0.06, { inT: 0.04, hold: 0.04, outT: 0.3 });
    vfx.screenFlash(lightRGB(pal.core), 0.22, 0.05);
    vfx.distort?.(p.clone().setY(0.3), { radius: 3, strength: 0.045, dur: 0.4 });
    if (CEL_ELEMENTS[element]) return CEL_ELEMENTS[element].slam(vfx, pal, p);
    // reference grammar: a light pool, two thin shock rings, a white flash star and only a little low dust
    groundLight(vfx, pal.main, p, { radius: 2.4, intensity: 0.55, dur: 0.5 });
    ringFx(vfx, pal, p, { r0: 0.2, r1: 2.4, w0: 0.06, w1: 0.01, duration: 0.42 });
    vfx.after(0.06, () => ringFx(vfx, pal, p, { r0: 0.1, r1: 1.5, w0: 0.04, w1: 0.01, duration: 0.36 }));
    vfx.emit({ layer: 'star', follow: p.clone().setY(0.3), burst: 1, particle: { life: 0.1, size: 1.4, color: pal.core, sizeCurve: [[0, 0.5], [0.25, 1], [1, 0.2]], alpha: [[0, 1], [1, 1]] } });
    vfx.emit({
      layer: 'puff', follow: p.clone().setY(0.12), burst: 5,
      shape: { type: 'ring', radius: 0.5 },
      velocity: { mode: 'radial', flat: true, speed: [1.6, 2.6], up: [0.1, 0.3] },
      particle: { life: [0.6, 0.9], size: [0.22, 0.32], rotVel: [-0.5, 0.5], sizeCurve: [[0, 0.45], [0.2, 1], [1, 1.12]], color: dust(), drag: 3.5, alpha: [[0, 1], [0.4, 1], [1, 0]] },
    });
    vfx.emit({
      layer: 'shard', follow: p.clone().setY(0.1), burst: 14,
      velocity: { mode: 'cone', dir: [0, 1, 0], angle: 0.8, speed: [4, 8] },
      particle: { life: [0.25, 0.45], size: [0.05, 0.09], color: [[0, pal.main], [1, pal.deep]], drag: 4, gravity: -10, alpha: [[0, 1], [0.7, 1], [1, 0]] },
    });
  }

  function step(h) {
    if (!ctrl.cur && ctrl.queue.length) {
      ctrl.cur = ctrl.queue.shift();
      ctrl.phase = 'wind';
      if (ctrl.cur.spin || ctrl.cur.slam) anticipate(vfx, pal, { anchor: root, tip: blade.tipObj, aura, dur: ctrl.cur.wind });
      ctrl.pt = 0;
      ctrl.from = { ...pose };
      ctrl.hitSet.clear();
    }
    const c = ctrl.cur;
    if (c) {
      ctrl.pt += h;
      if (ctrl.phase === 'wind') {
        const k = Math.min(1, ctrl.pt / c.wind), e = outCubic(k);
        pose.a = lerp(ctrl.from.a, c.a0, e);
        pose.t = lerp(ctrl.from.t, c.t0, e);
        if (k >= 1) {
          ctrl.phase = 'strike';
          ctrl.pt = 0;
          aura.swing(c.spin || c.slam ? 0.6 : 0.35);
          blade.swing(c.k ?? 0, { heavy: !!(c.spin || c.slam) });
          ctrl.lungeFrom.copy(root.position);
          ctrl.yaw0 = root.rotation.y;
          ctrl.fwd = forward();
        }
      } else if (ctrl.phase === 'strike') {
        const k = Math.min(1, ctrl.pt / c.strike), e = outCubic(k);
        pose.a = lerp(c.a0, c.a1, e);
        pose.t = lerp(c.t0, c.t1, e);
        if (c.spin) root.rotation.y = ctrl.yaw0 + e * Math.PI * 2;
        root.position.copy(ctrl.lungeFrom).addScaledVector(ctrl.fwd, c.lunge * e);
        ctrl.checkHits = true;
        if (k >= 1) {
          ctrl.phase = 'hold';
          ctrl.pt = 0;
          if (c.spin) root.rotation.y = ctrl.yaw0;
          if (c.slam) slamGround();
        }
      } else if (ctrl.pt >= c.hold) {
        ctrl.cur = null;
        if (!ctrl.queue.length) {
          ctrl.recover = 0;
          ctrl.from = { ...pose };
        }
      }
    } else if (ctrl.recover < 1) {
      ctrl.recover = Math.min(1, ctrl.recover + h / 0.28);
      const e = outCubic(ctrl.recover);
      pose.a = lerp(ctrl.from.a, REST.a, e);
      pose.t = lerp(ctrl.from.t, REST.t, e);
    }
    pivot.rotation.set(0, pose.a, pose.t, 'YZX');
  }

  const _cp = new THREE.Vector3();
  function checkHits() {
    const [base, tip] = blade.segment(new THREE.Vector3(), new THREE.Vector3());
    for (const t of targets) {
      if (ctrl.hitSet.has(t) || t.dead) continue;
      const c = t.g.position;
      // Closest point between the blade segment and the post's axis, in 3D.
      const abx = tip.x - base.x, abz = tip.z - base.z;
      const k = Math.max(0, Math.min(1, ((c.x - base.x) * abx + (c.z - base.z) * abz) / (abx * abx + abz * abz || 1)));
      _cp.lerpVectors(base, tip, k);
      const dx = _cp.x - c.x, dz = _cp.z - c.z, dist = Math.hypot(dx, dz);
      if (dist > TARGET_R + 0.06 || _cp.y < 0.1 || _cp.y > 1.55) continue;
      ctrl.hitSet.add(t);
      const n = new THREE.Vector3(dx, 0, dz);
      if (n.lengthSq() < 1e-6) n.copy(forward()).negate();
      n.normalize();
      const contact = new THREE.Vector3(c.x, _cp.y, c.z).addScaledVector(n, TARGET_R);
      const big = ctrl.cur?.spin || ctrl.cur?.slam;
      blade.hit({ center: new THREE.Vector3(c.x, _cp.y, c.z), radius: TARGET_R, contact, strength: big ? 1.3 : 1 });
      aura.flare(big ? 0.8 : 0.4);
      if (big) crit(t, contact);
      // what the hit does to the target: a number, and the element's status (ticks, tint, ring)
      if (numbersOn) {
        const dmg = (18 + Math.random() * 12) * (big ? 2.6 : 1);
        if (big && Math.random() < 0.5) fb.tag(t.g.position.clone(), Math.random() < 0.5 ? 'Crit!' : 'Backstab!');
        if (big) fb.status.apply({ obj: t.g, mesh: t.m, radius: TARGET_R, height: 1.5, id: t.id }, 'stun', { dur: 1.6 }); // finishers stun
        damage(t, dmg, { crit: big, at: contact.clone() });
      }
      t.flash = 1;
      t.squash = big ? 1.3 : 1; // the target squashes on impact and springs back: pop
      vfx.whiteFlash(t.m, big ? 0.11 : 0.08);
      t.wobV += (big ? 6 : 4) * (Math.random() < 0.5 ? -1 : 1);
    }
  }

  // combo finishers are crits: a short screen flash, a zoom punch, a crit circle, a longer stop
  const lightRGB = (c) => { const m = Math.max(...c) || 1; return c.map((v) => v / m); };
  function crit(t, contact) {
    vfx.screenFlash(lightRGB(pal.core), 0.28, 0.06);
    vfx.zoomPunch(0.075, { inT: 0.035, hold: 0.05, outT: 0.3 });
    vfx.hitstop(blade.hitstopTime * 0.8);
    circleFx(vfx, pal, t.g.position.clone().setY(0), { preset: 'crit', radius: [0.5, 1.9], dur: 0.38, draw: 0.05, out: 0.2 });
    vfx.distort?.(contact, { radius: 2.2, strength: 0.035, dur: 0.3 });
  }

  function combo() {
    if (ctrl.cur || ctrl.queue.length) return;
    let best = null, bd = Infinity;
    for (const t of targets) {
      const d = t.g.position.distanceTo(root.position);
      if (d < bd) (bd = d), (best = t);
    }
    const to = best.g.position.clone().sub(root.position).setY(0);
    const yaw = Math.atan2(to.x, to.z);
    const dest = best.g.position.clone().sub(to.normalize().multiplyScalar(1.35)).setY(0);
    const start = root.position.clone(), yaw0 = root.rotation.y;
    let dy = Math.atan2(Math.sin(yaw - yaw0), Math.cos(yaw - yaw0));
    const seq = COMBOS[comboIdx++ % COMBOS.length];
    vfx.tween(0.14, (k) => {
      const e = outCubic(k);
      root.position.lerpVectors(start, dest, e);
      root.rotation.y = yaw0 + dy * e;
    }, () => ctrl.queue.push(...seq.map((m, i) => ({ ...m, k: i / Math.max(1, seq.length - 1) }))));
  }

  const SPOTS = [[0.1, 0.2], [-1.9, -0.6], [1.9, -0.7], [0.1, 2.6]].map(([x, z]) => new THREE.Vector3(x, 0, z));
  let spot = 1;
  function doDash() {
    if (ctrl.cur || ctrl.queue.length) return;
    let to = SPOTS[spot++ % SPOTS.length];
    if (to.distanceTo(root.position) < 0.8) to = SPOTS[spot++ % SPOTS.length];
    const d = to.clone().sub(root.position);
    root.rotation.y = Math.atan2(d.x, d.z);
    dash(vfx, pal, root, to.clone(), { element: settings.get('vfx.element') });
    ghosts(vfx, pal, root, { every: 0.035, life: 0.28, count: 5, dur: 0.18 });
  }

  // ── loop ─────────────────────────────────────────────────────────────────
  let demo = true, demoT = 0.6, demoStep = 0;
  const DEMO = [[combo, 1.9], [doDash, 0.85]];
  const SUB = 6;
  function update(dt) {
    applyLook(settings.get('vfx.looks')?.[element]);
    if (demo && vfx.time >= demoT) {
      const [fn, wait] = DEMO[demoStep++ % DEMO.length];
      fn();
      demoT = vfx.time + wait;
    }
    vfx.update(dt);
    const h = vfx.dt / SUB;
    for (let i = 1; i <= SUB; i++) {
      step(h);
      root.updateMatrixWorld(true);
      blade.sample(vfx.time - vfx.dt + h * i, h);
      if (ctrl.checkHits) checkHits();
    }
    ctrl.checkHits = false;
    for (const t of targets) {
      t.flash = Math.max(0, t.flash - vfx.dt * 5);
      if (!t.m.material.userData.whiteFlash) {
        t.m.material.emissive.set(pal.hex.main).multiplyScalar(t.flash * 0.35);
        const ti = fb.status.tint(t.id);
        if (ti) t.m.material.emissive.lerp(new THREE.Color(ti.c), Math.min(1, ti.k * 1.6)).multiplyScalar(Math.max(t.flash * 0.35, ti.k * 0.7));
      }
      t.wobV += (-t.wob * 120 - t.wobV * 9) * vfx.dt;
      t.wob += t.wobV * vfx.dt;
      t.g.rotation.z = t.wob * 0.06;
      // squash: real time, so it pops during the hitstop
      t.squash = Math.max(0, (t.squash ?? 0) - (vfx.realDt ?? 0.016) * vfx.timeScale * 7);
      const q = Math.sin(Math.min(1, t.squash) * Math.PI * 0.5) * 0.2 * Math.max(1, t.squash);
      t.m.scale.set(1 + q * 0.6, 1 - q, 1 + q * 0.6);
    }
    { const ti = fb.status.tint('player'); skin.emissive.set(ti ? ti.c : '#000000').multiplyScalar(ti ? ti.k * 0.8 : 0); }
    if (vfx.time > camPullUntil) camPullTarget = 1;
    camPull += (camPullTarget - camPull) * Math.min(1, (vfx.realDt ?? 0.016) * (camPullTarget > camPull ? 3 : 1.6));
    camBase.set(0, camDist * camPull * 0.86, camDist * camPull * 0.51).add(look);
    vfx.applyShake(camera, camBase, look);
  }

  const setDemo = (on) => {
    demo = on;
    if (on) demoT = vfx.time + 0.3;
  };
  function render(renderer) {
    if (!composer) {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(new THREE.Vector2(W, H), 0.45, 0.2, 0.9);
      composer.addPass(bloomPass);
      distortPass = new ShaderPass(DistortShader);
      composer.addPass(distortPass);
      composer.addPass(new OutputPass());
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(W, H);
    }
    renderer.toneMapping = THREE.NoToneMapping;
    bloomPass.strength = settings.get('vfx.bloom') ?? 0.6;
    bloomPass.enabled = bloomPass.strength > 0.001;
    updateDistortPass(vfx, distortPass, camera, W, H);
    renderEffectMask(renderer, vfx, camera, W * renderer.getPixelRatio(), H * renderer.getPixelRatio(), distortPass);
    composer.render();
  }

  return {
    scene, camera, resize, update, vfx, render,
    // handles for scripted review captures (not used by the UI)
    debug: { fb, playerTarget, targets, TARGET_R, palOf, aura, root, blade, playAround, circleFx, THREE, tgt: (t) => ({ obj: t.g, mesh: t.m, radius: TARGET_R, height: 1.5, id: t.id }) },
    hint: 'Tap anywhere for a combo · pick the element the sword carries',
    picker: {
      value: element,
      items: Object.keys(CEL_ELEMENT_NAMES).map((k) => ({ key: k, label: CEL_ELEMENT_NAMES[k], color: k === 'energy' ? settings.get('vfx.palette').main : settings.get('vfx.elements')[k].main })),
      onPick(k) {
        settings.set('vfx.element', k);
      },
    },
    onTap: () => (setDemo(false), combo()),
    actions: [
      { label: 'Combo', run: () => (setDemo(false), combo()) },
      { label: 'Dash', run: () => (setDemo(false), doDash()) },
      { label: 'Power up', run: () => (setDemo(false), pullOut(1.6), powerUp(vfx, pal, root, aura, { element })) },
      { label: 'Aura', toggle: true, pressed: true, run: (on) => aura.set(on) },
      { label: 'Around', toggle: true, pressed: true, run: (on) => (aura.around = on) },
      { label: 'Numbers', toggle: true, pressed: true, run: (on) => (numbersOn = on) },
      { label: 'Hold (ult)', run: () => {
        setDemo(false);
        if (ctrl.cur || ctrl.queue.length || ultH) return;
        pullOut(3.4);
        // the attacker can be slid by a style (dash): a quick ease to the end point, kept in the arena
        const move = (to, secs) => {
          const from = root.position.clone(), end = to.clone().setY(0);
          if (end.length() > 6) end.setLength(6);
          vfx.tween(secs, (k) => root.position.lerpVectors(from, end, 1 - Math.pow(1 - k, 3)));
        };
        ultH = chargeUlt(vfx, { anchor: root, elements: elementsNow(), pals: palOf, aura, style: settings.get('vfx.specialStyle') ?? 'auto', move, radius: 0.3, height: 1.62 });
        vfx.after(1.05, () => {
          const D = forward();
          ctrl.queue.push({ a0: 4.4, a1: 4.4, t0: 0.06, t1: 0.06, wind: 0.05, strike: 0.2, hold: 0.15, lunge: 0.3, spin: true, k: 1 });
          ultH.release({ dir: D, length: 5.5, onHitPoint: (p, el, last) => {
            for (const t of targets) if (!t.dead && t.g.position.distanceTo(p) < 1.6) {
              vfx.whiteFlash(t.m, 0.1);
              t.squash = 1.4;
              damage(t, (40 + Math.random() * 20) * (last ? 2.2 : 1), { crit: last, at: t.g.position.clone().setY(1.3) });
            }
          } });
          ultH = null;
        });
      } },
      { label: 'Around FX', run: () => {
        const names = Object.keys(AROUND), n = names[aroundI++ % names.length];
        playAround(vfx, n, { target: playerTarget, fb });
      } },
      { label: 'Enemy shot', run: () => {
        // an enemy with no sword: a projectile in a random element at the player
        const src = targets.find((t) => !t.dead) ?? targets[0];
        const els = ['fire', 'lightning', 'ice', 'poison', 'dark', 'water'];
        const el = els[shotI++ % els.length];
        projectile(vfx, { from: src.g.position.clone().setY(1.1), to: root.position.clone().setY(1.0), speed: 11, elements: [el], pals: palOf, size: 0.45, onHit: () => {
          vfx.whiteFlash(body, 0.08);
          fb.number(root.position.clone().setY(1.9), 12 + Math.random() * 8, { color: '#ff8a8a' });
          fb.status.apply(playerTarget, ELEMENT_STATUS[el], { dur: 2.5, dps: 3 });
        } });
      } },
      { label: 'Enemy cast', run: () => {
        const els = ['lightning', 'fire', 'dark', 'ice'];
        castAt(vfx, { at: root.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.5, 0, (Math.random() - 0.5) * 1.5)), elements: [els[castI++ % els.length]], pals: palOf, delay: 0.45 });
      } },
      { label: 'Enemy zone', run: () => {
        // a telegraphed cone from the nearest enemy toward the player: fills in, then the attack lands
        const src = targets.find((t) => !t.dead) ?? targets[0];
        const D = root.position.clone().sub(src.g.position).setY(0).normalize();
        const el = ['fire', 'dark', 'ice', 'lightning'][zoneI++ % 4], zp = palOf(el);
        const z = zoneFx(vfx, zp, src.g.position.clone(), { shape: zoneI % 2 ? 'cone' : 'strip', radius: 3.2, length: 4.5, width: 1.6, angle: 1.1, dir: D, draw: 0.7, hold: 0.25 });
        vfx.after(1.0, () => {
          z.fire();
          hitAt(vfx, { contact: root.position.clone().setY(0.9), center: root.position.clone().setY(0.9), radius: 0.4, dir: D, elements: [el], pals: palOf, power: 'heavy' });
          vfx.whiteFlash(body, 0.09);
          fb.number(root.position.clone().setY(1.9), 22 + Math.random() * 10, { color: '#ff8a8a' });
        });
      } },
      { label: 'Enemy beam', run: () => {
        const src = targets.find((t) => !t.dead) ?? targets[0];
        const el = ['lightning', 'dark', 'water', 'fire', 'energy'][beamI++ % 5];
        // the beam tracks both ends live (Object3D / functions), so it stays on a moving player
        beam(vfx, palOf(el), () => src.g.position.clone().setY(1.1), () => root.position.clone().setY(0.9), { element: el, width: 0.24, hold: 0.7 });
        vfx.after(0.09, () => { vfx.whiteFlash(body, 0.08); fb.status.apply(playerTarget, ELEMENT_STATUS[el], { dur: 2.5, dps: 3 }); });
      } },
      { label: 'Chain', run: () => {
        const pts = [blade.tipObj.getWorldPosition(new THREE.Vector3()), ...targets.filter((t) => !t.dead).map((t) => t.g.position.clone().setY(1.0))];
        chain(vfx, palOf('lightning'), pts, { dur: 0.4 });
        for (const t of targets) if (!t.dead) { vfx.whiteFlash(t.m, 0.08); damage(t, 14 + Math.random() * 8, { els: ['lightning'] }); }
      } },
      { label: 'Recipe', run: () => {
        const names = Object.keys(RECIPES), name = names[recipeI++ % names.length];
        const src = targets.find((t) => !t.dead) ?? targets[0];
        const at = root.position.clone().addScaledVector(forward(), 1.2).setY(0);
        playRecipe(vfx, RECIPES[name], { p: at, dir: forward(), pals: palOf, fb, target: { obj: src.g, radius: TARGET_R, height: 1.5, id: src.id } });
      } },
      { label: 'Buff', run: () => fb.status.apply(playerTarget, BUFFS[buffI++ % BUFFS.length], { dur: 6 }) },
      { label: 'Debuff', run: () => {
        let best = targets[0], bd = Infinity;
        for (const t of targets) { const d = t.g.position.distanceTo(root.position); if (d < bd) (bd = d), (best = t); }
        fb.status.apply({ obj: best.g, mesh: best.m, radius: TARGET_R, height: 1.5, id: best.id }, DEBUFFS[debuffI++ % DEBUFFS.length], { dur: 5 });
      } },
      { label: 'Stand-in', toggle: true, pressed: false, run: (on) => (body.visible = head.visible = on) },
      { label: 'Loop', toggle: true, pressed: true, run: (on) => setDemo(on) },
      { label: '¼ speed', toggle: true, pressed: false, run: (on) => (vfx.timeScale = on ? 0.25 : 1) },
    ],
    get panel() {
      const k = element, base = k === 'energy' ? 'vfx.palette' : `vfx.elements.${k}`;
      return [
      { section: `${CEL_ELEMENT_NAMES[k]} colours` },
      { key: `${base}.core`, label: 'Core', type: 'color' },
      { key: `${base}.main`, label: 'Main', type: 'color' },
      { key: `${base}.deep`, label: 'Deep', type: 'color' },
      { key: 'vfx.merge', label: 'Merge a second element (cards stack)', type: 'select', options: ['none', ...Object.keys(CEL_ELEMENT_NAMES).filter((x) => x !== 'energy')], labels: { none: 'None', ...CEL_ELEMENT_NAMES } },
      { section: `${CEL_ELEMENT_NAMES[k]} look` },
      ...lookPanel(`vfx.looks.${k}`),
      { key: 'vfx.bloom', label: 'Bloom strength', type: 'range', min: 0, max: 2, step: 0.05 },
      { key: 'vfx.dust', label: 'Dust / smoke', type: 'color' },
      { key: 'vfx.ink', label: 'Ink / blood splats', type: 'color' },
      { key: 'vfx.sweepReach', label: 'Sweep reach (blade lengths)', type: 'range', min: 1, max: 3, step: 0.05 },
      { key: 'vfx.sweepLife', label: 'Sweep life (× trail)', type: 'range', min: 1, max: 3, step: 0.05 },
      { section: 'Strength' },
      { key: 'vfx.auraStrength', label: 'Character aura (0 = your own outline)', type: 'range', min: 0, max: 1, step: 0.05 },
      { key: 'vfx.bladeAura', label: 'Blade aura', type: 'range', min: 0, max: 1, step: 0.05 },
      { key: 'vfx.fxScale', label: 'Effect scale (oomph)', type: 'range', min: 0.7, max: 2, step: 0.05 },
      { key: 'vfx.smokeSoft', label: 'Smoke softness (0 cel … 1 smooth)', type: 'range', min: 0, max: 1, step: 0.05 },
      { key: 'vfx.circles', label: 'Ground circles', type: 'select', options: ['soft', 'designed', 'off'], labels: { soft: 'Soft (light + smoke)', designed: 'Designed (arcs, ticks)', off: 'Off' } },
      { section: 'Special (hold)' },
      { key: 'vfx.specialStyle', label: 'Style', type: 'select', options: ['auto', ...Object.keys(STYLES)], labels: { auto: 'Auto (from the colour set)', ...STYLE_NAMES } },
      { key: 'vfx.pullOut', label: 'Camera pull-out', type: 'range', min: 1, max: 2, step: 0.05 },
      { section: 'Character' },
      { key: 'vfx.outlineWidth', label: 'Outline width', type: 'range', min: 0.005, max: 0.08, step: 0.001 },
      { key: 'vfx.footGlow', label: 'Glow at feet', type: 'range', min: 0, max: 0.4, step: 0.01 },
      { section: 'Embers' },
      { key: 'vfx.embers', label: 'Amount', type: 'range', min: 0, max: 3, step: 0.1 },
      { key: 'vfx.emberSize', label: 'Size', type: 'range', min: 0.4, max: 2.5, step: 0.05 },
      { section: 'Hits' },
      { key: 'vfx.trailLife', label: 'Trail length (s)', type: 'range', min: 0.06, max: 0.3, step: 0.01 },
      { key: 'vfx.hitstop', label: 'Hitstop (s)', type: 'range', min: 0, max: 0.12, step: 0.005 },
      { key: 'vfx.shake', label: 'Shake', type: 'range', min: 0, max: 0.6, step: 0.01 },
      ];
    },
  };
}
