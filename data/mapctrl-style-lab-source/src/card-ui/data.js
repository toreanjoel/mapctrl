// Card data model for the HUD and every card layout.
// One record per card drives full, inspect and mini; one stat table drives names, icons and which direction is good.
import { STARTER } from '../cards-renderer.js';
import { cardUi } from './color.js';

/** Every stat the card pool touches. `better` decides gain vs deduct; `mode` how card percentages apply. */
export const STATS = {
  hp:    { name: 'Max HP',           abbr: 'HP',    icon: 'stat-hp',    better: 'higher', format: 'int',     base: 100, mode: 'mul' },
  atk:   { name: 'Attack',           abbr: 'ATK',   icon: 'stat-atk',   better: 'higher', format: 'int',     base: 10,  mode: 'mul' },
  as:    { name: 'Attack speed',     abbr: 'AS',    icon: 'stat-as',    better: 'higher', format: 'percent', base: 100, mode: 'mul' },
  spd:   { name: 'Move speed',       abbr: 'SPD',   icon: 'stat-spd',   better: 'higher', format: 'percent', base: 100, mode: 'mul' },
  dr:    { name: 'Damage reduction', abbr: 'DR',    icon: 'stat-dr',    better: 'higher', format: 'percent', base: 0,   mode: 'add' },
  crit:  { name: 'Crit chance',      abbr: 'CRIT',  icon: 'stat-crit',  better: 'higher', format: 'percent', base: 5,   mode: 'add' },
  cdmg:  { name: 'Crit damage',      abbr: 'CDMG',  icon: 'stat-cdmg',  better: 'higher', format: 'percent', base: 150, mode: 'add' },
  dodge: { name: 'Dodge cooldown',   abbr: 'DODGE', icon: 'stat-dodge', better: 'lower',  format: 'seconds', base: 1.0, mode: 'mul' },
  stam:  { name: 'Stamina',          abbr: 'STAM',  icon: 'stat-stam',  better: 'higher', format: 'int',     base: 100, mode: 'mul' },
};
/** Shown in the HUD stat block at all times; CDMG and STAM only appear when a card changes them. */
export const HUD_STATS = ['atk', 'as', 'spd', 'dr', 'crit', 'dodge'];
export const ALL_STATS = ['hp', 'atk', 'as', 'spd', 'dr', 'crit', 'cdmg', 'dodge', 'stam'];

export const ELEMENTS = { fire: 'Fire', ice: 'Ice', lightning: 'Lightning', toxin: 'Toxin', dark: 'Dark', light: 'Light', sand: 'Sand', wind: 'Wind' };
/** Status each element applies (status pips use fixed element colours, never the player's). */
export const STATUS = {
  burn:    { name: 'Burn',    icon: 'st-burn',    color: '#FF4A1C' },
  chill:   { name: 'Chill',   icon: 'st-chill',   color: '#9BE7FF' },
  frozen:  { name: 'Frozen',  icon: 'st-frozen',  color: '#9BE7FF' },
  shock:   { name: 'Shock',   icon: 'st-shock',   color: '#4D7CFF' },
  toxin:   { name: 'Toxin',   icon: 'st-toxin',   color: '#7CFF3A' },
  radiant: { name: 'Radiant', icon: 'st-radiant', color: '#FFE38A' },
  sunder:  { name: 'Sunder',  icon: 'st-sunder',  color: '#D9A55B' },
};

/** Rules text. `summary` cards (pure stat cards) keep their face for the numbers and show the rule only on inspect. */
const TEXT = {
  'heavy-edge':  { summary: true, s: 'Hit harder, swing slower.', f: 'Every hit deals **50% more damage**, but you attack 20% slower.' },
  'quickhand':   { summary: true, s: 'Swing faster, hit lighter.', f: 'You attack **50% faster**, but each hit deals 20% less damage.' },
  'iron-hide':   { summary: true, s: 'Take less damage, move slower.', f: 'You take **15% less damage** and gain 20% Max HP, but move 20% slower.' },
  'vigor':       { summary: true, s: 'Much more health, a little weaker.', f: '**+50% Max HP.** You deal 10% less damage and move 10% slower.' },
  'fleetfoot':   { summary: true, s: 'Move and dodge more often.', f: '**+20% Move speed** and your dodge recharges 30% faster. You deal 20% less damage.' },
  'keen-eye':    { summary: true, s: 'Crit more often, and harder.', f: '**+15% Crit chance** and **+50% Crit damage**, but you take 10% more damage.' },
  'glass-blade': { summary: true, s: 'Huge damage, much less health.', f: '**+60% Attack** and +5% Crit chance, but 40% less Max HP.' },
  'momentum':    { s: 'Hits stack **Attack**. Taking damage resets the stacks.', f: 'Each hit within 2 s of the last adds **+5% Attack**, up to 6 stacks (+30%). All stacks drop when you take damage.' },
  'second-wind': { s: 'Survive one **killing blow** per room.', f: 'Once per room, a lethal hit revives you at **30% Max HP** with 1 s of invulnerability. Bosses: once per phase.' },
  'thorns':      { s: '**Reflects** 30% of melee damage back to the attacker.', f: '**Reflects 30%** of the melee damage you take back to the attacker.' },
  'last-stand':  { s: 'Below **30% HP** you hit harder and faster.', f: 'Below **30% HP**: +40% Attack and +30% Attack speed.' },
  'riposte':     { s: 'Dodge an attack: next hit is a **sure crit**.', f: 'Dodging through an attack makes your next hit a **guaranteed crit** with +50% damage.' },
  'ember':       { s: 'Hits **burn** for 30% extra damage over 3 s.', f: '**Burn:** hits deal 30% extra damage over 3 s. Hitting again refreshes it.' },
  'frost':       { s: 'Hits **chill**. 4 stacks **freeze** for 1.5 s.', f: '**Chill:** each hit slows the target 5%. At 4 stacks it freezes for 1.5 s, and the next hit shatters for +100% damage.' },
  'storm':       { s: '3 **Shock** stacks arc to 2 nearby foes.', f: '**Shock:** 3 stacks discharge, chaining 50% of your Attack to 2 nearby enemies.' },
  'venom':       { s: '**Toxin** stacks to 5. Full stacks weaken.', f: '**Toxin:** stacks to 5, each dealing 4% Attack per second. At 5 stacks the target takes +15% damage and drips pools that reapply Toxin.' },
  'umbra':       { s: '**Corrupt:** heal 8% of the damage you deal.', f: '**Corrupt:** heals you for 8% of the damage you deal.' },
  'radiance':    { s: 'Every 3rd hit calls a **pillar of light**.', f: 'Every 3rd hit on the same target calls a **pillar of light** for 150% Attack in a small area.' },
  'dune':        { s: '**Sunder:** hits strip armor, knock back harder.', f: '**Sunder:** hits strip 5% of the target’s damage reduction, up to 3 stacks, and knock back harder.' },
  'gale':        { s: '**Gust:** harder knockback; dodges push foes.', f: '**Gust:** harder knockback, and your dodge releases a gust that pushes nearby enemies away.' },
};
const ELEMENT_STATUS = { fire: 'burn', ice: 'chill', lightning: 'shock', toxin: 'toxin', light: 'radiant', sand: 'sunder' };

export const isGain = (m) => (STATS[m.stat].better === 'higher' ? m.value > 0 : m.value < 0);

/** STARTER record -> the spec's card record. Values stay in percent (50 = +50%). */
function derive(c) {
  const mods = [...(c.augment?.stats || []), ...(c.deduct?.stats || [])].filter((m) => STATS[m.stat] && m.value);
  const t = TEXT[c.id] || {};
  return {
    id: c.id,
    no: c.no,
    name: c.name,
    category: c.type,
    element: c.element || null,
    status: ELEMENT_STATUS[c.element] || null,
    hex: c.hex,
    ui: cardUi(c.hex),
    art: null,
    gains: mods.filter(isGain).map((m) => ({ stat: m.stat, value: m.value })),
    deducts: mods.filter((m) => !isGain(m)).map((m) => ({ stat: m.stat, value: m.value })),
    passiveShort: t.s || '',
    passiveFull: t.f || t.s || '',
    summary: !!t.summary,
    flavor: c.flavor || '',
    rarity: null,
  };
}
export const CARDS = STARTER.map(derive).sort((a, b) => a.no - b.no);
export const byId = (id) => CARDS.find((c) => c.id === id);

export function typeLabel(card) {
  if (card.category === 'element' && card.element) return `Element · ${ELEMENTS[card.element]}`;
  return card.category === 'effect' ? 'Effect' : 'Stat';
}
/** Signed value as written on a card: "+50%", "−20%" (true minus sign). */
export const fmtMod = (v) => (v > 0 ? '+' : '−') + Math.abs(v) + '%';

/** Final stat value from base and a list of cards. */
export function computeStats(cards) {
  const sum = {};
  for (const c of cards) for (const m of [...c.gains, ...c.deducts]) sum[m.stat] = (sum[m.stat] || 0) + m.value;
  const out = {};
  for (const k of ALL_STATS) {
    const s = STATS[k], d = sum[k] || 0;
    out[k] = s.mode === 'add' ? s.base + d : s.base * Math.max(0.05, 1 + d / 100);
  }
  return out;
}
/** Display a final stat value: ATK 15, AS 80%, DODGE 0.70s. */
export function fmtStat(k, v) {
  const f = STATS[k].format;
  const m = (x) => String(x).replace('-', '−');
  if (f === 'percent') return m(Math.round(v)) + '%';
  if (f === 'seconds') return m(v.toFixed(2)) + 's';
  return m(Math.round(v));
}
/** The difference between two values, signed, in the stat's own units. */
export function fmtDiff(k, a, b) {
  const d = b - a, f = STATS[k].format, s = d > 0 ? '+' : '−', x = Math.abs(d);
  if (f === 'percent') return s + Math.round(x) + '%';
  if (f === 'seconds') return s + x.toFixed(2) + 's';
  return s + Math.round(x);
}
/** Is moving from a to b better for the holder? */
export const better = (k, a, b) => (STATS[k].better === 'higher' ? b > a : b < a);
