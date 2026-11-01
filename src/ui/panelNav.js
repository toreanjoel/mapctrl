// The panel's way in: a find box and one chip per chapter. Sticky at the top of the panel, so the
// way to the rest of the tuning is always on screen while a long group scrolls under it.

export function createPanelNav({ onPick = () => {}, onFind = () => {}, onToggle = () => {} } = {}) {
  const element = document.createElement('div');
  element.className = 'nav';

  const find = document.createElement('input');
  find.type = 'search';
  find.className = 'find';
  find.placeholder = 'find a group…  /';
  find.autocomplete = 'off';
  find.spellcheck = false;

  const chips = document.createElement('div');
  chips.className = 'chips';

  element.append(find, chips);

  const buttons = new Map();
  let active = null;

  function paint() {
    for (const [name, button] of buttons) button.classList.toggle('on', name === active);
  }

  find.addEventListener('input', () => onFind(find.value));
  find.addEventListener('keydown', (event) => {
    if (event.code === 'Escape') {
      event.stopPropagation();
      if (find.value) {
        find.value = '';
        onFind('');
      } else {
        find.blur();
      }
    }
    // The panel's own key works from the box too, so focus cannot trap it.
    if (event.code === 'Backquote') {
      event.preventDefault();
      event.stopPropagation();
      onToggle();
    }
  });

  return {
    element,
    add(name, rank = 0) {
      if (buttons.has(name)) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'chip';
      button.dataset.chapter = name;
      const label = document.createElement('span');
      label.textContent = name;
      const count = document.createElement('span');
      count.className = 'n';
      count.textContent = '0';
      button.append(label, count);
      button.addEventListener('click', () => onPick(name));
      buttons.set(name, button);
      // Chips keep the chapters' browsing order, not the order the groups happened to be made in.
      const after = [...chips.children].find((element) => Number(element.dataset.rank) > rank);
      button.dataset.rank = String(rank);
      chips.insertBefore(button, after ?? null);
    },
    count(name, value) {
      const button = buttons.get(name);
      if (button) button.querySelector('.n').textContent = String(value);
    },
    active(name) {
      active = name;
      paint();
    },
    clear() {
      if (!find.value) return;
      find.value = '';
      onFind('');
    },
    focus() {
      find.focus();
      find.select();
    },
  };
}
