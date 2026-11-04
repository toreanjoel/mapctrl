// Entry: which page the address asks for, before anything is built.
//
// `?mode=cards` opens the card sandbox and `?mode=vfx` the effects sandbox; no `mode`, or one this version does
// not know, boots the room, and an unknown value says so rather than opening a page that is not what was asked
// for. The settings and the card set are read first — the sandboxes draw from them and the room is built out of
// them — so nothing of the room exists when a sandbox is what the address asked for.

import { CFG } from './config.js';
import { bootConfig } from './core/boot.js';
import { readMode } from './core/mode.js';
import { showBootNote } from './core/bootNotice.js';
import { loadShelf, shelfProblems } from './cards/shelf.js';
import { startRoom } from './room.js';
import { startCardSandbox } from './sandbox/cards.js';

// The run starts from `?config=<file>` when the address names one, and from this browser's saved tuning
// otherwise. Awaited here, before anything is built, so every value the page reads is the config's — the
// loader covers the page while the file is on its way.
const boot = await bootConfig();

// The card set is part of those settings, so it is read here too — before the shrine screen, the hand on the
// HUD or the deck exists, and after the file has landed. Whatever the settings got wrong is logged (inside
// loadShelf) and said on screen once, so a card that was skipped is not a mystery later.
loadShelf(CFG.cards);
const cardProblems = shelfProblems();
if (cardProblems.length) {
  const line = `cards: ${cardProblems.length} problem${cardProblems.length === 1 ? '' : 's'} — ${cardProblems[0].where} ${cardProblems[0].why}`;
  showBootNote(boot?.note ? `${boot.note} · ${line}` : line, 'warn');
}

const mode = readMode(location.search);
if (mode.error) showBootNote(`mode — ${mode.error}`, 'warn');

if (mode.mode === 'cards') {
  startCardSandbox();
} else if (mode.mode === 'vfx') {
  // The effects sandbox has no home yet (goal 3 of spec-bb55cb builds it): say so, and open the room.
  showBootNote('mode — the vfx sandbox is not built yet; the room is opening', 'warn');
  startRoom();
} else {
  startRoom();
}
