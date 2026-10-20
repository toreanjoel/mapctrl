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

  function toggle(force) {
    const closed = force ?? !root.classList.contains('closed');
    root.classList.toggle('closed', closed);
    fold.textContent = closed ? '+' : '–';
  }

  // Adds a titled group; groups are open by default and fold independently.
  function group(label, options = {}) {
    const section = document.createElement('section');
    section.className = 'group';

    const head = document.createElement('button');
    head.type = 'button';
    head.className = 'head';
    head.textContent = label;
    const content = document.createElement('div');
    content.className = 'content';

    if (options.open === false) section.classList.add('closed');
    head.addEventListener('click', () => section.classList.toggle('closed'));

    section.append(head, content);
    body.append(section);

    return {
      element: section,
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
