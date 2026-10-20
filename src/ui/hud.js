// HUD: controls hint, which character GLBs exist, live movement and dummy damage.

import { CFG } from '../config.js';

export function createHud() {
  const root = document.createElement('div');
  root.id = 'hud';

  const hint = document.createElement('div');
  hint.id = 'hint';
  hint.innerHTML =
    '<b>WASD</b> walk · <b>Shift</b> run · <b>LMB</b> attack, hold heavy · <b>RMB</b> dash-strike · ' +
    '<b>Space</b> dash · <b>T</b> attacks on/off · <b>F</b> free-fly · <b>`</b> panel' +
    '<span class="muted">mouse turns the hero · jump and block land in M5</span>';

  const models = document.createElement('div');
  models.id = 'models';
  models.textContent = 'models: checking assets/…';

  const readout = document.createElement('div');
  readout.id = 'readout';

  const dummy = document.createElement('div');
  dummy.id = 'dummy';
  dummy.textContent = 'dummy · hit one to read damage';

  root.append(hint, models, readout, dummy);
  document.body.append(root);

  return {
    setModels(results) {
      const found = results.filter((entry) => entry.found).map((entry) => entry.name);
      const blocked = results.some((entry) => entry.blocked);
      if (blocked) models.textContent = 'models: serve from the project root (npx serve) to load assets/';
      else if (!found.length) models.textContent = 'models: none in assets/ — placeholder bodies';
      else models.textContent = `models: ${found.join(', ')} · others placeholder`;
    },

    update(state, aimMode, reading, frozen) {
      const move = state.move ? ` · ${state.move} f${state.frame.toFixed(0)}` : '';
      const stop = frozen ? ' · hitstop' : '';
      const time = Math.round(CFG.time.scale * 100);
      readout.textContent = `${state.speed.toFixed(2)} m/s${move}${stop} · time ${time}% · aim ${aimMode}`;
      dummy.textContent = reading
        ? `dummy · last ${reading.last} · ${reading.dps.toFixed(1)} dps`
        : 'dummy · hit one to read damage';
    },
  };
}
