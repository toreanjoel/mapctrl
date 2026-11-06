// What has happened to the ground smoke: how much of it is still standing where, how fast it is
// moving, and where the fluid has carried it from. Plain numbers, no three.js — the check in
// .nullrouter/tools/smoke-check.mjs steps it, and main.js steps it once a frame.
//
// The smoke itself never moves on its own: left alone it is a still volume lying on the floor. This
// grid is how the fight moves it, and it moves it like a fluid, not like jelly. Every cell, a
// quarter metre across over the room and a margin round it, holds four things:
//
//   MASS      how much smoke is standing there, as a multiple of the usual. A push that blows it
//             out of a spot does not delete it — the stamp takes the mass out of its footprint and
//             lays it in a ring just outside, so walking leaves a lane with a ridge along its
//             edges, the way wading through water leaves a wake.
//   VELOCITY  which way that mass is going. It is advected by itself and dies over `damp`, so a
//             shove keeps travelling a moment after the hand has gone.
//   OFFSET    how far the smoke at that spot has been carried, which the pass reads as "sample the
//             volume from back there", so the billows visibly slide with the flow.
//
// Each frame the fields are advected — every cell reads its value from where the fluid at that spot
// came from, a semi-Lagrangian backtrace, stable at any speed — then diffused a little so edges
// smear instead of staying sharp, and only then allowed to relax back towards the room's usual
// cover. That order is the whole point: the smoke moves because it was carried somewhere, not
// because a number was eased towards zero.

import { CFG } from '../config.js';
import { SMOKE_MASS } from './smokePlan.js';

export function createSmokeStir({
  width = CFG.room.width,
  depth = CFG.room.depth,
  margin = CFG.smoke?.stir?.margin ?? 4,
  cell = CFG.smoke?.stir?.cell ?? 0.25,
} = {}) {
  const minX = -width / 2 - margin;
  const minZ = -depth / 2 - margin;
  const cols = Math.max(4, Math.ceil((width + margin * 2) / cell));
  const rows = Math.max(4, Math.ceil((depth + margin * 2) / cell));
  const size = cols * rows;
  // Mass starts at 1 everywhere: the room's usual cover, whatever the density slider says.
  const dens = new Float32Array(size).fill(1);
  const vx = new Float32Array(size);
  const vz = new Float32Array(size);
  const ox = new Float32Array(size);
  const oz = new Float32Array(size);
  const swap = new Float32Array(size);
  const scratch = new Float32Array(size);
  const texels = new Uint8Array(size * 4);
  let active = false;

  const settings = () => CFG.smoke?.stir ?? {};
  // How far the smoke can be carried, in metres: the pass decodes the offset against the same number.
  const reach = () => Math.max(0.5, Number(settings().reach) || 3);

  // A value read out of a grid at a fractional cell coordinate, the way the texture filters it.
  // Outside the grid the border value is returned, so smoke flows in from the margin and the edge
  // of the box is never a wall.
  function bilinear(field, px, pz, border) {
    if (px < 0 || pz < 0 || px > cols - 1 || pz > rows - 1) return border;
    const c0 = Math.floor(px);
    const r0 = Math.floor(pz);
    const c1 = Math.min(cols - 1, c0 + 1);
    const r1 = Math.min(rows - 1, r0 + 1);
    const u = px - c0;
    const v = pz - r0;
    const a = field[r0 * cols + c0];
    const b = field[r0 * cols + c1];
    const c = field[r1 * cols + c0];
    const d = field[r1 * cols + c1];
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  }

  // One semi-Lagrangian step: every cell takes the value the fluid had a moment ago at the place
  // that fluid has just come from. Writing into `out` and swapping keeps it from reading its own
  // half-updated neighbours, which is what makes it stable however fast the smoke is going.
  function advect(field, out, border) {
    const k = dtStep / cell;
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const i = row * cols + col;
        out[i] = bilinear(field, col - vx[i] * k, row - vz[i] * k, border);
      }
    }
  }

  // A stamp: every cell inside `radius` of (x, z) is pushed. `out` pushes away from the centre,
  // `swirl` round it, (alongX, alongZ) one way for all of them, and `clear` blows that much of the
  // smoke out of the footprint and lays it in a ring just outside. Both fall off as (1 - d / r)²,
  // so a stamp has a soft edge and no ring at its rim.
  function stamp({ x, z, radius = 1, out = 0, swirl = 0, alongX = 0, alongZ = 0, clear = 0 }) {
    const r = Math.max(cell, radius);
    const c0 = Math.max(0, Math.floor((x - r - minX) / cell));
    const c1 = Math.min(cols - 1, Math.ceil((x + r - minX) / cell));
    const r0 = Math.max(0, Math.floor((z - r - minZ) / cell));
    const r1 = Math.min(rows - 1, Math.ceil((z + r - minZ) / cell));
    let taken = 0;
    for (let row = r0; row <= r1; row += 1) {
      const cz = minZ + (row + 0.5) * cell;
      for (let col = c0; col <= c1; col += 1) {
        const cx = minX + (col + 0.5) * cell;
        const dx = cx - x;
        const dz = cz - z;
        const d = Math.hypot(dx, dz);
        if (d >= r) continue;
        const f = (1 - d / r) * (1 - d / r);
        const nx = d > 1e-4 ? dx / d : 0;
        const nz = d > 1e-4 ? dz / d : 0;
        const i = row * cols + col;
        vx[i] += (nx * out - nz * swirl + alongX) * f;
        vz[i] += (nz * out + nx * swirl + alongZ) * f;
        if (clear > 0) {
          // Taken, not deleted: the loop below puts it back down on the rim.
          const take = Math.min(dens[i], dens[i] * clear * f);
          dens[i] -= take;
          taken += take;
        }
      }
    }
    // The mass goes into a ring just outside the footprint: a body wading through smoke shoves it
    // aside and it piles up along the edge of the hole rather than vanishing.
    if (taken > 1e-6) {
      const inner = r * 1.05;
      const outer = r * 1.75;
      const b0 = Math.max(0, Math.floor((x - outer - minX) / cell));
      const b1 = Math.min(cols - 1, Math.ceil((x + outer - minX) / cell));
      const q0 = Math.max(0, Math.floor((z - outer - minZ) / cell));
      const q1 = Math.min(rows - 1, Math.ceil((z + outer - minZ) / cell));
      let total = 0;
      for (let row = q0; row <= q1; row += 1) {
        const cz = minZ + (row + 0.5) * cell;
        for (let col = b0; col <= b1; col += 1) {
          const cx = minX + (col + 0.5) * cell;
          const d = Math.hypot(cx - x, cz - z);
          if (d <= inner || d >= outer) continue;
          const t = (d - inner) / (outer - inner);
          total += Math.sin(Math.PI * t);
        }
      }
      if (total > 1e-6) {
        for (let row = q0; row <= q1; row += 1) {
          const cz = minZ + (row + 0.5) * cell;
          for (let col = b0; col <= b1; col += 1) {
            const cx = minX + (col + 0.5) * cell;
            const d = Math.hypot(cx - x, cz - z);
            if (d <= inner || d >= outer) continue;
            const t = (d - inner) / (outer - inner);
            const i = row * cols + col;
            dens[i] = Math.min(SMOKE_MASS, dens[i] + (taken * Math.sin(Math.PI * t)) / total);
          }
        }
      }
    }
    active = true;
  }

  // A line of stamps from one point to another, so something fast through the smoke cuts a whole lane
  // and not a dotted one.
  function line({ ax, az, bx, bz, radius = 0.4, drag = 0, clear = 0 }) {
    const length = Math.hypot(bx - ax, bz - az);
    if (length < 1e-4) return;
    const dirX = (bx - ax) / length;
    const dirZ = (bz - az) / length;
    const count = Math.max(1, Math.ceil(length / (radius * 0.6)));
    for (let k = 0; k <= count; k += 1) {
      const t = k / count;
      stamp({
        x: ax + (bx - ax) * t,
        z: az + (bz - az) * t,
        radius,
        out: drag * 0.35,
        alongX: dirX * drag,
        alongZ: dirZ * drag,
        // Neighbouring stamps overlap by four tenths, so each one clears half: the lane comes out at `clear`.
        clear: clear * 0.5,
      });
    }
  }

  // One four-neighbour blur pass, so every stamp's edge smears into its surroundings.
  function diffuse(field, amount) {
    if (amount <= 0) return;
    scratch.set(field);
    for (let row = 1; row < rows - 1; row += 1) {
      for (let col = 1; col < cols - 1; col += 1) {
        const i = row * cols + col;
        const mean = (scratch[i - 1] + scratch[i + 1] + scratch[i - cols] + scratch[i + cols]) * 0.25;
        field[i] += (mean - scratch[i]) * amount;
      }
    }
  }

  let dtStep = 0;

  // The grid moves. The order matters and is the whole feel of it:
  //   1. the velocity carries itself, so a shove keeps going after the hand has left
  //   2. it is slowed by drag and smeared by viscosity, so it is thick, not springy
  //   3. the mass is carried by that velocity and smeared, so lanes fill from their edges
  //   4. only then does anything relax home: the offset eases back over `settle`, and the mass
  //      creeps back to the room's usual cover over `refill` — slowly, so what a fight blows away
  //      stays gone for a good while.
  function update(dt) {
    if (!active || dt <= 0) return;
    const cfg = settings();
    dtStep = Math.min(0.1, dt);
    const drag = Math.exp(-Math.max(0, Number(cfg.damp) || 3) * dt);
    const settle = Math.exp(-Math.max(0, Number(cfg.settle) || 0.3) * dt);
    const refill = Math.exp(-Math.max(0, Number(cfg.refill) || 0.45) * dt);
    const viscosity = Math.min(0.5, Math.max(0, Number(cfg.viscosity) ?? 0.8) * dt);
    const blur = Math.min(0.5, Math.max(0, Number(cfg.blur) ?? 2.5) * dt);
    const limit = reach();

    // 1. velocity advects itself, then drag and viscosity
    advect(vx, swap, 0);
    vx.set(swap);
    advect(vz, swap, 0);
    vz.set(swap);
    for (let i = 0; i < size; i += 1) {
      vx[i] *= drag;
      vz[i] *= drag;
    }
    diffuse(vx, viscosity);
    diffuse(vz, viscosity);

    // 3. the mass is carried by the velocity, smeared, and only then relaxed towards 1
    advect(dens, swap, 1);
    dens.set(swap);
    diffuse(dens, blur);
    let moving = false;
    for (let i = 0; i < size; i += 1) {
      dens[i] = Math.min(SMOKE_MASS, Math.max(0, 1 + (dens[i] - 1) * refill));
      // 4. the carried smoke eases home and the offset is held to its reach
      ox[i] = (ox[i] + vx[i] * dt) * settle;
      oz[i] = (oz[i] + vz[i] * dt) * settle;
      const length = Math.hypot(ox[i], oz[i]);
      if (length > limit) {
        ox[i] *= limit / length;
        oz[i] *= limit / length;
      }
      if (
        !moving &&
        (Math.abs(vx[i]) + Math.abs(vz[i]) > 1e-3 ||
          Math.abs(ox[i]) + Math.abs(oz[i]) > 1e-3 ||
          Math.abs(dens[i] - 1) > 1e-3)
      ) {
        moving = true;
      }
    }
    active = moving;
  }

  // The grid as RGBA bytes for the pass: offset x and z around a half, mass in blue.
  function pack() {
    const limit = reach();
    for (let i = 0; i < size; i += 1) {
      const at = i * 4;
      texels[at] = Math.round(Math.min(1, Math.max(0, (ox[i] / limit) * 0.5 + 0.5)) * 255);
      texels[at + 1] = Math.round(Math.min(1, Math.max(0, (oz[i] / limit) * 0.5 + 0.5)) * 255);
      texels[at + 2] = Math.round(Math.min(1, Math.max(0, dens[i] / SMOKE_MASS)) * 255);
      texels[at + 3] = 255;
    }
    return texels;
  }

  // The grid at a world point, bilinear like the texture: for the check, and for anything that
  // wants to know how much smoke a spot still has and where it came from.
  function sample(x, z) {
    const fx = Math.min(cols - 1.001, Math.max(0, (x - minX) / cell - 0.5));
    const fz = Math.min(rows - 1.001, Math.max(0, (z - minZ) / cell - 0.5));
    const c = Math.floor(fx);
    const r = Math.floor(fz);
    const u = fx - c;
    const v = fz - r;
    const at = (field) => {
      const i = r * cols + c;
      const top = field[i] * (1 - u) + field[i + 1] * u;
      const bottom = field[i + cols] * (1 - u) + field[i + cols + 1] * u;
      return top * (1 - v) + bottom * v;
    };
    return { x: at(ox), z: at(oz), dens: at(dens) };
  }

  return {
    stamp,
    line,
    update,
    pack,
    sample,
    cols,
    rows,
    // Where the grid lies in the world, as the pass maps it: min x, min z, width, depth.
    box: [minX, minZ, cols * cell, rows * cell],
    get reach() {
      return reach();
    },
    get active() {
      return active;
    },
  };
}

// The one grid the page shares: the hero and the blade stamp into it, and the atmosphere pass uploads it.
// Built on first use, after the saved settings are restored.
let shared = null;
export function smokeStir() {
  if (!shared) shared = createSmokeStir();
  return shared;
}

// A body moving through the smoke at (vx, vz) metres a second: it shoves the smoke ahead and aside,
// drags some along behind, and its own volume keeps a hole round it that a walk turns into a lane.
// Forces, so they scale with dt. `scale` is CFG.smoke.stir.walk.
export function stirWalk(stir, { x, z, vx, vz, dt, scale = 1 }) {
  if (scale <= 0 || dt <= 0) return;
  const speed = Math.hypot(vx, vz);
  const moving = Math.min(1, speed / 3);
  stir.stamp({
    x,
    z,
    radius: 0.8 + 0.7 * moving,
    out: 4 * speed * scale * dt,
    alongX: vx * 4 * scale * dt,
    alongZ: vz * 4 * scale * dt,
    // A walk leaves a clear lane behind it; the mass it shoves aside rides along the edge of that
    // lane, and the slow refill is what closes it again.
    clear: (1 - Math.exp(-(1.2 + 9 * moving) * dt)) * Math.min(1, scale),
  });
}

// A cut through the smoke: the arc in front of the body (its `radius` in metres and `arc` in degrees, as
// the move's hitbox) is blown outward from the body, and the middle of it cleared, in one go at the
// move's active frame. Stamped as a fan of discs along the arc, so a narrow cut leaves a wedge and the
// spin a ring. `scale` is CFG.smoke.stir.slash.
export function stirSlash(stir, { x, z, facing, radius, arc, strength = 1, scale = 1 }) {
  if (scale <= 0 || radius <= 0) return;
  const span = (Math.min(360, arc) * Math.PI) / 180;
  const count = Math.max(1, Math.round(span / 0.45));
  const reach = radius * 0.6;
  for (let i = 0; i < count; i += 1) {
    const a = facing + (count === 1 ? 0 : (i / (count - 1) - 0.5) * span);
    const dx = Math.sin(a);
    const dz = Math.cos(a);
    stir.stamp({
      x: x + dx * reach,
      z: z + dz * reach,
      radius: radius * 0.55,
      out: 0.9 * strength * scale,
      alongX: dx * 1.6 * strength * scale,
      alongZ: dz * 1.6 * strength * scale,
      clear: Math.min(1, 0.45 * strength * scale),
    });
  }
}

// A well on the floor (a black hole, a void's aftermath): the smoke turns round (x, z) and is drawn in,
// a force held every frame for as long as the well is open. `spin` and `pull` are metres a second at
// full strength; the inward pull carries the room's own mass in, so the cover thins round the rim and
// piles up turning in the middle — the same smoke the floor is made of, spiralling, not new puffs.
// Forces, so they scale with dt. `scale` is CFG.smoke.stir.slash.
export function stirVortex(stir, { x, z, radius = 3, spin = 3, pull = 1.5, dt, scale = 1 }) {
  if (scale <= 0 || dt <= 0 || radius <= 0) return;
  const k = scale * dt * 4;
  stir.stamp({ x, z, radius, out: -pull * k, swirl: spin * k });
  // Advection alone keeps an even cover even (nothing piles up in a converging flow), so the middle is
  // swallowed outright: an eye a third of the well across, its smoke laid on a turning wall round it.
  const eat = 1 - Math.exp(-0.9 * Math.abs(pull) * Math.min(1, scale) * dt);
  if (eat > 0) stir.stamp({ x, z, radius: radius * 0.35, clear: eat });
}

// A blow landing on the ground: ONE disc at the point, every cell in it shoved straight out from the
// centre, and a little of the middle taken and laid on the rim. Where a slash is a fan of stamps along
// the arc it sweeps, this is the turf giving under a body — a ring, not a direction — so one stamp is
// the whole shape and it costs what a footstep costs. Radial, not per-stamp, so the smoke leaves the
// point that was struck instead of the rim.
export function stirImpact(stir, { x, z, radius = 2, strength = 1, scale = 1 }) {
  if (scale <= 0 || radius <= 0) return;
  const force = Math.max(0, strength) * scale;
  if (force <= 0) return;
  stir.stamp({
    x,
    z,
    radius,
    out: 1.1 * force,
    clear: Math.min(1, 0.3 * force),
  });
}
