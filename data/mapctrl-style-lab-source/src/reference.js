import { settings } from './settings.js';

// Reference frames for effects you want to copy. Frames are stored with the page
// (assets) and indexed in its database (`refs` collection), so Claude can read them
// back later and build the effect from them.
//
// refs/<id>: { name, kind, fps, notes, frames: [assetId], palette: [hex], createdAt }

const KINDS = ['slash', 'hit', 'dash', 'aura', 'power-up', 'impact', 'trail', 'other'];
const MAX_FRAMES = 48;

export function createReference({ toast }) {
  const $ = (s) => document.querySelector(s);
  const el = {
    list: $('#ref-list'), empty: $('#ref-empty'), detail: $('#ref-detail'), status: $('#ref-status'),
    canvas: $('#ref-canvas'), strip: $('#ref-strip'), scrub: $('#ref-scrub'), frameNo: $('#ref-frame'),
    name: $('#ref-name'), kind: $('#ref-kind'), fps: $('#ref-fps'), notes: $('#ref-notes'),
    palette: $('#ref-palette'), play: $('#ref-play'), onion: $('#ref-onion'), del: $('#ref-delete'),
    addFiles: $('#ref-files'), drop: $('#ref-drop'), video: $('#ref-video'), videoBox: $('#ref-videobox'),
    vFrom: $('#ref-vfrom'), vCount: $('#ref-vcount'), vFps: $('#ref-vfps'), vGo: $('#ref-vgo'), vCancel: $('#ref-vcancel'),
  };
  const ctx = el.canvas.getContext('2d', { willReadFrequently: true });
  el.kind.innerHTML = KINDS.map((k) => `<option value="${k}">${k[0].toUpperCase() + k.slice(1)}</option>`).join('');

  let db = null, assets = null, ready = false, local = false;
  let refs = [];            // [{ id, ...data }]
  let selId = null;
  const images = new Map(); // assetId or local key -> HTMLImageElement
  const localFrames = new Map(); // local key -> object URL (when the store isn't available)
  let frame = 0, playing = true, lastT = 0, acc = 0;

  const setStatus = (t) => (el.status.textContent = t || '');
  const current = () => refs.find((r) => r.id === selId) || null;
  const srcOf = (id) => (localFrames.has(id) ? localFrames.get(id) : '/_blob/' + id);

  // ── store ────────────────────────────────────────────────────────────────
  async function connect() {
    setStatus('Connecting…');
    const timer = setTimeout(() => !ready && setStatus("The saved references can't be reached yet."), 10000);
    try {
      [db, assets] = await Promise.all([window.claude?.use?.('db'), window.claude?.use?.('assets')]);
    } catch {}
    if (!db || !assets) {
      clearTimeout(timer);
      local = true;
      ready = true;
      setStatus(db ? 'Saving frames needs edit access to this page. You can still preview frames here; they are not saved.' : 'Frames you add here are a preview only and are not saved in this view.');
      render();
      return;
    }
    db.collection('refs').orderBy('createdAt', 'desc').onSnapshot(
      (snap) => {
        clearTimeout(timer);
        ready = true;
        if (!snap.metadata.fromCache) setStatus('');
        refs = snap.docs.map((d) => ({ id: d.id, ...structuredClone(d.data()) }));
        if (!current() && refs.length) selId = refs[0].id;
        render();
      },
      () => {
        clearTimeout(timer);
        setStatus("The saved references can't be loaded right now.");
      },
    );
  }

  async function saveRef(r, fields) {
    Object.assign(r, fields);
    if (local) return render();
    try {
      await db.doc('refs/' + r.id).update(fields);
    } catch (e) {
      setStatus(e?.code === 'quota_exceeded' ? 'Storage is full. Delete an old reference first.' : "That change wasn't saved. Try again.");
    }
  }

  async function createRef(blobs, name, extra = {}) {
    if (!blobs.length) return;
    blobs = blobs.slice(0, MAX_FRAMES);
    const r = { name: name || 'New reference', kind: 'slash', fps: 12, notes: '', frames: [], palette: [], createdAt: new Date().toISOString(), ...extra };
    if (local) {
      r.id = 'local-' + Date.now();
      for (const b of blobs) {
        const key = 'l' + Math.random().toString(36).slice(2);
        localFrames.set(key, URL.createObjectURL(b));
        r.frames.push(key);
      }
      refs.unshift(r);
      selId = r.id;
      frame = 0;
      return render();
    }
    let done = 0;
    for (const b of blobs) {
      setStatus(`Uploading frame ${++done} of ${blobs.length}…`);
      try {
        const res = await assets.upload(b, b.type ? undefined : { type: 'image/png' });
        r.frames.push(res.id);
      } catch (e) {
        setStatus(e?.code === 'too_large' ? 'A frame is over 20 MB. Use smaller frames.' : e?.code === 'unsupported_type' ? 'Use PNG, JPEG, WebP or GIF frames.' : 'Upload stopped. Try again.');
        if (!r.frames.length) return;
        break;
      }
    }
    try {
      const ref = await db.collection('refs').add(r);
      selId = ref.id;
      frame = 0;
      setStatus('');
      toast(`Saved ${r.frames.length} frames`);
    } catch (e) {
      setStatus(e?.code === 'quota_exceeded' ? 'Storage is full. Delete an old reference first.' : "The reference wasn't saved. Try again.");
    }
  }

  async function deleteRef(r) {
    if (local) {
      r.frames.forEach((k) => URL.revokeObjectURL(localFrames.get(k)));
      refs = refs.filter((x) => x !== r);
      selId = refs[0]?.id ?? null;
      return render();
    }
    try {
      await db.doc('refs/' + r.id).delete();
      for (const id of r.frames) await assets.delete(id).catch(() => {});
      toast('Reference deleted');
    } catch {
      setStatus("It wasn't deleted. Try again.");
    }
  }

  // ── adding frames ────────────────────────────────────────────────────────
  const isImg = (f) => /^image\/(png|jpeg|webp|gif)$/.test(f.type);
  const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });
  function takeFiles(files) {
    files = [...files];
    const vid = files.find((f) => f.type.startsWith('video/'));
    if (vid) return openVideo(vid);
    const imgs = files.filter(isImg).sort(byName);
    if (!imgs.length) return setStatus('Add PNG, JPEG, WebP or GIF frames, or a short video clip.');
    const base = imgs[0].name.replace(/[-_ ]?\d*\.\w+$/, '') || 'Reference';
    createRef(imgs, base);
  }
  el.addFiles.addEventListener('change', (e) => {
    takeFiles(e.target.files);
    e.target.value = '';
  });
  for (const ev of ['dragenter', 'dragover']) el.drop.addEventListener(ev, (e) => (e.preventDefault(), el.drop.classList.add('over')));
  for (const ev of ['dragleave', 'drop']) el.drop.addEventListener(ev, () => el.drop.classList.remove('over'));
  el.drop.addEventListener('drop', (e) => {
    e.preventDefault();
    takeFiles(e.dataTransfer.files);
  });
  document.addEventListener('paste', (e) => {
    if ($('#reference').hidden) return;
    const files = [...(e.clipboardData?.files || [])];
    if (files.length) takeFiles(files);
  });

  // Video: pull frames out in the browser, then save them like any frames
  let videoName = '';
  function openVideo(f) {
    videoName = f.name.replace(/\.\w+$/, '');
    el.video.src = URL.createObjectURL(f);
    el.videoBox.hidden = false;
    el.vFrom.value = 0;
  }
  el.vCancel.addEventListener('click', () => {
    URL.revokeObjectURL(el.video.src);
    el.video.removeAttribute('src');
    el.videoBox.hidden = true;
  });
  el.vFrom.addEventListener('input', () => (el.video.currentTime = Number(el.vFrom.value) || 0));
  el.video.addEventListener('loadedmetadata', () => (el.vFrom.max = el.video.duration.toFixed(2)));
  el.vGo.addEventListener('click', async () => {
    const v = el.video, count = Math.min(MAX_FRAMES, Number(el.vCount.value) || 24), fps = Number(el.vFps.value) || 12;
    const from = Math.min(Number(el.vFrom.value) || 0, Math.max(0, v.duration - 0.05));
    const scale = Math.min(1, 960 / v.videoWidth);
    const cv = document.createElement('canvas');
    cv.width = Math.round(v.videoWidth * scale);
    cv.height = Math.round(v.videoHeight * scale);
    const g = cv.getContext('2d');
    const blobs = [];
    el.vGo.disabled = true;
    for (let i = 0; i < count; i++) {
      const t = from + i / fps;
      if (t > v.duration) break;
      setStatus(`Reading frame ${i + 1} of ${count}…`);
      await new Promise((res) => {
        v.onseeked = res;
        v.currentTime = t;
      });
      g.drawImage(v, 0, 0, cv.width, cv.height);
      blobs.push(await new Promise((res) => cv.toBlob(res, 'image/webp', 0.9)));
    }
    el.vGo.disabled = false;
    el.vCancel.click();
    await createRef(blobs, videoName || 'Clip', { fps });
  });

  // ── viewer ───────────────────────────────────────────────────────────────
  function img(id) {
    if (!images.has(id)) {
      const im = new Image();
      im.onload = () => draw();
      im.onerror = () => im.dataset.failed = '1';
      im.src = srcOf(id);
      images.set(id, im);
    }
    return images.get(id);
  }
  function draw() {
    const r = current();
    if (!r || !r.frames.length) return;
    const n = r.frames.length;
    frame = ((frame % n) + n) % n;
    const im = img(r.frames[frame]);
    r.frames.forEach((id) => img(id));
    const box = el.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(1, Math.round(box.width)), H = Math.max(1, Math.round(box.height));
    if (el.canvas.width !== W * dpr) (el.canvas.width = W * dpr), (el.canvas.height = H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0f1115';
    ctx.fillRect(0, 0, W, H);
    const fit = (i) => {
      const s = Math.min(W / i.naturalWidth, H / i.naturalHeight);
      const w = i.naturalWidth * s, h = i.naturalHeight * s;
      return [(W - w) / 2, (H - h) / 2, w, h];
    };
    if (el.onion.getAttribute('aria-pressed') === 'true' && n > 1) {
      const prev = img(r.frames[(frame - 1 + n) % n]);
      if (prev.complete && prev.naturalWidth) {
        ctx.globalAlpha = 0.35;
        ctx.drawImage(prev, ...fit(prev));
        ctx.globalAlpha = 1;
      }
    }
    if (im.complete && im.naturalWidth) {
      ctx.globalAlpha = el.onion.getAttribute('aria-pressed') === 'true' ? 0.75 : 1;
      ctx.drawImage(im, ...fit(im));
      ctx.globalAlpha = 1;
    } else if (im.dataset.failed) {
      ctx.fillStyle = '#777068';
      ctx.font = '600 12px "Chakra Petch", sans-serif';
      ctx.fillText("This frame can't be shown here.", 16, 28);
    }
    el.scrub.max = n - 1;
    el.scrub.value = frame;
    el.frameNo.textContent = `${String(frame + 1).padStart(2, '0')} / ${String(n).padStart(2, '0')}`;
    el.strip.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-current', String(i === frame)));
  }
  function tick(t) {
    requestAnimationFrame(tick);
    if ($('#reference').hidden) return;
    const r = current();
    if (!r || !playing || r.frames.length < 2) return (lastT = t);
    acc += Math.min(0.2, (t - lastT) / 1000);
    lastT = t;
    const step = 1 / (r.fps || 12);
    if (acc >= step) {
      frame += Math.floor(acc / step);
      acc %= step;
      draw();
    }
  }
  requestAnimationFrame(tick);
  el.play.addEventListener('click', () => {
    playing = !playing;
    el.play.textContent = playing ? 'Pause' : 'Play';
  });
  el.onion.addEventListener('click', () => {
    el.onion.setAttribute('aria-pressed', String(el.onion.getAttribute('aria-pressed') !== 'true'));
    draw();
  });
  el.scrub.addEventListener('input', () => {
    playing = false;
    el.play.textContent = 'Play';
    frame = Number(el.scrub.value);
    draw();
  });
  window.addEventListener('keydown', (e) => {
    if ($('#reference').hidden || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      playing = false;
      el.play.textContent = 'Play';
      frame += e.key === 'ArrowRight' ? 1 : -1;
      draw();
    } else if (e.key === ' ') {
      e.preventDefault();
      el.play.click();
    }
  });
  window.addEventListener('resize', draw);

  // Pick colours straight off the frame
  el.canvas.addEventListener('click', (e) => {
    const r = current();
    if (!r) return;
    const b = el.canvas.getBoundingClientRect(), dpr = el.canvas.width / b.width;
    const [R, G, B] = ctx.getImageData(Math.round((e.clientX - b.left) * dpr), Math.round((e.clientY - b.top) * dpr), 1, 1).data;
    const hex = '#' + [R, G, B].map((v) => v.toString(16).padStart(2, '0')).join('');
    saveRef(r, { palette: [...(r.palette || []), hex].slice(-6) });
  });
  const lum = (h) => {
    const n = parseInt(h.slice(1), 16);
    return 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
  };
  $('#ref-apply').addEventListener('click', () => {
    const r = current(), p = [...(r?.palette || [])].sort((a, b) => lum(b) - lum(a));
    if (p.length < 3) return setStatus('Pick at least three colours from the frames first: the brightest becomes the core, the darkest the deep edge.');
    settings.set('vfx.palette.core', p[0]);
    settings.set('vfx.palette.main', p[Math.floor((p.length - 1) / 2)]);
    settings.set('vfx.palette.deep', p[p.length - 1]);
    toast('Energy colours set from this reference');
  });
  $('#ref-clearpal').addEventListener('click', () => current() && saveRef(current(), { palette: [] }));

  // Details
  let notesT = 0;
  el.name.addEventListener('change', () => current() && saveRef(current(), { name: el.name.value.trim() || 'Untitled' }));
  el.kind.addEventListener('change', () => current() && saveRef(current(), { kind: el.kind.value }));
  el.fps.addEventListener('change', () => current() && saveRef(current(), { fps: Math.max(1, Math.min(60, Number(el.fps.value) || 12)) }));
  el.notes.addEventListener('input', () => {
    clearTimeout(notesT);
    notesT = setTimeout(() => current() && saveRef(current(), { notes: el.notes.value }), 700);
  });
  let armed = false, armT = 0;
  el.del.addEventListener('click', () => {
    const r = current();
    if (!r) return;
    if (!armed) {
      armed = true;
      el.del.textContent = 'Delete reference and frames';
      el.del.classList.add('danger');
      armT = setTimeout(() => {
        armed = false;
        el.del.textContent = 'Delete';
        el.del.classList.remove('danger');
      }, 3500);
      return;
    }
    clearTimeout(armT);
    armed = false;
    el.del.textContent = 'Delete';
    el.del.classList.remove('danger');
    deleteRef(r);
  });

  // ── render ───────────────────────────────────────────────────────────────
  function render() {
    el.empty.hidden = refs.length > 0;
    el.detail.hidden = !current();
    el.list.innerHTML = '';
    for (const r of refs) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ref-item';
      b.setAttribute('aria-current', String(r.id === selId));
      const thumb = r.frames[0] ? `<img alt="" src="${srcOf(r.frames[0])}">` : '<span></span>';
      b.innerHTML = `${thumb}<span class="t"><b></b><small>${r.kind} · ${r.frames.length} frames</small></span>`;
      b.querySelector('b').textContent = r.name;
      b.addEventListener('click', () => {
        selId = r.id;
        frame = 0;
        render();
      });
      el.list.appendChild(b);
    }
    const r = current();
    if (!r) return;
    if (document.activeElement !== el.name) el.name.value = r.name;
    if (document.activeElement !== el.notes) el.notes.value = r.notes || '';
    $('#ref-source').textContent = r.source || '';
    el.kind.value = r.kind;
    el.fps.value = r.fps;
    el.palette.innerHTML = (r.palette || []).length
      ? r.palette.map((h) => `<span class="sw" style="background:${h}" title="${h}"></span><code>${h}</code>`).join('')
      : '<span class="none">Click the frame to pick colours.</span>';
    el.strip.innerHTML = '';
    r.frames.forEach((id, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', `Frame ${i + 1}`);
      b.innerHTML = `<img alt="" src="${srcOf(id)}">`;
      b.addEventListener('click', () => {
        playing = false;
        el.play.textContent = 'Play';
        frame = i;
        draw();
      });
      el.strip.appendChild(b);
    });
    draw();
  }

  let started = false;
  return {
    show() {
      if (!started) {
        started = true;
        connect();
      }
      requestAnimationFrame(draw);
    },
  };
}
