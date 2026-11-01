// Collapsible tuning-lab shell: a title bar, a sticky nav (find box plus one chip per chapter), and
// the groups under their chapter. One chapter and one group open at a time, so the panel never grows
// past a screen while a value is being tuned, and a group is two clicks away instead of a long scroll.

import { chapterOf, chapterRank } from './panelChapters.js';
import { createPanelNav } from './panelNav.js';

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

  const nav = createPanelNav({
    onPick: (chapter) => openChapter(chapter, !chapters.get(chapter)?.isOpen(), { scroll: true }),
    onFind: (text) => find(text),
    onToggle: () => toggle(),
  });
  body.append(nav.element);

  const syncers = [];
  const groups = [];
  const chapters = new Map();
  let lastChapter = null;
  let finding = '';

  function toggle(force) {
    const closed = force ?? !root.classList.contains('closed');
    root.classList.toggle('closed', closed);
    fold.textContent = closed ? '+' : '–';
    if (closed) return;
    // Back where the panel was left, so the same group is a click away after a check.
    const back = lastChapter ?? chapters.keys().next().value;
    if (back && !finding) {
      const chapter = chapters.get(back);
      if (chapter && !chapter.isOpen()) openChapter(back, true, { scroll: false });
    }
  }

  // ---- chapters ------------------------------------------------------------------------------------

  // Chapters sit in CHAPTER_ORDER; one not listed follows the listed ones, in the order it was made.
  function place(section, chapterName) {
    const rank = chapterRank(chapterName);
    for (const other of chapters.values()) {
      if (chapterRank(other.name) > rank) {
        body.insertBefore(section, other.section);
        return;
      }
    }
    body.append(section);
  }

  function ensureChapter(chapterName) {
    const known = chapters.get(chapterName);
    if (known) return known;

    const section = document.createElement('section');
    section.className = 'chapter closed';
    section.dataset.chapter = chapterName;

    const head = document.createElement('button');
    head.type = 'button';
    head.className = 'chapter-head';
    const label = document.createElement('span');
    label.className = 'chapter-name';
    label.textContent = chapterName;
    const tally = document.createElement('span');
    tally.className = 'chapter-count';
    tally.textContent = '0';
    head.append(label, tally);

    const inner = document.createElement('div');
    inner.className = 'chapter-body';
    section.append(head, inner);

    const chapter = {
      name: chapterName,
      section,
      tally,
      inner,
      tops: 0,
      groups: [],
      isOpen: () => !section.classList.contains('closed'),
      setOpen(open) {
        section.classList.toggle('closed', !open);
      },
    };
    head.addEventListener('click', () => openChapter(chapterName, !chapter.isOpen()));

    chapters.set(chapterName, chapter);
    nav.add(chapterName, chapterRank(chapterName));
    place(section, chapterName);
    return chapter;
  }

  function openChapter(chapterName, open = true, options = {}) {
    const chapter = chapters.get(chapterName);
    if (!chapter) return;
    for (const other of chapters.values()) {
      if (other === chapter) continue;
      other.setOpen(false);
      for (const entry of other.groups) entry.setOpen(false);
    }
    if (!open) for (const entry of chapter.groups) entry.setOpen(false);
    chapter.setOpen(open);
    if (open) lastChapter = chapterName;
    nav.active(open ? chapterName : null);
    if (open && options.scroll) chapter.section.scrollIntoView?.({ block: 'nearest' });
  }

  // ---- finding -------------------------------------------------------------------------------------

  // Narrows every chapter to the groups whose full label holds the text, all of them opened, so a
  // value found by name is ready to drag. Clearing puts the accordion back as it was.
  function find(raw) {
    const text = String(raw ?? '').trim().toLowerCase();
    finding = text;
    root.classList.toggle('finding', Boolean(text));
    for (const chapter of chapters.values()) {
      let hits = 0;
      for (const entry of chapter.groups) {
        const hit = !text || entry.label.toLowerCase().includes(text);
        entry.section.classList.toggle('match-off', !hit);
        if (hit) hits += 1;
      }
      chapter.section.classList.toggle('empty', Boolean(text) && hits === 0);
    }
  }

  // ---- groups --------------------------------------------------------------------------------------

  function openGroup(entry) {
    const open = !entry.isOpen();
    if (finding) {
      nav.clear();
      find('');
    }
    for (const other of groups) if (other !== entry) other.setOpen(false);
    entry.setOpen(open);
    if (!open) return;
    for (const chapter of chapters.values()) if (chapter !== entry.chapter) chapter.setOpen(false);
    entry.chapter.setOpen(true);
    lastChapter = entry.chapter.name;
    nav.active(entry.chapter.name);
    entry.section.scrollIntoView?.({ block: 'nearest' });
  }

  // Adds a titled group under its chapter. Groups open one at a time: opening one closes the rest, so
  // the panel never grows past a few screens while a value is being tuned.
  function group(label, options = {}) {
    const where = chapterOf(label);
    const chapter = ensureChapter(where.chapter);

    const section = document.createElement('section');
    section.className = 'group';
    section.dataset.label = label;

    const head = document.createElement('button');
    head.type = 'button';
    head.className = 'head';
    // The chapter already names the prefix; it stays in the heading, dimmed, so the label still reads
    // as its full name to anything that looks for it.
    if (where.prefix) {
      const prefix = document.createElement('span');
      prefix.className = 'prefix';
      prefix.textContent = where.prefix;
      head.append(prefix);
    }
    head.append(document.createTextNode(where.rest));
    const content = document.createElement('div');
    content.className = 'content';

    const entry = {
      label,
      chapter,
      element: section,
      section,
      isOpen: () => !section.classList.contains('closed'),
      setOpen(open) {
        section.classList.toggle('closed', !open);
      },
    };

    head.addEventListener('click', () => openGroup(entry));

    if (options.open !== true) section.classList.add('closed');
    section.append(head, content);

    // Groups asked for with `top` stack above the other groups of their chapter.
    if (options.top) {
      chapter.inner.insertBefore(section, chapter.inner.children[chapter.tops] ?? null);
      chapter.tops += 1;
    } else {
      chapter.inner.append(section);
    }

    groups.push(entry);
    chapter.groups.push(entry);
    chapter.tally.textContent = String(chapter.groups.length);
    nav.count(chapter.name, chapter.groups.length);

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

  // `/` jumps to the find box while the panel is open, so the hands stay off the mouse between checks.
  window.addEventListener('keydown', (event) => {
    if (event.target.closest?.('input, textarea, select')) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (root.classList.contains('closed')) return;
    if (event.key === '/') {
      event.preventDefault();
      nav.focus();
    }
  });

  return {
    root,
    toggle,
    group,
    find,
    chapters: () => [...chapters.keys()],
    refresh() {
      for (const sync of syncers) sync();
    },
  };
}
