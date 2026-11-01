// The panel's build-indicator group: what a body wears for the cards it carries. Off is the basic
// indicator — one ring on the ground under the body, in the build's colour, and nothing worn; on draws the
// card's own silhouette (vfx/auraShapes.js). The colour itself is not a control: it is the cards' blend
// (cards/colour.js), so it is read out here rather than picked.

import { CFG } from '../config.js';
import { auraSpec } from '../vfx/auraShapes.js';
import { auraNameOf } from '../cards/colour.js';
import { toggle, slider, note } from './fields.js';

export function createAuraLab({ panel, colour = null }) {
  const group = panel.group('Look · build');

  group.add(
    toggle({
      label: 'Wear the card\'s shape',
      path: 'vfx.aura.shapes',
      onChange: () => draw(),
    }),
  );
  group.add(note('Off: the ring on the ground only, in the build\'s colour — the blade, the slash and the trail carry the rest. On: the heaviest card\'s silhouette on the body.'));

  group.add(slider({ label: 'Ring size', path: 'vfx.aura.scale', min: 0.4, max: 2.5, step: 0.05 }));
  group.add(slider({ label: 'Ring brightness', path: 'vfx.aura.opacity', min: 0.1, max: 1, step: 0.05 }));
  group.add(slider({ label: 'Colour fade (s)', path: 'vfx.aura.fade', min: 0.05, max: 1.5, step: 0.05 }));

  const read = note('', 'status');
  group.add(read);

  function draw() {
    const name = auraNameOf(CFG.cards?.start?.cards ?? []);
    const spec = auraSpec(name);
    const shapes = CFG.vfx?.aura?.shapes !== false;
    const what = shapes ? (spec ? `the ${name} shape` : 'nothing yet') : 'the ring on the ground';
    read.textContent = `a body starting on that deck wears ${what}${colour ? `, in ${colour()}` : ''}`;
  }
  draw();

  return { group, draw };
}
