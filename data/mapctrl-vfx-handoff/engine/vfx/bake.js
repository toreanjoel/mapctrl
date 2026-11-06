// Flipbook baker: a small 2D fluid simulation (stable fluids: advection, buoyancy,
// vorticity confinement, pressure projection) run once at start-up, recorded into
// texture atlases. Shipped games bake fire and smoke from a sim (Houdini, EmberGen)
// and color them with a gradient; this does the same in the browser, so the shapes
// have real motion — tongues that tear off and curl, smoke that billows — with no assets.
//
// Each atlas texel: R = density, G = heat (temperature), B = height (smoothed density,
// used for fake normals and for eroding the sprite while it keeps its volume).
//
// bakeFlipbooks() is self-contained (no imports, no closures) so it can run inside a Worker.

export function bakeFlipbooks(opts = {}) {
  let seed = opts.seed ?? 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const vn = (() => {
    const p = new Float32Array(512);
    for (let i = 0; i < 512; i++) p[i] = rnd();
    return (x) => {
      const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
      return p[i & 511] * (1 - u) + p[(i + 1) & 511] * u;
    };
  })();

  function Sim(W, H) {
    const N = (W + 2) * (H + 2);
    const IX = (x, y) => x + 1 + (y + 1) * (W + 2);
    const f = () => new Float32Array(N);
    const s = { W, H, IX, u: f(), v: f(), u0: f(), v0: f(), d: f(), d0: f(), t: f(), t0: f(), p: f(), div: f(), curl: f() };
    const bnd = (b, x) => {
      for (let i = 0; i < W; i++) {
        x[IX(i, -1)] = b === 2 ? -x[IX(i, 0)] : x[IX(i, 0)];
        x[IX(i, H)] = b === 2 ? x[IX(i, H - 1)] : x[IX(i, H - 1)]; // open top
      }
      for (let j = -1; j <= H; j++) {
        x[IX(-1, j)] = b === 1 ? -x[IX(0, j)] : x[IX(0, j)];
        x[IX(W, j)] = b === 1 ? -x[IX(W - 1, j)] : x[IX(W - 1, j)];
      }
    };
    const sample = (x, px, py) => {
      px = Math.max(-0.5, Math.min(W - 0.5, px));
      py = Math.max(-0.5, Math.min(H - 0.5, py));
      const i0 = Math.floor(px), j0 = Math.floor(py), fx = px - i0, fy = py - j0;
      return (x[IX(i0, j0)] * (1 - fx) + x[IX(i0 + 1, j0)] * fx) * (1 - fy) + (x[IX(i0, j0 + 1)] * (1 - fx) + x[IX(i0 + 1, j0 + 1)] * fx) * fy;
    };
    const advect = (b, dst, src, dt) => {
      for (let j = 0; j < H; j++)
        for (let i = 0; i < W; i++) {
          const k = IX(i, j);
          dst[k] = sample(src, i - dt * s.u0[k], j - dt * s.v0[k]);
        }
      bnd(b, dst);
    };
    // expand > 0 makes hot gas push outward (an explosion), which a plain incompressible
    // solve would cancel: the pressure solve aims for divergence = expand * heat instead of 0
    s.project = (iters = 22, expand = 0) => {
      const { u, v, p, div, t } = s;
      for (let j = 0; j < H; j++)
        for (let i = 0; i < W; i++) {
          const k = IX(i, j);
          div[k] = -0.5 * (u[k + 1] - u[k - 1] + v[k + W + 2] - v[k - W - 2]) + 0.5 * expand * t[k];
          p[k] = 0;
        }
      bnd(0, div); bnd(0, p);
      for (let it = 0; it < iters; it++) {
        for (let j = 0; j < H; j++)
          for (let i = 0; i < W; i++) {
            const k = IX(i, j);
            p[k] = (div[k] + p[k - 1] + p[k + 1] + p[k - W - 2] + p[k + W + 2]) * 0.25;
          }
        bnd(0, p);
      }
      for (let j = 0; j < H; j++)
        for (let i = 0; i < W; i++) {
          const k = IX(i, j);
          u[k] -= 0.5 * (p[k + 1] - p[k - 1]);
          v[k] -= 0.5 * (p[k + W + 2] - p[k - W - 2]);
        }
      bnd(1, u); bnd(2, v);
    };
    s.step = ({ buoy = 0.25, weight = 0.02, vort = 0.25, cool = 0.97, fadeD = 0.995, wind = 0, drag = 0.995, expand = 0 }) => {
      const { u, v, d, t, curl } = s;
      // buoyancy (hot gas rises, density sinks a little) and a faint side wind
      for (let j = 0; j < H; j++)
        for (let i = 0; i < W; i++) {
          const k = IX(i, j);
          v[k] += buoy * t[k] - weight * d[k];
          u[k] += wind;
        }
      // vorticity confinement: puts back the small swirls the grid smears out — this is what
      // makes fire tear into licks and smoke roll instead of rising as a soft column
      if (vort > 0) {
        for (let j = 0; j < H; j++)
          for (let i = 0; i < W; i++) {
            const k = IX(i, j);
            curl[k] = 0.5 * (v[k + 1] - v[k - 1] - (u[k + W + 2] - u[k - W - 2]));
          }
        bnd(0, curl);
        for (let j = 0; j < H; j++)
          for (let i = 0; i < W; i++) {
            const k = IX(i, j);
            let nx = 0.5 * (Math.abs(curl[k + 1]) - Math.abs(curl[k - 1]));
            let ny = 0.5 * (Math.abs(curl[k + W + 2]) - Math.abs(curl[k - W - 2]));
            const l = Math.hypot(nx, ny) + 1e-5;
            nx /= l; ny /= l;
            u[k] += vort * ny * curl[k];
            v[k] -= vort * nx * curl[k];
          }
      }
      bnd(1, u); bnd(2, v);
      s.project(22, expand);
      s.u0.set(u); s.v0.set(v);
      advect(1, u, s.u0, 1);
      advect(2, v, s.v0, 1);
      s.project(22, expand);
      s.u0.set(u); s.v0.set(v);
      s.d0.set(d); advect(0, d, s.d0, 1);
      s.t0.set(t); advect(0, t, s.t0, 1);
      for (let k = 0; k < N; k++) {
        d[k] *= fadeD;
        t[k] *= cool;
        u[k] *= drag;
        v[k] *= drag;
      }
    };
    /** add density / heat / velocity in an ellipse (cx, cy, rx, ry), shaped by noise */
    s.source = (cx, cy, rx, ry, { dens = 1, heat = 1, vx = 0, vy = 0, radial = 0, noise = 0, time = 0, swirl = 0 }) => {
      for (let j = Math.max(0, Math.floor(cy - ry)); j < Math.min(H, Math.ceil(cy + ry)); j++)
        for (let i = Math.max(0, Math.floor(cx - rx)); i < Math.min(W, Math.ceil(cx + rx)); i++) {
          const dx = (i - cx) / rx, dy = (j - cy) / ry, r = Math.hypot(dx, dy);
          if (r >= 1) continue;
          let w = 1 - r * r;
          if (noise) w *= Math.max(0, 1 - noise + noise * 2 * vn(i * 0.45 + time * 0.9 + 17) * vn(j * 0.3 - time * 0.6 + 3));
          const k = IX(i, j);
          s.d[k] = Math.max(s.d[k], dens * w);
          s.t[k] = Math.max(s.t[k], heat * w);
          s.u[k] += (vx + radial * dx + swirl * (vn(j * 0.35 + time + 51) - 0.5)) * w;
          s.v[k] += (vy + radial * dy + swirl * (vn(i * 0.35 - time + 77) - 0.5)) * w;
        }
    };
    return s;
  }

  function capture(s, w, h) {
    // resample the sim grid into a frame (bilinear), then a soft blur of density as height
    const out = new Float32Array(w * h * 3);
    const { W, H, IX } = s;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const px = ((x + 0.5) / w) * W - 0.5, py = ((y + 0.5) / h) * H - 0.5;
        const i0 = Math.max(0, Math.min(W - 2, Math.floor(px))), j0 = Math.max(0, Math.min(H - 2, Math.floor(py)));
        const fx = Math.min(1, Math.max(0, px - i0)), fy = Math.min(1, Math.max(0, py - j0));
        const bl = (a) => (a[IX(i0, j0)] * (1 - fx) + a[IX(i0 + 1, j0)] * fx) * (1 - fy) + (a[IX(i0, j0 + 1)] * (1 - fx) + a[IX(i0 + 1, j0 + 1)] * fx) * fy;
        const o = (x + y * w) * 3;
        out[o] = bl(s.d);
        out[o + 1] = bl(s.t);
      }
    // height: two box blurs of density
    const tmp = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) tmp[x + y * w] = out[(x + y * w) * 3];
    const blur = (a, r) => {
      const b = new Float32Array(w * h);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          let sum = 0, n = 0;
          for (let k = -r; k <= r; k++) {
            const xx = x + k;
            if (xx >= 0 && xx < w) { sum += a[xx + y * w]; n++; }
          }
          b[x + y * w] = sum / n;
        }
      const c = new Float32Array(w * h);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          let sum = 0, n = 0;
          for (let k = -r; k <= r; k++) {
            const yy = y + k;
            if (yy >= 0 && yy < h) { sum += b[x + yy * w]; n++; }
          }
          c[x + y * w] = sum / n;
        }
      return c;
    };
    const hgt = blur(blur(tmp, 2), 2);
    for (let i = 0; i < w * h; i++) out[i * 3 + 2] = hgt[i];
    return out;
  }

  function pack(frames, w, h, cols, { gain = [1, 1, 1], edgeFade = 0.08 } = {}) {
    const rows = Math.ceil(frames.length / cols);
    const AW = w * cols, AH = h * rows;
    const data = new Uint8Array(AW * AH * 4);
    // normalise height per atlas so the brightest frame reaches 1
    let hm = 1e-4;
    for (const f of frames) for (let i = 0; i < w * h; i++) hm = Math.max(hm, f[i * 3 + 2]);
    frames.forEach((f, n) => {
      const cx = (n % cols) * w, cy = Math.floor(n / cols) * h;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          // fade a thin border so nothing is clipped hard at the frame edge
          const ex = Math.min(x + 0.5, w - x - 0.5) / (w * edgeFade), ey = Math.min(y + 0.5, h - y - 0.5) / (h * edgeFade);
          const e = Math.min(1, ex, ey);
          const sm = e * e * (3 - 2 * e);
          const i = (x + y * w) * 3, o = ((cx + x) + (cy + y) * AW) * 4;
          data[o] = Math.min(255, Math.max(0, f[i] * gain[0] * sm * 255));
          data[o + 1] = Math.min(255, Math.max(0, f[i + 1] * gain[1] * sm * 255));
          data[o + 2] = Math.min(255, Math.max(0, (f[i + 2] / hm) * gain[2] * sm * 255));
          data[o + 3] = 255;
        }
    });
    return { width: AW, height: AH, cols, rows, frames: frames.length, fw: w, fh: h, data };
  }

  const out = {};
  const F = opts.frames ?? 32;

  // ── Fire, looping: a plume fed from a flickering base. Used for flames that stay
  // (blade, walls, burning ground). The last frames cross-fade into the first so it loops.
  {
    const s = Sim(48, 80);
    const L = 8, steps = 2;
    const feed = (time) => {
      const wob = (vn(time * 0.7 + 40) - 0.5) * 6;
      s.source(24 + wob * 0.4, 6, 11, 5, { dens: 1, heat: 1, vy: 0.9, noise: 0.9, time, swirl: 0.6 });
      // side licks: little tongues fed from both sides that the plume swallows and tears off
      if (vn(time * 1.3 + 9) > 0.55) s.source(17 + wob, 5, 4, 3, { dens: 0.9, heat: 1, vx: 0.5, vy: 1.1, time });
      if (vn(time * 1.1 + 22) > 0.55) s.source(31 + wob, 5, 4, 3, { dens: 0.9, heat: 1, vx: -0.5, vy: 1.1, time });
    };
    const P = { buoy: 0.12, weight: 0.0, vort: 0.3, cool: 0.945, fadeD: 0.96, drag: 0.99, expand: 0.04 };
    let time = 0;
    for (let i = 0; i < 70; i++) { feed((time += 1)); s.step(P); }
    const cap = [];
    for (let n = 0; n < F + L; n++) {
      for (let k = 0; k < steps; k++) { feed((time += 1)); s.step(P); }
      cap.push(capture(s, 48, 80));
    }
    const frames = [];
    for (let i = 0; i < F; i++) {
      if (i >= L) { frames.push(cap[i]); continue; }
      const a = cap[F + i], b = cap[i], k = i / L, m = new Float32Array(a.length);
      for (let j = 0; j < a.length; j++) m[j] = a[j] * (1 - k) + b[j] * k;
      frames.push(m);
    }
    out.fireLoop = pack(frames, 48, 80, 8, { gain: [1.6, 1.25, 1] });
  }

  // ── Fire, one shot: a burst that flares, tears into tongues, cools and leaves smoke.
  // Used for hits and slams — the sim does the whole life of the flame.
  {
    const s = Sim(64, 80);
    const frames = [];
    let time = 0;
    for (let n = 0; n < F; n++) {
      for (let k = 0; k < 2; k++) {
        time += 1;
        if (time < 8) s.source(32, 18, 12, 9, { dens: 1, heat: 1, vy: 0.8, noise: 0.8, swirl: 1.5, time: time * 3 });
        s.step({ buoy: 0.14, weight: 0.0, vort: 0.45, cool: 0.958, fadeD: 0.985, drag: 0.975, expand: time < 12 ? 0.55 : 0.05 });
      }
      frames.push(capture(s, 64, 80));
    }
    out.fireBurst = pack(frames, 64, 80, 8, { gain: [1.4, 1.3, 1] });
  }

  // ── Smoke puff, one shot: a blob pushed outward that billows and rolls.
  // Used for dust, smoke after fire, gas, mist — tinted per element and lit by its height.
  {
    const s = Sim(64, 64);
    const P = { buoy: 0.02, weight: 0, vort: 0.5, cool: 0.9, fadeD: 0.997, drag: 0.97, expand: 0.5 };
    const frames = [];
    let time = 0;
    for (let n = 0; n < F; n++) {
      for (let k = 0; k < 2; k++) {
        time += 1;
        if (time < 5) {
          s.source(32, 30, 8, 8, { dens: 1, heat: 1, noise: 0.5, swirl: 1.2, time: time * 5 });
          for (let b = 0; b < 6; b++) {
            const a = (b / 6) * 6.283 + rnd(), r = 6 + rnd() * 3;
            s.source(32 + Math.cos(a) * r, 30 + Math.sin(a) * r, 4.5, 4.5, { dens: 1, heat: 0.7, swirl: 1.5, time: b * 9 });
          }
        }
        s.step(P);
      }
      frames.push(capture(s, 64, 64));
    }
    out.smoke = pack(frames, 64, 64, 8, { gain: [1.15, 1, 1] });
  }
  return out;
}
