import * as THREE from 'three';
import { bakeFlipbooks } from './bake.js';

// Shared flipbook textures. Created empty at their final size right away (so materials can
// bind them immediately), then filled once the bake finishes in a Worker (no frame hitch).
// Sizes are fixed by the bake: keep them in sync with bake.js.
const SIZES = {
  fireLoop: { width: 384, height: 320, cols: 8, rows: 4, frames: 32, fw: 48, fh: 80 },
  fireBurst: { width: 512, height: 320, cols: 8, rows: 4, frames: 32, fw: 64, fh: 80 },
  smoke: { width: 512, height: 256, cols: 8, rows: 4, frames: 32, fw: 64, fh: 64 },
};

let books = null;
export function flipbooks() {
  if (books) return books;
  books = { ready: null };
  for (const [k, s] of Object.entries(SIZES)) {
    const tex = new THREE.DataTexture(new Uint8Array(s.width * s.height * 4), s.width, s.height, THREE.RGBAFormat);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    books[k] = { tex, ...s };
  }
  const fill = (res) => {
    for (const k in SIZES) {
      if (!res[k]) continue;
      books[k].tex.image.data.set(res[k].data);
      books[k].tex.needsUpdate = true;
    }
    books.baked = true;
  };
  books.ready = new Promise((resolve) => {
    const sync = () => setTimeout(() => (fill(bakeFlipbooks()), resolve(books)), 0);
    try {
      const src = `${bakeFlipbooks.toString()}\nonmessage = (e) => { const r = bakeFlipbooks(e.data); postMessage(r, Object.values(r).map((a) => a.data.buffer)); };`;
      const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      w.onmessage = (e) => (fill(e.data), resolve(books), w.terminate());
      w.onerror = () => (w.terminate(), sync());
      w.postMessage({});
    } catch {
      sync();
    }
  });
  return books;
}
