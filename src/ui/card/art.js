// Card art. Either the player's own image (through the anime filter), or a procedurally painted placeholder:
// a dark, smoky backdrop in the card's hue, a vague silhouette lit from behind by the card's light, motes,
// painterly brush texture and grain. Generated once per card into a data URL and cached.
import { toOklch, oklchRgb } from './colour.js';

export const ART_W = 480, ART_H = 672; // 5:7, covers the inspect card at 1.33x

const artCache = new Map();
const userArt = new Map(); // id -> HTMLImageElement
const userArtCache = new Map();

function hash(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let s = seed || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

// value noise + fbm
function makeNoise(seed) {
  const N = 256, perm = new Uint8Array(N * 2), r = rng(seed), val = new Float32Array(N);
  for (let i = 0; i < N; i++) { perm[i] = i; val[i] = r(); }
  for (let i = N - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < N; i++) perm[i + N] = perm[i];
  const sm = (t) => t * t * (3 - 2 * t);
  const at = (x, y) => val[perm[(perm[x & 255] + y) & 511]];
  const n2 = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = sm(xf), v = sm(yf);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  return (x, y, oct = 5) => { let s = 0, a = 0.5, f = 1, t = 0; for (let i = 0; i < oct; i++) { s += a * n2(x * f, y * f); t += a; a *= 0.5; f *= 2.03; } return s / t; };
}

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const rgba = (rgb, a = 1) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;

/** The silhouette each card is painted around. All in unit coords (x 0..1 of width, y 0..1 of height). */
const SUBJECT = {
  heavyedge: 'cleaver', quickhand: 'knife', ironhide: 'pauldron', vigor: 'pod', fleetfoot: 'wisp',
  keeneye: 'lens', glassblade: 'blade', momentum: 'wheel', secondwind: 'feather', thorns: 'bramble',
  laststand: 'shield', riposte: 'crossed', ember: 'blade', frost: 'shards', storm: 'rod', venom: 'vial',
  umbra: 'crescent', radiance: 'altar', dune: 'hourglass', gale: 'spiral',
};

function drawSubject(kind, m, d, R, W, H) {
  // m: mask ctx (silhouette, filled black). d: detail ctx (light strokes in the card's light).
  const X = (x) => x * W, Y = (y) => y * H, j = (a) => (R() - 0.5) * a;
  const poly = (pts) => { m.beginPath(); pts.forEach(([x, y], i) => (i ? m.lineTo(X(x), Y(y)) : m.moveTo(X(x), Y(y)))); m.closePath(); m.fill(); };
  const circ = (c, x, y, r) => { c.beginPath(); c.arc(X(x), Y(y), r * W, 0, Math.PI * 2); c.fill(); };
  const tilt = j(0.18);
  m.save(); d.save();
  const cx = X(0.5 + j(0.04)), cy = Y(0.32);
  m.translate(cx, cy); m.rotate(tilt); m.translate(-cx, -cy);
  d.translate(cx, cy); d.rotate(tilt); d.translate(-cx, -cy);
  switch (kind) {
    case 'cleaver': poly([[0.36, 0.13], [0.62, 0.1], [0.66, 0.46], [0.6, 0.44], [0.57, 0.47], [0.52, 0.45], [0.4, 0.47]]); poly([[0.46, 0.13], [0.53, 0.12], [0.52, 0.03], [0.47, 0.03]]); break;
    case 'blade': poly([[0.475, 0.2], [0.525, 0.2], [0.52, 0.5], [0.5, 0.56], [0.48, 0.5]]); poly([[0.37, 0.19], [0.63, 0.19], [0.63, 0.215], [0.37, 0.215]]); poly([[0.488, 0.08], [0.512, 0.08], [0.512, 0.19], [0.488, 0.19]]); circ(m, 0.5, 0.075, 0.025); break;
    case 'knife':
      for (let k = 2; k >= 0; k--) { m.globalAlpha = k ? 0.28 / k : 1; m.save(); m.translate(-k * W * 0.07, k * H * 0.012); m.beginPath(); m.moveTo(X(0.42), Y(0.44)); m.quadraticCurveTo(X(0.66), Y(0.36), X(0.62), Y(0.14)); m.quadraticCurveTo(X(0.58), Y(0.3), X(0.46), Y(0.38)); m.closePath(); m.fill(); poly([[0.38, 0.44], [0.46, 0.38], [0.48, 0.41], [0.41, 0.48]]); m.restore(); }
      m.globalAlpha = 1; break;
    case 'pauldron': m.beginPath(); m.ellipse(X(0.5), Y(0.34), W * 0.24, H * 0.13, 0, Math.PI, 0); m.lineTo(X(0.72), Y(0.4)); m.quadraticCurveTo(X(0.5), Y(0.46), X(0.28), Y(0.4)); m.closePath(); m.fill(); m.beginPath(); m.ellipse(X(0.5), Y(0.29), W * 0.15, H * 0.09, 0, Math.PI, 0); m.fill(); break;
    case 'pod': circ(m, 0.5, 0.3, 0.12); d.lineWidth = W * 0.012; d.beginPath(); for (let i = 0; i < 5; i++) { const a = -0.4 + i * 0.2; d.moveTo(X(0.5 + a * 0.6), Y(0.52)); d.quadraticCurveTo(X(0.5 + a * 1.4), Y(0.3), X(0.5 + a * 0.3), Y(0.12)); } d.stroke(); poly([[0.4, 0.5], [0.6, 0.5], [0.56, 0.44], [0.44, 0.44]]); break;
    case 'wisp': m.beginPath(); m.moveTo(X(0.4), Y(0.46)); m.bezierCurveTo(X(0.36), Y(0.3), X(0.5), Y(0.2), X(0.64), Y(0.12)); m.bezierCurveTo(X(0.6), Y(0.26), X(0.56), Y(0.36), X(0.48), Y(0.46)); m.closePath(); m.fill(); break;
    case 'lens': m.beginPath(); m.arc(X(0.5), Y(0.3), W * 0.14, 0, Math.PI * 2); m.arc(X(0.5), Y(0.3), W * 0.1, 0, Math.PI * 2, true); m.fill(); poly([[0.6, 0.38], [0.63, 0.36], [0.7, 0.5], [0.67, 0.51]]); break;
    case 'wheel': m.beginPath(); m.arc(X(0.5), Y(0.31), W * 0.19, 0, Math.PI * 2); m.arc(X(0.5), Y(0.31), W * 0.13, 0, Math.PI * 2, true); m.fill(); circ(m, 0.5, 0.31, 0.04); m.lineWidth = W * 0.022; m.strokeStyle = '#000'; m.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; m.moveTo(X(0.5), Y(0.31)); m.lineTo(X(0.5) + Math.cos(a) * W * 0.14, Y(0.31) + Math.sin(a) * W * 0.14); } m.stroke(); break;
    case 'feather': m.beginPath(); m.moveTo(X(0.5), Y(0.5)); m.bezierCurveTo(X(0.4), Y(0.36), X(0.42), Y(0.2), X(0.52), Y(0.1)); m.bezierCurveTo(X(0.6), Y(0.22), X(0.6), Y(0.38), X(0.5), Y(0.5)); m.fill(); d.lineWidth = W * 0.006; d.beginPath(); d.arc(X(0.5), Y(0.3), W * 0.25, -0.9, 3.6); d.stroke(); break;
    case 'bramble': m.beginPath(); m.ellipse(X(0.5), Y(0.32), W * 0.13, H * 0.13, 0, 0, Math.PI * 2); m.fill(); for (let i = 0; i < 11; i++) { const a = i * 0.58 + R() * 0.3, r1 = 0.11, r2 = 0.24 + R() * 0.07; poly([[0.5 + Math.cos(a - 0.2) * r1, 0.32 + Math.sin(a - 0.2) * r1 * 0.72], [0.5 + Math.cos(a) * r2, 0.32 + Math.sin(a) * r2 * 0.72], [0.5 + Math.cos(a + 0.2) * r1, 0.32 + Math.sin(a + 0.2) * r1 * 0.72]]); } break;
    case 'shield': circ(m, 0.5, 0.32, 0.2); d.lineWidth = W * 0.008; d.beginPath(); d.moveTo(X(0.5), Y(0.18)); d.lineTo(X(0.53), Y(0.27)); d.lineTo(X(0.48), Y(0.33)); d.lineTo(X(0.52), Y(0.46)); d.stroke(); break;
    case 'crossed': poly([[0.3, 0.12], [0.33, 0.1], [0.68, 0.5], [0.64, 0.51]]); m.globalAlpha = 0.45; poly([[0.7, 0.12], [0.67, 0.1], [0.32, 0.5], [0.36, 0.51]]); m.globalAlpha = 1; break;
    case 'shards': poly([[0.475, 0.2], [0.525, 0.2], [0.52, 0.5], [0.5, 0.56], [0.48, 0.5]]); for (let i = 0; i < 6; i++) { const x = 0.5 + (i % 2 ? 1 : -1) * (0.05 + R() * 0.09), y = 0.22 + R() * 0.26, h = 0.05 + R() * 0.07; poly([[x - 0.02, y + h * 0.4], [x + j(0.03), y - h], [x + 0.02, y + h * 0.4]]); } break;
    case 'rod': poly([[0.485, 0.18], [0.515, 0.18], [0.52, 0.56], [0.48, 0.56]]); circ(m, 0.5, 0.17, 0.03); d.lineWidth = W * 0.007; d.beginPath(); d.moveTo(X(0.5), Y(0.15)); d.lineTo(X(0.42), Y(0.1)); d.lineTo(X(0.45), Y(0.07)); d.lineTo(X(0.36), Y(0.02)); d.moveTo(X(0.5), Y(0.15)); d.lineTo(X(0.6), Y(0.09)); d.lineTo(X(0.57), Y(0.06)); d.lineTo(X(0.66), Y(0.0)); d.stroke(); break;
    case 'vial': m.save(); m.translate(X(0.5), Y(0.36)); m.rotate(1.1); m.beginPath(); m.ellipse(0, 0, W * 0.11, W * 0.085, 0, 0, Math.PI * 2); m.fill(); m.fillRect(W * 0.08, -W * 0.03, W * 0.12, W * 0.06); m.restore(); break;
    case 'crescent': m.beginPath(); m.arc(X(0.5), Y(0.3), W * 0.16, 0, Math.PI * 2); m.arc(X(0.56), Y(0.27), W * 0.13, 0, Math.PI * 2, true); m.fill('evenodd'); break;
    case 'altar': poly([[0.36, 0.5], [0.64, 0.5], [0.6, 0.42], [0.58, 0.42], [0.58, 0.34], [0.42, 0.34], [0.42, 0.42], [0.4, 0.42]]); d.lineWidth = W * 0.012; d.beginPath(); d.ellipse(X(0.5), Y(0.2), W * 0.13, H * 0.025, 0, 0, Math.PI * 2); d.stroke(); break;
    case 'hourglass': poly([[0.38, 0.12], [0.62, 0.12], [0.52, 0.3], [0.62, 0.48], [0.38, 0.48], [0.48, 0.3]]); m.fillRect(X(0.34), Y(0.1), W * 0.32, H * 0.02); m.fillRect(X(0.34), Y(0.48), W * 0.32, H * 0.02); break;
    case 'spiral': d.lineWidth = W * 0.014; d.beginPath(); for (let t = 0; t < 14; t += 0.1) { const r = 0.012 * t, x = 0.5 + Math.cos(t) * r, y = 0.3 + Math.sin(t) * r * 0.8; t ? d.lineTo(X(x), Y(y)) : d.moveTo(X(x), Y(y)); } d.stroke(); m.beginPath(); m.moveTo(X(0.48), Y(0.36)); m.bezierCurveTo(X(0.44), Y(0.28), X(0.5), Y(0.2), X(0.58), Y(0.16)); m.bezierCurveTo(X(0.56), Y(0.26), X(0.53), Y(0.32), X(0.48), Y(0.36)); m.fill(); break;
  }
  m.restore(); d.restore();
}

/** Paint the placeholder for one card. Deterministic per id. */
export function paintPlaceholder(card) {
  if (artCache.has(card.id)) return artCache.get(card.id);
  const W = ART_W, H = ART_H, seed = hash(card.id), R = rng(seed), noise = makeNoise(seed);
  const c = toOklch(card.hex), C = Math.max(c.C, 0.035), h = c.h;
  const col = (L, cm, cap) => oklchRgb(L, Math.min(C * cm, cap), h);
  const P = {
    ground: col(0.105, 0.3, 0.025), shadow: col(0.16, 0.5, 0.05), mid: col(0.3, 0.75, 0.1),
    light: col(0.56, 0.95, 0.15), main: col(Math.max(c.L, 0.74), 1, 0.17), core: col(0.95, 0.3, 0.05),
    body: col(0.11, 0.35, 0.03), cool: oklchRgb(0.2, 0.03, h + 2.4),
  };
  const out = canvas(W, H), x = out.getContext('2d');
  const lx = 0.5 + (R() - 0.5) * 0.08, ly = 0.3 + (R() - 0.5) * 0.04;

  // 1. Smoke / nebula, domain-warped fbm at low resolution, then upscaled (the upscale is the softness).
  const lw = 120, lh = 168, low = canvas(lw, lh), lc = low.getContext('2d'), img = lc.createImageData(lw, lh);
  const ramp = [P.ground, P.shadow, P.mid, P.light, P.main];
  const ox = R() * 50, oy = R() * 50, swirl = 2.2 + R() * 2;
  for (let py = 0; py < lh; py++) for (let px = 0; px < lw; px++) {
    const u = px / lw, v = py / lh;
    const q = noise(u * 2.6 + ox, v * 2.6 + oy, 4);
    const r2 = noise(u * 2.6 + swirl * q + 5.2 + ox, v * 2.6 + swirl * q + 1.3 + oy, 4);
    const n = noise(u * 2 + 2.4 * r2 + ox, v * 2 + 2.4 * r2 + oy, 5);
    const dx = u - lx, dy = (v - ly) * 0.78, d2 = dx * dx + dy * dy;
    const glow = Math.exp(-d2 / 0.05), wide = Math.exp(-d2 / 0.22);
    let t = Math.pow(n, 1.6) * 1.35 * wide + glow * (0.55 + 0.6 * n);
    t *= 1 - Math.max(0, v - 0.55) * 0.9; // ground falls into darkness
    t = Math.max(0, Math.min(0.999, t)) * (ramp.length - 1);
    const i = Math.floor(t), f = t - i, a = ramp[i], b = ramp[Math.min(i + 1, ramp.length - 1)], o = (py * lw + px) * 4;
    // cool shadow tint in the dark smoke for depth
    const cool = (1 - wide) * 0.35 * n;
    img.data[o] = a[0] + (b[0] - a[0]) * f + (P.cool[0] - a[0]) * cool;
    img.data[o + 1] = a[1] + (b[1] - a[1]) * f + (P.cool[1] - a[1]) * cool;
    img.data[o + 2] = a[2] + (b[2] - a[2]) * f + (P.cool[2] - a[2]) * cool;
    img.data[o + 3] = 255;
  }
  lc.putImageData(img, 0, 0);
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  x.drawImage(low, 0, 0, W, H);

  // 2. Distant ruins in the haze: faint, soft, darker than the smoke behind them.
  const far = canvas(W / 4, H / 4), fc = far.getContext('2d');
  fc.fillStyle = rgba(P.ground, 1);
  const hz = 0.5 + R() * 0.04, cols = 2 + ((R() * 3) | 0);
  for (let i = 0; i < cols; i++) {
    const side = i % 2 ? 1 : -1, px = 0.5 + side * (0.22 + R() * 0.2), pw = 0.04 + R() * 0.05, ph = 0.16 + R() * 0.2;
    fc.fillRect((px - pw / 2) * far.width, (hz - ph) * far.height, pw * far.width, ph * far.height + 4);
    if (R() > 0.5) fc.fillRect((px - pw) * far.width, (hz - ph - 0.015) * far.height, pw * 2 * far.width, 0.02 * far.height);
  }
  fc.fillRect(0, hz * far.height, far.width, far.height);
  x.globalAlpha = 0.55; x.drawImage(far, 0, 0, W, H); x.globalAlpha = 1;

  // 3. The light behind the subject.
  x.globalCompositeOperation = 'screen';
  let g = x.createRadialGradient(lx * W, ly * H, 0, lx * W, ly * H, W * 0.5);
  g.addColorStop(0, rgba(P.main, 0.55)); g.addColorStop(0.35, rgba(P.light, 0.2)); g.addColorStop(1, rgba(P.light, 0));
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  g = x.createRadialGradient(lx * W, ly * H, 0, lx * W, ly * H, W * 0.16);
  g.addColorStop(0, rgba(P.core, 0.75)); g.addColorStop(1, rgba(P.core, 0));
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.globalCompositeOperation = 'source-over';

  // 4. Mist band where the ground meets the haze.
  g = x.createLinearGradient(0, H * (hz - 0.08), 0, H * (hz + 0.08));
  g.addColorStop(0, rgba(P.mid, 0)); g.addColorStop(0.5, rgba(P.mid, 0.35)); g.addColorStop(1, rgba(P.mid, 0));
  x.fillStyle = g; x.fillRect(0, 0, W, H);

  // 5. Motes drifting in the light, mostly behind the subject.
  const mote = (n, alphaK) => {
    x.globalCompositeOperation = 'screen';
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2, rr = Math.pow(R(), 0.7) * 0.44, mx = (lx + Math.cos(a) * rr) * W, my = (ly + Math.sin(a) * rr * 1.1) * H;
      const s = 0.7 + Math.pow(R(), 3) * 2.6, near = Math.exp(-rr * rr / 0.04);
      x.fillStyle = rgba(R() > 0.6 ? P.core : P.main, (0.2 + near * 0.6) * alphaK);
      x.shadowColor = rgba(P.main, 0.8); x.shadowBlur = s > 1.8 ? 10 : 0;
      x.beginPath(); x.arc(mx, my, s, 0, Math.PI * 2); x.fill();
    }
    x.shadowBlur = 0; x.globalCompositeOperation = 'source-over';
  };
  mote(50 + ((R() * 40) | 0), 1);

  // 6. Subject + ground ledge, lit from behind: halo, soft rim, a dark but not black body, the card's light in a few lines.
  const mask = canvas(W, H), mc = mask.getContext('2d'), det = canvas(W, H), dc = det.getContext('2d');
  mc.fillStyle = '#000'; dc.strokeStyle = rgba(P.core, 0.75); dc.lineCap = 'round';
  const sub = canvas(W, H), sc = sub.getContext('2d');
  sc.fillStyle = '#000'; sc.strokeStyle = '#000'; dc.lineJoin = 'round';
  // subject drawn a touch smaller and off-centre so it reads as a scene, not an emblem
  sc.save(); const off = (R() - 0.5) * 0.08 * W; sc.translate(W * 0.5 + off, H * 0.33); sc.scale(0.92, 0.92); sc.translate(-W * 0.5, -H * 0.33);
  dc.save(); dc.translate(W * 0.5 + off, H * 0.33); dc.scale(0.92, 0.92); dc.translate(-W * 0.5, -H * 0.33);
  drawSubject(SUBJECT[card.id] || 'blade', sc, dc, R, W, H);
  sc.restore(); dc.restore();
  mc.drawImage(sub, 0, 0);
  // ledge
  mc.beginPath(); mc.moveTo(0, H * (0.6 + R() * 0.04));
  mc.bezierCurveTo(W * 0.25, H * (0.53 + R() * 0.03), W * 0.7, H * (0.52 + R() * 0.03), W, H * (0.58 + R() * 0.05));
  mc.lineTo(W, H); mc.lineTo(0, H); mc.closePath(); mc.fill();
  const tint = (src, color, a = 1, blur = 0) => { const t = canvas(W, H), tc = t.getContext('2d'); if (blur && 'filter' in tc) tc.filter = `blur(${blur}px)`; tc.drawImage(src, 0, 0); tc.filter = 'none'; tc.globalCompositeOperation = 'source-in'; tc.fillStyle = rgba(color, a); tc.fillRect(0, 0, W, H); return t; };
  // halo bleeding around the edges
  x.save(); x.globalCompositeOperation = 'screen'; x.shadowColor = rgba(P.main, 0.85); x.shadowBlur = 60; x.globalAlpha = 0.6; x.drawImage(tint(mask, P.light, 1, 6), 0, 0); x.restore();
  // rim: the softened mask minus itself shifted down, so the top and side edges catch the light
  const rim = tint(mask, P.core, 1, 1.5), rc = rim.getContext('2d');
  rc.globalCompositeOperation = 'destination-out';
  if ('filter' in rc) rc.filter = 'blur(2px)';
  rc.drawImage(mask, 0, 6); rc.drawImage(mask, 3.5, 4.5); rc.drawImage(mask, -3.5, 4.5);
  rc.filter = 'none';
  // body: dark slate in the card's hue, lighter toward the light, falling off downward
  const body = tint(mask, P.body, 1, 3), bc = body.getContext('2d');
  bc.globalCompositeOperation = 'source-atop';
  g = bc.createRadialGradient(lx * W, ly * H - H * 0.06, 0, lx * W, ly * H, W * 0.42);
  g.addColorStop(0, rgba(P.shadow, 0.95)); g.addColorStop(0.6, rgba(P.shadow, 0.35)); g.addColorStop(1, rgba(P.body, 0));
  bc.fillStyle = g; bc.fillRect(0, 0, W, H);
  // a little texture inside the dark so it reads as a painted object, not a hole
  for (let i = 0; i < 900; i++) {
    const px = R() * W, py = R() * H * 0.7, l = 6 + R() * 18, an = noise(px / 90, py / 90, 2) * 6.3;
    bc.strokeStyle = rgba(R() > 0.5 ? P.shadow : P.ground, 0.25); bc.lineWidth = 1 + R() * 2.5;
    bc.beginPath(); bc.moveTo(px, py); bc.lineTo(px + Math.cos(an) * l, py + Math.sin(an) * l); bc.stroke();
  }
  // light wrapping in from the edges, so the form has volume
  const inv = canvas(W, H), ic = inv.getContext('2d');
  ic.fillStyle = rgba(P.light, 1); ic.fillRect(0, 0, W, H); ic.globalCompositeOperation = 'destination-out'; ic.drawImage(mask, 0, 0);
  bc.globalCompositeOperation = 'source-atop';
  if ('filter' in bc) bc.filter = 'blur(12px)';
  bc.globalAlpha = 0.5; bc.drawImage(inv, 0, -4); bc.globalAlpha = 1; bc.filter = 'none';
  x.drawImage(body, 0, 0);
  x.globalCompositeOperation = 'screen'; x.globalAlpha = 0.8; x.drawImage(rim, 0, 0); x.globalAlpha = 1;
  if ('filter' in x) x.filter = 'blur(2.4px)';
  x.globalAlpha = 0.55; x.shadowColor = rgba(P.main, 0.9); x.shadowBlur = 16; x.drawImage(det, 0, 0); x.shadowBlur = 0; x.globalAlpha = 1;
  x.globalCompositeOperation = 'source-over';
  if ('filter' in x) x.filter = 'none';
  mote(10, 0.45);

  // 7. Mist over the ledge and the foot of the subject, so it sits in the scene, not on it.
  g = x.createLinearGradient(0, H * (hz - 0.12), 0, H * (hz + 0.06));
  g.addColorStop(0, rgba(P.mid, 0)); g.addColorStop(0.7, rgba(P.mid, 0.22)); g.addColorStop(1, rgba(P.mid, 0));
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  const mist = canvas(W / 8, H / 8), mic = mist.getContext('2d'), mimg = mic.createImageData(mist.width, mist.height);
  for (let py = 0; py < mist.height; py++) for (let px = 0; px < mist.width; px++) {
    const v = py / mist.height, n = noise(px / 9 + 30, py / 5 + 7, 4), band = Math.exp(-Math.pow((v - hz) / 0.08, 2));
    const o = (py * mist.width + px) * 4; mimg.data[o] = P.mid[0]; mimg.data[o + 1] = P.mid[1]; mimg.data[o + 2] = P.mid[2]; mimg.data[o + 3] = Math.min(255, band * n * n * 420);
  }
  mic.putImageData(mimg, 0, 0); x.drawImage(mist, 0, 0, W, H);

  // 7b. An out-of-focus foreground rock on one side, for depth.
  const fg = canvas(W / 6, H / 6), fgc = fg.getContext('2d'), side = R() > 0.5 ? 1 : -1;
  fgc.fillStyle = rgba(P.ground, 1); fgc.beginPath();
  const fx0 = side > 0 ? fg.width : 0, fw = fg.width * (0.22 + R() * 0.12);
  fgc.moveTo(fx0, fg.height * (0.28 + R() * 0.12));
  fgc.quadraticCurveTo(fx0 - side * fw * 1.2, fg.height * 0.45, fx0 - side * fw, fg.height);
  fgc.lineTo(fx0, fg.height); fgc.closePath(); fgc.fill();
  x.globalAlpha = 0.9; x.drawImage(fg, 0, 0, W, H); x.globalAlpha = 1;

  // 8. Painterly strokes: short dabs along a flow field, coloured from what is under them.
  const src = x.getImageData(0, 0, W, H).data;
  x.lineCap = 'round';
  for (let i = 0; i < 4200; i++) {
    const px = R() * W, py = R() * H * 0.8, o = ((py | 0) * W + (px | 0)) * 4;
    const ang = noise(px / 140 + 11, py / 140 + 3, 3) * Math.PI * 4, len = 5 + R() * 16, wdt = 1.2 + R() * 3.4, sh = 0.9 + R() * 0.25;
    const ex = Math.min(W - 1, Math.max(0, px + Math.cos(ang) * len)) | 0, ey = Math.min(H - 1, Math.max(0, py + Math.sin(ang) * len)) | 0, o2 = (ey * W + ex) * 4;
    if (Math.abs(src[o] + src[o + 1] + src[o + 2] - src[o2] - src[o2 + 1] - src[o2 + 2]) > 60) continue; // don't drag paint across an edge
    x.strokeStyle = `rgba(${Math.min(255, src[o] * sh) | 0},${Math.min(255, src[o + 1] * sh) | 0},${Math.min(255, src[o + 2] * sh) | 0},${0.08 + R() * 0.16})`;
    x.lineWidth = wdt; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len); x.stroke();
  }

  // 9. Vignette and the ground falling into dark (the card body fades in over this).
  g = x.createRadialGradient(W * 0.5, H * 0.32, W * 0.25, W * 0.5, H * 0.4, W * 0.95);
  g.addColorStop(0, 'rgba(6,7,9,0)'); g.addColorStop(1, 'rgba(6,7,9,.7)');
  x.fillStyle = g; x.fillRect(0, 0, W, H);

  // 10. Fine grain.
  const fin = x.getImageData(0, 0, W, H), fd = fin.data, gr = rng(seed ^ 0x9e3779b9);
  for (let i = 0; i < fd.length; i += 4) { const n = (gr() - 0.5) * 10; fd[i] += n; fd[i + 1] += n; fd[i + 2] += n; }
  x.putImageData(fin, 0, 0);

  const url = out.toDataURL('image/jpeg', 0.9);
  artCache.set(card.id, url);
  return url;
}

/* ---------- the player's own art, through the anime filter ---------- */
export function setUserArt(id, img) { if (img) userArt.set(id, img); else userArt.delete(id); for (const k of [...userArtCache.keys()]) if (k.startsWith(id + '|')) userArtCache.delete(k); }
export const hasUserArt = (id) => userArt.has(id);

/** Posterize each channel into N flat levels, then ink where the bands meet (same rules as the SVG filter it replaces). */
export function celProcess(img, { celArt = true, levels = 4, ink = 0.55 } = {}) {
  const W = ART_W, H = ART_H, cv = canvas(W, H), x = cv.getContext('2d');
  const s = Math.max(W / img.naturalWidth, H / img.naturalHeight), w = img.naturalWidth * s, h = img.naturalHeight * s;
  x.imageSmoothingQuality = 'high';
  x.drawImage(img, (W - w) / 2, (H - h) * 0.4, w, h);
  if (!celArt) return cv.toDataURL('image/jpeg', 0.92);
  const im = x.getImageData(0, 0, W, H), d = im.data, N = Math.max(2, Math.min(8, Math.round(levels)));
  // soften (3x3 box) so posterize doesn't speckle
  const b = new Uint8ClampedArray(d.length);
  for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) for (let ch = 0; ch < 3; ch++) {
    let sum = 0, cnt = 0;
    for (let dy = -1; dy <= 1; dy++) { const yy = y + dy; if (yy < 0 || yy >= H) continue; for (let dx = -1; dx <= 1; dx++) { const xq = xx + dx; if (xq < 0 || xq >= W) continue; sum += d[(yy * W + xq) * 4 + ch]; cnt++; } }
    b[(y * W + xx) * 4 + ch] = sum / cnt;
  }
  const lum = new Float32Array(W * H);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    for (let ch = 0; ch < 3; ch++) d[i + ch] = ((Math.min(N - 1, Math.floor((b[i + ch] / 256) * N)) + 0.5) / N) * 255;
    lum[p] = (0.2125 * d[i] + 0.7154 * d[i + 1] + 0.0721 * d[i + 2]) / 255;
  }
  if (ink > 0) for (let y = 1; y < H - 1; y++) for (let xx = 1; xx < W - 1; xx++) {
    const p = y * W + xx;
    const lap = 8 * lum[p] - lum[p - 1] - lum[p + 1] - lum[p - W] - lum[p + W] - lum[p - W - 1] - lum[p - W + 1] - lum[p + W - 1] - lum[p + W + 1];
    if (lap >= 0.2) { const i = p * 4; d[i] += (7 - d[i]) * ink; d[i + 1] += (8 - d[i + 1]) * ink; d[i + 2] += (11 - d[i + 2]) * ink; }
  }
  x.putImageData(im, 0, 0);
  return cv.toDataURL('image/jpeg', 0.92);
}

/* ---------- painting off the critical path ----------
   A painted placeholder takes a moment, so the first request gets a cheap soft wash in the card's
   colour and the real painting is queued, one card per idle slice. When it's done, every face of that
   card on the page swaps to it. */
const quick = new Map(), queue = [];
let pumping = false;
function quickWash(card) {
  if (quick.has(card.id)) return quick.get(card.id);
  const c = toOklch(card.hex), C = Math.max(c.C, 0.035);
  const mid = oklchRgb(0.3, Math.min(C * 0.75, 0.1), c.h), dark = oklchRgb(0.1, Math.min(C * 0.3, 0.025), c.h);
  const cv = canvas(60, 84), x = cv.getContext('2d'), g = x.createRadialGradient(30, 26, 2, 30, 34, 52);
  g.addColorStop(0, rgba(mid)); g.addColorStop(1, rgba(dark));
  x.fillStyle = g; x.fillRect(0, 0, 60, 84);
  const url = cv.toDataURL();
  quick.set(card.id, url);
  return url;
}
const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 120 }) : setTimeout(fn, 16));
function pump() {
  if (pumping) return;
  pumping = true;
  const step = () => {
    const card = queue.shift();
    if (!card) { pumping = false; return; }
    if (!artCache.has(card.id)) {
      const url = paintPlaceholder(card);
      if (!userArt.has(card.id)) document.querySelectorAll(`.mc-card[data-id="${card.id}"] .mc-art`).forEach((el) => (el.style.backgroundImage = `url('${url}')`));
    }
    idle(step);
  };
  idle(step);
}
function requestPainting(card) {
  if (!queue.some((q) => q.id === card.id)) queue.push(card);
  pump();
}

/** The art URL for a card under the current style. */
export function artUrl(card, style) {
  const img = userArt.get(card.id);
  if (!img) {
    if (artCache.has(card.id)) return artCache.get(card.id);
    requestPainting(card);
    return quickWash(card);
  }
  const key = `${card.id}|${style.celArt}|${style.levels}|${style.ink}`;
  if (!userArtCache.has(key)) userArtCache.set(key, celProcess(img, style));
  return userArtCache.get(key);
}
