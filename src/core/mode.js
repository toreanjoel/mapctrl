// Which page the address asks for: the room, or one of the sandboxes.
//
// `?mode=cards` is the card sandbox and `?mode=vfx` the effects sandbox. No `mode`, an empty one, or one this
// version does not know boots the room; the caller is told which value was not understood so it can say so on
// screen, the way `core/configName.js` reports a bad `?config=`.

export const MODES = ['room', 'cards', 'vfx'];

// search string -> { mode: 'room' | 'cards' | 'vfx', error? }
export function readMode(search) {
  let raw;
  try {
    raw = new URLSearchParams(search ?? '').get('mode');
  } catch {
    return { mode: 'room', error: 'the address could not be read' };
  }
  if (raw === null) return { mode: 'room' };
  const name = raw.trim().toLowerCase();
  if (!name) return { mode: 'room' };
  if (MODES.includes(name)) return { mode: name };
  return { mode: 'room', error: `“${raw.trim()}” is not a mode — the room is opening` };
}
