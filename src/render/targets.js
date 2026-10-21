// The post chain's offscreen buffers: one full-size scene target carrying depth for the atmosphere
// pass, two full-size colour buffers because a full-size pass reads one and writes the other, and two
// half-size buffers because a two-axis blur does the same at half resolution. Rebuilt in place on
// resize.

import * as THREE from 'three';

// Half of a size, rounded down to an even number, never below 2.
export function postHalfSize(value) {
  return Math.max(2, Math.floor(Math.floor(Math.max(2, value)) / 2 / 2) * 2);
}

export function createTargets() {
  const scene = new THREE.WebGLRenderTarget(1, 1, {
    depthBuffer: true,
    depthTexture: new THREE.DepthTexture(1, 1),
    samples: 4,
  });
  const full = new THREE.WebGLRenderTarget(1, 1);
  // A second full-size buffer: haze reads the frame and writes it back, and a target cannot be both.
  const fullB = new THREE.WebGLRenderTarget(1, 1);
  const half = new THREE.WebGLRenderTarget(1, 1);
  // A second half-size buffer: a blur reads one and writes the other, along each of its two axes.
  const halfB = new THREE.WebGLRenderTarget(1, 1);

  return {
    scene,
    full,
    fullB,
    half,
    halfB,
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
      for (const target of [scene, full, fullB, half, halfB]) {
        target.depthTexture?.dispose?.();
        target.dispose();
      }
    },
  };
}
