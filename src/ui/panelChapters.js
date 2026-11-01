// Which chapter a tuning group belongs to, so ~45 flat groups read as a handful of sections.
// A label carries its chapter before the first ' · ' ('Feel · guard' → Feel); a bare label is
// placed by BARE below. Pure, so the panel and its checks agree on the answer.

// Browsing order of the chips; a chapter not listed here follows the listed ones, in the order its
// first group was made.
export const CHAPTER_ORDER = ['Feel', 'Hero', 'Look', 'Scene', 'Cards', 'Presets'];

const BARE = {
  Room: 'Scene',
  Camera: 'Scene',
  Effects: 'Scene',
  Dummies: 'Scene',
  Time: 'Scene',
  Aim: 'Hero',
  Movement: 'Hero',
  Input: 'Hero',
  'Combat feel': 'Hero',
  'Feel meters': 'Feel',
  Presets: 'Presets',
};

const SEPARATOR = ' · ';

// label → { chapter, prefix, rest }. `prefix` plus `rest` is always the label itself, character for
// character, so a group's heading still reads as its full name to anything that looks for it.
export function chapterOf(label) {
  const text = String(label ?? '');
  const cut = text.indexOf(SEPARATOR);
  if (cut > 0) {
    return {
      chapter: text.slice(0, cut),
      prefix: text.slice(0, cut + SEPARATOR.length),
      rest: text.slice(cut + SEPARATOR.length),
    };
  }
  return { chapter: BARE[text] ?? 'Scene', prefix: '', rest: text };
}

export function chapterRank(chapter) {
  const at = CHAPTER_ORDER.indexOf(chapter);
  return at < 0 ? CHAPTER_ORDER.length : at;
}
