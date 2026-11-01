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

export function createSmear({ scene, look, dust = null, weight = () => 1, tip = null, cfg = null }) {
  const rules = () => cfg ?? CFG.vfx?.smear ?? {};

  // One mesh per band: flat, untextured, unlit, opaque, no depth write. Drawn late among the opaque geometry so it
  // sits over the body without being sorted as glass. Each band is nudged a hair in front of the one behind it
  // (polygon offset, plus a millimetre of height in the writer) so three overlapping ribbons never share a depth:
  // sharing one is what made the edges crawl.
  const banded = SMEAR_BANDS.map((band, i) => {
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
      polygonOffset: true,
      polygonOffsetFactor: 2 - i,
      polygonOffsetUnits: 2 - i,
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

  // One read of the blade tip in world space, or null when it cannot be read: no blade yet (the model loads
  // asynchronously), or `tip` switched off. The smear asks once at the start of a cut to decide what it draws,
  // then once a frame while that cut runs.
  function readTip() {
    if (rules().tip === false || typeof tip !== 'function') return null;
    const read = tip();
    if (!Array.isArray(read) || read.length < 3) return null;
    const point = [Number(read[0]), Number(read[1]), Number(read[2])];
    return point.every((value) => Number.isFinite(value)) ? point : null;
  }

  // A cut begins: the fallback path is fixed here, from the move's own reach and arc, so the head can lead it if
  // the blade cannot be read. The blade's own tip is sampled as the cut runs (see update) and takes over the
  // moment there is enough of it to draw.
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
    const spacing = Number(rule.spacing ?? 0.04);
    const path = resamplePath(pathFor(options), spacing);
    // Whether this cut is drawn from the blade's own pose or from the move's arc is settled once, here, and
    // never changes inside the swing: switching source halfway through showed as a band jumping to the other
    // side of the body, which is the artefact this decides against. A blade that cannot be read yet (a model
    // still loading) settles the whole swing on the arc.
    const first = readTip();
    swing = {
      t: 0,
      // The fallback path: where the move reaches, from its own hitbox.
      fallback: path,
      // Where the blade tip has actually been since the active frame, in world space, in the order it went, each
      // read stamped with the swing's own clock so the trail can drain by age rather than by a timer.
      samples: first ? [{ p: first, t: 0 }] : [],
      byTip: Boolean(first),
      // The path being drawn, and its length: the blade's own sweep, or the move's arc when the blade cannot be
      // read. Null while a live blade has not moved yet (a guard held into a cut), so nothing is drawn across
      // the body before the sword actually goes anywhere.
      drawn: first ? null : path,
      drawnLength: first ? 0 : pathLength(path),
      origin: [options.x, Number(spec.y ?? 0) + options.height * 0.55, options.z],
      swingMs: Math.max(30, Number(spec.swingMs ?? rule.swingMs ?? 160)),
      trail: Math.max(0, Number(rule.trail ?? 0.6)),
      ease: rule.ease ?? 'out',
      width: Math.max(0, Number(rule.width ?? 0.8)) * (0.85 + 0.15 * Math.min(2, Math.max(0, Number(spec.strength ?? 1)))),
      spacing: Math.max(0.01, spacing),
      // How close two reads of the tip must be before one is dropped (the guard's own tremor) and how far apart
      // they may be before the blade has been cut to another pose (the path starts again).
      minStep: Math.max(0.001, Number(rule.tipStep ?? 0.02)),
      maxJump: Math.max(0.5, Number(rule.tipJump ?? 4)),
      // How far apart the filled-in points of a fast sweep are: a strike crosses its arc in two ticks, and the
      // ribbon needs points along that crossing to be a swipe rather than one straight chord.
      fill: Math.max(0.02, Number(rule.tipFill ?? 0.12)),
      // A step this big before the swing has laid any path down is the body changing pose (the guard letting go),
      // so the path starts there instead of drawing a stroke across the body.
      jumpOff: Math.max(0.1, Number(rule.tipJumpOff ?? 0.5)),
      // How long one swept point stays in the trail, and the longest a single cut's smear may live at all.
      life: Math.max(20, Number(rule.lifeMs ?? 190)),
      // Whether this cut has had a trail to draw yet (a swing whose trail has drained is finished, one that has
      // not started yet is still waiting on the blade), and whether the blade has turned for home and the swipe
      // is closed to further reads.
      drew: false,
      closed: false,
      // The last raw read of the tip and the direction it was going, kept apart from the filled-in points: the
      // turn for home is judged on the real reads, never on the fill.
      read: first,
      dir: null,
      maxMs: Math.max(100, Number(rule.maxMs ?? 700)),
      smokeAt: 0,
    };
    return true;
  }

  // The blade tip's own path through the cut, kept as reads stamped with the swing clock. The trail is whatever
  // the tip has swept in the last `life` milliseconds, so it begins on the first frame the sword moves — however
  // few ticks the move counts as active — keeps trailing after the blade stops, and thins to nothing on its own.
  // Two rules keep it a swipe and not a scribble: a read within `minStep` of the last is the same pose (a guard's
  // tremor, a clip that has slowed), so it is dropped; and a read that turns back on the way the tip was going is
  // the arm coming home at the end of the swing, so nothing after it is taken.
  function sampleTip() {
    if (!swing.byTip) return;
    const samples = swing.samples;
    const point = swing.closed ? null : readTip();
    if (point) {
      const read = swing.read;
      if (!read) {
        swing.read = point;
        samples.push({ p: point, t: swing.t });
      } else {
        const dx = point[0] - read[0];
        const dy = point[1] - read[1];
        const dz = point[2] - read[2];
        const step = Math.hypot(dx, dy, dz);
        if (step > swing.maxJump) {
          // A jump too big for any swing: the clip was cut to another pose, so the path starts again from there.
          samples.length = 0;
          samples.push({ p: point, t: swing.t });
          swing.dir = null;
          swing.read = point;
        } else if (step >= swing.minStep) {
          const dir = [dx / step, dy / step, dz / step];
          const turn = swing.dir
            ? dir[0] * swing.dir[0] + dir[1] * swing.dir[1] + dir[2] * swing.dir[2]
            : 1;
          const last = samples[samples.length - 1] ?? { p: read, t: swing.t };
          if (turn < -0.35 && pathLength(samples.map((sample) => sample.p)) > 0.4) {
            // The arm coming home once the cut is done is not a second swipe.
            swing.closed = true;
          } else if (step > swing.jumpOff && samples.length <= 1) {
            // A pose jump before the swing has laid any path down — the guard letting go into a cut — is where
            // the swipe starts, not a stroke to be drawn across the body.
            samples.length = 0;
            samples.push({ p: point, t: swing.t });
          } else {
            // A strike is squeezed into two ticks, so the tip can cross a metre and more between one read and the
            // next. The space between the two is filled in rather than dropped: it is the swipe.
            const parts = Math.max(1, Math.ceil(step / swing.fill));
            for (let i = 1; i <= parts; i += 1) {
              const k = i / parts;
              samples.push({
                p: [
                  read[0] + (point[0] - read[0]) * k,
                  read[1] + (point[1] - read[1]) * k,
                  read[2] + (point[2] - read[2]) * k,
                ],
                t: last.t + (swing.t - last.t) * k,
              });
            }
          }
          swing.dir = dir;
          swing.read = point;
        }
      }
    }
    while (samples.length && swing.t - samples[0].t > swing.life) samples.shift();
    if (samples.length >= 2) {
      swing.drawn = resamplePath(samples.map((sample) => sample.p), swing.spacing);
      swing.drawnLength = pathLength(swing.drawn);
      swing.drew = true;
    } else {
      swing.drawn = null;
      swing.drawnLength = 0;
    }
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

  function writeBand(entry, ribbons, lift = 0) {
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
        position[k + 1] = outer[1] + lift;
        position[k + 2] = outer[2];
        position[k + 3] = inner[0];
        position[k + 4] = inner[1] + lift;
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
    sampleTip();
    // Two clocks. A blade that can be read draws its own trail: the whole of what it has swept inside `life`,
    // so the head is the tip and the tail drains behind it by age. A cut with no blade to read (a model still
    // loading) sweeps the move's arc on the clock instead, head ahead and tail lagging by `trail`.
    let head = 0;
    let tail = 0;
    let length = swing.drawnLength;
    let moving = false;
    let done = false;
    if (swing.byTip) {
      const last = swing.samples[swing.samples.length - 1];
      head = length;
      tail = 0;
      moving = Boolean(last) && swing.t - last.t < 60;
      // A cut is over once its trail has drained and the blade has stopped, or at the cap.
      done = swing.t > swing.maxMs || (swing.drew && !swing.drawn);
    } else {
      const progress = smearProgress(
        swing.t,
        swing.swingMs,
        { trail: swing.trail, ease: swing.ease },
        1,
      );
      head = progress.head * length;
      tail = progress.tail * length;
      moving = progress.head < 1 - 1e-3;
      done = progress.done;
    }
    if (done) {
      swing = null;
      hide();
      if (!hitFlash) {
        light.intensity = 0;
        light.visible = false;
      }
      return;
    }
    // A blade that has not moved yet has nothing to draw: wait for it rather than painting a band across the
    // body from the arc it is not using.
    if (!swing.drawn || !(length > 0)) {
      hide();
      if (!hitFlash) {
        light.intensity = 0;
        light.visible = false;
      }
      return;
    }

    const geo = buildSmear(swing.drawn, head, tail, {
      width: swing.width,
      origin: swing.origin,
      edgeLift: [Number(rule.edgeLift ?? 0.12), Number(rule.dropIn ?? 0.27)],
      trail: swing.trail,
    });

    // Back to front: deep (with its broken tail), then main, then the blade's edge.
    // Each band a hair above the one behind it as well as polygon-offset, so three ribbons lying on the same
    // plane never fight over a depth and the edges stay crisp after the pixel pass.
    const lift = Math.max(0, Number(rule.bandLift ?? 0));
    for (let i = 0; i < banded.length; i += 1) {
      writeBand(banded[i], geo.ribbons.filter((r) => r.band === banded[i].band), lift * i);
    }
    writeArcs(geo);

    // The light rides the head only while the head is still moving.
    if (rule.light?.enabled !== false) {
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
    if (dust && smoke.enabled !== false && swing.smokeAt >= every && moving) {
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
    // The path being drawn this swing (the blade's own, or the move's arc when the blade cannot be read), and
    // which of the two it is. A check reads these; nothing in the game does.
    get path() {
      return swing ? swing.drawn : null;
    },
    get byTip() {
      return Boolean(swing?.byTip);
    },
  };
}
