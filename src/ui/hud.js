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

// The hero's clip slots as one line: how many roles loaded from their own file, then any that fell back to
// the clip they already played, or found nothing at all. Wording lives here so a check can read it.
export function hudClips(report = []) {
  if (!report.length) return 'clips: waiting for the rig';
  const own = report.filter((slot) => slot.clip && !slot.fellBack).length;
  const fell = report.filter((slot) => slot.fellBack).map((slot) => slot.role);
  const gone = report.filter((slot) => slot.missing).map((slot) => slot.role);
  const tail = fell.length ? ` · fell back: ${fell.join(', ')}` : gone.length ? ` · missing: ${gone.join(', ')}` : '';
  return `clips: ${own}/${report.length} slots${tail}`;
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
    '<b>WASD</b> run · <b>Shift</b> sprint · <b>LMB</b> three-cut combo · <b>hold LMB</b> string · <b>RMB</b> guard · ' +
    '<b>Space</b> roll · <b>R</b> draw a card · <b>T</b> attacks on/off · <b>F</b> free-fly · <b>`</b> panel · <b>H</b> hide dev tools' +
    '<span class="muted">mouse turns the hero · jump and block land in M5</span>';

  const models = document.createElement('div');
  models.id = 'models';
  models.textContent = 'models: checking assets/…';

  // The hero's clip slots: how many roles loaded from their own file, and any that fell back to the clip
  // they already played. Filled once the model mounts (assets/paths.js reports it).
  const clips = document.createElement('div');
  clips.id = 'clips';
  clips.textContent = hudClips([]);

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

  // The portal's own line: it appears only while a body is close enough to cross, sits over the scene
  // where the eye already is, and is empty the rest of the time so it never takes a line away.
  const prompt = document.createElement('div');
  prompt.id = 'prompt';
  prompt.style.cssText = [
    'position:fixed',
    'left:50%',
    'bottom:22%',
    'transform:translateX(-50%)',
    'padding:6px 14px',
    'border:1px solid rgba(210,226,244,0.45)',
    'border-radius:3px',
    'background:rgba(9,12,18,0.55)',
    'color:#EAF2FB',
    'font-size:13px',
    'letter-spacing:0.04em',
    'opacity:0',
    'transition:opacity 160ms ease',
    'pointer-events:none',
    'z-index:15',
  ].join(';');
  document.body.append(prompt);

  root.append(hint, models, clips, readout, stats, shot, dummy);
  document.body.append(root);

  let lastWrite = -Infinity;
  let pending = stats.textContent;
  let shownPrompt = null;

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
    // The portal's line, or '' for nothing. Written only when it changes, so a still frame is free.
    setPrompt(text) {
      if (text === shownPrompt) return;
      shownPrompt = text;
      prompt.textContent = text;
      prompt.style.opacity = text ? '1' : '0';
    },

    setModels(results) {
      const found = results.filter((entry) => entry.found).map((entry) => entry.name);
      const blocked = results.some((entry) => entry.blocked);
      if (blocked) models.textContent = 'models: serve from the project root (npx serve) to load assets/';
      else if (!found.length) models.textContent = 'models: none in assets/ — placeholder bodies';
      else models.textContent = `models: ${found.join(', ')} · others placeholder`;
    },

    // The clip slots the model resolved (assets/paths.js): its own file, a fallback, or nothing.
    setClips(report) {
      clips.textContent = hudClips(report);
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
