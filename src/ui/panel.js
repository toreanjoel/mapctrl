// Collapsible tuning-lab shell: a title bar plus one foldable group per spec group.

export function createPanel(title) {
  const root = document.createElement('div');
  root.id = 'panel';

  const bar = document.createElement('div');
  bar.className = 'bar';
  const name = document.createElement('span');
  name.className = 'title';
  name.textContent = title;
  const fold = document.createElement('button');
  fold.type = 'button';
  fold.className = 'fold';
  fold.textContent = '–';
  fold.addEventListener('click', () => toggle());
  bar.append(name, fold);

  const body = document.createElement('div');
  body.className = 'body';
  root.append(bar, body);
  document.body.append(root);

  const syncers = [];
  const sections = [];
  // Groups asked for with `top` stack above every other group, in the order they were made.
  let topCount = 0;

  function toggle(force) {
    const closed = force ?? !root.classList.contains('closed');
    root.classList.toggle('closed', closed);
    fold.textContent = closed ? '+' : '–';
  }

  // Adds a titled group. Groups open one at a time: opening one closes the rest, so the
  // panel never grows past a few screens while a value is being tuned.
  function group(label, options = {}) {
    const section = document.createElement('section');
    section.className = 'group';

    const head = document.createElement('button');
    head.type = 'button';
    head.className = 'head';
    head.textContent = label;
    const content = document.createElement('div');
    content.className = 'content';

    const entry = {
      element: section,
      isOpen: () => !section.classList.contains('closed'),
      setOpen(open) {
        section.classList.toggle('closed', !open);
      },
    };

    head.addEventListener('click', () => {
      const open = !entry.isOpen();
      if (open) for (const other of sections) other.setOpen(false);
      entry.setOpen(open);
    });

    if (options.open !== true) section.classList.add('closed');

    sections.push(entry);
    section.append(head, content);
    if (options.top) {
      body.insertBefore(section, body.children[topCount] ?? null);
      topCount += 1;
    } else {
      body.append(section);
    }

    return {
      ...entry,
      add(...nodes) {
        for (const node of nodes) {
          if (node?.sync) syncers.push(node.sync);
          content.append(node);
        }
        return content;
      },
      sync(fn) {
        syncers.push(fn);
      },
      content,
    };
  }

  return {
    root,
    toggle,
    group,
    refresh() {
      for (const sync of syncers) sync();
    },
  };
}
