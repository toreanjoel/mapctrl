// One switch for everything that is the developer's and not the player's: the controls line, the model and clip
// lines, the frame meter and screenshot button (ui/hud.js), the feel meters (debug/feelOverlay.js) and the tuning
// panel (ui/panel.js). A small button at the top centre, or H. The choice is remembered between sessions.

const KEY = 'mapctrl.devTools';
// Every id the developer's overlays draw under. The fight's own overlay (vitals, foes, the hand, the bars over
// the bodies, damage numbers) is not here: that is the game.
export const DEV_IDS = ['hud', 'feel', 'panel'];

export function createDevToggle() {
  const style = document.createElement('style');
  style.textContent =
    DEV_IDS.map((id) => `body.dev-off #${id}`).join(', ') + ' { display: none !important; }\n' +
    `#dev-toggle {
      position: fixed; top: 12px; left: 50%; transform: translateX(-50%); z-index: 30;
      display: inline-flex; align-items: center; gap: 8px;
      padding: 5px 12px 5px 10px; font: inherit; font-size: 9px; letter-spacing: 0.22em; text-transform: uppercase;
      color: #e8e4dc; background: rgba(14, 14, 16, 0.62); border: 1px solid rgba(232, 228, 220, 0.34);
      cursor: pointer; transition: opacity 0.2s, border-color 0.15s;
    }
    #dev-toggle::before { content: ''; width: 6px; height: 6px; transform: rotate(45deg); background: #a9c98f; }
    #dev-toggle:hover { border-color: rgba(232, 228, 220, 0.8); }
    body.dev-off #dev-toggle { opacity: 0.35; }
    body.dev-off #dev-toggle:hover { opacity: 1; }
    body.dev-off #dev-toggle::before { background: none; box-shadow: inset 0 0 0 1px #9a978f; }`;
  document.head.append(style);

  const button = document.createElement('button');
  button.id = 'dev-toggle';
  button.type = 'button';
  document.body.append(button);

  let on = true;
  try {
    on = localStorage.getItem(KEY) !== 'off';
  } catch {
    on = true;
  }

  function apply() {
    document.body.classList.toggle('dev-off', !on);
    button.textContent = on ? 'dev tools · H' : 'dev tools off · H';
    button.title = on ? 'hide the developer overlays (H)' : 'show the developer overlays (H)';
    try {
      localStorage.setItem(KEY, on ? 'on' : 'off');
    } catch {
      // A page without storage just forgets the choice.
    }
  }

  function set(next) {
    on = Boolean(next);
    apply();
    return on;
  }

  button.addEventListener('click', (event) => {
    event.stopPropagation();
    set(!on);
    button.blur();
  });
  apply();

  return {
    toggle: () => set(!on),
    set,
    get on() {
      return on;
    },
  };
}
