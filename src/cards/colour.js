// The build's colour: what a body looks like because of the cards it is carrying.
//
// One colour per card, blended into one for the body. It is a readout, not decoration: two bodies with different
// cards read differently at a glance, and an enemy's colour says what it is carrying before it swings.
//
// The blend is done in OKLab, not RGB, and the chroma is pushed back up to the average of the cards' own. Averaging
// in RGB turns opposite colours to grey — Ember beside Frost comes out a washed-out #E0A69A — while a plain OKLab
// average leaves a salmon that has lost the fire. Restoring the chroma is what keeps a fire card next to an ice
// card reading as fire and ice rather than as dull brick.
//
// Weights are per kind: an element card weighs 3, an effect card 2, a stat card 1, so one Ember beside two stat
// cards still reads as fire. The accent is the raw hex of the heaviest card (ties go to the most recently
// attached), for trail tails, smoke edges and flame tips.
//
// The body fades from the old colour to the new over about 0.4 s, so a discard reads as a moment rather than a
// jump. That fade is the only stateful thing here: everything else is a pure function of the cards.

export const KIND_WEIGHT = { element: 3, effect: 2, stat: 1 };
export const NO_CARD_COLOUR = '#d8dee6';
export const FADE_SECONDS = 0.4;

// ---- colour space ---------------------------------------------------------------------------------

const unit = (value) => Math.max(0, Math.min(1, value));

export function rgbOf(hex) {
  const text = String(hex ?? '').trim().replace(/^#/, '');
  const full = text.length === 3 ? text.split('').map((c) => c + c).join('') : text;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  const n = parseInt(full, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function hexOf({ r, g, b }) {
  const part = (value) => Math.round(unit(value / 255) * 255).toString(16).padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

export function isColour(value) {
  return rgbOf(value) !== null;
}

// sRGB (0-255) → linear light → OKLab. The standard Björn Ottosson matrices.
function toLinear(channel) {
  const c = unit(channel / 255);
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function fromLinear(value) {
  const c = unit(value);
  return 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
}

export function labOf({ r, g, b }) {
  const lr = toLinear(r);
  const lg = toLinear(g);
  const lb = toLinear(b);
  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;
  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);
  return {
    L: 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  };
}

export function rgbOfLab({ L, a, b }) {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3;
  const m = m_ ** 3;
  const s = s_ ** 3;
  return {
    r: fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  };
}

export const chromaOf = (lab) => Math.hypot(lab.a, lab.b);

// ---- the blend ------------------------------------------------------------------------------------

const kindOf = (card) => {
  const kind = String(card?.kind ?? '').toLowerCase();
  if (KIND_WEIGHT[kind]) return kind;
  // A card written before `kind` existed is judged by what it carries: an element or a status makes it an
  // element card, a named passive makes it an effect card, and a pure stat card is the rest.
  if (card?.status || card?.element) return 'element';
  if (card?.passives?.length || card?.passive) return 'effect';
  return 'stat';
};

export function blendWeight(card, weights = KIND_WEIGHT) {
  return Number(weights?.[kindOf(card)] ?? KIND_WEIGHT[kindOf(card)]);
}

// "Blend in OKLab, then push the saturation back up to the cards' average."
export function blendPoints(entries) {
  const total = entries.reduce((sum, entry) => sum + entry.weight, 0);
  if (!total) return null;
  let L = 0;
  let a = 0;
  let b = 0;
  let chroma = 0;
  for (const entry of entries) {
    L += entry.lab.L * entry.weight;
    a += entry.lab.a * entry.weight;
    b += entry.lab.b * entry.weight;
    chroma += chromaOf(entry.lab) * entry.weight;
  }
  const mixed = { L: L / total, a: a / total, b: b / total };
  const average = chroma / total;
  const own = chromaOf(mixed);
  if (own > 1e-6 && own < average) {
    const scale = average / own;
    mixed.a *= scale;
    mixed.b *= scale;
  }
  return mixed;
}

// A colour, and which card it leans on: `primary` tints the body and its effects, `accent` is the raw hex of the
// heaviest card — the tail of a trail, the edge of smoke, the tip of a flame.
export function colourOf(cards = [], { weights = KIND_WEIGHT, none = NO_CARD_COLOUR } = {}) {
  const entries = [];
  let accent = null;
  let accentWeight = -1;
  let total = 0;
  for (const card of cards) {
    const rgb = rgbOf(card?.hex);
    if (!rgb) continue;
    const weight = blendWeight(card, weights);
    const lab = labOf(rgb);
    entries.push({ lab, weight, hex: hexOf(rgb) });
    total += weight;
    // Ties go to the most recently attached: the hand is in attach order, so the last one wins.
    if (weight >= accentWeight) {
      accent = entries[entries.length - 1].hex;
      accentWeight = weight;
    }
  }
  if (!entries.length) return { primary: none, accent: none, weight: 0, cards: 0 };
  const mixed = blendPoints(entries);
  return { primary: hexOf(rgbOfLab(mixed)), accent, weight: total, cards: entries.length };
}

// The card the body leans on hardest — ties go to the most recently attached. Its shape is the aura the body
// wears (the VFX draws it) and its raw hex is the accent, so the two always agree about which card is loudest.
export function heaviestCard(cards = [], weights = KIND_WEIGHT) {
  let best = null;
  let weight = -1;
  for (const card of cards ?? []) {
    if (!card) continue;
    const w = blendWeight(card, weights);
    if (w >= weight) {
      best = card;
      weight = w;
    }
  }
  return best;
}

// The aura's name for a hand of cards: '' for a body carrying nothing, so nothing is drawn.
export function auraNameOf(cards = [], weights = KIND_WEIGHT) {
  const card = heaviestCard(cards, weights);
  return String(card?.aura ?? '').trim();
}

// Straight from a hex to a slightly shifted one, for a body that has no cards yet.
export function primaryOf(cards, options) {
  return colourOf(cards, options).primary;
}

// ---- the fade -------------------------------------------------------------------------------------

// OKLab is also the space the 0.4 s fade runs in, so a discard does not flash through grey on the way.
export function mixColour(from, to, t) {
  const a = rgbOf(from);
  const b = rgbOf(to);
  if (!a) return b ? hexOf(b) : NO_CARD_COLOUR;
  if (!b) return hexOf(a);
  const share = unit(Number(t) || 0);
  if (share <= 0) return hexOf(a);
  if (share >= 1) return hexOf(b);
  const la = labOf(a);
  const lb = labOf(b);
  return hexOf(rgbOfLab({
    L: la.L + (lb.L - la.L) * share,
    a: la.a + (lb.a - la.a) * share,
    b: la.b + (lb.b - la.b) * share,
  }));
}

// The live colour a body wears: `set()` when a card is attached or put back, `tick(dt)` once a frame. Reads out as
// `hex` (what to draw now), `target` (where it is going) and `accent` (the heaviest card's own colour).
export function createBuildColour({ fadeSeconds = FADE_SECONDS, weights = KIND_WEIGHT, none = NO_CARD_COLOUR } = {}) {
  let target = none;
  let accent = none;
  let shown = none;
  let since = 0;
  let from = none;
  let total = 0;
  let count = 0;

  function set(cards = []) {
    const found = colourOf(cards, { weights, none });
    if (found.primary === target) {
      accent = found.accent;
      total = found.weight;
      count = found.cards;
      return found;
    }
    from = shown;
    target = found.primary;
    accent = found.accent;
    total = found.weight;
    count = found.cards;
    since = 0;
    return found;
  }

  function tick(dt) {
    const span = Math.max(0.001, Number(fadeSeconds) || FADE_SECONDS);
    if (shown === target) return shown;
    since += Math.max(0, Number(dt) || 0);
    shown = since >= span ? target : mixColour(from, target, since / span);
    return shown;
  }

  // The colour as it stands, with no time passed: the target once the fade is over, the blend part way through.
  function current() {
    return shown;
  }

  return {
    set,
    tick,
    get hex() {
      return shown;
    },
    get target() {
      return target;
    },
    get accent() {
      return accent;
    },
    get weight() {
      return total;
    },
    get cards() {
      return count;
    },
    get fading() {
      return shown !== target;
    },
    current,
  };
}
