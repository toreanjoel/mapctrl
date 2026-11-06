import * as THREE from 'three';
import { inkSplat, scorch, groundLight } from '../ground.js';
import { circleFx } from '../circles.js';
import { pillar } from '../pillar.js';
import { ink, fade } from './common.js';

// Deaths: how an enemy leaves, decided by what killed it. Skills are additive (cards stack),
// so a death is composed: the killing blow's element (the first cause) sets the dissolve STYLE,
// every other element it was carrying adds its PARTICLES. Works on any mesh: the dissolve is
// injected into the enemy's own material (onBeforeCompile), nothing about its shape is assumed.
//
//   die(vfx, enemyObject3D, { causes: ['fire', 'poison'], pals, height: 1.6, onDone })
//   materialize(vfx, enemyObject3D, { pal })        – the reverse, for spawns
//   DEATHS.myStyle = { dir, dur, edge, prep, burst, mark }   – add your own

const V = (x, y, z) => new THREE.Vector3(x, y, z);

const DISSOLVE_UNIFORMS = (obj) => obj.userData.dissolve ??= { uDis: { value: -1 }, uEdge: { value: new THREE.Color(1, 1, 1) }, uEdgeW: { value: 0.12 }, uDir: { value: 0 }, uBaseY: { value: 0 }, uH: { value: 1.6 } };

/** Make every mesh under obj dissolvable (once). The dissolve front follows uDir: 1 up, -1 down, 0 noise. */
function prepare(obj) {
  const u = DISSOLVE_UNIFORMS(obj);
  obj.traverse((m) => {
    if (!m.isMesh || !m.material || m.material.userData.dissolvable || m.material.isShaderMaterial) return;
    const mat = m.material;
    mat.userData.dissolvable = true;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = 'varying vec3 vDisW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvDisW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = `varying vec3 vDisW;\nuniform float uDis, uEdgeW, uDir, uBaseY, uH;\nuniform vec3 uEdge;\n
float disH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float disN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(disH(i), disH(i + vec3(1,0,0)), f.x), mix(disH(i + vec3(0,1,0)), disH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(disH(i + vec3(0,0,1)), disH(i + vec3(1,0,1)), f.x), mix(disH(i + vec3(0,1,1)), disH(i + vec3(1,1,1)), f.x), f.y), f.z); }
` + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
  {
    float h = clamp((vDisW.y - uBaseY) / max(uH, 0.01), 0.0, 1.0);
    float n = disN(vDisW * 4.5) * 0.6 + disN(vDisW * 11.0) * 0.4;
    float k = n * 0.55 + (uDir > 0.5 ? h : uDir < -0.5 ? 1.0 - h : n) * 0.45;
    if (uDis > -0.5) {
      if (k < uDis) discard;
      float e = 1.0 - smoothstep(uDis, uDis + uEdgeW, k);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, uEdge * 2.5, e);
    }
  }`);
    };
    mat.needsUpdate = true;
  });
  return u;
}

// dissolve styles: dir (front direction), dur, edge colour (tone), and extra shapes per element
export const DEATHS = {
  energy: { dir: 0, dur: 0.55, edge: 'core', burst: (v, pal, p, h) => {
    v.emit({ layer: 'shard', follow: p.clone().setY(h * 0.5), burst: 14, shape: { type: 'sphere', radius: 0.3 }, velocity: { mode: 'radial', speed: [3, 7], up: [0.5, 2] }, particle: { life: [0.3, 0.5], size: [0.06, 0.1], color: [[0, pal.core], [1, pal.main]], gravity: -9, drag: 2, alpha: fade } });
  }, mark: (v, pal, p) => inkSplat(v, ink(), p, V(Math.random() - 0.5, 0, Math.random() - 0.5).normalize(), { radius: 1.8, dur: 6 }) },
  fire: { dir: 1, dur: 0.8, edge: 'main', burst: (v, pal, p, h) => {
    v.emit({ layer: 'ember', follow: p.clone().setY(h * 0.5), burst: 20, shape: { type: 'sphere', radius: 0.35 }, velocity: { mode: 'radial', speed: [0.3, 1], up: [0.8, 1.8] }, particle: { life: [1, 1.8], size: [0.05, 0.09], color: [[0, pal.core], [0.3, pal.main], [1, pal.deep]], drag: 1.4, flow: 0.5, rise: 0.8, flowFollow: 1.2, alpha: fade } });
    v.emit({ layer: 'flame', follow: p.clone(), burst: 6, shape: { type: 'disc', radius: 0.4 }, velocity: { mode: 'none' }, particle: { life: [0.5, 0.8], size: [0.5, 0.8], rotation: 0, tones: [pal.core, pal.main, pal.deep], color: pal.main, alpha: [[0, 1], [0.55, 0.95], [1, 0]], drag: 6 } });
    v.after(0.4, () => v.emit({ layer: 'puff', follow: p.clone().setY(h * 0.8), burst: 3, velocity: { mode: 'none', up: [0.4, 0.7] }, particle: { life: [1.2, 1.6], size: [0.5, 0.7], rotVel: [-0.5, 0.5], color: [0.06, 0.05, 0.045], tones: [pal.main.map((x) => x * 0.5)], sizeCurve: [[0, 0.5], [0.35, 1], [1, 1.2]], alpha: [[0, 1], [0.45, 1], [1, 0]], rise: 0.6, flow: 0.2, flowFollow: 1.2 } }));
  }, mark: (v, pal, p) => scorch(v, [0.04, 0.03, 0.025], p, { radius: 1.3, intensity: 0.5, dur: 4 }) },
  ice: { dir: 0, dur: 0.12, edge: 'core', prep: 0.25, burst: (v, pal, p, h) => {
    // frozen solid for a beat (prep), then shatter: the body is gone at once, shards fly
    v.emit({ layer: 'shard', follow: p.clone().setY(h * 0.5), burst: 30, shape: { type: 'sphere', radius: 0.4 }, velocity: { mode: 'radial', speed: [3, 8], up: [1, 3] }, particle: { life: [0.4, 0.7], size: [0.08, 0.14], color: [[0, pal.core], [1, pal.main]], gravity: -10, drag: 1.5, collide: true, bounce: 0.3, alpha: fade } });
    v.emit({ layer: 'star', follow: p.clone().setY(h * 0.5), burst: 1, particle: { life: 0.12, size: 1.6, color: pal.core, sizeCurve: [[0, 0.5], [0.25, 1], [1, 0.2]], alpha: fade } });
    v.emit({ layer: 'puff', follow: p.clone().setY(0.2), burst: 5, shape: { type: 'ring', radius: 0.4 }, velocity: { mode: 'radial', flat: true, speed: [0.6, 1.2] }, particle: { life: [1, 1.4], size: [0.4, 0.6], rotVel: [-0.4, 0.4], color: pal.main.map((x, i) => x * 0.4 + pal.core[i] * 0.6), sizeCurve: [[0, 0.5], [0.35, 1], [1, 1.2]], alpha: [[0, 1], [0.45, 1], [1, 0]], drag: 1.5 } });
  }, mark: (v, pal, p) => scorch(v, pal.core, p, { radius: 1.4, intensity: 0.25, dur: 3.5 }) },
  lightning: { dir: 1, dur: 0.35, edge: 'core', burst: (v, pal, p, h) => {
    v.emit({ layer: 'zap', follow: p.clone().setY(h * 0.5), burst: 14, shape: { type: 'sphere', radius: 0.5 }, particle: { life: [0.08, 0.2], size: [0.3, 0.6], color: pal.core, alpha: [[0, 1], [1, 1]] } });
    v.emit({ layer: 'streak', follow: p.clone().setY(h * 0.5), burst: 16, shape: { type: 'sphere', radius: 0.3 }, velocity: { mode: 'none', up: [5, 10] }, particle: { life: [0.2, 0.35], size: [0.03, 0.05], color: [[0, pal.core], [1, pal.main]], drag: 2, alpha: fade } });
  }, mark: (v, pal, p) => scorch(v, [0.03, 0.03, 0.045], p, { radius: 1.1, intensity: 0.5, dur: 3 }) },
  water: { dir: -1, dur: 0.4, edge: 'core', burst: (v, pal, p, h) => {
    v.emit({ layer: 'drop', follow: p.clone().setY(h * 0.6), burst: 40, shape: { type: 'sphere', radius: 0.35 }, velocity: { mode: 'radial', speed: [1.5, 4], up: [2, 5] }, particle: { life: [0.5, 0.9], size: [0.08, 0.14], color: [[0, pal.core], [0.3, pal.main], [1, pal.main]], gravity: -11, drag: 0.6, collide: true, bounce: 0.1, alpha: fade } });
  }, mark: (v, pal, p) => scorch(v, [0.02, 0.035, 0.05], p, { radius: 1.6, intensity: 0.45, dur: 4 }) },
  wind: { dir: 0, dur: 0.45, edge: 'core', burst: (v, pal, p, h) => {
    v.emit({ layer: 'streak', follow: p.clone().setY(h * 0.5), burst: 20, shape: { type: 'sphere', radius: 0.4 }, velocity: { mode: 'radial', flat: true, speed: [4, 8] }, particle: { life: [0.2, 0.4], size: [0.03, 0.05], color: pal.core, drag: 3, alpha: fade } });
    v.emit({ layer: 'star', follow: p.clone().setY(h * 0.5), burst: 6, shape: { type: 'sphere', radius: 0.4 }, velocity: { mode: 'radial', speed: [1, 2.5] }, particle: { life: [0.4, 0.6], size: [0.2, 0.35], rotVel: [-12, 12], color: [[0, pal.core], [1, pal.main]], drag: 3, alpha: fade } });
  }, mark: () => {} },
  poison: { dir: -1, dur: 0.9, edge: 'main', burst: (v, pal, p, h) => {
    v.emit({ layer: 'bubble', follow: p.clone().setY(0.2), burst: 16, shape: { type: 'disc', radius: 0.6 }, particle: { life: [0.7, 1.2], size: [0.1, 0.2], color: pal.main, sizeCurve: [[0, 0.3], [0.8, 1], [1, 1.3]], rise: 0.35, flow: 0.15, flowFollow: 2, alpha: [[0, 1], [0.9, 1], [1, 0]] } });
    v.emit({ layer: 'drop', follow: p.clone().setY(h * 0.6), burst: 14, shape: { type: 'sphere', radius: 0.3 }, velocity: { mode: 'radial', speed: [0.4, 1.4] }, particle: { life: [0.5, 0.8], size: [0.08, 0.13], color: pal.main, gravity: -10, collide: true, bounce: 0, alpha: fade } });
  }, mark: (v, pal, p) => inkSplat(v, pal.deep.map((x) => x * 0.6), p, V(1, 0, 0), { radius: 1.7, dur: 5 }) },
  // light: lifted away bottom-up on a hot core edge, motes rising off it into a short pillar of light
  light: { dir: 1, dur: 0.6, edge: 'core', burst: (v, pal, p, h) => {
    pillar(v, pal, p, { radius: [0.35, 0.6], height: [0.3, 3.2], grow: 0.12, dur: 0.7, out: 0.3, streaks: 14, speed: 2.6, intensity: 0.9 });
    v.emit({ layer: 'mote', follow: p.clone().setY(h * 0.5), burst: 22, shape: { type: 'sphere', radius: 0.35 }, velocity: { mode: 'none', up: [1, 2.6] }, particle: { life: [0.7, 1.2], size: [0.04, 0.09], sizeVar: 0.6, color: [[0, pal.core], [1, pal.main]], rise: 1, drag: 1.2, alpha: fade } });
    v.emit({ layer: 'star', follow: p.clone().setY(h * 0.6), burst: 1, particle: { life: 0.14, size: 1.4, color: pal.core, sizeCurve: [[0, 0.5], [0.25, 1], [1, 0.2]], alpha: fade } });
  }, mark: (v, pal, p) => scorch(v, pal.core, p, { radius: 1.3, intensity: 0.2, dur: 3 }) },
  // sand: crumbles top-down, grains pouring off it and stopping on the floor, a ring of dust, a sand-coloured mark
  sand: { dir: -1, dur: 0.75, edge: 'deep', burst: (v, pal, p, h) => {
    v.emit({ layer: 'shard', follow: p.clone().setY(h * 0.6), burst: 28, shape: { type: 'sphere', radius: 0.35 }, velocity: { mode: 'radial', speed: [0.4, 1.4], up: [-0.5, 0.5] }, particle: { life: [0.6, 1], size: [0.03, 0.06], sizeVar: 0.5, color: [[0, pal.main], [1, pal.deep]], gravity: -10, drag: 0.6, collide: true, bounce: 0, alpha: fade } });
    v.after(0.3, () => v.emit({ layer: 'puff', follow: p.clone().setY(0.2), burst: 5, shape: { type: 'ring', radius: 0.4 }, velocity: { mode: 'radial', flat: true, speed: [0.8, 1.6] }, particle: { life: [1, 1.4], size: [0.4, 0.6], rotVel: [-0.4, 0.4], color: pal.main.map((x, i) => x * 0.6 + pal.deep[i] * 0.4), sizeCurve: [[0, 0.5], [0.35, 1], [1, 1.2]], alpha: [[0, 1], [0.45, 1], [1, 0]], drag: 1.5 } }));
  }, mark: (v, pal, p) => inkSplat(v, pal.deep.map((x) => x * 0.7), p, V(Math.random() - 0.5, 0, Math.random() - 0.5).normalize(), { radius: 1.6, dur: 5 }) },
  dark: { dir: 0, dur: 0.5, edge: 'main', shrink: true, burst: (v, pal, p, h) => {
    v.distort?.(p.clone().setY(h * 0.5), { radius: 2.2, strength: 0.07, dur: 0.5, well: true });
    v.emit({ layer: 'puff', follow: p.clone().setY(h * 0.5), burst: 5, shape: { type: 'sphere', radius: 0.4 }, velocity: { mode: 'radial', speed: [-1.5, -0.8] }, particle: { life: [0.5, 0.7], size: [0.35, 0.5], rotVel: [-1, 1], color: pal.deep.map((x) => x * 0.35), tones: [pal.main.map((x) => x * 0.8)], sizeCurve: [[0, 1], [1, 0.3]], alpha: [[0, 1], [0.6, 1], [1, 0]] } });
    pillar(v, pal, p, { radius: [0.6, 0.15], height: [2.2, 0.4], grow: 0.45, dur: 0.55, out: 0.15, streaks: 14, speed: -2.5, dark: true });
  }, mark: (v, pal, p) => inkSplat(v, pal.deep.map((x) => x * 0.6), p, V(0, 0, 1), { radius: 1.9, dur: 5 }) },
};

/**
 * Kill an object with style. causes[0] picks the dissolve; every cause adds its burst and mark.
 * Removes nothing itself: onDone() is where the game hides, pools or respawns the enemy.
 */
export function die(vfx, obj, { causes = ['energy'], pals, height = 1.6, onDone } = {}) {
  const u = prepare(obj);
  const p = obj.getWorldPosition(new THREE.Vector3()).setY(0);
  const main = DEATHS[causes[0]] ?? DEATHS.energy;
  const pal = pals(causes[0]);
  u.uBaseY.value = p.y;
  u.uH.value = height;
  u.uDir.value = main.dir;
  u.uEdge.value.setRGB(...(pal[main.edge] ?? pal.core));
  u.uEdgeW.value = 0.14;
  vfx.whiteFlash(obj, 0.07);
  vfx.zoomPunch?.(0.04, { inT: 0.03, hold: 0.03, outT: 0.25 });
  groundLight(vfx, pal.main, p, { radius: 2, intensity: 0.6, dur: 0.8 });
  circleFx(vfx, pal, p, { preset: 'crit', radius: [0.5, 1.8], dur: 0.5, draw: 0.06, out: 0.25 });
  const s0 = obj.scale.clone();
  const go = () => {
    causes.forEach((c, i) => vfx.after(i * 0.05, () => { const D = DEATHS[c] ?? DEATHS.energy; D.burst?.(vfx, pals(c), p, height); D.mark?.(vfx, pals(c), p); }));
    vfx.tween(main.dur, (k) => {
      u.uDis.value = k * 1.05;
      if (main.shrink) obj.scale.copy(s0).multiplyScalar(1 - k * 0.85);
    }, () => {
      u.uDis.value = -1;
      obj.scale.copy(s0);
      onDone?.();
    });
  };
  if (main.prep) {
    // ice: frozen for a beat before it shatters
    obj.traverse((m) => m.material?.emissive && m.material.emissive.setRGB(...pal.main));
    vfx.after(main.prep, go);
  } else go();
}

/** The reverse: an enemy builds in from the ground up with a glowing edge (spawns, respawns). */
export function materialize(vfx, obj, { pal, height = 1.6, dur = 0.5 } = {}) {
  const u = prepare(obj);
  const p = obj.getWorldPosition(new THREE.Vector3()).setY(0);
  u.uBaseY.value = p.y;
  u.uH.value = height;
  u.uDir.value = -1;
  u.uEdge.value.setRGB(...pal.core);
  circleFx(vfx, pal, p, { preset: 'charge', radius: [1.6, 0.8], dur: dur + 0.1, draw: 0.08, out: 0.12 });
  vfx.tween(dur, (k) => (u.uDis.value = 1.05 - k * 1.1), () => (u.uDis.value = -1));
}
