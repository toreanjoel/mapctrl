import * as THREE from 'three';
import { mulberry32, extendMaterial, periodicNoise, noFaceFlip, computeConvexity } from './util.js';
import { windUniforms } from './wind.js';
import { createPillar, stoneBlockGeometry } from './stone.js';

/*
 * Props from the two reference scenes. Colours come from a colour scheme (palettes.js).
 *
 *   createFire          flame billboard + glow + embers + optional flickering light
 *   createBrazier       iron bowl on a tripod (M3) or on a stone pedestal (battle arena)
 *   createWallTorch     iron sconce with a burning torch, for walls and gate piers
 *   createLanternPost   dark stone post with a glowing slit and brass bands (M3 path)
 *   createBanner        cloth banner with the crosshair sigil, moves with the wind
 *   createPavingMaterial / labCreatePath / createPlaza   flagstones in world space
 *   createRuneCircle    brass inlay circle for the arena floor
 *   labCreatePortal        storm portal that fills an arch opening
 *
 * Anything with colours has setScheme(scheme) so a whole scene can be recoloured live.
 */

const NOISE = /* glsl */ `
float pHash( vec2 p ) { vec3 p3 = fract( vec3( p.xyx ) * 0.1031 ); p3 += dot( p3, p3.yzx + 33.33 ); return fract( ( p3.x + p3.y ) * p3.z ); }
float pNoise( vec2 p ) { vec2 i = floor( p ); vec2 f = fract( p ); vec2 u = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( pHash( i ), pHash( i + vec2( 1, 0 ) ), u.x ), mix( pHash( i + vec2( 0, 1 ) ), pHash( i + vec2( 1, 1 ) ), u.x ), u.y ); }
float pFbm( vec2 p ) { float a = 0.0, m = 0.5; for ( int i = 0; i < 5; i++ ) { a += pNoise( p ) * m; p = p * 2.03 + 17.1; m *= 0.5; } return a / 0.97; }
`;
const BILLBOARD_VS = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ); mv.xy += position.xy; gl_Position = projectionMatrix * mv; }`;

// ---- fire ---------------------------------------------------------------------------------

export function createFire({ size = 1, seed = 1, light = true, lightColor = '#ff9a3c', lightIntensity = 30, lightRange = 16, embers = true } = {}) {
  const group = new THREE.Group();
  group.name = 'fire';
  const flame = new THREE.Mesh(new THREE.PlaneGeometry(1.1 * size, 1.8 * size), new THREE.ShaderMaterial({
    uniforms: { uTime: windUniforms.uTime, uSeed: { value: seed * 3.7 } },
    vertexShader: BILLBOARD_VS,
    fragmentShader: /* glsl */ `
      uniform float uTime, uSeed; varying vec2 vUv;
      ${NOISE}
      void main() {
        vec2 uv = vUv;
        float n = pFbm( vec2( uv.x * 3.0 + uSeed, uv.y * 2.2 - uTime * 2.6 ) );
        float body = 1.0 - length( ( uv - vec2( 0.5, 0.2 ) ) * vec2( 2.4, 1.1 ) );
        float f = smoothstep( 0.0, 0.45, body * ( 0.65 + 0.7 * n ) - uv.y * 0.35 );
        vec3 col = mix( vec3( 0.9, 0.18, 0.02 ), vec3( 1.0, 0.75, 0.3 ), f * f );
        col = mix( col, vec3( 1.0, 0.95, 0.8 ), pow( f, 5.0 ) );
        gl_FragColor = vec4( col * f * 2.2, 1.0 );
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  flame.position.y = 0.75 * size;
  flame.frustumCulled = false;
  group.add(flame);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(4.5 * size, 4.5 * size), new THREE.ShaderMaterial({
    vertexShader: BILLBOARD_VS,
    fragmentShader: /* glsl */ `varying vec2 vUv; void main() { float d = length( vUv - 0.5 ) * 2.0; float a = pow( max( 1.0 - d, 0.0 ), 2.5 ); gl_FragColor = vec4( vec3( 1.0, 0.45, 0.12 ) * a * 0.32, 1.0 ); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  glow.position.y = 0.45 * size;
  group.add(glow);
  let lightObj = null;
  if (light) {
    lightObj = new THREE.PointLight(lightColor, lightIntensity * size, lightRange * size, 1.7);
    lightObj.position.y = 0.9 * size;
    group.add(lightObj);
  }
  let emberMat = null;
  if (embers) {
    const N = Math.round(36 * size), rng = mulberry32(seed + 50);
    const eg = new THREE.BufferGeometry();
    const ep = new Float32Array(N * 3), es = new Float32Array(N);
    for (let i = 0; i < N; i++) { ep[i * 3] = (rng() - 0.5) * 0.55 * size; ep[i * 3 + 2] = (rng() - 0.5) * 0.55 * size; es[i] = rng(); }
    eg.setAttribute('position', new THREE.BufferAttribute(ep, 3));
    eg.setAttribute('seed', new THREE.BufferAttribute(es, 1));
    emberMat = new THREE.ShaderMaterial({
      uniforms: { uTime: windUniforms.uTime, uWindDir: windUniforms.uWindDir, uPx: { value: 1 }, uSize: { value: size } },
      vertexShader: /* glsl */ `
        attribute float seed; uniform float uTime, uPx, uSize; uniform vec2 uWindDir; varying float vA;
        void main() {
          float life = fract( uTime * ( 0.25 + seed * 0.25 ) + seed * 7.0 );
          vec3 p = position + vec3( 0.0, ( 0.3 + life * 3.2 ) * uSize, 0.0 );
          p.xz += uWindDir * life * life * 1.6 * uSize + vec2( sin( uTime * 3.0 + seed * 40.0 ), cos( uTime * 2.6 + seed * 30.0 ) ) * 0.15 * life;
          vA = ( 1.0 - life ) * smoothstep( 0.0, 0.1, life );
          vec4 mv = modelViewMatrix * vec4( p, 1.0 );
          gl_PointSize = uPx * ( 2.0 + seed * 2.5 ) * ( 30.0 / -mv.z );
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `varying float vA; void main() { float d = length( gl_PointCoord - 0.5 ); if ( d > 0.5 ) discard; gl_FragColor = vec4( vec3( 1.0, 0.55, 0.18 ) * vA * 1.6, 1.0 ); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    const pts = new THREE.Points(eg, emberMat);
    pts.frustumCulled = false;
    group.add(pts);
  }
  const base = lightObj ? lightObj.intensity : 0;
  return {
    group, light: lightObj, emberMaterial: emberMat,
    setPixelRatio(px) { if (emberMat) emberMat.uniforms.uPx.value = px; },
    setLight(color, intensity) { if (lightObj) { lightObj.color.set(color); lightObj.userData.base = intensity * size; } },
    update(t) {
      if (!lightObj) return;
      const b = lightObj.userData.base ?? base;
      lightObj.intensity = b * (0.82 + 0.12 * Math.sin(t * 11 + seed) + 0.08 * Math.sin(t * 23.7 + seed * 2) + 0.05 * Math.sin(t * 5.3));
    },
  };
}

function ironMaterial(mods) {
  return extendMaterial(new THREE.MeshStandardMaterial({ color: '#2a2622', roughness: 0.55, metalness: 0.65 }), ...mods);
}

// ---- brazier ------------------------------------------------------------------------------

/** stand: 'tripod' (M3) or 'pedestal' (stone pillar, battle arena). */
export function createBrazier({ stand = 'tripod', seed = 1, scheme, materials, mods = [], light = true } = {}) {
  const group = new THREE.Group();
  group.name = 'brazier';
  const iron = ironMaterial(mods);
  const prof = [[0.05, 0], [0.55, 0.02], [0.7, 0.25], [0.66, 0.32], [0.5, 0.18], [0.0, 0.16]].map(([x, y]) => new THREE.Vector2(x, y));
  let bowlY;
  if (stand === 'pedestal') {
    const p = createPillar({ width: 0.95, height: 1.25, seed: seed + 40, scheme, materials });
    group.add(p);
    bowlY = p.userData.topY;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.12, 12), iron);
    ring.position.y = bowlY + 0.06;
    group.add(ring);
    bowlY += 0.1;
  } else {
    bowlY = 0.9;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.0, 6), iron);
      leg.position.set(Math.cos(a) * 0.32, 0.48, Math.sin(a) * 0.32);
      leg.rotation.z = Math.cos(a) * 0.25; leg.rotation.x = -Math.sin(a) * 0.25;
      leg.castShadow = true;
      group.add(leg);
    }
  }
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(prof, 16), iron);
  bowl.position.y = bowlY;
  bowl.castShadow = true;
  group.add(bowl);
  const coal = new THREE.Mesh(new THREE.CircleGeometry(0.55, 16), new THREE.MeshBasicMaterial({ color: '#ff7a2a' }));
  coal.rotation.x = -Math.PI / 2; coal.position.y = bowlY + 0.22;
  group.add(coal);
  const fire = createFire({ size: 1, seed, light, lightColor: scheme.fire.color, lightIntensity: scheme.fire.intensity });
  fire.group.position.y = bowlY + 0.2;
  group.add(fire.group);
  return { group, fire, update: (t) => fire.update(t) };
}

// ---- wall torch ---------------------------------------------------------------------------

/** Iron sconce with a torch; origin at the wall face, torch sticks out along +z. */
export function createWallTorch({ seed = 1, scheme, mods = [], light = true } = {}) {
  const group = new THREE.Group();
  group.name = 'wallTorch';
  const iron = ironMaterial(mods);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.04), iron);
  plate.position.z = 0.02;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.28), iron);
  arm.position.set(0, -0.05, 0.16);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.06, 0.16, 8, 1, true), iron);
  cup.position.set(0, 0.02, 0.3);
  const wood = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.5, 6), extendMaterial(new THREE.MeshStandardMaterial({ color: '#3a2a1e', roughness: 1 }), ...mods));
  wood.position.set(0, 0.08, 0.3);
  wood.rotation.x = 0.18;
  group.add(plate, arm, cup, wood);
  group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const fire = createFire({ size: 0.42, seed, light, lightColor: scheme.fire.color, lightIntensity: scheme.fire.intensity * 0.9, lightRange: 22, embers: true });
  fire.group.position.set(0, 0.32, 0.34);
  group.add(fire.group);
  return { group, fire, update: (t) => fire.update(t) };
}

// ---- lantern post -------------------------------------------------------------------------

/** Dark stone post with a glowing slit on the front and back, brass bands. */
export function createLanternPost({ seed = 1, scheme, materials, mods = [], light = false } = {}) {
  const rng = mulberry32(seed * 131 + 7);
  const group = new THREE.Group();
  group.name = 'lanternPost';
  const base = new THREE.Mesh(stoneBlockGeometry(0.95, 0.32, 0.95, rng), materials.stone);
  base.position.y = 0.16;
  const body = new THREE.Mesh(stoneBlockGeometry(0.62, 1.05, 0.62, rng, { bevel: 0.05 }), materials.stone);
  body.position.y = 0.32 + 0.525;
  const cap = new THREE.Mesh(stoneBlockGeometry(0.74, 0.16, 0.74, rng, { bevel: 0.04 }), materials.stone);
  cap.position.y = 0.32 + 1.05 + 0.08;
  for (const m of [base, body, cap]) {
    const n = m.geometry.attributes.position.count;
    m.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.85), 3));
    computeConvexity(m.geometry, 1.2);
    m.castShadow = m.receiveShadow = true;
  }
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.07, 0.98), materials.trim);
  band.position.y = 0.32;
  const band2 = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.05, 0.66), materials.trim);
  band2.position.y = 0.32 + 1.05 - 0.02;
  const glowMat = new THREE.MeshBasicMaterial({ color: scheme.lanternGlow });
  glowMat.toneMapped = false;
  const slits = [];
  for (const zf of [1, -1]) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.5), glowMat);
    s.position.set(0, 0.32 + 0.55, zf * 0.316);
    if (zf < 0) s.rotation.y = Math.PI;
    slits.push(s);
  }
  // soft halo so the slit reads as light, not paint
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.6), new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(scheme.lanternGlow) } },
    vertexShader: BILLBOARD_VS,
    fragmentShader: /* glsl */ `uniform vec3 uColor; varying vec2 vUv; void main() { vec2 d = ( vUv - 0.5 ) * vec2( 2.6, 1.3 ); float a = pow( max( 1.0 - length( d ), 0.0 ), 3.0 ); gl_FragColor = vec4( uColor * a * 0.28, 1.0 ); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  halo.position.y = 0.32 + 0.55;
  group.add(base, body, cap, band, band2, ...slits, halo);
  let pl = null;
  if (light) { pl = new THREE.PointLight(scheme.lanternGlow, 4, 6, 1.8); pl.position.set(0, 0.9, 0.5); group.add(pl); }
  return {
    group,
    setScheme(s) { glowMat.color.set(s.lanternGlow); halo.material.uniforms.uColor.value.set(s.lanternGlow); pl?.color.set(s.lanternGlow); },
  };
}

// ---- banner -------------------------------------------------------------------------------

function drawBanner(canvas, colors) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  // shape: straight top and sides, pointed bottom
  const shape = () => { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, H * 0.84); ctx.lineTo(W / 2, H); ctx.lineTo(0, H * 0.84); ctx.closePath(); };
  shape();
  const g = ctx.createLinearGradient(0, 0, 0, H);
  const field = new THREE.Color(colors.field);
  g.addColorStop(0, '#' + field.clone().multiplyScalar(1.12).getHexString());
  g.addColorStop(1, '#' + field.clone().multiplyScalar(0.8).getHexString());
  ctx.fillStyle = g; ctx.fill();
  // woven texture
  ctx.save(); shape(); ctx.clip();
  for (let y = 0; y < H; y += 3) { ctx.fillStyle = `rgba(0,0,0,${0.04 + 0.04 * Math.sin(y * 0.7)})`; ctx.fillRect(0, y, W, 1); }
  for (let x = 0; x < W; x += 4) { ctx.fillStyle = 'rgba(255,255,255,0.025)'; ctx.fillRect(x, 0, 1, H); }
  ctx.restore();
  // border inset, following the shape
  const inset = W * 0.07;
  ctx.strokeStyle = colors.border; ctx.lineWidth = W * 0.035; ctx.lineJoin = 'miter';
  ctx.beginPath(); ctx.moveTo(inset, inset * 0.6); ctx.lineTo(W - inset, inset * 0.6); ctx.lineTo(W - inset, H * 0.84 - inset * 0.3);
  ctx.lineTo(W / 2, H - inset * 1.6); ctx.lineTo(inset, H * 0.84 - inset * 0.3); ctx.closePath(); ctx.stroke();
  // sigil: ring with a crosshair that extends past it, and a small diamond at the centre
  const cx = W / 2, cy = H * 0.42, R = W * 0.24;
  ctx.strokeStyle = colors.sigil; ctx.fillStyle = colors.sigil;
  ctx.lineWidth = W * 0.045;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = W * 0.03;
  ctx.beginPath(); ctx.moveTo(cx, cy - R * 1.55); ctx.lineTo(cx, cy + R * 1.55); ctx.moveTo(cx - R * 1.4, cy); ctx.lineTo(cx + R * 1.4, cy); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx, cy - R * 0.28); ctx.lineTo(cx + R * 0.28, cy); ctx.lineTo(cx, cy + R * 0.28); ctx.lineTo(cx - R * 0.28, cy); ctx.closePath(); ctx.fill();
}

/** Hanging banner. Origin at the top centre (the rod); hangs down -y, faces +z. */
export function createBanner({ width = 1.0, height = 2.5, seed = 1, scheme, materials, mods = [] } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 640;
  drawBanner(canvas, scheme.banner);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const geo = new THREE.PlaneGeometry(width, height, 6, 16);
  geo.translate(0, -height / 2, 0);
  const phase = seed * 1.7;
  const clothWind = {
    key: 'bannerWind',
    apply(shader) {
      Object.assign(shader.uniforms, { uTime: windUniforms.uTime, uWindStrength: windUniforms.uWindStrength, uPhase: { value: phase } });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime, uWindStrength, uPhase;')
        .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
          {
            float hang = clamp( -position.y / ${height.toFixed(2)}, 0.0, 1.0 ); // 0 at the rod, 1 at the tip
            float w = 0.25 + uWindStrength * 0.75;
            float ripple = sin( uTime * 2.3 + position.y * 2.4 + position.x * 1.3 + uPhase ) * 0.07
                         + sin( uTime * 3.7 + position.y * 4.1 + uPhase * 2.0 ) * 0.03;
            transformed.z += ( ripple + 0.12 * w * ( 0.6 + 0.4 * sin( uTime * 0.7 + uPhase ) ) ) * hang * w * 1.6;
            transformed.x += sin( uTime * 1.1 + uPhase ) * 0.05 * hang * hang * w;
          }`);
    },
  };
  const cloth = extendMaterial(new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 }), clothWind, noFaceFlip, ...mods);
  const mesh = new THREE.Mesh(geo, cloth);
  mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.customDepthMaterial = extendMaterial(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 }), clothWind);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, width + 0.3, 8), materials.trim);
  rod.rotation.z = Math.PI / 2;
  const group = new THREE.Group();
  group.name = 'banner';
  group.add(mesh, rod);
  for (const sx of [-1, 1]) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), materials.trim);
    f.position.x = sx * (width / 2 + 0.15);
    group.add(f);
  }
  return {
    group,
    setScheme(s) { drawBanner(canvas, s.banner); tex.needsUpdate = true; },
  };
}

// ---- paving -------------------------------------------------------------------------------

let pavingTex = null;
/**
 * Tileable flagstones: irregular stones, mortar gaps, worn rounded edges, the odd crack.
 * map: r = per-stone tone, g = stone (1) / mortar (0), b = edge wear. Plus a normal map.
 */
export function makePavingTextures({ size = 512, cells = 8, seed = 12 } = {}) {
  if (pavingTex) return pavingTex;
  const rng = mulberry32(seed);
  const cw = size / cells;
  const pts = [];
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) pts.push({ x: (i + 0.3 + rng() * 0.4 + (j % 2) * 0.3) * cw, y: (j + 0.3 + rng() * 0.4) * cw, t: rng() });
  const wob = periodicNoise(10, 10, seed + 1), fine = periodicNoise(64, 64, seed + 2), crackN = periodicNoise(24, 24, seed + 3);
  const H = new Float32Array(size * size), map = new Uint8Array(size * size * 4), nrm = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    const wx = x + (wob(u, v) - 0.5) * cw * 0.22, wy = y + (wob(v + 0.3, u + 0.7) - 0.5) * cw * 0.22;
    const gi = Math.floor(wx / cw), gj = Math.floor(wy / cw);
    let f1 = 1e9, f2 = 1e9, best = pts[0];
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ci = gi + di, cj = gj + dj, ii = ((ci % cells) + cells) % cells, jj = ((cj % cells) + cells) % cells;
      const p = pts[jj * cells + ii];
      const ddx = Math.abs(p.x + (ci - ii) * cw - wx), ddy = Math.abs(p.y + (cj - jj) * cw - wy);
      const d = Math.max(ddx, ddy) * 0.55 + Math.hypot(ddx, ddy) * 0.45; // squarer, set stones
      if (d < f1) { f2 = f1; f1 = d; best = p; } else if (d < f2) f2 = d;
    }
    const edge = (f2 - f1) / 2;
    const stone = Math.min(1, Math.max(0, (edge - 2.6) / 2.2));
    const wear = Math.min(1, edge / (cw * 0.22));
    const crack = Math.abs(crackN(u + best.t, v) - 0.5) < 0.012 && best.t > 0.6 ? 1 : 0;
    const k = y * size + x;
    H[k] = stone * (0.45 + 0.55 * Math.sqrt(wear)) + (fine(u, v) - 0.5) * 0.08 - crack * 0.4; // domed stones
    const o = k * 4;
    map[o] = Math.round((best.t * 0.75 + fine(u, v) * 0.25) * 255);
    map[o + 1] = Math.round(stone * (1 - crack * 0.8) * 255);
    map[o + 2] = Math.round(wear * 255);
    map[o + 3] = 255;
  }
  const at = (x, y) => H[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * 4, dy = (at(x, y + 1) - at(x, y - 1)) * 4;
    const l = Math.hypot(dx, dy, 1), o = (y * size + x) * 4;
    nrm[o] = (-dx / l * 0.5 + 0.5) * 255; nrm[o + 1] = (-dy / l * 0.5 + 0.5) * 255; nrm[o + 2] = (1 / l * 0.5 + 0.5) * 255; nrm[o + 3] = 255;
  }
  const mk = (d) => { const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t; };
  pavingTex = { map: mk(map), normalMap: mk(nrm) };
  return pavingTex;
}

/** Flagstone material, textured in world space (x/z) so any shape and scale tiles evenly. */
export function createPavingMaterial({ scheme, tileSize = 4.6, mods = [] } = {}) {
  const t = makePavingTextures();
  const u = {
    uPavMap: { value: t.map }, uPavNrm: { value: t.normalMap }, uPavScale: { value: 1 / tileSize },
    uPavStone: { value: new THREE.Color(scheme.paving.stone) }, uPavLight: { value: new THREE.Color(scheme.paving.light) }, uPavMortar: { value: new THREE.Color(scheme.paving.mortar) },
  };
  const pav = {
    key: 'paving',
    apply(shader) {
      Object.assign(shader.uniforms, u);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uPavScale;\nvarying vec2 vPavUv;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvPavUv = ( modelMatrix * vec4( transformed, 1.0 ) ).xz * uPavScale;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uPavMap, uPavNrm;\nuniform vec3 uPavStone, uPavLight, uPavMortar;\nvarying vec2 vPavUv;')
        .replace('#include <map_fragment>', /* glsl */ `
          vec4 pv = texture2D( uPavMap, vPavUv );
          vec3 stoneCol = mix( uPavStone, uPavLight, smoothstep( 0.25, 0.95, pv.r ) );
          diffuseColor.rgb *= mix( uPavMortar, stoneCol * mix( 0.78, 1.0, pv.b ), pv.g );`)
        .replace('#include <normal_fragment_maps>', /* glsl */ `
          {
            vec3 tn = texture2D( uPavNrm, vPavUv ).xyz * 2.0 - 1.0;
            vec3 nW = normalize( vec3( tn.x, tn.z, tn.y ) );
            normal = normalize( ( viewMatrix * vec4( nW, 0.0 ) ).xyz );
          }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix( 1.0, 0.82, pv.g );');
    },
  };
  const m = extendMaterial(new THREE.MeshStandardMaterial({ roughness: 0.9 }), pav, ...mods);
  m.setScheme = (s) => { u.uPavStone.value.set(s.paving.stone); u.uPavLight.value.set(s.paving.light); u.uPavMortar.value.set(s.paving.mortar); };
  return m;
}

/**
 * A path along a polyline, following the ground (heightFn), with ragged edges where grass
 * takes over. Returns { mesh, contains(x, z) } so grass can avoid it.
 */
export function labCreatePath({ points, width = 3.4, heightFn, lift = 0.05, material, seed = 3 }) {
  const rng = mulberry32(seed);
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p.x, 0, p.z)));
  const N = Math.max(8, Math.round(curve.getLength() / 0.4));
  const across = 10;
  const pos = [], idx = [];
  const edgeJ = [];
  for (let i = 0; i <= N; i++) edgeJ.push([rng() * 0.35, rng() * 0.35]);
  const ptsList = [], tans = [];
  for (let i = 0; i <= N; i++) { ptsList.push(curve.getPointAt(i / N)); tans.push(curve.getTangentAt(i / N)); }
  for (let i = 0; i <= N; i++) {
    const p = ptsList[i], t = tans[i], side = new THREE.Vector3(-t.z, 0, t.x);
    for (let j = 0; j <= across; j++) {
      const s = j / across - 0.5;
      const jag = s < 0 ? edgeJ[i][0] : edgeJ[i][1];
      const w = width / 2 - jag * Math.abs(s * 2) ** 4;
      const x = p.x + side.x * s * 2 * w, z = p.z + side.z * s * 2 * w;
      pos.push(x, heightFn(x, z) + lift, z);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < across; j++) {
    const a = i * (across + 1) + j, b = a + across + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(faceUp(pos, idx));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material);
  mesh.receiveShadow = true;
  mesh.name = 'path';
  // distance test against the sampled centre line
  const contains = (x, z, pad = 0) => {
    let best = 1e9;
    for (let i = 0; i <= N; i += 1) { const p = ptsList[i]; best = Math.min(best, (x - p.x) ** 2 + (z - p.z) ** 2); }
    return Math.sqrt(best) < width / 2 + pad;
  };
  return { mesh, contains };
}

/** Flip triangles so they all face up (ground decals are only seen from above). */
function faceUp(pos, idx) {
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ny = (pos[b + 2] - pos[a + 2]) * (pos[c] - pos[a]) - (pos[b] - pos[a]) * (pos[c + 2] - pos[a + 2]);
    if (ny < 0) { const k = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = k; }
  }
  return idx;
}

/** A round paved area following the ground. Returns { mesh, contains(x, z) }. */
export function createPlaza({ center, radius = 8, heightFn, lift = 0.05, material, seed = 4 }) {
  const rng = mulberry32(seed);
  const rings = Math.ceil(radius / 0.45), segs = 72;
  const jag = Array.from({ length: segs + 1 }, () => rng() * 0.45);
  jag[segs] = jag[0];
  const pos = [center.x, heightFn(center.x, center.z) + lift, center.z], idx = [];
  for (let i = 1; i <= rings; i++) {
    for (let j = 0; j <= segs; j++) {
      const a = (j / segs) * Math.PI * 2, rr = (i / rings) * (radius - (i === rings ? jag[j] : 0));
      const x = center.x + Math.cos(a) * rr, z = center.z + Math.sin(a) * rr;
      pos.push(x, heightFn(x, z) + lift, z);
    }
  }
  for (let j = 0; j < segs; j++) idx.push(0, 1 + j + 1, 1 + j);
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < segs; j++) {
    const a = 1 + i * (segs + 1) + j, b = a + segs + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material);
  mesh.receiveShadow = true;
  mesh.name = 'plaza';
  return { mesh, contains: (x, z, pad = 0) => Math.hypot(x - center.x, z - center.z) < radius + pad };
}

// ---- rune circle --------------------------------------------------------------------------

function drawRunes(canvas) {
  const ctx = canvas.getContext('2d');
  const S = canvas.width, c = S / 2;
  ctx.clearRect(0, 0, S, S);
  ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff'; ctx.lineCap = 'round';
  const ring = (r, w) => { ctx.lineWidth = w; ctx.beginPath(); ctx.arc(c, c, r, 0, Math.PI * 2); ctx.stroke(); };
  ring(S * 0.47, S * 0.012); ring(S * 0.435, S * 0.006); ring(S * 0.3, S * 0.01); ring(S * 0.08, S * 0.008);
  // rune ticks in the band between the outer rings
  const rng = mulberry32(5);
  for (let k = 0; k < 48; k++) {
    const a = (k / 48) * Math.PI * 2;
    ctx.save(); ctx.translate(c + Math.cos(a) * S * 0.452, c + Math.sin(a) * S * 0.452); ctx.rotate(a + Math.PI / 2);
    ctx.lineWidth = S * 0.004; ctx.beginPath();
    const t = Math.floor(rng() * 4);
    if (t === 0) { ctx.moveTo(0, -S * 0.01); ctx.lineTo(0, S * 0.01); ctx.moveTo(-S * 0.006, -S * 0.004); ctx.lineTo(S * 0.006, S * 0.004); }
    else if (t === 1) { ctx.moveTo(-S * 0.006, S * 0.01); ctx.lineTo(0, -S * 0.01); ctx.lineTo(S * 0.006, S * 0.01); }
    else if (t === 2) { ctx.arc(0, 0, S * 0.006, 0, Math.PI * 1.5); }
    else { ctx.moveTo(-S * 0.007, -S * 0.008); ctx.lineTo(S * 0.007, -S * 0.008); ctx.moveTo(0, -S * 0.008); ctx.lineTo(0, S * 0.01); }
    ctx.stroke(); ctx.restore();
  }
  // two interlocked triangles reaching the inner ring, and spokes
  ctx.lineWidth = S * 0.008;
  for (const rot of [0, Math.PI]) {
    ctx.beginPath();
    for (let k = 0; k <= 3; k++) { const a = rot - Math.PI / 2 + (k / 3) * Math.PI * 2; const x = c + Math.cos(a) * S * 0.3, y = c + Math.sin(a) * S * 0.3; k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
  }
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
    ctx.beginPath(); ctx.moveTo(c + Math.cos(a) * S * 0.3, c + Math.sin(a) * S * 0.3); ctx.lineTo(c + Math.cos(a) * S * 0.435, c + Math.sin(a) * S * 0.435); ctx.stroke();
  }
}

/** Brass inlay circle that follows the ground. */
export function createRuneCircle({ center, radius = 6, heightFn, scheme, lift = 0.07, mods = [] }) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  drawRunes(canvas);
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 8;
  const segs = 64, rings = 24;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= segs; j++) {
    const a = (j / segs) * Math.PI * 2, r = (i / rings) * radius;
    const x = center.x + Math.cos(a) * r, z = center.z + Math.sin(a) * r;
    pos.push(x, heightFn(x, z) + lift, z);
    uv.push(0.5 + Math.cos(a) * (i / rings) * 0.5, 0.5 - Math.sin(a) * (i / rings) * 0.5);
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) {
    const a = i * (segs + 1) + j, b = a + segs + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const col = new THREE.Color(scheme.rune);
  const mat = extendMaterial(new THREE.MeshStandardMaterial({
    color: col, alphaMap: tex, transparent: true, depthWrite: false, metalness: 0.5, roughness: 0.4,
    emissive: col.clone().multiplyScalar(0.18), polygonOffset: true, polygonOffsetFactor: -2,
  }), ...mods);
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  mesh.name = 'runeCircle';
  return { mesh, setScheme(s) { mat.color.set(s.rune); mat.emissive.set(s.rune).multiplyScalar(0.18); } };
}

// ---- portal -------------------------------------------------------------------------------

/** Storm portal filling an arch opening (rectangle + semicircle top). Origin at the threshold. */
export function labCreatePortal({ width = 4.2, springY = 3.0, scheme, light = true } = {}) {
  const r = width / 2, H = springY + r;
  const s = new THREE.Shape();
  s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, springY);
  s.absarc(0, springY, r, 0, Math.PI, false);
  s.lineTo(-r, 0);
  const g = new THREE.ShapeGeometry(s, 32);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / width + 0.5, p.getY(i) / H);
  const u = {
    uTime: windUniforms.uTime, uAspect: { value: width / H },
    uDeep: { value: new THREE.Color(scheme.portal.deep) }, uMid: { value: new THREE.Color(scheme.portal.mid) },
    uBright: { value: new THREE.Color(scheme.portal.bright) }, uBolt: { value: new THREE.Color(scheme.portal.bolt) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: /* glsl */ `
      uniform float uTime, uAspect; uniform vec3 uDeep, uMid, uBright, uBolt; varying vec2 vUv;
      ${NOISE}
      void main() {
        vec2 p = ( vUv - vec2( 0.5, 0.55 ) ) * vec2( uAspect, 1.0 );
        float r = length( p ), a = atan( p.y, p.x );
        // clouds spiralling slowly inward
        vec2 q = vec2( a * 1.6 + r * 3.0 - uTime * 0.25, log( r + 0.05 ) * 2.2 + uTime * 0.35 );
        float c = pFbm( q * 1.4 ) * 0.6 + pFbm( p * 3.0 + vec2( 0.0, -uTime * 0.4 ) ) * 0.4;
        vec3 col = mix( uDeep, uMid, smoothstep( 0.3, 0.7, c ) );
        col = mix( col, uBright, smoothstep( 0.62, 0.9, c ) * 0.8 );
        // lightning: thin bright lines that flicker in and out
        float flick = step( 0.55, pNoise( vec2( floor( uTime * 6.0 ), 3.1 ) ) );
        float bolt = 1.0 - smoothstep( 0.0, 0.012, abs( pFbm( p * 2.6 + vec2( floor( uTime * 6.0 ) * 1.7, 0.0 ) ) - 0.5 ) );
        col += uBolt * bolt * ( 0.35 + 0.9 * flick );
        // bright rim where it meets the stone frame
        float edge = smoothstep( 0.0, 0.08, vUv.x ) * smoothstep( 1.0, 0.92, vUv.x ) * smoothstep( 0.0, 0.05, vUv.y );
        col = mix( uBright * 1.3, col, edge );
        gl_FragColor = vec4( col * 1.25, 1.0 );
      }`,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'portal';
  const group = new THREE.Group();
  group.add(mesh);
  let pl = null;
  if (light) { pl = new THREE.PointLight(scheme.portal.mid, 60, 26, 1.6); pl.position.set(0, H * 0.5, 1.8); group.add(pl); }
  return {
    group, height: H,
    setScheme(sc) { u.uDeep.value.set(sc.portal.deep); u.uMid.value.set(sc.portal.mid); u.uBright.value.set(sc.portal.bright); u.uBolt.value.set(sc.portal.bolt); pl?.color.set(sc.portal.mid); },
  };
}
