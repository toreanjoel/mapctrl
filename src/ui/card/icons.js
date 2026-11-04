// One line-icon family for the HUD: 16 x 16 grid, 2 px padding, outline only, butt caps, miter joins,
// stroke = currentColor. The only filled shape is the diamond (active / selected) and the frozen snowflake.
// Injected once as an inline <symbol> sprite; used with <use href="#mci-name">.

const P = {
  // stats
  'stat-hp': '<path d="M8 13.2 3.1 8.3C1.9 7.1 1.9 5.1 3.1 3.9 4.3 2.7 6.3 2.8 7.4 4.1L8 4.8 8.6 4.1C9.7 2.8 11.7 2.7 12.9 3.9 14.1 5.1 14.1 7.1 12.9 8.3Z"/>',
  'stat-atk': '<path d="M13 3V5.6L7.3 11.3 4.7 8.7 10.4 3Z"/><path d="M3.4 8.2 7.8 12.6"/><path d="M5.2 10.8 2.6 13.4"/>',
  'stat-as': '<path d="M13.5 2.5V4.8L8.8 9.5 6.5 7.2 11.2 2.5Z"/><path d="M5.6 6.6 9.4 10.4"/><path d="M7 9 4.8 11.2"/><path d="M2.5 11H5M2.5 13.5H7"/>',
  'stat-spd': '<path d="M3 3.5 7.5 8 3 12.5"/><path d="M8.5 3.5 13 8 8.5 12.5"/>',
  'stat-dr': '<path d="M8 2.2 13 4V8C13 10.9 10.9 12.9 8 13.8 5.1 12.9 3 10.9 3 8V4Z"/>',
  'stat-crit': '<path d="M8 2 9.3 6.7 14 8 9.3 9.3 8 14 6.7 9.3 2 8 6.7 6.7Z"/>',
  'stat-cdmg': '<path d="M6.8 4.2 7.9 8.1 11.8 9.2 7.9 10.3 6.8 14.2 5.7 10.3 1.8 9.2 5.7 8.1Z"/><path d="M12 2V6M10 4H14"/>',
  'stat-dodge': '<path d="M3 12.5A6 6 0 0 1 11.6 4.4" stroke-dasharray="2.1 1.5"/><path d="M8.6 3.3 12 4.1 11.2 7.5"/>',
  'stat-stam': '<path d="M3.5 13.5V10.5M8 13.5V7.5M12.5 13.5V4.5"/>',
  // statuses
  'st-burn': '<path d="M8 13.8C5.6 13.8 4 12.2 4 10.2 4 7.6 6.4 6.6 6.6 3 8.7 4.3 9.6 6.2 9.4 8 10.3 7.6 10.9 6.8 11 5.8 11.9 6.9 12 8.6 12 10.2 12 12.2 10.4 13.8 8 13.8Z"/>',
  'st-chill': '<path d="M8 2.5V13.5M3.2 5.2 12.8 10.8M3.2 10.8 12.8 5.2"/><path d="M6.6 3.4 8 4.8 9.4 3.4M6.6 12.6 8 11.2 9.4 12.6"/>',
  'st-frozen': '<path d="M8 2 13.2 5V11L8 14 2.8 11V5Z" fill="currentColor" fill-opacity=".35"/><path d="M8 2.5V13.5M3.2 5.2 12.8 10.8M3.2 10.8 12.8 5.2"/>',
  'st-shock': '<path d="M9.6 2 4.6 9H8L6.4 14 11.4 7H8Z"/>',
  'st-toxin': '<path d="M8 2.5C8 2.5 12.3 7 12.3 9.8A4.3 4.3 0 0 1 3.7 9.8C3.7 7 8 2.5 8 2.5Z"/><circle cx="9.6" cy="10" r="1"/>',
  'st-radiant': '<circle cx="8" cy="8" r="2.6"/><path d="M8 1.8V3.8M8 12.2V14.2M1.8 8H3.8M12.2 8H14.2M3.6 3.6 5 5M11 11 12.4 12.4M3.6 12.4 5 11M11 5 12.4 3.6"/>',
  'st-sunder': '<path d="M8 2.2 13 4V6.6L10.6 8 13 9.4C12.4 11.5 10.6 13.1 8 13.8 5.1 12.9 3 10.9 3 8V4Z"/>',
  // ui
  'lock': '<path d="M3.8 7.5H12.2V13.5H3.8Z"/><path d="M5.6 7.5V5.4A2.4 2.4 0 0 1 10.4 5.4V7.5"/><path d="M8 9.8V11.4"/>',
  'dia': '<path d="M8 2 14 8 8 14 2 8Z" fill="currentColor" stroke="none"/>',
  'dia-o': '<path d="M8 2.6 13.4 8 8 13.4 2.6 8Z"/>',
  'arrow-r': '<path d="M2.5 8H13M9.5 4.5 13 8 9.5 11.5"/>',
};

export const ICON_NAMES = Object.keys(P);

let injected = false;
export function ensureSprite() {
  if (injected || typeof document === 'undefined') return;
  injected = true;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden');
  svg.innerHTML = Object.entries(P)
    .map(([k, d]) => `<symbol id="mci-${k}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-linecap="butt" stroke-linejoin="miter" stroke-miterlimit="8">${d}</symbol>`)
    .join('');
  document.body.prepend(svg);
}
/** Inline icon. size class sets the stroke: 12 -> 1.25 px (in a 16 grid that is 1.67), 16 -> 1.5 px. */
export const icon = (name, cls = '') => `<svg class="mci ${cls}" aria-hidden="true" focusable="false"><use href="#mci-${name}"/></svg>`;
