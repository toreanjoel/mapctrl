// The boot's own line on screen, before there is a HUD to say anything: which config the run started from,
// or why the named one did not load. It sits above the loader and takes itself away.

const NOTE_LIFE = 9000;

const NOTE_COLORS = { ok: '#9ad0a0', warn: '#e8c07a', info: '#d8d8d8' };

let noteTimer = 0;

// `tone` is ok, warn or info. Safe to call where there is no document (the checks run the boot in node).
export function showBootNote(text, tone = 'info') {
  if (typeof document === 'undefined' || !document.body) return;
  let line = document.getElementById('boot-note');
  if (!line) {
    line = document.createElement('div');
    line.id = 'boot-note';
    line.style.cssText = [
      'position: fixed', 'left: 14px', 'bottom: 14px', 'max-width: min(560px, 80vw)',
      'padding: 6px 10px', 'border-radius: 4px', 'z-index: 6',
      'font: 12px/1.45 ui-monospace, SFMono-Regular, Menlo, monospace',
      'background: rgba(14, 15, 20, 0.86)', 'transition: opacity 0.6s ease-out',
    ].join('; ');
    document.body.appendChild(line);
  }
  line.textContent = text;
  line.style.color = NOTE_COLORS[tone] ?? NOTE_COLORS.info;
  line.style.opacity = '1';
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => {
    if (!line.isConnected) return;
    line.style.opacity = '0';
    setTimeout(() => line.remove(), 700);
  }, NOTE_LIFE);
}
