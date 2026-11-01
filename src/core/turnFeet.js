// The feet's turn: the body carrying itself toward the way the keys run it. It is the same eased turner as
// the aim's (core/turn.js), used with no deadzone, no delay and no cone — the keys are always asking for a
// direction — so a 45° change in the keys is a swing that leans in and settles, not a snap on the tick.
//
// `turnRate` (rad/s) is the top speed of the swing, `turnEase` (s) the seconds it takes to reach it and to
// give the last degrees back. A rate of 0 keeps the old snap.

import { createTurn } from './turn.js';

const TO_DEG = 180 / Math.PI;

export function feetTurnConfig(stats = {}) {
  const rate = Math.max(0, Number(stats.turnRate ?? 0));
  return {
    rate: rate * TO_DEG,
    deadzone: 0,
    delay: 0,
    accel: Math.max(0, Number(stats.turnEase ?? 0)),
    freeAngle: 180,
  };
}

// One turner per body: it holds the speed it has leaned into between ticks.
export function createFeetTurn() {
  const turn = createTurn();
  return {
    turn,
    forget: turn.forget,
    toward(from, goal, dt, stats) {
      return turn.toward(from, goal, dt, feetTurnConfig(stats), true);
    },
  };
}
