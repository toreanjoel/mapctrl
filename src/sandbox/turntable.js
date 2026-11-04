// The card turntable: drag it to turn, arrow keys to nudge, space or a double-click to turn it over, and a slow
// sway at rest so the card's two faces read as one object. Ported from the Style Lab's `src/cards.js` (the
// `show` section), pulled out on its own so the sandbox is layout and this is the motion.
//
// The angle is kept in degrees and read through `deg()`, which is what a check looks at rather than the DOM's
// matrix.

const REST_SWAY = 8;
const REST_TILT = 3;

export function createTurntable({ spin, reduceMotion = false }) {
  const state = { ry: 0, rx: 0, wantY: 0, wantX: 0, base: 0, drag: null, running: true };
  const nearest = (a) => Math.round(a / 180) * 180;
  let frame = 0;

  const paint = () => {
    if (spin) spin.style.transform = `rotateX(${state.rx.toFixed(2)}deg) rotateY(${state.ry.toFixed(2)}deg)`;
  };

  function loop(t) {
    if (!state.running) return;
    frame = requestAnimationFrame(loop);
    if (!state.drag) {
      state.wantY = state.base + (reduceMotion ? 0 : Math.sin(t / 1600) * REST_SWAY);
      state.wantX = reduceMotion ? 0 : Math.sin(t / 2100) * REST_TILT;
    }
    state.ry += (state.wantY - state.ry) * 0.12;
    state.rx += (state.wantX - state.rx) * 0.12;
    paint();
  }

  // Drag: the pointer's travel sets the angle, the yaw free, the pitch held to ±25 degrees.
  const node = spin?.closest('.turn');
  if (node) {
    node.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      state.drag = { x: e.clientX, y: e.clientY, ry: state.wantY, rx: state.wantX };
      node.setPointerCapture(e.pointerId);
      node.classList.add('dragging');
    });
    node.addEventListener('pointermove', (e) => {
      if (!state.drag) return;
      state.wantY = state.drag.ry + (e.clientX - state.drag.x) * 0.45;
      state.wantX = Math.max(-25, Math.min(25, state.drag.rx - (e.clientY - state.drag.y) * 0.2));
    });
    const end = () => {
      if (!state.drag) return;
      state.drag = null;
      state.base = nearest(state.wantY);
      node.classList.remove('dragging');
    };
    node.addEventListener('pointerup', end);
    node.addEventListener('pointercancel', end);
    node.addEventListener('dblclick', () => { state.base = nearest(state.base) + 180; });
    node.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') state.base -= 15;
      else if (e.key === 'ArrowRight') state.base += 15;
      else if (e.key === ' ') {
        e.preventDefault();
        state.base = nearest(state.base) + 180;
      }
    });
  }

  const api = {
    state,
    deg: () => state.ry,
    faceDown: () => Math.abs(nearest(state.ry)) % 360 === 180,
    turn: () => { state.base = nearest(state.base) + 180; },
    reset: () => { state.base = 0; },
    start: () => { if (!state.running) { state.running = true; frame = requestAnimationFrame(loop); } },
    stop: () => { state.running = false; cancelAnimationFrame(frame); },
  };
  frame = requestAnimationFrame(loop);
  return api;
}
