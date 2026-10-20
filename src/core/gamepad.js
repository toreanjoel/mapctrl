// Reads connected gamepads into axes and per-frame button edges.

export function createGamepads() {
  let previous = new Map();

  function poll() {
    const pads = navigator.getGamepads?.() ?? [];
    const list = [];
    const next = new Map();

    for (const pad of pads) {
      if (!pad) continue;
      const buttons = pad.buttons.map((button) => button.pressed || button.value > 0.5);
      const was = previous.get(pad.index) ?? [];
      list.push({
        index: pad.index,
        axes: pad.axes.slice(),
        buttons,
        pressed: buttons.map((down, index) => down && !was[index]),
      });
      next.set(pad.index, buttons);
    }

    previous = next;
    return list;
  }

  return { poll };
}
