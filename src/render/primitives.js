// Toon-shaded primitive builders; each part carries its own inverted-hull outline.

import * as THREE from 'three';
import { toonMaterial } from './toon.js';
import { addOutline } from './outline.js';

function place(mesh, options) {
  if (options.material) mesh.material = options.material;
  mesh.castShadow = options.castShadow !== false;
  mesh.receiveShadow = options.receiveShadow !== false;
  if (options.outline !== false) addOutline(mesh);
  if (options.position) mesh.position.set(...options.position);
  if (options.rotation) mesh.rotation.set(...options.rotation);
  if (options.scale) mesh.scale.set(...options.scale);
  return mesh;
}

export function box(size, color, options = {}) {
  const [width, height, depth] = size;
  return place(new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), toonMaterial(color)), options);
}

export function sphere(radius, color, options = {}) {
  return place(new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 14), toonMaterial(color)), options);
}

export function cylinder(top, bottom, height, color, options = {}) {
  const geometry = new THREE.CylinderGeometry(top, bottom, height, 16);
  return place(new THREE.Mesh(geometry, toonMaterial(color)), options);
}

export function torus(radius, tube, color, options = {}) {
  const geometry = new THREE.TorusGeometry(radius, tube, 10, 28);
  return place(new THREE.Mesh(geometry, toonMaterial(color)), options);
}

export function group(position = [0, 0, 0]) {
  const node = new THREE.Group();
  node.position.set(...position);
  return node;
}
