// The post chain's offscreen buffers: one full-size scene target carrying depth for the atmosphere
// pass, two full-size colour buffers because a full-size pass reads one and writes the other, and two
// half-size buffers because a two-axis blur does the same at half resolution. Rebuilt in place on
// resize.

import * as THREE from 'three';
import { CFG } from '../config.js';

// Half of a size, rounded down to an even number, never below 2.
export function postHalfSize(value) {
  return Math.max(2, Math.floor(Math.floor(Math.max(2, value)) / 2 / 2) * 2);
}

// How many samples the scene target is drawn with. The frame is cel-shaded — hard bands, no gradients —
// so two samples is what a silhouette needs; four cost twice the resolve and bandwidth of the buffer for
// an edge nothing in the frame can show.
export function postSamples(value = CFG.render?.samples) {
  const number = Math.round(Number(value));
  return Number.isFinite(number) ? Math.min(8, Math.max(0, number)) : 2;
}

export function createTargets(renderer = null) {
  const scene = new THREE.WebGLRenderTarget(1, 1, {
    depthBuffer: true,
    depthTexture: new THREE.DepthTexture(1, 1),
    samples: postSamples(),
  });
  const full = new THREE.WebGLRenderTarget(1, 1);
  // A second full-size buffer: haze reads the frame and writes it back, and a target cannot be both.
  const fullB = new THREE.WebGLRenderTarget(1, 1);
  // The cone march's own buffer: half size, like the blurs, and half-float where the driver can render
  // to one, because a fogged dark frame written into 8 bits and read back bands where the haze is
  // faintest. Asked rather than assumed: without the extension the march keeps 8 bits and still runs.
  const float = renderer ? renderer.extensions?.has?.('EXT_color_buffer_float') !== false : true;
  const march = new THREE.WebGLRenderTarget(1, 1, float ? { type: THREE.HalfFloatType } : {});
  const half = new THREE.WebGLRenderTarget(1, 1);
  // A second half-size buffer: a blur reads one and writes the other, along each of its two axes.
  const halfB = new THREE.WebGLRenderTarget(1, 1);

  return {
    scene,
    full,
    fullB,
    march,
    half,
    halfB,
    // What the march's buffer holds, for the panel's readout and the checks.
    marchType: float ? 'half-float' : '8-bit',
    width: 1,
    height: 1,
    halfWidth: 2,
    halfHeight: 2,

    resize(width, height) {
      this.width = Math.max(1, Math.floor(width));
      this.height = Math.max(1, Math.floor(height));
      this.halfWidth = postHalfSize(this.width);
      this.halfHeight = postHalfSize(this.height);
      scene.setSize(this.width, this.height);
      full.setSize(this.width, this.height);
      fullB.setSize(this.width, this.height);
      march.setSize(this.halfWidth, this.halfHeight);
      half.setSize(this.halfWidth, this.halfHeight);
      halfB.setSize(this.halfWidth, this.halfHeight);
      const depth = scene.depthTexture;
      if (depth) {
        depth.image.width = this.width;
        depth.image.height = this.height;
        depth.needsUpdate = true;
      }
    },

    dispose() {
      for (const target of [scene, full, fullB, march, half, halfB]) {
        target.depthTexture?.dispose?.();
        target.dispose();
      }
    },
  };
}
