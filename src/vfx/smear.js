// The smear a cut leaves: three flat bands swept along the blade tip's path, in the build's own colours, with the
// head of the sweep carrying a real light and the ground smoke tinted towards it.
//
// The colour is never this file's: it is built from the body's look (vfx/slashRamp.js reading vfx/look.js), so a
// body that draws a card cuts in the new blend a 0.15 s fade later, with nothing rebuilt and no material re-made.
// The geometry is vfx/slashSmear.js, which knows no colours at all.
//
// One instance per body. Three meshes live for the life of the body and are refilled, and so does the one point
// light. Nothing is allocated per frame or per swing.

import * as THREE from 'three';
import { CFG } from '../config.js';
import { mixColour } from '../cards/colour.js';
import { buildSlashRamp, lerpRamp } from './slashRamp.js';
import { buildSmear, pathFor, pathFromKeys, pathLength, resamplePath, smearProgress } from './slashSmear.js';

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
    // Additive: the three bands are light laid over the scene and over each other, so where main and core overlap
    // deep the blade's edge burns brightest in the hand's own colour, and nothing behind the band is painted out.
    const additive = rules().blend !== 'opaque';
    const material = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      side: THREE.DoubleSide,
      depthWrite: false,
      transparent: additive,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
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

  // One light, moved to the head while it sweeps and to the contact point when a cut lands. A cut brightens the
  // room rather than painting a round sprite on it.
  const light = new THREE.PointLight('#ffffff', 0, 6, 2);
  light.visible = false;
  scene.add(light);

  let swing = null;
  let hitFlash = null;
  // Where the blade tip has been over the last few frames, swing or not. A cut's active frame comes after most of
  // the sweep (the clips are squeezed into a 5-tick startup), so a smear that only starts reading the tip then
  // shows the last stretch of the swing. On start the trail is seeded from here, so it begins where the sword
  // began to move.
  const history = [];
  let clock = 0;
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
      // Which way the fallback arc runs round the body: 1 the way the light cuts go (measured off their clips),
      // -1 the other. A move sets its own (`smear.sweep` in its config).
      dir: Number(spec.sweep ?? rule.arcDir ?? 1) < 0 ? -1 : 1,
    };
    const spacing = Number(rule.spacing ?? 0.04);
    // The move's own measured blade path when it has one, else the arc from its hitbox.
    const keyed = Array.isArray(spec.keys) && spec.keys.length >= 2
      ? pathFromKeys({ x: options.x, y: Number(spec.y ?? 0), z: options.z, facing: options.facing, keys: spec.keys, reach: options.reach })
      : null;
    const path = resamplePath(keyed ?? pathFor(options), spacing);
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
      samples: [],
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
      // How long one swept point stays in the trail, and the longest a single cut's smear may live at all.
      life: Math.max(20, Number(rule.lifeMs ?? 190)),
      // The longest arc a single swipe may show, in metres, measured back from the blade. Without it a compressed
      // clip lays a band clear across the room and the cut reads as a wall instead of a stroke.
      maxLength: Math.max(0.2, Number(rule.maxLength ?? 2.6)),
      // Whether this cut has had a trail to draw yet (a swing whose trail has drained is finished, one that has
      // not started yet is still waiting on the blade), and whether the blade has turned for home and the swipe
      // is closed to further reads.
      drew: false,
      closed: false,
      // The last raw read of the tip and the direction it was going, kept apart from the filled-in points: the
      // turn for home is judged on the real reads, never on the fill.
      read: null,
      dir: null,
      runs: 0,
      followMs: Math.max(0, Number(rule.followMs ?? 110)),
      jumpOff: Math.max(0.1, Number(rule.tipJumpOff ?? 0.5)),
      maxMs: Math.max(100, Number(rule.maxMs ?? 700)),
      smokeAt: 0,
    };
    if (first) {
      // The sweep that ran before the active frame, oldest first, on the swing's own clock (negative times).
      const lead = Math.max(0, Number(rule.leadMs ?? 120));
      for (const entry of history) if (clock - entry.t <= lead) take(entry.p, entry.t - clock);
      take(first, 0);
    }
    return true;
  }

  // One read of the tip into the swing's trail. A read within `minStep` of the last is the same pose (a guard's
  // tremor) and is dropped; a read that turns back after the swipe has laid down some path is the arm coming home
  // and closes the swipe; a read further than `maxJump` is the clip cut to another pose and starts the path again.
  // Anything else is the swipe, and the gap since the last read is filled in: a strike crosses a metre and more
  // in one tick.
  function take(point, t) {
    const samples = swing.samples;
    const read = swing.read;
    if (!read) {
      swing.read = point;
      samples.push({ p: point, t });
      return;
    }
    const dx = point[0] - read[0];
    const dy = point[1] - read[1];
    const dz = point[2] - read[2];
    const step = Math.hypot(dx, dy, dz);
    if (step > swing.maxJump) {
      samples.length = 0;
      samples.push({ p: point, t });
      swing.dir = null;
      swing.read = point;
      swing.runs = 0;
      return;
    }
    if (step < swing.minStep) return;
    if (step > swing.jumpOff && swing.runs === 0 && samples.length <= 1) {
      // A big jump out of a still pose (the guard let go into a cut) is where the swipe starts, not a stroke
      // across the body. A strike whose wind-up is in the lead-in has already moved, so it is never cut here.
      samples.length = 0;
      samples.push({ p: point, t });
      swing.read = point;
      swing.dir = null;
      swing.runs = 1;
      return;
    }
    const dir = [dx / step, dy / step, dz / step];
    const turn = swing.dir ? dir[0] * swing.dir[0] + dir[1] * swing.dir[1] + dir[2] * swing.dir[2] : 1;
    if (turn < -0.35) {
      if (t >= 0 && swing.runs >= 2 && pathLength(samples.map((sample) => sample.p)) > 0.4) {
        // The arm coming home once the cut is done is not a second swipe.
        swing.closed = true;
        return;
      }
      // A turn before the active frame is the wind-up drawing back, and a turn after a single read is a pose
      // change (the guard letting go): either way the swipe starts where the blade turned.
      samples.length = 0;
      samples.push({ p: read, t });
      swing.runs = 0;
    }
    swing.runs = (swing.runs ?? 0) + 1;
    const last = samples[samples.length - 1] ?? { p: read, t };
    const parts = Math.max(1, Math.ceil(step / swing.fill));
    for (let i = 1; i <= parts; i += 1) {
      const k = i / parts;
      samples.push({
        p: [read[0] + dx * k, read[1] + dy * k, read[2] + dz * k],
        t: last.t + (t - last.t) * k,
      });
    }
    swing.dir = dir;
    swing.read = point;
  }

  // The blade tip's own path through the cut: whatever the tip has swept in the last `life` milliseconds (seeded
  // with the sweep before the active frame), so the head is always the blade, the trail keeps on after the blade
  // stops, and it thins to nothing on its own.
  function sampleTip(point) {
    if (!swing.byTip) return;
    const samples = swing.samples;
    // The swipe is the strike: reads stop `followMs` after the active frame, so the arm's slow way home (which
    // curves back too gently to trip the turn rule) is not drawn as a second swipe going the other way.
    if (swing.t > swing.followMs) swing.closed = true;
    if (point && !swing.closed) take(point, swing.t);
    while (samples.length && swing.t - samples[0].t > swing.life) samples.shift();
    // Age alone is not enough: the clips are compressed, so in `life` milliseconds the tip can sweep most of the
    // room. The band is cut back to `maxLength` of arc measured from the head, so what is drawn is a swipe at the
    // blade rather than a wall across the floor, and the head is always the tip wherever the trail has been cut.
    let swept = 0;
    for (let i = samples.length - 1; i > 0; i -= 1) {
      const a = samples[i].p;
      const b = samples[i - 1].p;
      swept += Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      if (swept > swing.maxLength) {
        samples.splice(0, i);
        break;
      }
    }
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

  function hide() {
    for (const entry of banded) entry.mesh.visible = false;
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
    const additive = rule.blend !== 'opaque';
    banded.forEach((entry, i) => {
      const material = entry.material;
      material.color.set([ramp.deep, ramp.main, ramp.core][i]);
      material.opacity = opacity;
      const blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
      if (material.blending !== blending) {
        material.blending = blending;
        material.transparent = additive;
        material.needsUpdate = true;
      }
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

    // The tip is read once a frame, swing or not, into the short history a cut is seeded from.
    clock += Math.max(0, dt) * 1000;
    const point = readTip();
    if (point) {
      history.push({ p: point, t: clock });
      const keep = Math.max(0, Number(rule.leadMs ?? 120)) + 40;
      while (history.length && clock - history[0].t > keep) history.shift();
    } else {
      history.length = 0;
    }

    if (!swing) {
      hide();
      return;
    }

    swing.t += Math.max(0, dt) * 1000;
    sampleTip(point);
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
