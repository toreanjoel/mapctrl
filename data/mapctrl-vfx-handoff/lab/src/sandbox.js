import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { DistortShader, updateDistortPass, renderEffectMask } from '../vfx/distort.js';
import { Feedback, ELEMENT_STATUS } from '../vfx/feedback.js';
import { FX } from '../fx/fx.js';
import { VFX, resolve, CEL_SPELLS, CEL_ELEMENT_NAMES, CelBolt, jaggedPath } from '../vfx/index.js';
import { playRecipe, RECIPES } from '../vfx/recipe.js';
import { settings } from './settings.js';
import { applyLook, lookPanel } from '../vfx/style.js';

// A dark top-down floor and one training dummy. Click to cast an impact, click and
// drag to cast along the stroke. The effects are the light in the scene.

const lin = (hex) => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};

// Floors are drawn once into a canvas: per-pixel grain, bevelled tile edges and a
// few cracks, so the light from an effect has some surface to rake across.
function floorTexture(kind) {
  const S = 1024, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  let s = 7;
  const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  g.fillStyle = '#060607';
  g.fillRect(0, 0, S, S);
  const tile = (x, y, w, h, l, rad) => {
    const gr = g.createLinearGradient(x, y, x + w, y + h);
    gr.addColorStop(0, `rgb(${l + 5},${l + 4},${l + 3})`);
    gr.addColorStop(1, `rgb(${l - 4},${l - 5},${l - 5})`);
    g.fillStyle = gr;
    g.beginPath();
    g.roundRect(x, y, w, h, rad);
    g.fill();
  };
  if (kind === 'checker') {
    const n = 8, t = S / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) tile(x * t + 2, y * t + 2, t - 4, t - 4, (x + y) % 2 ? 40 : 30, 2);
  } else {
    const rows = 6, h = S / rows;
    for (let y = 0; y < rows; y++) {
      let x = -r() * 120;
      while (x < S) {
        const w = 120 + r() * 130;
        tile(x + 5, y * h + 5, w - 10, h - 10, 30 + r() * 16, 8);
        if (r() < 0.3) {
          g.strokeStyle = 'rgba(0,0,0,.65)';
          g.lineWidth = 1.5;
          g.beginPath();
          let cx = x + r() * w, cy = y * h + r() * h;
          g.moveTo(cx, cy);
          for (let k = 0; k < 6; k++) g.lineTo((cx += (r() - 0.5) * 46), (cy += (r() - 0.5) * 46));
          g.stroke();
        }
        x += w;
      }
    }
  }
  // grain: fine per-pixel noise plus a soft large-scale mottling
  const img = g.getImageData(0, 0, S, S), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const px = (i / 4) % S, py = Math.floor(i / 4 / S);
    const m = Math.sin(px * 0.013 + Math.sin(py * 0.009) * 2) * Math.sin(py * 0.011 + Math.sin(px * 0.007) * 2) * 5;
    const n = (r() - 0.5) * 9 + m;
    d[i] = Math.max(0, d[i] + n); d[i + 1] = Math.max(0, d[i + 1] + n); d[i + 2] = Math.max(0, d[i + 2] + n);
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.anisotropy = 8;
  const bump = new THREE.CanvasTexture(cv);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(5, 5);
  return { tex, bump };
}

function makeDummy() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#3a2a1e', roughness: 0.9 });
  const straw = new THREE.MeshStandardMaterial({ color: '#6b5532', roughness: 0.95, emissive: '#000000' });
  const add = (geo, mat, y, x = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, 0);
    g.add(m);
    return m;
  };
  add(new THREE.CylinderGeometry(0.07, 0.09, 1.6, 10), wood, 0.8);
  add(new THREE.CylinderGeometry(0.3, 0.34, 0.8, 14), straw, 1.05);
  add(new THREE.SphereGeometry(0.22, 16, 12), straw, 1.68);
  add(new THREE.BoxGeometry(1.1, 0.09, 0.09), wood, 1.3);
  add(new THREE.CylinderGeometry(0.4, 0.46, 0.08, 14), wood, 0.04);
  return { g, straw };
}

export function createSandbox({ lowPower }) {
  const S = () => settings.get('sandbox');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#050608');
  scene.fog = new THREE.Fog('#050608', 18, 34);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 120);
  const look = new THREE.Vector3(0, 0, 0.5);
  const camBase = new THREE.Vector3();
  let W = 1, H = 1, zoom = S().zoom ?? 13;

  // Dark floor; only the effects light it.
  const floors = {};
  const floorMat = new THREE.MeshStandardMaterial({ bumpScale: 2.5, roughness: 0.82, metalness: 0 });
  const setFloor = (kind) => {
    const f = (floors[kind] ||= floorTexture(kind));
    floorMat.map = f.tex;
    floorMat.bumpMap = f.bump;
    floorMat.needsUpdate = true;
  };
  setFloor(S().floor || 'stone');
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), floorMat);
  scene.add(floor);
  const hemi = new THREE.HemisphereLight('#5a6a9a', '#0b0a0a', 0.05);
  scene.add(hemi);
  const moon = new THREE.DirectionalLight('#7f8fc4', 0.06);
  moon.position.set(-4, 10, 3);
  scene.add(moon);
  // a few stone blocks at the edges to catch the light
  const stone = new THREE.MeshStandardMaterial({ color: '#2a2b30', roughness: 0.9 });
  for (const [x, z, s, h] of [[-7, -3.5, 0.9, 1.6], [7.2, -2.6, 0.8, 1.1], [-6.2, 4.2, 0.7, 0.7], [6.4, 4.6, 1.1, 0.5], [0.4, -6.4, 1.3, 0.9]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(s, h, s * 0.9), stone);
    m.position.set(x, h / 2, z);
    m.rotation.y = x * 0.7;
    scene.add(m);
  }

  const dummy = makeDummy();
  dummy.g.position.set(0, 0, -1.2);
  scene.add(dummy.g);
  const dm = { wob: 0, wobV: 0, dir: new THREE.Vector2(1, 0), tint: new THREE.Color(0, 0, 0), status: {} };

  // fx: the pooled point lights that let effects light the floor. cel: the effects themselves.
  const fx = new FX(scene, camera, { lights: lowPower ? 8 : 12 });
  const cel = new VFX(scene);
  cel.camera = camera;
  const feedback = new Feedback(cel);
  const ELEMENTS = CEL_SPELLS;

  // Post: bloom only catches the hot cores (HDR above the threshold), then ACES.
  let composer = null, bloom = null, distortPass = null;
  function makeComposer(renderer) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(W, H), S().bloom, S().bloomRadius, S().bloomThreshold);
    composer.addPass(bloom);
    distortPass = new ShaderPass(DistortShader);
    composer.addPass(distortPass);
    composer.addPass(new OutputPass());
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(W, H);
  }

  let current = S().element;
  // recipe mode: a written effect (vfx/recipe.js) plays at the click, aimed at the dummy
  let recipe = null, recipeName = '', recipeErr = null;
  const playAt = (p) => {
    const dir = dummy.g.position.clone().sub(p).setY(0);
    const target = { obj: dummy.g, radius: 0.45, height: 1.8, id: 'dummy' };
    playRecipe(cel, recipe, { p: p.clone().setY(0), dir, pals: (el) => pal(el), element: recipe.element ?? current, fb: feedback, target });
    if (dummy.g.position.distanceTo(p) < 2.2) hit(p, recipe.element ?? current, 1.5, dir);
  };
  // one palette per element, shared with the sword in the Combat tab
  const pal = (name) => {
    const p = resolve(settings.get('vfx.elements')[name]);
    const m = Math.max(...p.main) || 1;
    p.light = p.main.map((v) => v / m);
    return p;
  };

  // ── dummy reactions ───────────────────────────────────────────────────────
  const dummyCenter = () => dummy.g.position.clone().setY(1.1);
  const reactCool = {};
  function hit(p, el, r, dir) {
    const d = Math.hypot(p.x - dummy.g.position.x, p.z - dummy.g.position.z);
    if (d > r + 0.45) return;
    const now = fx.time;
    if (reactCool[el] && now - reactCool[el] < 0.25) return;
    reactCool[el] = now;
    const c = pal(el);
    // numbers and the element's status on the dummy (ticks, tint, indicator ring)
    const big = r > 1.5;
    feedback.number(dummyCenter().add(new THREE.Vector3(0, 0.3, 0)), (16 + Math.random() * 12) * (big ? 2.4 : 1), { crit: big });
    feedback.status.apply({ obj: dummy.g, radius: 0.45, height: 1.8, id: 'dummy' }, ELEMENT_STATUS[el] ?? 'bleed', { dur: 3, dps: 5 });
    const away = dir ? new THREE.Vector2(dir.x, dir.z) : new THREE.Vector2(dummy.g.position.x - p.x, dummy.g.position.z - p.z);
    if (away.lengthSq() < 1e-4) away.set(Math.random() - 0.5, Math.random() - 0.5);
    away.normalize();
    dm.dir.copy(away);
    dm.wobV += el === 'wind' ? 7 : el === 'ice' ? 1 : 3.5;
    dm.tint.setRGB(c.light[0], c.light[1], c.light[2]).multiplyScalar(el === 'lightning' ? 0.6 : 0.15);
    dm.status[el] = { t: 0, life: el === 'ice' ? 2.5 : el === 'poison' ? 3 : el === 'fire' ? 2.2 : 0.8, c };
    // the dummy reacts in the element's own cel shapes
    const at = (y) => dummy.g.position.clone().setY(y);
    if (el === 'fire' && !dm.burn) {
      dm.burn = true;
      cel.emit({
        layer: 'flame', follow: dummy.g, offset: new THREE.Vector3(0, 1.0, 0), rate: 12, duration: 2,
        shape: { type: 'sphere', radius: 0.32 }, velocity: { mode: 'none', up: [0.4, 0.9] },
        particle: { life: [0.35, 0.6], size: [0.2, 0.36], rotation: 0, color: [[0, c.main], [1, c.deep]], sizeCurve: [[0, 0.4], [0.25, 1], [1, 0.6]], alpha: [[0, 1], [0.7, 1], [1, 0]], drag: 2, flow: 0.15, rise: 1.2, flowFollow: 2 },
      });
      fx.light({ follow: dummy.g, color: c.light, intensity: 16, life: 2, flicker: 0.4, height: 1.1 });
      cel.after(2, () => (dm.burn = false));
    }
    if (el === 'poison') {
      cel.emit({ layer: 'bubble', follow: dummy.g, offset: new THREE.Vector3(0, 0.9, 0), rate: 4, duration: 2.5, shape: { type: 'sphere', radius: 0.32 }, particle: { life: [0.6, 1], size: [0.07, 0.12], color: c.main, sizeCurve: [[0, 0.3], [0.8, 1], [1, 1.3]], rise: 0.4, flow: 0.15, flowFollow: 2, alpha: [[0, 1], [0.9, 1], [1, 0]] } });
      cel.emit({ layer: 'drop', follow: dummy.g, offset: new THREE.Vector3(0, 0.8, 0), rate: 3, duration: 2.5, shape: { type: 'sphere', radius: 0.3 }, particle: { life: [0.5, 0.8], size: [0.07, 0.11], color: c.main, gravity: -10, collide: true, bounce: 0, alpha: [[0, 1], [0.8, 1], [1, 0]] } });
    }
    if (el === 'lightning') {
      const bolt = new CelBolt(c, scene);
      let t = 0, next = 0;
      cel.add({
        update(dt) {
          t += dt;
          if (t > next) {
            next = t + 0.05;
            const o = dummyCenter(), lines = [];
            for (let i = 0; i < 3; i++) {
              const a = Math.random() * 6.28, b = a + (Math.random() - 0.5) * 2;
              lines.push({ pts: jaggedPath(o.clone().add(new THREE.Vector3(Math.cos(a) * 0.33, Math.random() * 0.8 - 0.4, Math.sin(a) * 0.33)), o.clone().add(new THREE.Vector3(Math.cos(b) * 0.33, Math.random() * 0.8 - 0.4, Math.sin(b) * 0.33)), { depth: 3, rough: 0.5 }), width: 0.03 });
            }
            bolt.set(lines);
            bolt.u.uI.value = Math.random() < 0.25 ? 0.3 : 1;
          }
          if (t < 0.6) return true;
          bolt.dispose();
          return false;
        },
      });
    }
    if (el === 'ice') {
      cel.emit({ layer: 'star', follow: at(1.1), burst: 6, shape: { type: 'sphere', radius: 0.5 }, particle: { life: [0.2, 0.5], size: [0.1, 0.18], color: c.core, sizeCurve: [[0, 0.2], [0.3, 1], [1, 0]], alpha: [[0, 1], [1, 1]] } });
    }
  }
  function dummyNear(p, r) {
    const d = Math.hypot(p.x - dummy.g.position.x, p.z - dummy.g.position.z);
    return d < r ? dummyCenter().add(new THREE.Vector3((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.3)) : null;
  }
  const ctx = { vfx: cel, pal, light: (o) => fx.light(o), hit, dummyNear };

  function resize(w, h) {
    W = w;
    H = h;
    camera.aspect = w / h;
    const dist = w / h < 1 ? zoom * Math.min(1.9, 0.85 / (w / h)) : zoom;
    camBase.set(0, dist * 0.86, dist * 0.5).add(look);
    camera.position.copy(camBase);
    camera.lookAt(look);
    camera.updateProjectionMatrix();
    composer?.setSize(w, h);
    bloom?.resolution.set(w, h);
  }

  // ── settings ──────────────────────────────────────────────────────────────
  const TIERS = { high: { density: 1, lights: 12, bloom: true }, medium: { density: 0.6, lights: 6, bloom: true }, low: { density: 0.35, lights: 3, bloom: false } };
  let userBloom = true;
  function apply() {
    const s = S();
    hemi.intensity = s.ambient;
    moon.intensity = s.ambient * 1.2;
    // quality tier: the same effects, fewer particles and lights, cheaper noise, no bloom on low
    const tier = TIERS[s.quality] || TIERS.high;
    if (fx.quality !== s.quality) fx.setQuality(s.quality || 'high', tier.lights);
    fx.density = s.density * tier.density;
    fx.sizeScale = s.size;
    fx.lightScale = s.lights;
    setFloor(s.floor || 'stone');
    if (s.zoom !== zoom) {
      zoom = s.zoom;
      resize(W, H);
    }
    if (bloom) {
      bloom.enabled = userBloom && tier.bloom;
      bloom.strength = s.bloom;
      bloom.radius = s.bloomRadius;
      bloom.threshold = s.bloomThreshold;
    }
  }
  apply();
  settings.on('sandbox', apply);

  // ── input: click = impact, drag = cast along the stroke ────────────────────
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), ndc = new THREE.Vector2();
  let rect = null, drag = null;
  const ground = (e) => {
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const p = new THREE.Vector3();
    return ray.ray.intersectPlane(plane, p) ? p.setY(0) : null;
  };
  const SPACING = 0.42;

  // ── demo loop (until the first interaction) ───────────────────────────────
  let demo = true, demoT = 0.4, demoI = 0;
  const stat = { t: 0, n: 0 };
  function runDemo() {
    const keys = Object.keys(ELEMENTS), el = ELEMENTS[keys[demoI % keys.length]];
    const k = keys[demoI % keys.length];
    demoI++;
    if (recipe) { playAt(new THREE.Vector3((Math.random() - 0.5) * 3, 0, 1.2 + Math.random())); return; }
    const a = new THREE.Vector3(-3.2, 0, 1.8), b = new THREE.Vector3(2.6, 0, 1.4);
    if (demoI % 2) {
      el.click(ctx, new THREE.Vector3((Math.random() - 0.5) * 2, 0, -0.3 + Math.random() * 0.4));
    } else {
      const st = {};
      let i = 0, prev = a.clone();
      const steps = 14;
      fx.add({
        update() {
          if (i > steps) {
            el.release?.(ctx, prev, st);
            return false;
          }
          const t = i / steps, p = a.clone().lerp(b, t).add(new THREE.Vector3(0, 0, Math.sin(t * Math.PI) * -1.4));
          el.drag(ctx, prev, p, st);
          prev = p;
          i++;
          return true;
        },
      });
    }
    return k;
  }

  return {
    scene, camera, fx, cel,
    /** Cast from code (automation, recording): mode 'click' or 'drag' along points. */
    cast(key, mode, pts, { over = 0.6 } = {}) {
      const el = ELEMENTS[key], st = {};
      if (mode === 'click') return el.click(ctx, pts[0]);
      let i = 1, t = 0;
      fx.add({
        update(dt) {
          t += dt;
          while (i < pts.length && t >= (i / (pts.length - 1)) * over) {
            el.drag(ctx, pts[i - 1], pts[i], st);
            i++;
          }
          if (i < pts.length) return true;
          el.release?.(ctx, pts[pts.length - 1], st);
          return false;
        },
      });
    },
    stopDemo: () => (demo = false),
    V: THREE.Vector3,
    hint: 'Click to cast · click and drag to cast along a path',
    picker: {
      value: current,
      items: Object.keys(ELEMENTS).map((k) => ({ key: k, label: CEL_ELEMENT_NAMES[k], color: settings.get('vfx.elements')[k].main })),
      onPick(k) {
        current = k;
        settings.set('sandbox.element', k);
        demo = false;
      },
    },
    get panel() {
      const k = current;
      return [
        { section: `${CEL_ELEMENT_NAMES[k]} colours (shared with the sword)` },
        { key: `vfx.elements.${k}.core`, label: 'Core', type: 'color' },
        { key: `vfx.elements.${k}.main`, label: 'Main', type: 'color' },
        { key: `vfx.elements.${k}.deep`, label: 'Deep', type: 'color' },
        { section: `${CEL_ELEMENT_NAMES[k]} look (shared with the sword)` },
        ...lookPanel(`vfx.looks.${k}`),
        { section: 'Bloom' },
        { key: 'sandbox.bloom', label: 'Strength', type: 'range', min: 0, max: 2, step: 0.05 },
        { key: 'sandbox.bloomRadius', label: 'Radius', type: 'range', min: 0, max: 1, step: 0.01 },
        { key: 'sandbox.bloomThreshold', label: 'Threshold', type: 'range', min: 0.3, max: 3, step: 0.05 },
        { section: 'Scene' },
        { key: 'sandbox.floor', label: 'Floor', type: 'select', options: ['stone', 'checker'], labels: { stone: 'Flagstone', checker: 'Test checker' } },
        { key: 'sandbox.zoom', label: 'Camera distance', type: 'range', min: 7, max: 22, step: 0.5 },
        { key: 'sandbox.exposure', label: 'Exposure', type: 'range', min: 0.3, max: 2, step: 0.05 },
        { key: 'sandbox.ambient', label: 'Ambient light', type: 'range', min: 0, max: 0.6, step: 0.01 },
        { key: 'sandbox.lights', label: 'Effect light', type: 'range', min: 0, max: 3, step: 0.05 },
        { section: 'Recipe (describe an effect, then click to play it)' },
        { custom: (box) => {
          const sel = document.createElement('select');
          sel.innerHTML = '<option value="">Off: cast the element</option>' + Object.keys(RECIPES).map((k) => `<option value="${k}">${k}</option>`).join('');
          sel.value = recipeName;
          const ta = document.createElement('textarea');
          ta.spellcheck = false;
          ta.placeholder = '{ "element": "fire", "steps": [ { "do": "circle", "at": 0, "preset": "shock", "radius": [0.5, 2] } ] }';
          ta.value = recipe ? JSON.stringify(recipe, null, 1) : '';
          const err = document.createElement('div');
          err.className = 'err';
          const row = document.createElement('div');
          row.className = 'row';
          const play = document.createElement('button'); play.className = 'mini primary'; play.textContent = 'Use text';
          const copy = document.createElement('button'); copy.className = 'mini'; copy.textContent = 'Copy all recipes';
          row.append(play, copy);
          sel.addEventListener('change', () => { recipeName = sel.value; recipe = RECIPES[sel.value] ?? null; ta.value = recipe ? JSON.stringify(recipe, null, 1) : ''; err.textContent = ''; demo = false; });
          play.addEventListener('click', () => { try { recipe = JSON.parse(ta.value); recipeName = ''; sel.value = ''; err.textContent = ''; demo = false; } catch (e) { err.textContent = e.message; } });
          copy.addEventListener('click', () => navigator.clipboard?.writeText(JSON.stringify(RECIPES, null, 2)));
          box.append(sel, ta, row, err);
        } },
        { section: 'Particles' },
        { key: 'sandbox.quality', label: 'Quality', type: 'select', options: ['high', 'medium', 'low'], labels: { high: 'High', medium: 'Medium', low: 'Low (mobile)' } },
      ];
    },
    actions: [
      { label: 'Clear', run: () => (fx.clear(), cel.clear()) },
      { label: 'Demo', toggle: true, pressed: true, run: (on) => (demo = on, (demoT = fx.time + 0.2)) },
      { label: '¼ speed', toggle: true, pressed: false, run: (on) => (fx.timeScale = cel.timeScale = on ? 0.25 : 1) },
      { label: 'Bloom', toggle: true, pressed: true, run: (on) => ((userBloom = on), apply()) },
      { label: 'Dummy', toggle: true, pressed: true, run: (on) => (dummy.g.visible = on) },
    ],
    resize,
    onPointerDown(e, r) {
      rect = r;
      const p = ground(e);
      if (!p) return;
      drag = { x: e.clientX, y: e.clientY, start: p, last: p, moved: false, st: {}, el: ELEMENTS[current] };
      demo = false;
    },
    onPointerMove(e) {
      if (!drag) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      drag.moved = true;
      const p = ground(e);
      if (!p) return;
      // walk the stroke in even steps so fast mouse moves stay continuous
      while (drag.last.distanceTo(p) >= SPACING) {
        const next = drag.last.clone().add(p.clone().sub(drag.last).setLength(SPACING));
        if (!recipe) drag.el.drag(ctx, drag.last, next, drag.st);
        drag.last = next;
      }
    },
    onPointerUp(e) {
      if (!drag) return;
      if (recipe) { playAt(drag.moved ? drag.last : drag.start); drag = null; return; }
      if (!drag.moved) drag.el.click(ctx, drag.start);
      else drag.el.release?.(ctx, drag.last, drag.st);
      drag = null;
    },
    update(dt) {
      if (demo && fx.time >= demoT) {
        runDemo();
        demoT = fx.time + 2.2;
      }
      applyLook(settings.get('vfx.looks')?.[current]);
      fx.update(dt);
      cel.update(dt);
      // live budget readout in the hint line: frame rate, particles, lights, tier
      stat.t += dt;
      stat.n++;
      if (stat.t > 0.5) {
        const el = document.querySelector('#hint'), lights = fx.lights.filter((l) => l.owner).length;
        if (el) el.textContent = `Click to cast · drag to cast along a path · ${Math.round(stat.n / stat.t)} fps · ${cel.particleCount} particles · ${lights} lights · ${S().quality || 'high'} quality`;
        stat.t = 0;
        stat.n = 0;
      }
      // dummy: wobble, tint fades, statuses tick
      const sdt = cel.dt;
      dm.wobV += (-dm.wob * 90 - dm.wobV * 6) * sdt;
      dm.wob += dm.wobV * sdt;
      dummy.g.rotation.x = dm.wob * 0.06 * dm.dir.y;
      dummy.g.rotation.z = -dm.wob * 0.06 * dm.dir.x;
      let target = new THREE.Color(0, 0, 0);
      for (const [k, s] of Object.entries(dm.status)) {
        s.t += sdt;
        if (s.t > s.life) {
          delete dm.status[k];
          continue;
        }
        const f = 1 - s.t / s.life;
        if (k === 'ice') target.add(new THREE.Color(s.c.light[0], s.c.light[1], s.c.light[2]).multiplyScalar(0.12 * f));
        if (k === 'poison') target.add(new THREE.Color(s.c.light[0], s.c.light[1], s.c.light[2]).multiplyScalar(0.1 * f * (0.7 + 0.3 * Math.sin(fx.time * 6))));
        if (k === 'fire') target.add(new THREE.Color(1, 0.3, 0.05).multiplyScalar(0.08 * f));
      }
      dm.tint.multiplyScalar(Math.exp(-sdt * 7));
      dummy.straw.emissive.copy(target).add(dm.tint);
      cel.applyShake(camera, camBase);
    },
    render(renderer) {
      if (!composer) {
        makeComposer(renderer);
        apply();
      }
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = S().exposure;
      updateDistortPass(cel, distortPass, camera, W, H);
      renderEffectMask(renderer, cel, camera, W * renderer.getPixelRatio(), H * renderer.getPixelRatio(), distortPass);
      composer.render();
    },
  };
}
