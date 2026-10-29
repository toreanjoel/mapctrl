// The feel meters on screen: the latest of each measure, bottom left, rewritten four times a second. Ticks
// are 60 Hz game ticks; 0 means the answer was drawn on the frame of the press or the hit itself.

import { CFG } from '../config.js';

const FEEL_OVERLAY_PERIOD = 250;

const feelTicks = (value) => (value === null || value === undefined ? '–' : String(value));

function feelPressLine(press) {
  const names = { attack: 'slash', special: 'string', dash: 'roll', move: 'move' };
  const parts = Object.entries(names).map(([action, label]) => {
    const p = press[action];
    if (!p) return `${label} –`;
    const start = p.start === undefined ? '' : `/${feelTicks(p.start)}`;
    return `${label} ${feelTicks(p.seen)}${start}${p.from ? '*' : ''}`;
  });
  return `press  seen/start  ${parts.join(' · ')}`;
}

export function createFeelOverlay({ meters, time, player = null }) {
  const root = document.createElement('div');
  root.id = 'feel';
  document.body.append(root);
  let last = -Infinity;

  function update() {
    const show = CFG.debug?.meters !== false;
    root.style.display = show ? '' : 'none';
    if (!show) return;
    const now = performance.now();
    if (now - last < FEEL_OVERLAY_PERIOD) return;
    last = now;
    const l = meters.latest;
    const hit = l.hit
      ? `${l.hit.move} → ${l.hit.target}${l.hit.state ? ` (${l.hit.state})` : ''}: flash ${feelTicks(l.hit.flash)} · pose ${feelTicks(l.hit.pose)} · push ${feelTicks(l.hit.push)}`
      : '–';
    const m = l.move;
    const move = m
      ? `${m.id} S${m.startup} A${m.active} R${m.recovery}${m.frozen ? ` · stop ${m.frozen}` : ''}${m.hits.length ? ` · hit@${m.hits.join(',')}` : ''} · ${m.total}t${m.into ? ` → ${m.into}` : ''}${m.free ? ` · ${m.free} free before` : ''}`
      : '–';
    const loco = [
      l.accel ? `top ${l.accel.seconds.toFixed(3)} s` : 'top –',
      l.decel ? `stop ${l.decel.seconds.toFixed(3)} s` : 'stop –',
      l.turn ? `turn ${l.turn.degrees.toFixed(0)}° ${l.turn.seconds.toFixed(3)} s (${l.turn.rate.toFixed(0)}°/s)` : 'turn –',
      l.slide ? `slide ${l.slide.speed.toFixed(2)} m/s at ${l.slide.body.toFixed(1)} m/s` : 'slide –',
    ].join(' · ');
    // What waits in the input buffer, in ticks left, and the hero's own state.
    const buffered = player?.control.buffered?.() ?? {};
    const names = { attack: 'slash', special: 'string', dash: 'roll' };
    const waiting = Object.entries(buffered).filter(([a]) => names[a]).map(([a, t]) => `${names[a]} ${t}`).join(' · ') || '–';
    const s = player?.hero.state;
    const body = s
      ? [s.move ? `${s.move} ${s.phase} f${Math.floor(s.frame)}` : 'free', player.hero.time.frozen ? `hitstop ${player.hero.time.freeze - 1}` : '', s.invulnerable ? 'INVULNERABLE' : '', s.held > 0 ? `held ${Math.floor(s.held)}` : ''].filter(Boolean).join(' · ')
      : '–';
    root.textContent = [
      `FEEL · 60 Hz ticks · tick ${meters.now}${time.paused ? ' · PAUSED (P resume, . step)' : ''}`,
      `buffer ${waiting}   hero ${body}`,
      feelPressLine(l.press),
      `hit    ${hit}`,
      `move   ${move}`,
      `loco   ${loco}`,
    ].join('\n');
  }

  return { update, element: root };
}
