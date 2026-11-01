// Boot: the config a run starts from, read before the first frame.
//
// `?config=mapctrl-settings.json` starts the run from that file at the project root, laid onto the
// code's defaults before anything is built. With no `config` in the address the browser's store is used, as
// it always was. A file that is missing, unreadable or not a settings object falls back to the store, and the
// answer says so, so the boot can tell the player why the room is not the one they asked for.

import { applyNamed, layerStore, restore } from './settings.js';
import { configName } from './configName.js';
import { showBootNote } from './bootNotice.js';

const TIMEOUT = 8000;

async function fetchText(name) {
  const control = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = control ? setTimeout(() => control.abort(), TIMEOUT) : 0;
  try {
    const response = await fetch(name, { cache: 'no-cache', signal: control?.signal });
    if (!response.ok) return { error: response.status === 404 ? 'is not there' : `came back ${response.status}` };
    return { text: await response.text() };
  } catch (error) {
    return { error: error?.name === 'AbortError' ? 'took too long' : 'could not be reached' };
  } finally {
    clearTimeout(timer);
  }
}

// JSON in, settings object out, or the reason it is not one.
function readConfig(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: 'is not valid JSON' };
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { error: 'is not a settings object' };
  return { data };
}

function say(text, tone) {
  if (typeof console !== 'undefined') (tone === 'warn' ? console.warn : console.info)(`[boot] ${text}`);
  showBootNote(text, tone);
}

function fromStore() {
  const kept = restore();
  return { source: kept ? 'store' : 'defaults', name: null, applied: [], unknown: [], restored: kept, note: null };
}

// The named file did not load: the store still does, and the note says what went wrong.
function fallBack(why) {
  const kept = restore();
  const note = `${why} — started from ${kept ? 'the settings saved in this browser' : 'the code defaults'}`;
  say(note, 'warn');
  return { source: kept ? 'store' : 'defaults', name: null, applied: [], unknown: [], restored: kept, note, fallback: why };
}

// Resolves once CFG is the run's start values; never throws, since a bad address must still open the room.
export async function bootConfig({ search, read = fetchText } = {}) {
  const where = search ?? (typeof location === 'undefined' ? '' : location.search);
  const address = configName(where);
  if (address.error) return fallBack(`?config= — ${address.error}`);
  if (!address.name) return fromStore();

  const fetched = await read(address.name);
  if (fetched.error) return fallBack(`${address.name} ${fetched.error}`);
  const config = readConfig(fetched.text);
  if (config.error) return fallBack(`${address.name} ${config.error}`);

  const { applied, unknown } = applyNamed(config.data, address.name);
  // Dragged values survive a refresh: they are layered on the file while that file is the same one they were
  // dragged on and has not been edited since. An edited file wins over them.
  const layered = layerStore();
  const note = `started from ${address.name} — ${applied.length} values`
    + `${layered ? ' with this browser\'s changes since' : ''}`
    + `${unknown.length ? `, ${unknown.length} this version has no place for` : ''}`;
  say(note, 'ok');
  return { source: 'config', name: address.name, applied, unknown, restored: layered, layered, note };
}
