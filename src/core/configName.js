// The settings file a page address asks to boot from: `?config=<file>`.

// A bare file name at the project root — no folder, no `..`, no scheme: nothing a browser would resolve
// somewhere other than next to index.html.
const FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*\.json$/;

// Reads `config` out of a search string.
//   { name }  a settings file is asked for
//   { error } the address asks for something we will not fetch, and why
//   {}        no config in the address at all
export function configName(search) {
  let raw;
  try {
    raw = new URLSearchParams(search ?? '').get('config');
  } catch {
    return { error: 'the address could not be read' };
  }
  if (raw === null) return {};
  const name = raw.trim();
  if (!name) return { error: 'it names no file' };
  if (!FILE_NAME.test(name)) return { error: `“${name}” is not a settings file name` };
  return { name };
}
