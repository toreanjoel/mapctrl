// HUD: controls hint, which character GLBs exist, live movement, dummy damage, and the frame's own
// cost — frame rate and draw calls, rewritten twice a second — with a button that saves the frame.

import { CFG } from '../config.js';

// How often the frame-rate and draw-call line is rewritten. Twice a second reads as live without
// turning the readout into a flickering counter.
export const HUD_STATS_PERIOD = 500;

// The one place the readout's wording lives, so a check can read it without a browser.
export function hudStats(fps, calls) {
  const rate = Number.isFinite(fps) && fps > 0 ? Math.round(fps) : 0;
  const draws = Number.isFinite(calls) && calls > 0 ? Math.round(calls) : 0;
  return `${rate} fps · ${draws} draw${draws === 1 ? '' : 's'}`;
}

// A file name that sorts by time and never overwrites the last capture.
export function hudCaptureName(date = new Date()) {
  const stamp = date.toISOString().replace(/[:.]/g, '-').replace('T', '_').slice(0, 19);
  return `mapctrl-${stamp}.png`;
}

export function createHud({ capture = null } = {}) {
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

  const stats = document.createElement('div');
  stats.id = 'stats';
  stats.textContent = hudStats(0, 0);

  const shot = document.createElement('button');
  shot.id = 'capture';
  shot.type = 'button';
  shot.textContent = 'screenshot';
  shot.title = 'save the current frame as a PNG';

  const dummy = document.createElement('div');
  dummy.id = 'dummy';
  dummy.textContent = 'dummy · hit one to read damage';

  root.append(hint, models, readout, stats, shot, dummy);
  document.body.append(root);

  let lastWrite = -Infinity;
  let pending = stats.textContent;

  // Throttled to HUD_STATS_PERIOD: the frame rate is sampled every frame but only shown twice a second.
  function showStats(text) {
    pending = text;
    const now = performance.now();
    if (now - lastWrite < HUD_STATS_PERIOD) return;
    lastWrite = now;
    stats.textContent = pending;
  }

  shot.addEventListener('click', () => {
    const url = capture?.();
    if (!url) {
      shot.textContent = 'screenshot failed';
      return;
    }
    const link = document.createElement('a');
    link.href = url;
    link.download = hudCaptureName();
    link.click();
    shot.textContent = 'screenshot';
  });

  return {
    setModels(results) {
      const found = results.filter((entry) => entry.found).map((entry) => entry.name);
      const blocked = results.some((entry) => entry.blocked);
      if (blocked) models.textContent = 'models: serve from the project root (npx serve) to load assets/';
      else if (!found.length) models.textContent = 'models: none in assets/ — placeholder bodies';
      else models.textContent = `models: ${found.join(', ')} · others placeholder`;
    },

    // `cost` is { fps, calls } from the loop: the same meter the shaft march budgets on, and the draw
    // tally the chain counted for this frame.
    update(state, aimMode, reading, frozen, cost = null) {
      const move = state.move ? ` · ${state.move} f${state.frame.toFixed(0)}` : '';
      const stop = frozen ? ' · hitstop' : '';
      const time = Math.round(CFG.time.scale * 100);
      readout.textContent = `${state.speed.toFixed(2)} m/s${move}${stop} · time ${time}% · aim ${aimMode}`;
      dummy.textContent = reading
        ? `dummy · last ${reading.last} · ${reading.dps.toFixed(1)} dps`
        : 'dummy · hit one to read damage';
      if (cost) showStats(hudStats(cost.fps, cost.calls));
    },

    // The line as it stands, for a check or a paste: both numbers live.
    get statsLine() {
      return stats.textContent;
    },
  };
}
