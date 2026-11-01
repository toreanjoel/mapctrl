// The panel's card-shelf group: what the run's settings actually say a card is, read back after the shelf has
// been loaded (cards/shelf.js), with the entries that had to be skipped or clamped listed underneath.
//
// Read-only on purpose. Cards are authored in the settings file (`mapctrl-settings.json`, or whatever
// `?config=` names) and come back through export, so editing them by hand in the panel would be a second
// place to keep a card set; the panel's job is to show what was read and what was wrong with it. Reload after
// changing the file — the shelf is read once, at boot.

import { BASE_CARDS, POOL, START, SUITS, colourOfCards, shelfProblems } from '../cards/shelf.js';
import { STAT_ROWS } from '../cards/labels.js';
import { heading, note } from './fields.js';

// A colour and its accent as a short tag, so a card list can be read at a glance in the panel.
const colours = (hex) => `${hex}`;

// The one body's stat line as a row: its name, its colour, then every stat it is played with.
export function baseRow(base) {
  const stat = (key) => {
    const value = Number(base.stats?.[key] ?? 0);
    return key === 'speed' ? `${Math.round(value * 100)}%` : `${Math.round(value * 10) / 10}`;
  };
  const colour = colourOfCards([]).primary;
  return `${base.name} · ${colours(colour)} ${STAT_ROWS.map((row) => `${stat(row.key)} ${row.name}`).join(' · ')}`;
}

// Everything the group prints, as text, so a check can read it without a browser.
export function cardShelfLines() {
  const start = START;
  const byKind = (kind) => POOL.filter((card) => card.kind === kind).length;
  const lines = [
    `${BASE_CARDS.length} body · ${POOL.length} cards · ${byKind('stat')} stat, ${byKind('effect')} effect, ${byKind('element')} element`,
    ...BASE_CARDS.map(baseRow),
    `start deck · ${start.cards.length} cards · no cards worn reads ${colourOfCards([]).primary}`,
    ...POOL.map((card) => `${card.name} · ${card.hex} · ${card.aura ?? ''}${card.status ? ` · ${card.status}` : ''}${(card.passives ?? []).length ? ` · ${card.passives.join('+')}` : ''}`),
  ];
  const problems = shelfProblems();
  for (const problem of problems.slice(0, 6)) lines.push(`${problem.level === 'skip' ? 'skipped' : 'fixed'} · ${problem.where} ${problem.why}`);
  if (problems.length > 6) lines.push(`… and ${problems.length - 6} more in the console`);
  return lines;
}

export function createCardShelfLab({ panel }) {
  const group = panel.group('Cards · shelf', { top: true });
  for (const line of cardShelfLines()) {
    const flagged = line.startsWith('skipped') || line.startsWith('fixed') || line.startsWith('…');
    group.add(note(line, flagged ? 'status bad' : 'status'));
  }
  group.add(note(shelfProblems().length ? 'Played with what is valid — the rest is in the console.' : 'The card set reads clean.', 'status'));
  group.add(heading('where a card is written'));
  group.add(note('CFG.cards in the run\'s settings file: `bases` are the bodies (stats hp, atk, speed, def, armor, stam), `pool` the cards a deck is drawn from (mods hp, atk, spd — percent points — def, armor, stam), `start` the deck the shrine opens on. Export from Presets writes the whole set out; anything unreadable is listed above and logged, and the rest still plays.'));
}
