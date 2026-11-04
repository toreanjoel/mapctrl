import * as THREE from 'three';
import { VFX, resolve, dash, Aura, BladeFX, ringFx, setDust, dust, EMBER } from '../vfx/index.js';
import { settings } from './settings.js';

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
  scene.background = new THREE.Color('#1c1f26');
  scene.add(new THREE.HemisphereLight('#c9d2e6', '#2a2620', 1.6));
  const sun = new THREE.DirectionalLight('#ffffff', 1.4);
  sun.position.set(-3, 8, 4);
  scene.add(sun);
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { uA: { value: new THREE.Color('#2a2e37') }, uB: { value: new THREE.Color('#1c1f26') }, uLine: { value: new THREE.Color('#333844') } },
    vertexShader: FLOOR_VERT, fragmentShader: FLOOR_FRAG,
  })));

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  const camBase = new THREE.Vector3();
  const look = new THREE.Vector3(0, 0.6, 0.3);
  function resize(w, h) {
    const aspect = w / h;
    camera.aspect = aspect;
    const dist = aspect < 1 ? 14 * Math.min(1.9, 0.85 / aspect) : 14;
    camBase.set(0, dist * 0.8, dist * 0.6).add(look);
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
    return { g, m, flash: 0, wob: 0, wobV: 0 };
  });

  // ── VFX, driven by settings ──────────────────────────────────────────────
  const vfx = new VFX(scene);
  vfx.shakeEnabled = !reduceMotion;
  let pal = resolve(settings.get('vfx.palette'));
  const aura = new Aura(vfx, pal, { root, meshes: [body, head], height: 1.65 });
  aura.set(true);
  const blade = new BladeFX(vfx, pal, { blade: sword, base: new THREE.Vector3(0.22, 0, 0), tip: new THREE.Vector3(1.33, 0, 0) });
  function applySettings() {
    const v = settings.get('vfx');
    pal = resolve(v.palette);
    aura.setPalette(pal);
    blade.setPalette(pal);
    setDust(v.dust);
    aura.outlineWidth = v.outlineWidth;
    aura.poolStrength = v.footGlow;
    blade.trail.life = v.trailLife;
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
    ringFx(vfx, pal, p, { r0: 0.2, r1: 2.4, w0: 0.08, w1: 0.01, duration: 0.42 });
    vfx.emit({
      layer: 'puff', follow: p.clone().setY(0.2), burst: 14,
      shape: { type: 'ring', radius: 0.4 },
      velocity: { mode: 'radial', flat: true, speed: [1.6, 3.4], up: [0.3, 0.9] },
      particle: { life: [0.9, 1.4], size: [0.45, 0.8], sizeCurve: [[0, 0.45], [0.2, 1], [1, 1.12]], color: dust(), drag: 3, alpha: [[0, 1], [0.7, 1], [1, 0]] },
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
      if (ctrl.hitSet.has(t)) continue;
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
      t.flash = 1;
      t.wobV += (big ? 6 : 4) * (Math.random() < 0.5 ? -1 : 1);
    }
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
    }, () => ctrl.queue.push(...seq));
  }

  const SPOTS = [[0.1, 0.2], [-1.9, -0.6], [1.9, -0.7], [0.1, 2.6]].map(([x, z]) => new THREE.Vector3(x, 0, z));
  let spot = 1;
  function doDash() {
    if (ctrl.cur || ctrl.queue.length) return;
    let to = SPOTS[spot++ % SPOTS.length];
    if (to.distanceTo(root.position) < 0.8) to = SPOTS[spot++ % SPOTS.length];
    const d = to.clone().sub(root.position);
    root.rotation.y = Math.atan2(d.x, d.z);
    dash(vfx, pal, root, to.clone());
  }

  // ── loop ─────────────────────────────────────────────────────────────────
  let demo = true, demoT = 0.6, demoStep = 0;
  const DEMO = [[combo, 1.9], [doDash, 0.85]];
  const SUB = 6;
  function update(dt) {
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
      t.m.material.emissive.set(pal.hex.main).multiplyScalar(t.flash * 0.7);
      t.wobV += (-t.wob * 120 - t.wobV * 9) * vfx.dt;
      t.wob += t.wobV * vfx.dt;
      t.g.rotation.z = t.wob * 0.06;
    }
    vfx.applyShake(camera, camBase);
  }

  const setDemo = (on) => {
    demo = on;
    if (on) demoT = vfx.time + 0.3;
  };
  return {
    scene, camera, resize, update, vfx,
    hint: 'Tap anywhere for a combo',
    onTap: () => (setDemo(false), combo()),
    actions: [
      { label: 'Combo', run: () => (setDemo(false), combo()) },
      { label: 'Dash', run: () => (setDemo(false), doDash()) },
      { label: 'Aura', toggle: true, pressed: true, run: (on) => aura.set(on) },
      { label: 'Stand-in', toggle: true, pressed: true, run: (on) => (body.visible = head.visible = on) },
      { label: 'Loop', toggle: true, pressed: true, run: (on) => setDemo(on) },
      { label: '¼ speed', toggle: true, pressed: false, run: (on) => (vfx.timeScale = on ? 0.25 : 1) },
    ],
    panel: [
      { section: 'Energy colors' },
      { key: 'vfx.palette.core', label: 'Core', type: 'color' },
      { key: 'vfx.palette.main', label: 'Main', type: 'color' },
      { key: 'vfx.palette.deep', label: 'Deep', type: 'color' },
      { key: 'vfx.dust', label: 'Dust / smoke', type: 'color' },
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
    ],
  };
}
