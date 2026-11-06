
  /* ============================================================
     ANIME CEL STYLE — same layout, same data, same render() API.
     Matches the in-game VFX: flat three-tone bands with hard edges,
     art fills the card behind a fading background, outlined display type, matte.
     ============================================================ */
  const DISPLAY = "'Chakra Petch', 'Segoe UI', sans-serif";
  const BODY = "Archivo, 'Helvetica Neue', Arial, sans-serif";
  const fUI = (w, px, it) => `${it ? 'italic ' : ''}${w} ${px}px "Chakra Petch", sans-serif`;

  function hash(s){ let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed){ let s = seed || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

  /** The card's three VFX roles, from its color: core (near white), main, deep. Same roles as the effects palette. */
  function roles(hex){
    const c = toOklch(hex), C = Math.max(c.C, 0.03);
    return {
      core: fromOklch(0.95, Math.min(C * 0.35, 0.05), c.h),
      main: fromOklch(Math.max(c.L, 0.72), Math.min(C, 0.17), c.h),
      deep: fromOklch(0.42, Math.min(C * 1.05, 0.16), c.h + 0.15),
    };
  }

  /* Card rendering style. The cards follow the VFX rules: flat tone bands with hard
     edges, ink outlines, no soft glow. setStyle() is how the game (or the lab) sets it. */
  const STYLE = { fade: 'stepped', celArt: true, levels: 4, ink: 0.55, inkColor: '#07080B' };
  function setStyle(o){ Object.assign(STYLE, o || {}); }

  /** Anime filter for real art: simplify, posterize each channel into N flat levels, then draw ink where bands meet. */
  function celFilter(id){
    const N = Math.max(2, Math.min(8, Math.round(STYLE.levels)));
    const table = Array.from({ length: N }, (_, i) => ((i + .5) / N).toFixed(3)).join(' ');
    const thr = Array.from({ length: 10 }, (_, i) => (i < 2 ? 0 : STYLE.ink).toFixed(2)).join(' ');
    return `<filter id="${id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">`
      + `<feGaussianBlur stdDeviation="1" result="s"/>`
      + `<feComponentTransfer in="s" result="p"><feFuncR type="discrete" tableValues="${table}"/><feFuncG type="discrete" tableValues="${table}"/><feFuncB type="discrete" tableValues="${table}"/></feComponentTransfer>`
      + (STYLE.ink > 0
        ? `<feColorMatrix in="p" type="luminanceToAlpha" result="l"/>`
          + `<feConvolveMatrix in="l" order="3" kernelMatrix="-1 -1 -1 -1 8 -1 -1 -1 -1" result="e"/>`
          + `<feComponentTransfer in="e" result="m"><feFuncA type="discrete" tableValues="${thr}"/></feComponentTransfer>`
          + `<feFlood flood-color="${STYLE.inkColor}"/><feComposite in2="m" operator="in" result="ink"/>`
          + `<feMerge><feMergeNode in="p"/><feMergeNode in="ink"/></feMerge>`
        : '')
      + `</filter>`;
  }

  /** Gradient stops: hard steps (cel) or a smooth taper, per STYLE.fade. */
  function stops(list, stepped = STYLE.fade === 'stepped'){
    if (!stepped) return list.map(([o, c, a]) => `<stop offset="${o.toFixed(3)}" stop-color="${c}" stop-opacity="${a}"/>`).join('');
    let out = '';
    list.forEach(([o, c, a], i) => {
      if (i) out += `<stop offset="${o.toFixed(3)}" stop-color="${list[i - 1][1]}" stop-opacity="${list[i - 1][2]}"/>`;
      out += `<stop offset="${o.toFixed(3)}" stop-color="${c}" stop-opacity="${a}"/>`;
    });
    return out;
  }

  /**
   * Art fills the whole card. Real art goes through the anime filter. With no image,
   * the placeholder is flat cel bands in the card's colour, ready for real art.
   * The background comes in below it in hard steps, so the art reads large behind the text.
   */
  function artLayer(card, W, H, fadeFrom, id){
    const P = artTones(card.hex), o = [];
    if (card.art) {
      if (STYLE.celArt) o.push(`<defs>${celFilter(id + 'x')}</defs><g filter="url(#${id}x)">${artFill(card, { x:0, y:0, w:W, h:H }, id)}</g>`);
      else o.push(artFill(card, { x:0, y:0, w:W, h:H }, id));
    } else {
      o.push(`<defs><linearGradient id="${id}p" x1="0" y1="0" x2="0" y2="1">${stops([[0, P.top, 1], [.3, P.mid, 1], [.62, P.low, 1]], true)}</linearGradient></defs>`
        + `<rect width="${W}" height="${H}" fill="url(#${id}p)"/>`);
    }
    const a = fadeFrom / H;
    o.push(`<defs><linearGradient id="${id}f" x1="0" y1="0" x2="0" y2="1">`
      + stops([[a * .55, T.body, 0], [a * .78, T.body, .4], [a * .95, T.body, .78], [Math.min(.98, a * 1.1), T.body, .95]])
      + `</linearGradient></defs><rect width="${W}" height="${H}" fill="url(#${id}f)"/>`);
    return o.join('');
  }

  /** The one line of card color: main line over a deep underlay, straight ends. */
  function colorLine(x1, x2, y, k, R){
    const t = 1.5 * k;
    return `<rect x="${n(x1)}" y="${n(y - t / 2)}" width="${n(x2 - x1)}" height="${n(t * 2)}" fill="${R.deep}" fill-opacity=".55"/>`
      + `<rect x="${n(x1)}" y="${n(y - t / 2)}" width="${n(x2 - x1)}" height="${n(t)}" fill="${R.main}"/>`;
  }

  const META = {
    small:    { W:112, H:156, c:6,  B:0 },
    standard: { W:240, H:336, c:11, B:0 },
    large:    { W:360, H:504, c:16, B:0 },
    back:     { W:240, H:336, c:11, B:0 },
    slot:     { W:112, H:156, c:6,  B:0 },
    'slot-standard': { W:240, H:336, c:11, B:0 }
  };
  const wrapSvg = (m, body, label) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${-m.B} ${m.W} ${m.H + m.B}" width="${m.W}" height="${m.H + m.B}" role="img" aria-label="${esc(label)}">${body}</svg>`;

  function footItems(card, side, max){
    const sec = normalize(card)[side], out = [];
    if (sec.key) out.push({ label:sec.key.label || (side === 'augment' ? 'Effect' : 'Drawback'), alt:sec.key.short || String(sec.key.label || '').split(' ')[0], value:sec.key.value });
    sec.stats.forEach(m => out.push({ label:STATS[m.stat].name, alt:STATS[m.stat].abbr, value:fmt(m.value) }));
    if (!out.length && sec.effect.trim()) out.push({ label: side === 'augment' ? 'Effect' : 'Drawback', alt:'', value:'—' });
    return out.slice(0, max);
  }
  function fitLabel(item, maxW, fs, ls, preferAlt){
    let t = String((preferAlt && item.alt) ? item.alt : item.label).toUpperCase(), f = fs, l = ls;
    const w = () => tw(t, fUI(600, f), l);
    if (w() > maxW) l = Math.min(l, ls * .45);
    if (w() > maxW && item.alt && !preferAlt) { t = String(item.alt).toUpperCase(); l = ls; if (w() > maxW) l = Math.min(l, ls * .45); }
    while (w() > maxW && f > 7) f -= .5;
    return { t, f, l };
  }
  function fitValue(v, maxW, fs){ let f = fs; while (f > fs * .55 && tw(v, fUI(700, f)) > maxW) f -= .5; return f; }

  const SPEC = {
    large: { pad:26, art:258, seam:22, typeY:40, typeFs:11, typeLs:2.6, gemR:4.6, noFs:10.5,
      nameMax:36, nameMin:20, nameY:250, nameLs:.6, lineY:270, txtFs:15.5, txtLh:23, txtTop:298, flFs:16.5,
      labFs:10, labLs:2, valFs:32, itemH:60, valOff:40, gap:24, bottom:32, tri:6 },
    standard: { pad:18, art:172, seam:15, typeY:27, typeFs:9.5, typeLs:2, gemR:3.4, noFs:8.5,
      nameMax:24, nameMin:14, nameY:167, nameLs:.4, lineY:181, txtFs:11.5, txtLh:16.5, txtTop:200, flFs:12.5,
      labFs:8.5, labLs:1.4, valFs:22, itemH:42, valOff:28, gap:16, bottom:20, tri:4.6 }
  };

  // STANDARD and LARGE: full-bleed art fading into the background, name, the color line, sentence, numbers at the foot
  function renderFace(card, key){
    const m = META[key], S = SPEC[key], W = m.W, H = m.H, k = W / 240, id = nid();
    const R = roles(card.hex), cd = normalize(card), name = String(card.name || 'Untitled').toUpperCase(), o = [];
    o.push(`<defs><clipPath id="${id}c"><path d="${chamfer(W, H, m.c)}"/></clipPath></defs>`);
    o.push(`<g clip-path="url(#${id}c)"><rect width="${W}" height="${H}" fill="${T.body}"/>`
      + artLayer(card, W, H, S.art, id + 'a') + `</g>`);
    if (card.artFg) o.push(`<image href="${esc(card.artFg)}" x="0" y="${n(-36 * k)}" width="${W}" height="${n(S.art + 36 * k)}" preserveAspectRatio="xMidYMax meet"/>`);
    o.push(edge(m));

    // type label
    o.push(`<text x="${S.pad}" y="${S.typeY}" font-family="${DISPLAY}" font-weight="600" font-size="${S.typeFs}" letter-spacing="${S.typeLs}" fill="${T.text}" stroke="${T.ink}" stroke-opacity=".5" stroke-width="${n(2.4 * k)}" stroke-linejoin="round" paint-order="stroke">${esc(typeLabel(card))}</text>`);

    // name where the art fades out: heavy italic display with an ink outline
    let nfs = S.nameMax; while (nfs > S.nameMin && tw(name, fUI(700, nfs, true), S.nameLs) > W - 2 * S.pad) nfs -= .5;
    o.push(`<text x="${S.pad}" y="${S.nameY}" font-family="${DISPLAY}" font-style="italic" font-weight="700" font-size="${nfs}" letter-spacing="${S.nameLs}" fill="${T.text}" stroke="${T.ink}" stroke-width="${n(4 * k)}" stroke-linejoin="round" paint-order="stroke">${esc(name)}</text>`);
    o.push(colorLine(S.pad, W - S.pad, S.lineY, k, R));

    // number row: augment left, deduct right
    const left = footItems(card, 'augment', 2), right = footItems(card, 'deduct', 2), rows = Math.max(1, left.length, right.length);
    const footTop = H - S.bottom - ((rows - 1) * S.itemH + S.valOff), footLine = footTop - S.gap;
    const colGap = S.gap * .8, colW = W / 2 - S.pad - colGap;
    o.push(`<path d="M${S.pad} ${n(footLine)}H${W - S.pad}" stroke="${T.line}" stroke-width="1"/>`);
    o.push(`<path d="M${W / 2} ${n(footTop - 4 * k)}V${n(H - S.bottom + 4 * k)}" stroke="${T.line}" stroke-width="1"/>`);
    const col = (items, x, good) => items.forEach((it, i) => {
      const top = footTop + i * S.itemH, color = good ? T.gain : T.deduct;
      const lab = fitLabel(it, colW - S.tri - 6 * k, S.labFs, S.labLs, false);
      o.push(tri(x, top + S.labFs * .8 - S.labFs * .36, good, color, S.tri));
      o.push(`<text x="${n(x + S.tri + 6 * k)}" y="${n(top + S.labFs * .8)}" font-family="${DISPLAY}" font-weight="600" font-size="${lab.f}" letter-spacing="${n(lab.l)}" fill="${color}">${esc(lab.t)}</text>`);
      const vf = fitValue(it.value, colW, S.valFs);
      o.push(`<text x="${n(x)}" y="${n(top + S.valOff)}" font-family="${DISPLAY}" font-weight="700" font-size="${vf}" fill="${T.text}" style="font-variant-numeric:tabular-nums">${esc(it.value)}</text>`);
    });
    col(left, S.pad, true); col(right, W / 2 + colGap, false);

    // the sentence
    const room = footLine - 12 * k;
    let y = S.txtTop;
    const para = (text, good) => {
      if (!text || !text.trim() || y > room) return;
      const maxL = Math.max(1, Math.floor((room - y) / S.txtLh) + 1), indent = good ? 0 : S.tri + 6 * k;
      const wr = wrapRich(text, W - 2 * S.pad - indent, S.txtFs, 'sans', maxL);
      if (!good) o.push(tri(S.pad, y - S.txtFs * .36, false, T.deduct, S.tri));
      wr.lines.forEach((ln, i) => o.push(richLine(ln, S.pad + indent, y + i * S.txtLh, 'start', `font-family="${BODY}" font-weight="400" font-size="${S.txtFs}" fill="${T.text}" fill-opacity="${good ? .9 : .7}"`)));
      y += wr.lines.length * S.txtLh + S.txtLh * .45;
    };
    para(cd.augment.effect || cd.augment.effectFull, true);
    para(cd.deduct.effect || cd.deduct.effectFull, false);
    if (y === S.txtTop && card.flavor && card.flavor.trim()) {
      const maxL = Math.max(1, Math.min(3, Math.floor((room - y) / (S.flFs * 1.4)) + 1));
      wrapRich(card.flavor, W - 2 * S.pad, S.flFs, 'serif', maxL, true).lines.forEach((ln, i) => o.push(richLine(ln, S.pad, y + i * S.flFs * 1.4, 'start', `font-family="${DISPLAY}" font-style="italic" font-size="${S.flFs}" fill="${T.text}" fill-opacity=".55"`)));
    }
    return wrapSvg(m, o.join(''), `${card.name || 'Untitled'} card`);
  }

  // SMALL: art band, name, color line, one number each side
  function renderSmall(card){
    const m = META.small, W = m.W, H = m.H, id = nid(), k = W / 240, R = roles(card.hex), name = String(card.name || 'Untitled').toUpperCase(), o = [], ART = 88;
    o.push(`<defs><clipPath id="${id}c"><path d="${chamfer(W, H, m.c)}"/></clipPath></defs>`);
    o.push(`<g clip-path="url(#${id}c)"><rect width="${W}" height="${H}" fill="${T.body}"/>${artLayer(card, W, H, ART, id + 'a')}</g>`);
    o.push(edge(m));
    let fs = 12.5; while (fs > 8.5 && tw(name, fUI(700, fs, true), .2) > 96) fs -= .5;
    o.push(`<text x="8" y="${ART - 3}" font-family="${DISPLAY}" font-style="italic" font-weight="700" font-size="${fs}" letter-spacing=".2" fill="${T.text}" stroke="${T.ink}" stroke-width="2.4" stroke-linejoin="round" paint-order="stroke">${esc(name)}</text>`);
    o.push(colorLine(8, 104, ART + 6, .6, R));
    o.push(`<path d="M56 118V148" stroke="${T.line}" stroke-width="1"/>`);
    const cell = (it, x, good) => {
      if (!it) return;
      const lab = fitLabel(it, 43, 8, .8, true), vf = fitValue(it.value, 44, 15);
      o.push(`<text x="${x}" y="126" font-family="${DISPLAY}" font-weight="600" font-size="${lab.f}" letter-spacing="${n(lab.l)}" fill="${good ? T.gain : T.deduct}">${esc(lab.t)}</text>`);
      o.push(`<text x="${x}" y="144" font-family="${DISPLAY}" font-weight="700" font-size="${vf}" fill="${T.text}" style="font-variant-numeric:tabular-nums">${esc(it.value)}</text>`);
    };
    cell(footItems(card, 'augment', 1)[0], 8, true);
    cell(footItems(card, 'deduct', 1)[0], 62, false);
    return wrapSvg(m, o.join(''), `${card.name || 'Untitled'} card`);
  }

  // BACK: intentionally blank for now; the body color and the edge only.
  function renderBack(){
    const m = META.back, W = m.W, H = m.H, id = nid();
    return wrapSvg(m, `<defs><clipPath id="${id}c"><path d="${chamfer(W, H, m.c)}"/></clipPath></defs><g clip-path="url(#${id}c)"><rect width="${W}" height="${H}" fill="${T.body}"/></g>` + edge(m), 'Card back');
  }

  function renderSlot(size){
    const m = size === 'standard' ? META['slot-standard'] : META.slot, W = m.W, H = m.H, k = W / 240, r = 30 * k + 4;
    return wrapSvg(m, `<path d="${chamfer(W, H, m.c, .5)}" fill="#000" fill-opacity=".22" stroke="#fff" stroke-opacity=".13" stroke-width="1" stroke-dasharray="4 4"/>`
      + `<path d="${dia(W / 2, H / 2, r, r * 1.3)}" fill="none" stroke="#fff" stroke-opacity=".15" stroke-width="1"/>`
      + `<path d="${dia(W / 2, H / 2, r * .42, r * .55)}" fill="#fff" fill-opacity=".06"/>`, 'Empty slot');
  }

  const alias = l => ({ mini:'small', full:'standard', inspect:'large' }[l] || l);
  function render(card, layout = 'standard'){
    card = card || {};
    switch (alias(layout)) {
      case 'small': return renderSmall(card);
      case 'large': return renderFace(card, 'large');
      case 'back': return renderBack();
      case 'slot': return renderSlot('small');
      case 'slot-standard': return renderSlot('standard');
      default: return renderFace(card, 'standard');
    }
  }
  function mount(el, card, layout = 'standard'){
    const key = alias(layout), m = META[key] || META.standard;
    el.style.aspectRatio = `${m.W} / ${m.H}`;
    el.innerHTML = render(card, key);
    const svg = el.firstElementChild;
    svg.removeAttribute('width'); svg.removeAttribute('height');
    svg.style.cssText = `display:block;width:100%;height:auto;overflow:visible`;
  }
  return { render, mount, setStyle, style: STYLE, META, STATS, TYPES, ELEMENTS, ICONS, GLYPHS, GLYPH_RENAME, tokens:T, cardUi, artTones, roles, normalize, validate, isBetter, typeLabel, fmt, footItems, glyphOf };
})();
