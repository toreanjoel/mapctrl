// The smear a cut leaves: three flat bands swept along the blade tip's path, in the build's own colours, with the
// head of the sweep carrying a real light and the ground smoke tinted towards it.
//
// The colour is never this file's: it is built from the body's look (vfx/slashRamp.js reading vfx/look.js), so a
// body that draws a card cuts in the new blend a 0.15 s fade later, with nothing rebuilt and no material re-made.
// The geometry is vfx/slashSmear.js, which knows no colours at all.
//
// One instance per body. Three meshes live for the life of the body and are refilled; so do the two speed arcs and
// the one point light. Nothing is allocated per frame or per swing.

import * as THREE from 'three';
import { CFG } from '../config.js';
import { mixColour } from '../cards/colour.js';
import { buildSlashRamp, lerpRamp } from './slashRamp.js';
import { buildSmear, pathFor, pathLength, resamplePath, smearProgress } from './slashSmear.js';

const SMEAR_BANDS = ['deep', 'main', 'core'];
const MAX_VERTICES = 2048;
const MAX_INDICES = 8192;

export function createSmear({ scene, look, dust = null, weight = () => 1, cfg = null }) {
  const rules = () => cfg ?? CFG.vfx?.smear ?? {};

  // One mesh per band: flat, untextured, unlit, opaque, no depth write. Drawn late among the opaque geometry so it
  // sits over the body without being sorted as glass.
  const banded = SMEAR_BANDS.map((band) => {
    const geometry = new THREE.BufferGeometry();
    const position = new THREE.BufferAttribute(new Float32Array(MAX_VERTICES * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const index = new THREE.BufferAttribute(new Uint16Array(MAX_INDICES), 1).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', position);
    geometry.setIndex(index);
    geometry.setDrawRange(0, 0);
    const material = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      side: THREE.DoubleSide,
      depthWrite: false,
      transparent: false,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    mesh.visible = false;
    scene.add(mesh);
    return { band, geometry, position, index, material, mesh };
  });

  const arcs = [0, 1].map(() => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(512 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setDrawRange(0, 0);
    const material = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: false, toneMapped: false });
    const line = new THREE.Line(geometry, material);
    line.frustumCulled = false;
    line.renderOrder = 5;
    line.visible = false;
    scene.add(line);
    return { geometry, material, line };
  });

  // One light, moved to the head while it sweeps and to the contact point when a cut lands. A cut brightens the
  // room rather than painting a round sprite on it.
  const light = new THREE.PointLight('#ffffff', 0, 6, 2);
  light.visible = false;
  scene.add(light);

  let swing = null;
  let hitFlash = null;
  const readLook = () => ({ core: look?.core, edge: look?.edge, weight: Math.max(1, Number(weight()) || 1) });

  let ramp = buildSlashRamp(readLook(), rules().colours ?? {});
  let from = ramp;
  let since = 1;

  function currentRamp() {
    return buildSlashRamp(readLook(), rules().colours ?? {});
  }

  // A cut begins: the tip's path is fixed here, from the move's own reach and arc, so the head can lead it.
  function start(spec = {}) {
    const rule = rules();
    if (rule.enabled === false) return false;
    const options = {
      x: Number(spec.x ?? 0),
      z: Number(spec.z ?? 0),
      facing: Number(spec.facing ?? 0),
      radius: Number(spec.radius ?? 2.2),
      arc: Number(spec.arc ?? 120),
      height: Number(spec.height ?? rule.height ?? 1.05),
      drop: Number(spec.drop ?? (String(spec.shape) === 'line' ? 0 : rule.drop ?? 0.45)),
      shape: spec.shape ?? 'arc',
      reach: Number(spec.reach ?? 1),
    };
    const path = resamplePath(pathFor(options), Number(rule.spacing ?? 0.04));
    swing = {
      t: 0,
      path,
      length: pathLength(path),
      origin: [options.x, Number(spec.y ?? 0) + options.height * 0.55, options.z],
      swingMs: Math.max(30, Number(spec.swingMs ?? rule.swingMs ?? 160)),
      trail: Math.max(0, Number(rule.trail ?? 0.6)),
      ease: rule.ease ?? 'out',
      width: Math.max(0, Number(rule.width ?? 0.8)) * (0.85 + 0.15 * Math.min(2, Math.max(0, Number(spec.strength ?? 1)))),
      smokeAt: 0,
    };
    return true;
  }

  // A cut landing: the light goes to the contact point for a moment. No ring, no sprite.
  function hit(spec = {}) {
    const rule = rules();
    const at = spec.target?.position ?? spec;
    if (rule.enabled === false || !at) return;
    if (!Number.isFinite(Number(at.x)) || !Number.isFinite(Number(at.z))) return;
    const ms = Math.max(0, Number(rule.light?.hitMs ?? 180));
    if (ms <= 0) return;
    hitFlash = {
      at: new THREE.Vector3(Number(at.x ?? 0), Number(at.y ?? 0) + 1.1, Number(at.z ?? 0)),
      t: ms / 1000,
      max: ms / 1000,
    };
  }

  function writeBand(entry, ribbons) {
    const position = entry.position.array;
    const indices = entry.index.array;
    let vertices = 0;
    let count = 0;
    for (const ribbon of ribbons) {
      const verts = ribbon.outer.length * 2;
      if (vertices + verts > MAX_VERTICES || count + (verts - 2) * 3 > MAX_INDICES) break;
      ribbon.outer.forEach((outer, i) => {
        const k = (vertices + i) * 6;
        const inner = ribbon.inner[i];
        position[k] = outer[0];
        position[k + 1] = outer[1];
        position[k + 2] = outer[2];
        position[k + 3] = inner[0];
        position[k + 4] = inner[1];
        position[k + 5] = inner[2];
      });
      for (let i = 0; i < ribbon.outer.length - 1; i += 1) {
        const a = vertices + i * 2;
        indices[count] = a;
        indices[count + 1] = a + 1;
        indices[count + 2] = a + 2;
        indices[count + 3] = a + 1;
        indices[count + 4] = a + 3;
        indices[count + 5] = a + 2;
        count += 6;
      }
      vertices += verts;
    }
    entry.position.needsUpdate = true;
    entry.index.needsUpdate = true;
    entry.geometry.setDrawRange(0, count);
    entry.mesh.visible = count > 0;
  }

  function writeArcs(geo) {
    arcs.forEach((arc, i) => {
      const points = geo.arcs?.[i]?.points ?? [];
      const array = arc.geometry.attributes.position.array;
      const n = Math.min(points.length, array.length / 3);
      for (let k = 0; k < n; k += 1) {
        array[k * 3] = points[k][0];
        array[k * 3 + 1] = points[k][1];
        array[k * 3 + 2] = points[k][2];
      }
      arc.geometry.attributes.position.needsUpdate = true;
      arc.geometry.setDrawRange(0, n);
      arc.line.visible = n > 1 && rules().arcs !== false;
      if (n > 1) arc.material.color.set(i === 0 ? ramp.deep : ramp.main);
    });
  }

  function hide() {
    for (const entry of banded) entry.mesh.visible = false;
    for (const arc of arcs) arc.line.visible = false;
  }

  function update(dt) {
    const rule = rules();

    // The hand may have changed: the ramp moves over to the new one rather than snapping.
    const wanted = currentRamp();
    const fade = Math.max(0.001, Number(rule.colours?.fadeSeconds ?? 0.15));
    if (wanted.core !== ramp.core || wanted.main !== ramp.main || wanted.deep !== ramp.deep) {
      from = ramp;
      since = 0;
    }
    if (since < fade) {
      since += Math.max(0, dt);
      ramp = lerpRamp(from, wanted, Math.min(1, since / fade));
    } else {
      ramp = wanted;
    }

    const opacity = Math.max(0, Math.min(1, Number(rule.opacity ?? 1)));
    banded.forEach((entry, i) => {
      entry.material.color.set([ramp.deep, ramp.main, ramp.core][i]);
      entry.material.opacity = opacity;
    });

    // A landed cut lights the contact point for a moment, whatever the blade is doing.
    if (hitFlash) {
      hitFlash.t -= dt;
      if (hitFlash.t <= 0) {
        hitFlash = null;
        if (!swing) {
          light.intensity = 0;
          light.visible = false;
        }
      } else {
        const k = hitFlash.t / hitFlash.max;
        light.position.copy(hitFlash.at);
        light.color.set(ramp.light.color);
        light.distance = Number(rule.light?.distance ?? 6);
        light.decay = Number(rule.light?.decay ?? 2);
        light.intensity = Number(rule.light?.hit ?? 2.6) * ramp.light.intensity * k;
        light.visible = light.intensity > 0.001;
      }
    }

    if (!swing) {
      hide();
      return;
    }

    swing.t += Math.max(0, dt) * 1000;
    const { head, tail, done } = smearProgress(
      swing.t,
      swing.swingMs,
      { trail: swing.trail, ease: swing.ease },
      swing.length,
    );
    if (done) {
      swing = null;
      hide();
      if (!hitFlash) {
        light.intensity = 0;
        light.visible = false;
      }
      return;
    }

    const geo = buildSmear(swing.path, head, tail, {
      width: swing.width,
      origin: swing.origin,
      edgeLift: [Number(rule.edgeLift ?? 0.12), Number(rule.dropIn ?? 0.27)],
      trail: swing.trail,
    });

    // Back to front: deep (with its broken tail), then main, then the blade's edge.
    writeBand(banded[0], geo.ribbons.filter((r) => r.band === 'deep'));
    writeBand(banded[1], geo.ribbons.filter((r) => r.band === 'main'));
    writeBand(banded[2], geo.ribbons.filter((r) => r.band === 'core'));
    writeArcs(geo);

    // The light rides the head only while the head is still moving.
    if (rule.light?.enabled !== false) {
      const moving = head < swing.length - 1e-3;
      light.position.set(geo.head[0], geo.head[1], geo.head[2]);
      light.color.set(ramp.light.color);
      light.distance = Number(rule.light?.distance ?? 6);
      light.decay = Number(rule.light?.decay ?? 2);
      light.intensity = moving ? Number(rule.light?.head ?? 0.8) * ramp.light.intensity : 0;
      light.visible = light.intensity > 0.001;
    }

    // A wisp of the ground smoke now and then, just inside the smear and pushed along the swing: sparse on
    // purpose, so a cut reads as a cut rather than as a fire.
    const smoke = rule.smoke ?? {};
    const every = Math.max(0.02, Number(smoke.every ?? 0.09));
    swing.smokeAt += Math.max(0, dt);
    if (dust && smoke.enabled !== false && swing.smokeAt >= every && head > swing.length * 0.2) {
      swing.smokeAt = 0;
      const back = Math.min(0.45, Math.max(0.1, Number(smoke.inset ?? 0.3)));
      const x = geo.head[0] + (swing.origin[0] - geo.head[0]) * back;
      const z = geo.head[2] + (swing.origin[2] - geo.head[2]) * back;
      dust.puff({
        x,
        z,
        y: Math.max(0, geo.head[1] - Number(rule.height ?? 1.05) * 0.5),
        dirX: -geo.headDir[0],
        dirZ: -geo.headDir[2],
        size: Number(smoke.size ?? 0.55),
        speed: Number(smoke.speed ?? 0.6),
        color: mixColour(CFG.vfx?.dust?.color ?? '#CFC9BC', ramp.smoke, Math.max(0, Math.min(1, Number(smoke.share ?? 0.35)))),
      });
    }
  }

  return {
    start,
    hit,
    update,
    // What a check reads: the colours in the three materials and whether a swing is under way.
    get ramp() {
      return ramp;
    },
    get active() {
      return swing !== null;
    },
    get bands() {
      return banded.map((entry) => ({ band: entry.band, color: `#${entry.material.color.getHexString()}`, visible: entry.mesh.visible }));
    },
    get light() {
      return light;
    },
    get meshes() {
      return banded.map((entry) => entry.mesh);
    },
  };
}
