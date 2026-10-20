// White or red hit flash: raises emissive on a body's materials for a few frames.

export function createFlash(root) {
  const entries = new Map();

  root.traverse((node) => {
    const material = node.material;
    if (!material?.emissive || entries.has(material)) return;
    entries.set(material, { color: material.emissive.getHex(), intensity: material.emissiveIntensity });
  });

  let remaining = 0;

  function restore() {
    for (const [material, base] of entries) {
      material.emissive.setHex(base.color);
      material.emissiveIntensity = base.intensity;
    }
  }

  function flash(color, seconds) {
    for (const material of entries.keys()) {
      material.emissive.set(color);
      material.emissiveIntensity = 1;
    }
    remaining = Math.max(remaining, seconds);
  }

  function update(dt) {
    if (remaining <= 0) return;
    remaining -= dt;
    if (remaining <= 0) restore();
  }

  return { flash, update };
}
