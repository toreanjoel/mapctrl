// The panel's placement groups: the deck's shrine and the training dummies, moved by eye.
//
// These are the two things in the world whose position is set by hand rather than generated, so they are
// sliders like any other tuning value — CFG.altar.x / .z / .yaw and CFG.dummies.spots[i].x / .z. They come
// back from the settings file, they go out in an export, and they are what the summit is built from.
//
// The shrine is a piece of the hub: a drag moves the piece on the spot (altar.place, so the plinth, the mass a
// body is stopped by, the camera's station and the spot it is offered from all follow the slider), and the
// summit is rebuilt once the slider settles (hub/index.js reads placement.js's spotSignature) because the ground
// is levelled under the plinth and the plants keep clear of it. A dummy is a body of its own, so it moves live
// through dummies.move(), ring and ground included.

import { CFG, DEFAULTS } from '../config.js';
import { button, heading, note, slider } from './fields.js';

// The dummy rows of CFG.dummies.spots the panel can move. A settings file with more spots than this keeps the
// extras where it puts them.
const DUMMY_ROWS = [0, 1, 2];

// What the panel reads the placement as, so a check can say it without a browser.
export function placementLines(spots = CFG.dummies?.spots ?? [], altar = CFG.altar ?? {}) {
  const facing = ((Number(altar.yaw ?? 0) * 180) / Math.PI).toFixed(0);
  return [
    `shrine · x ${Number(altar.x ?? 0).toFixed(1)} · z ${Number(altar.z ?? 0).toFixed(1)} · facing ${facing}°`,
    ...spots.map((spot, i) => `dummy ${i + 1} · x ${Number(spot.x).toFixed(1)} · z ${Number(spot.z).toFixed(1)}`),
  ];
}

export function createPlacementLab({ panel, dummies = null, hub = null }) {
  // The shrine: three numbers and the note that says what a drag costs.
  const shrine = panel.group('Scene · shrine');
  const shrineStatus = note('', 'status');
  const putShrine = () => {
    CFG.altar.x = Number(DEFAULTS.altar?.x ?? CFG.altar.x);
    CFG.altar.z = Number(DEFAULTS.altar?.z ?? CFG.altar.z);
    CFG.altar.yaw = Number(DEFAULTS.altar?.yaw ?? CFG.altar.yaw);
    panel.refresh();
    moveShrine();
  };
  shrine.add(
    slider({ label: 'X (m)', path: 'altar.x', min: -20, max: 20, step: 0.1, decimals: 1, onChange: moveShrine }),
    slider({ label: 'Z (m)', path: 'altar.z', min: -20, max: 20, step: 0.1, decimals: 1, onChange: moveShrine }),
    // Facing, in degrees: the figure turns to look at the number, and the camera station turns with it. The
    // scale is π/180 as a number, so the panel check can divide the stored radian by it.
    slider({ label: 'Facing (°)', path: 'altar.yaw', min: -180, max: 180, step: 1, decimals: 0, scale: 0.0174532925, onChange: moveShrine }),
    button({ label: 'Put the shrine back', tone: 'wide', onClick: putShrine }),
    shrineStatus,
    note('Where the deck\'s shrine stands on the summit. The piece moves with the slider; the ground is levelled under it and the plants keep clear of it, so the summit is rebuilt once the slider settles (a moment after you let go). Facing 0 looks to +z, 90 to +x.'),
  );

  // The built shrine, if the summit is up: the panel moves the piece itself, so a drag is answered on the tick
  // it happens rather than after the rebuild.
  function moveShrine() {
    hub?.()?.altar?.place({ x: Number(CFG.altar.x), z: Number(CFG.altar.z), yaw: Number(CFG.altar.yaw) });
    drawShrine();
  }

  function drawShrine() {
    shrineStatus.textContent = placementLines(undefined, CFG.altar)[0];
  }
  drawShrine();

  // The dummies: one row of two numbers each, on the spots the room ships. More spots than this come from the
  // settings file and are left where that file puts them.
  const row = panel.group('Scene · dummies');
  const rowStatus = note('', 'status');
  const spots = CFG.dummies?.spots ?? [];
  const move = (index) => () => {
    const spot = CFG.dummies?.spots?.[index];
    if (spot) dummies?.move(index, spot.x, spot.z);
    drawRow();
  };
  // One pair per spot, written out: a slider's path is a string the panel check can walk.
  const controls = [];
  if (spots[0]) {
    controls.push(
      heading('Dummy 1'),
      slider({ label: 'X (m)', path: 'dummies.spots.0.x', min: -20, max: 20, step: 0.1, decimals: 1, onChange: move(0) }),
      slider({ label: 'Z (m)', path: 'dummies.spots.0.z', min: -20, max: 20, step: 0.1, decimals: 1, onChange: move(0) }),
    );
  }
  if (spots[1]) {
    controls.push(
      heading('Dummy 2'),
      slider({ label: 'X (m)', path: 'dummies.spots.1.x', min: -20, max: 20, step: 0.1, decimals: 1, onChange: move(1) }),
      slider({ label: 'Z (m)', path: 'dummies.spots.1.z', min: -20, max: 20, step: 0.1, decimals: 1, onChange: move(1) }),
    );
  }
  if (spots[2]) {
    controls.push(
      heading('Dummy 3'),
      slider({ label: 'X (m)', path: 'dummies.spots.2.x', min: -20, max: 20, step: 0.1, decimals: 1, onChange: move(2) }),
      slider({ label: 'Z (m)', path: 'dummies.spots.2.z', min: -20, max: 20, step: 0.1, decimals: 1, onChange: move(2) }),
    );
  }
  const putDummies = () => {
    const shipped = DEFAULTS.dummies?.spots ?? [];
    for (const i of DUMMY_ROWS) {
      const from = shipped[i];
      if (!from || !spots[i]) continue;
      spots[i].x = Number(from.x);
      spots[i].z = Number(from.z);
      dummies?.move(i, spots[i].x, spots[i].z);
    }
    panel.refresh();
    drawRow();
  };

  row.add(
    ...controls,
    button({ label: 'Reset dummies', tone: 'wide', onClick: () => dummies?.reset() }),
    button({ label: 'Put the dummies back', tone: 'wide', onClick: putDummies }),
    rowStatus,
    note('Where the training dummies stand on the west lawn. A dummy moves the moment the slider does — its body, the point a cut tests against and the ring other bodies are held off by all go together. Damage per hit and per second read bottom-left.'),
  );

  function drawRow() {
    rowStatus.textContent = placementLines().slice(1).join(' · ');
  }
  drawRow();

  return {
    element: row,
    refresh() {
      drawShrine();
      drawRow();
    },
    lines: () => placementLines(),
  };
}
