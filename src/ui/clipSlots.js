// The panel's clip-slot group: one row per role of the Vagrant's rig, the file in assets/vagrant/anims/ that
// plays it, and what the loaded model made of it — its own clip, a fallback to the clip the role already
// played, or nothing at all. It reads the report the model publishes once it mounts (assets/paths.js), so the
// rows fill in when the rig lands and never go stale.
//
// The rows are read-only on purpose: a slot belongs to the code and the files, not to the tuning, so a pick
// made here would only last until the next reload. To re-point one, change CFG.vagrant.model.clipSlots (or the
// run's settings file) and reload; git keeps the old clip files, so a slot can always be pointed back.

import { CFG } from '../config.js';
import { HERO_CLIP_ROLES, clipReport, onClipReport } from '../assets/paths.js';
import { note } from './fields.js';

// One row's wording, so a check can read it without a browser.
export function clipSlotText(role, file = null, slot = null) {
  const name = file ?? 'no file';
  if (!slot) return `${role} · ${name} · waiting for the rig`;
  const clip = [slot.clip].flat().filter(Boolean).join(' / ');
  if (slot.fellBack) return `${role} · ${name} · not loaded, fell back to ${clip}`;
  if (slot.missing) return `${role} · ${name} · not loaded, no fallback either`;
  return `${role} · ${name} · ${clip}`;
}

export function createClipSlotsLab({ panel }) {
  const rows = new Map();
  const group = panel.group('Feel · clips', { top: true });
  for (const role of HERO_CLIP_ROLES) {
    const file = CFG.vagrant?.model?.clipSlots?.[role] ?? null;
    const status = note(clipSlotText(role, file), 'status');
    rows.set(role, { file, status });
    group.add(status);
  }
  group.add(note('Every role names one file in assets/vagrant/anims/ (CFG.vagrant.model.clipSlots, or the run\'s settings file). A role whose file is not there keeps the clip it plays today, so a missing file never leaves the body in a T-pose; the row says which. Reload after changing a slot — the files are loaded once, at boot.'));

  const draw = (report = []) => {
    const byRole = new Map(report.map((slot) => [slot.role, slot]));
    for (const [role, row] of rows) row.status.textContent = clipSlotText(role, row.file, byRole.get(role) ?? null);
  };
  draw(clipReport());
  onClipReport(draw);
}