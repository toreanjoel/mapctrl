// The base stats as small line icons, drawn in the overlay's one hand: thin strokes in currentColor on a 24 px
// grid, so a stat reads the same on a card's face, in the stat column and on the held-up card. Only the stats
// have art; a card is drawn with the icon of the stat it does most to.

const svg = (body) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const STAT_ICONS = {
  // Health: a heart.
  hp: svg('<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>'),
  // Attack: two crossing cuts.
  atk: svg('<path d="M5 19 17 5"/><path d="M9 19 19 7"/><path d="M15 5h2v2"/><path d="M17 7h2v2"/>'),
  // Attack speed: a blade with two ticks behind it.
  as: svg('<path d="M8 18 18 6"/><path d="M4 12h4"/><path d="M6 16h3"/><path d="M16 6h2v2"/>'),
  // Move speed: two chevrons up.
  speed: svg('<path d="m7 12 5-5 5 5"/><path d="m7 18 5-5 5 5"/>'),
  // Damage reduction: a shield with a bar through it.
  dr: svg('<path d="M12 3 5 6v5c0 4.4 3 8 7 10 4-2 7-5.6 7-10V6z"/><path d="M8.5 12h7"/>'),
  // Crit chance: a four-point star.
  crit: svg('<path d="M12 3 13.6 10.4 21 12l-7.4 1.6L12 21l-1.6-7.4L3 12l7.4-1.6z"/>'),
  // Crit damage: the star inside a ring.
  critDmg: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 6.5 13 11l4.5 1-4.5 1-1 4.5-1-4.5-4.5-1 4.5-1z"/>'),
  // Roll cooldown: an arc turning back on itself.
  dodge: svg('<path d="M19 12a7 7 0 1 1-2.1-5"/><path d="M17 3v4h-4"/>'),
  // Breath: three wind lines.
  stam: svg('<path d="M4 9h10a2.5 2.5 0 1 0-2.5-2.5"/><path d="M4 13h14a2.5 2.5 0 1 1-2.5 2.5"/><path d="M4 17h6"/>'),
  // Guard: a plain shield.
  def: svg('<path d="M12 3 5 6v5c0 4.4 3 8 7 10 4-2 7-5.6 7-10V6z"/>'),
  // Armour: a shield with a ridge down it.
  armor: svg('<path d="M12 3 5 6v5c0 4.4 3 8 7 10 4-2 7-5.6 7-10V6z"/><path d="M12 3v18"/>'),
  // The body, for the top-left vitals.
  body: svg('<circle cx="12" cy="5.5" r="2"/><path d="M12 8v6"/><path d="m8.5 11 3.5-2 3.5 2"/><path d="m9.5 20 2.5-6 2.5 6"/>'),
  // A foe, for the top-right count.
  foe: svg('<path d="M12 4v16"/><path d="M8 8h8"/><path d="m9 20 3-4 3 4"/>'),
};

// A card's mod key onto the body's stat it lands on: a card's `spd` is the body's `speed`.
const STAT_OF = { spd: 'speed' };
export const statKey = (key) => STAT_OF[key] ?? key;

export function statIcon(key) {
  return STAT_ICONS[statKey(key)] ?? STAT_ICONS.crit;
}

// Which stat a card is drawn with: the one it raises most, or, for a card that only takes away, the one it costs
// most. The sign says which: a card is an augment, a deduct, or both at once.
export function cardSign(mods = {}) {
  const entries = Object.entries(mods).map(([key, value]) => [key, Number(value) || 0]);
  // `dodge` is a cooldown, so its minus is the gain.
  const gain = (key, value) => (key === 'dodge' ? -value : value);
  const ups = entries.filter(([key, value]) => gain(key, value) > 0).sort((a, b) => gain(b[0], b[1]) - gain(a[0], a[1]));
  const downs = entries.filter(([key, value]) => gain(key, value) < 0).sort((a, b) => gain(a[0], a[1]) - gain(b[0], b[1]));
  const lead = ups[0] ?? downs[0] ?? null;
  return {
    stat: lead ? statKey(lead[0]) : null,
    kind: ups.length && downs.length ? 'mixed' : downs.length ? 'deduct' : 'augment',
  };
}
