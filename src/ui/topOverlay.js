// The two top corners of the fight's overlay (ui/overlayStyle.js).
//
// Top left: the body in a diamond, health as a long pale bar with armour and the breath as hairlines under it,
// and the numbers on one line under those, each field in its own fixed column so the row never reflows.
// Top right: how many foes are still standing out of how many the room holds, and the body's base card beside it
// on the same line, on a rule that fades in from the right. Both corners are single lines: nothing here wraps.
//
// Drawn only while a deck is armed, and written only when a number it shows changes.

import { STAT_ICONS } from './icons.js';

export function createTopOverlay() {
  const root = document.createElement('div');
  root.id = 'ov-top';
  root.className = 'hidden';
  root.innerHTML =
    '<div class="vitals">' +
    `<span class="ov-dia">${STAT_ICONS.body}</span>` +
    '<div class="col">' +
    '<em class="bar hp"><b></b></em>' +
    '<em class="bar arm"><b></b></em>' +
    '<em class="bar stam"><b></b></em>' +
    '<span class="num"><b></b><i></i><em></em></span>' +
    '</div>' +
    '</div>' +
    '<div class="foes">' +
    '<span class="rule"></span>' +
    '<div class="row">' +
    '<span class="ov-dia"><i></i></span>' +
    '<span class="label"></span>' +
    '</div>' +
    '</div>';
  document.body.append(root);

  const fill = (name) => root.querySelector(`.vitals .bar.${name} b`);
  const track = (name) => root.querySelector(`.vitals .bar.${name}`);
  const hp = fill('hp');
  const arm = fill('arm');
  const stam = fill('stam');
  const numHealth = root.querySelector('.vitals .num b');
  const numMax = root.querySelector('.vitals .num i');
  const numArm = root.querySelector('.vitals .num em');
  const foeLabel = root.querySelector('.foes .label');
  let last = '';

  const share = (value, max) => (max > 0 ? `${Math.max(0, Math.min(100, (value / max) * 100)).toFixed(1)}%` : '0%');

  // `battle` is game/battle.js; `foes` is every Creep the room holds, standing or not.
  function update(battle, foes = []) {
    const armed = Boolean(battle?.armed && battle.stats);
    root.classList.toggle('hidden', !armed);
    if (!armed) return;
    const v = battle.vitals;
    const s = battle.stamina;
    const standing = foes.filter((foe) => foe.alive !== false).length;
    const health = Math.max(0, Math.round(Number(v.health) || 0));
    const maxHealth = Math.round(Number(v.maxHealth) || 0);
    const armor = Math.round(Number(v.armor) || 0);
    const maxArmor = Math.round(Number(v.maxArmor) || 0);
    const key = `${health}/${maxHealth}/${armor}/${maxArmor}/${Math.round(s.value)}/${s.max}/${s.broken}/${standing}/${foes.length}`;
    if (key === last) return;
    last = key;
    hp.style.width = share(health, maxHealth);
    arm.style.width = share(armor, maxArmor);
    track('arm').classList.toggle('bare', maxArmor <= 0);
    stam.style.width = share(s.value, s.max);
    track('stam').classList.toggle('bare', !(s.max > 0));
    track('stam').classList.toggle('broken', s.broken === true);
    numHealth.textContent = String(health);
    numMax.textContent = `/ ${maxHealth}`;
    // The armour field keeps its place whether or not the body has any, so the row's columns never shift.
    numArm.textContent = maxArmor > 0 ? `ARM ${armor}` : 'ARM —';
    numArm.classList.toggle('bare', maxArmor <= 0);
    foeLabel.textContent = `FOES ${standing} / ${foes.length}`;
  }

  return { update, root };
}
