/* XT14: کارتون‌ساز — صحنه‌ها، برچسب‌های متحرک، متن و صدای خودت؛ خروجی ویدیو */
const XT14 = (() => {
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const W = 1000, H = 600, OW = 800, OH = 480, MAXSC = 12, MAXTOT = 240;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, +v || 0));
  const FA = (n) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
  const lib = () => XT12.lib;
  let Pj = null, si = 0, sel = -1, tab = 'st', gtab = null, ov = null, cv = null, cx = null, play = null, rec = null, saveT = 0;
  const AN = [['n', '⏸️ ثابت'], ['m', '➡️ حرکت'], ['h', '🦘 جهش'], ['w', '〰️ لرزش'], ['g', '🔍 بزرگ‌شدن'], ['f', '✨ ظاهر شدن']];

  /* ---------- ذخیره ---------- */
  const idb = () => new Promise((ok, no) => { const r = indexedDB.open('cartoon', 1); r.onupgradeneeded = () => r.result.createObjectStore('p', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const dbop = async (mode, fn) => { const d = await idb(); return new Promise((ok, no) => { const t = d.transaction('p', mode), q = fn(t.objectStore('p')); t.oncomplete = () => ok(q && q.result); t.onerror = () => no(t.error); }); };
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { if (Pj) { Pj.ts = Date.now(); dbop('readwrite', (s) => s.put(Pj)).catch(() => {}); } }, 700); };
  const newScene = (bg) => ({ bg: bg || 'day', items: [], text: '', dur: 5, au: null, auDur: 0 });

  /* ---------- نقاشی صحنه ---------- */
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  function pose(it, p) {
    let x = it.x, y = it.y, z = it.z, a = 1; const e = ease(p);
    if (it.a === 'm') { x = it.x + (it.x2 - it.x) * e; y = it.y + (it.y2 - it.y) * e; }
    else if (it.a === 'h') y = it.y - Math.abs(Math.sin(p * Math.PI * 4)) * 70;
    else if (it.a === 'w') x = it.x + Math.sin(p * Math.PI * 14) * 18;
    else if (it.a === 'g') z = it.z + (it.z2 - it.z) * e;
    else if (it.a === 'f') a = Math.min(1, p * 3);
    return { x, y, z, a };
  }
  function caption(c, text) {
    if (!text) return; c.save(); c.font = 'bold 40px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; try { c.direction = 'rtl'; } catch (e) { /* ignore */ }
    const words = text.split(/\s+/), lines = []; let cur = '';
    words.forEach((w) => { const t = cur ? cur + ' ' + w : w; if (c.measureText(t).width > 900 && cur) { lines.push(cur); cur = w; } else cur = t; }); if (cur) lines.push(cur);
    const ls = lines.slice(-3), h = ls.length * 52 + 16; c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(0, H - h, W, h);
    c.fillStyle = '#fff'; ls.forEach((l, i) => c.fillText(l, W / 2, H - h + 8 + 26 + i * 52)); c.restore();
  }
  function drawScene(c, sc, p, editing) {
    const L = lib(); L.bgDraw(c, sc.bg);
    sc.items.forEach((it, i) => {
      const s = pose(it, p); c.save(); if (s.a < 1) c.globalAlpha = s.a; L.opDraw(c, { t: 'm', id: it.id, x: s.x, y: s.y, z: s.z }); c.restore();
      if (editing && sel === i) {
        const hw = (it.id === 'riv' ? 1.5 : 0.5) * s.z, hh = 0.5 * s.z; c.save(); c.strokeStyle = '#7c5cff'; c.lineWidth = 4; c.setLineDash([14, 10]); c.strokeRect(s.x - hw, s.y - hh, hw * 2, hh * 2); c.restore();
        if (it.a === 'm') { c.save(); c.strokeStyle = '#ff9800'; c.lineWidth = 5; c.setLineDash([4, 12]); c.beginPath(); c.moveTo(it.x, it.y); c.lineTo(it.x2, it.y2); c.stroke(); c.setLineDash([]); c.globalAlpha = 0.5; L.opDraw(c, { t: 'm', id: it.id, x: it.x2, y: it.y2, z: it.z }); c.globalAlpha = 1; c.fillStyle = '#ff9800'; c.beginPath(); c.arc(it.x2, it.y2, 14, 0, 7); c.fill(); c.restore(); }
      }
    });
    caption(c, sc.text);
  }
  const redraw = () => { if (cx && !play) { cx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0); drawScene(cx, Pj.scenes[si], 0, true); } };
  const thumbOf = (sc) => { const c = el('canvas'); c.width = 120; c.height = 72; const x = c.getContext('2d'); x.scale(0.12, 0.12); try { drawScene(x, sc, 0, false); } catch (e) { /* ignore */ } return c; };

  /* ---------- رابط ---------- */
  const chip = (x, on, f, extra) => { const b = el('button', '', x); b.type = 'button'; b.style.cssText = 'font:inherit;font-size:14px;border-radius:14px;border:1px solid #ffffff33;padding:6px 10px;color:#fff;flex:none;background:' + (on ? '#7c5cff' : '#ffffff14') + ';' + (extra || ''); b.onclick = f; return b; };
  const row = () => { const r = el('div'); r.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;align-items:center;flex:none'; return r; };
  function stampThumb(id) { const b = el('button'); b.type = 'button'; b.dataset.st = id; b.style.cssText = 'border-radius:12px;border:2px solid #ffffff22;background:#ffffffee;padding:0;width:52px;height:52px'; const c = el('canvas'); c.width = c.height = 52; const x = c.getContext('2d'); x.translate(26, 26); const L = lib(); if (L.C[id]) { try { L.C[id](x, id === 'riv' ? 30 : 40); } catch (e) { /* ignore */ } } else { x.font = '34px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(id, 0, 2); } b.append(c); b.onclick = () => addItem(id); return b; }
  function addItem(id) { const sc = Pj.scenes[si]; if (sc.items.length >= 30) return toast('حداکثر ۳۰ برچسب در هر صحنه'); sc.items.push({ id, x: 500, y: 330, z: 150, x2: 700, y2: 330, z2: 260, a: 'n' }); sel = sc.items.length - 1; ui(); redraw(); save(); }
  function ui() {
    if (!ov) return; const sc = Pj.scenes[si], it = sc.items[sel], L = lib();
    // نوار صحنه‌ها
    const sb = ov.querySelector('#cSc'); sb.replaceChildren();
    Pj.scenes.forEach((s, i) => { const b = el('button'); b.type = 'button'; b.style.cssText = 'flex:none;border:3px solid ' + (i === si ? '#7c5cff' : '#ffffff33') + ';border-radius:10px;background:#000;padding:0;position:relative'; const t = thumbOf(s); t.style.cssText = 'display:block;border-radius:7px;width:84px'; const n = el('span', '', FA(i + 1)); n.style.cssText = 'position:absolute;top:2px;right:4px;font-size:12px;background:#000a;border-radius:8px;padding:0 5px;color:#fff'; b.append(t, n); b.onclick = () => { if (play) stopPlay(); si = i; sel = -1; ui(); redraw(); }; sb.append(b); });
    sb.append(chip('➕', false, () => { if (Pj.scenes.length >= MAXSC) return toast('حداکثر ' + MAXSC + ' صحنه'); Pj.scenes.splice(si + 1, 0, newScene(sc.bg)); si++; sel = -1; ui(); redraw(); save(); }, 'font-size:20px'));
    const acts = ov.querySelector('#cAct'); acts.replaceChildren(
      chip('📋 کپی صحنه', false, () => { if (Pj.scenes.length >= MAXSC) return toast('حداکثر ' + MAXSC + ' صحنه'); Pj.scenes.splice(si + 1, 0, { ...sc, items: sc.items.map((x) => ({ ...x })) }); si++; sel = -1; ui(); redraw(); save(); }),
      chip('⬅️', false, () => { if (si > 0) { [Pj.scenes[si - 1], Pj.scenes[si]] = [Pj.scenes[si], Pj.scenes[si - 1]]; si--; ui(); save(); } }),
      chip('➡️', false, () => { if (si < Pj.scenes.length - 1) { [Pj.scenes[si + 1], Pj.scenes[si]] = [Pj.scenes[si], Pj.scenes[si + 1]]; si++; ui(); save(); } }),
      chip('🗑️ حذف صحنه', false, () => { if (Pj.scenes.length < 2) return toast('حداقل یک صحنه لازم است'); if (!window.confirm('این صحنه حذف شود؟')) return; Pj.scenes.splice(si, 1); si = Math.min(si, Pj.scenes.length - 1); sel = -1; ui(); redraw(); save(); }));
    // تب‌ها
    const tb = ov.querySelector('#cTab'); tb.replaceChildren(...[['bg', '🖼️ پس‌زمینه'], ['st', '🧩 برچسب'], ['mo', '✨ حرکت'], ['tx', '💬 متن و صدا']].map(([k, l]) => chip(l, tab === k, () => { tab = k; ui(); }, 'font-size:15px')));
    const body = ov.querySelector('#cBody'); body.replaceChildren();
    if (tab === 'bg') { const r = row(); Object.entries(L.BGS).forEach(([k, l]) => r.append(chip(l, sc.bg === k, () => { sc.bg = k; ui(); redraw(); save(); }))); body.append(r); }
    else if (tab === 'st') {
      const names = [...Object.keys(L.G), ...Object.keys(L.EMO)]; if (!gtab) gtab = names[0];
      const lab = el('div', '', '📂 دسته‌بندی برچسب‌ها (یکی را بزن):'); lab.style.cssText = 'font-size:13px;font-weight:bold'; const r1 = row(); r1.style.cssText += ';background:#ffffff0d;border-radius:12px;padding:6px'; names.forEach((k) => r1.append(chip(k, gtab === k, () => { gtab = k; ui(); })));
      const r2 = row(); (L.G[gtab] || L.EMO[gtab] || []).forEach((id) => r2.append(stampThumb(id))); body.append(lab, r1, r2);
    } else if (tab === 'mo') {
      if (!it) { body.append(el('div', '', '👆 اول یک برچسب روی صحنه را انتخاب کن (روی آن بزن).')); }
      else {
        const r = row(); AN.forEach(([k, l]) => r.append(chip(l, (it.a || 'n') === k, () => { it.a = k; ui(); redraw(); save(); }))); body.append(r);
        const sl = (label, val, min, max, f) => { const w = row(); const l = el('span', '', label); l.style.cssText = 'font-size:13px;min-width:90px'; const s = el('input'); s.type = 'range'; s.min = min; s.max = max; s.value = val; s.style.cssText = 'flex:1;min-width:120px'; s.oninput = () => { f(+s.value); redraw(); }; s.onchange = save; w.append(l, s); body.append(w); };
        sl('اندازهٔ شروع', it.z, 30, 500, (v) => { it.z = v; });
        if (it.a === 'g') sl('اندازهٔ پایان', it.z2, 30, 500, (v) => { it.z2 = v; });
        if (it.a === 'm') body.append(el('div', '', '🟠 نقطهٔ نارنجی روی صحنه، مقصد است؛ آن را بکش.'));
        const r3 = row(); r3.append(chip('📋 کپی', false, () => { sc.items.push({ ...it, x: clamp(it.x + 60, 0, W), y: clamp(it.y + 40, 0, H) }); sel = sc.items.length - 1; ui(); redraw(); save(); }), chip('🗑️ حذف برچسب', false, () => { sc.items.splice(sel, 1); sel = -1; ui(); redraw(); save(); }), chip('⬆️ جلو', false, () => { if (sel < sc.items.length - 1) { [sc.items[sel], sc.items[sel + 1]] = [sc.items[sel + 1], sc.items[sel]]; sel++; ui(); redraw(); save(); } }), chip('⬇️ عقب', false, () => { if (sel > 0) { [sc.items[sel], sc.items[sel - 1]] = [sc.items[sel - 1], sc.items[sel]]; sel--; ui(); redraw(); save(); } })); body.append(r3);
      }
    } else {
      const ta = el('textarea'); ta.placeholder = 'متن زیر تصویر (زیرنویس) این صحنه…'; ta.value = sc.text; ta.maxLength = 160; ta.style.cssText = 'width:100%;box-sizing:border-box;font:inherit;border-radius:12px;border:1px solid #ffffff33;background:#ffffff14;color:#fff;padding:8px;min-height:60px'; ta.oninput = () => { sc.text = ta.value; redraw(); }; ta.onchange = save; body.append(ta);
      const w = row(); const l = el('span', '', '⏱️ مدت: ' + FA(sc.dur) + ' ثانیه'); l.style.cssText = 'font-size:13px;min-width:110px'; const s = el('input'); s.type = 'range'; s.min = 2; s.max = 30; s.value = sc.dur; s.style.cssText = 'flex:1;min-width:120px'; s.oninput = () => { sc.dur = +s.value; l.textContent = '⏱️ مدت: ' + FA(sc.dur) + ' ثانیه'; }; s.onchange = save; w.append(l, s); body.append(w);
      const r = row(); r.append(chip(rec ? '⏹️ پایان ضبط' : '🎙️ ضبط صدای من برای این صحنه', !!rec, recToggle, rec ? 'background:#c62828' : ''));
      if (sc.au && !rec) { r.append(chip('▶️ شنیدن (' + FA(Math.round(sc.auDur)) + ' ثانیه)', false, () => { const a = new Audio(URL.createObjectURL(sc.au)); a.play().catch(() => {}); }), chip('🗑️ حذف صدا', false, () => { sc.au = null; sc.auDur = 0; ui(); save(); })); }
      body.append(r);
    }
  }
  async function recToggle() {
    if (rec) { try { rec.mr.stop(); } catch (e) { /* ignore */ } return; }
    if (!window.MediaRecorder) return toast('ضبط صدا در این دستگاه پشتیبانی نمی‌شود');
    let st; try { st = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { return toast('اجازهٔ میکروفن داده نشد'); }
    const sc = Pj.scenes[si], mt = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((t) => MediaRecorder.isTypeSupported(t)), mr = new MediaRecorder(st, mt ? { mimeType: mt } : {}), ch = [], t0 = Date.now();
    mr.ondataavailable = (e) => { if (e.data && e.data.size) ch.push(e.data); };
    mr.onstop = () => { clearTimeout(rec && rec.cap); st.getTracks().forEach((t) => t.stop()); const blob = new Blob(ch, { type: mr.mimeType || 'audio/webm' }), dur = (Date.now() - t0) / 1000; rec = null; if (blob.size > 500) { sc.au = blob; sc.auDur = dur; sc.dur = clamp(Math.ceil(dur + 0.5), 2, 30); } ui(); save(); };
    mr.start(); rec = { mr, cap: setTimeout(() => { try { mr.stop(); } catch (e) { /* ignore */ } }, 30000) }; ui(); toast('🔴 ضبط شد؛ حرف بزن (حداکثر ۳۰ ثانیه)');
  }

  /* ---------- لمس روی صحنه ---------- */
  function bindCanvas() {
    const ptrs = new Map(); let drag = null, pinch = null;
    const pt = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };
    const hit = (q) => { const its = Pj.scenes[si].items; for (let n = its.length - 1; n >= 0; n--) { const o = its[n], hw = (o.id === 'riv' ? 1.5 : 0.5) * o.z, hh = 0.5 * o.z; if (Math.abs(q[0] - o.x) <= hw && Math.abs(q[1] - o.y) <= hh) return n; } return -1; };
    cv.addEventListener('pointerdown', (e) => {
      e.preventDefault(); if (play) return stopPlay(); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
      ptrs.set(e.pointerId, [e.clientX, e.clientY]); const sc = Pj.scenes[si], it = sc.items[sel];
      if (ptrs.size === 2 && it) { const [a, b] = [...ptrs.values()]; pinch = { d0: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, z0: it.z }; drag = null; return; }
      if (ptrs.size > 1 || pinch) return; const q = pt(e);
      if (it && it.a === 'm' && Math.hypot(q[0] - it.x2, q[1] - it.y2) < 40) { drag = { end: true }; return; }
      const h = hit(q); if (h !== sel) { sel = h; ui(); } drag = h >= 0 ? { dx: sc.items[h].x - q[0], dy: sc.items[h].y - q[1] } : null; redraw();
    });
    cv.addEventListener('pointermove', (e) => {
      if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, [e.clientX, e.clientY]); const it = Pj.scenes[si].items[sel];
      if (pinch) { if (ptrs.size >= 2 && it) { const [a, b] = [...ptrs.values()]; it.z = clamp(Math.round(pinch.z0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d0), 30, 500); redraw(); } return; }
      if (!drag || !it || ptrs.size > 1) return; const q = pt(e);
      if (drag.end) { it.x2 = clamp(q[0], 0, W); it.y2 = clamp(q[1], 0, H); } else { it.x = clamp(q[0] + drag.dx, 0, W); it.y = clamp(q[1] + drag.dy, 0, H); }
      redraw();
    });
    const up = (e) => { ptrs.delete(e.pointerId); if (pinch) { if (ptrs.size < 2) { pinch = null; ui(); save(); } return; } if (drag) { drag = null; save(); } };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  }

  /* ---------- پیش‌نمایش ---------- */
  function stopPlay() { if (!play) return; cancelAnimationFrame(play.raf); try { play.au.pause(); } catch (e) { /* ignore */ } if (play.url) URL.revokeObjectURL(play.url); play = null; const b = ov && ov.querySelector('#cPlay'); if (b) b.textContent = '▶️'; ui(); redraw(); }
  function preview() {
    if (play) return stopPlay(); sel = -1; const au = new Audio(); play = { au, i: 0 }; ov.querySelector('#cPlay').textContent = '⏹️';
    const go = () => {
      if (!play) return; if (play.i >= Pj.scenes.length) return stopPlay(); si = play.i; const sc = Pj.scenes[si]; play.t0 = performance.now(); if (play.url) { URL.revokeObjectURL(play.url); play.url = null; }
      if (sc.au) { play.url = URL.createObjectURL(sc.au); au.src = play.url; au.play().catch(() => {}); } else { try { au.pause(); } catch (e) { /* ignore */ } }
      const tick = () => { if (!play) return; const p = (performance.now() - play.t0) / (sc.dur * 1000); cx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0); drawScene(cx, sc, Math.min(1, p), false); if (p >= 1) { play.i++; go(); return; } play.raf = requestAnimationFrame(tick); };
      tick();
    }; go();
  }

  /* ---------- ساخت ویدیو ---------- */
  async function exportVideo() {
    stopPlay(); const total = Pj.scenes.reduce((s, x) => s + x.dur, 0); if (total > MAXTOT) return toast('کل فیلم نباید بیشتر از ' + FA(MAXTOT) + ' ثانیه باشد');
    const mt = ['video/webm;codecs=vp8,opus', 'video/webm'].find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)); if (!mt) return toast('ساخت ویدیو در این دستگاه پشتیبانی نمی‌شود');
    const box = el('div'); box.style.cssText = 'position:absolute;inset:0;z-index:5;background:#000d;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;font-size:18px'; const msg = el('div', '', '🎬 در حال ساخت فیلم… (' + FA(Math.round(total)) + ' ثانیه) صفحه را نبند'); msg.style.textAlign = 'center'; const bar = el('div'); bar.style.cssText = 'width:70%;height:10px;border-radius:6px;background:#ffffff33'; const fill = el('div'); fill.style.cssText = 'height:100%;width:0;border-radius:6px;background:#7c5cff'; bar.append(fill); box.append(msg, bar); ov.append(box);
    const oc = el('canvas'); oc.width = OW; oc.height = OH; const ox = oc.getContext('2d'); ox.setTransform(OW / W, 0, 0, OH / H, 0, 0);
    const ac = new (window.AudioContext || window.webkitAudioContext)(), dest = ac.createMediaStreamDestination(), srcs = []; let t = 0;
    for (const sc of Pj.scenes) { if (sc.au) { try { const buf = await ac.decodeAudioData(await sc.au.arrayBuffer()), s = ac.createBufferSource(); s.buffer = buf; s.connect(dest); srcs.push([s, t]); } catch (e) { /* ignore */ } } t += sc.dur; }
    const ms = new MediaStream([...oc.captureStream(20).getVideoTracks(), ...dest.stream.getAudioTracks()]), mr = new MediaRecorder(ms, { mimeType: mt, videoBitsPerSecond: 900000, audioBitsPerSecond: 64000 }), ch = [];
    mr.ondataavailable = (e) => { if (e.data && e.data.size) ch.push(e.data); };
    const done = new Promise((ok) => { mr.onstop = ok; });
    const draw = (el0) => { let a = 0; for (const sc of Pj.scenes) { if (el0 < a + sc.dur || sc === Pj.scenes[Pj.scenes.length - 1]) { drawScene(ox, sc, clamp((el0 - a) / sc.dur, 0, 1), false); return; } a += sc.dur; } };
    draw(0); mr.start(500); const w0 = performance.now() + 250; srcs.forEach(([s, tt]) => s.start(ac.currentTime + 0.25 + tt));
    await new Promise((ok) => { const iv = setInterval(() => { const e0 = (performance.now() - w0) / 1000; draw(Math.max(0, e0)); fill.style.width = clamp((e0 / total) * 100, 0, 100) + '%'; if (e0 >= total + 0.3) { clearInterval(iv); ok(); } }, 50); });
    try { mr.stop(); } catch (e) { /* ignore */ } await done; try { ac.close(); } catch (e) { /* ignore */ } box.remove();
    const blob = new Blob(ch, { type: 'video/webm' }); if (blob.size < 2000) return toast('ساخت فیلم ناموفق بود');
    finish(blob, Math.round(total));
  }
  const contacts1 = () => S.contacts.filter((c) => !isBot(c.name) && !c.left && !isGroup(c.name) && !c.channel).sort((a, b) => b.ts - a.ts).slice(0, 40);
  async function sendVideo(key, blob, dur) {
    await sendFile(new File([blob], 'cartoon-' + Date.now() + '.webm', { type: 'video/webm' }), { key, kind: 'video', dur });
    return [...(S.chats.get(key) || [])].reverse().find((x) => x.me && x.f && x.f.kind === 'video');
  }
  let lastOut = null;
  function finish(blob, dur) {
    lastOut = { blob, dur };
    const MB = (blob.size / 1048576).toFixed(1), name = (Pj.name || 'کارتون');
    const pickOne = (title, cb) => { const l = contacts1(); if (!l.length) return toast('گفتگویی نیست'); XT3M.pick(title, l, (keys) => { if (keys && keys[0]) cb(keys[0]); }); };
    openSheet('🎬 فیلم آماده شد (' + FA(dur) + ' ثانیه، ' + FA(MB) + ' مگابایت)', [
      { label: '▶️ تماشا', fn: () => { const v = el('video'); v.src = URL.createObjectURL(blob); v.controls = true; v.autoplay = true; v.setAttribute('playsinline', ''); v.addEventListener('loadedmetadata', () => { if (v.duration === Infinity) { const h = () => { v.removeEventListener('timeupdate', h); v.currentTime = 0; }; v.addEventListener('timeupdate', h); v.currentTime = 1e101; } }); const b = el('div'); b.style.cssText = 'position:absolute;inset:0;z-index:6;background:#000e;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px'; v.style.cssText = 'max-width:96%;max-height:75%;border-radius:12px'; const x = chip('✕ بستن', false, () => { v.pause(); URL.revokeObjectURL(v.src); b.remove(); }); b.append(v, x); ov.append(b); } },
      { label: '📤 ارسال به چت…', fn: () => pickOne('📤 ارسال فیلم به…', async (k) => { if (blob.size > 38 * 1048576) return toast('حجم از ۴۰ مگابایت بیشتر است؛ مدت را کم کن'); await sendVideo(k, blob, dur); toast('فیلم فرستاده شد'); }) },
      { label: '👥 پخش همزمان با یک نفر…', fn: () => pickOne('👥 پخش همزمان با…', async (k) => { if (blob.size > 38 * 1048576) return toast('حجم از ۴۰ مگابایت بیشتر است'); const m = await sendVideo(k, blob, dur); if (m) XT15.invite(k, m); else toast('ارسال انجام نشد'); }) },
      { label: '🌙 افزودن به قصه‌های من', fn: async () => { const t = await ask('نام قصه', { input: true, ok: 'افزودن', value: name }); if (t && String(t).trim()) { await XTS.addBlob(String(t).trim().slice(0, 80), '🎬', 'video', blob, 'video/webm'); toast('✅ به قصه‌های تو اضافه شد'); } } },
      { label: '💾 ذخیره روی گوشی', fn: () => { const a = el('a'); a.href = URL.createObjectURL(blob); a.download = 'cartoon-' + Date.now() + '.webm'; document.body.append(a); a.click(); setTimeout(() => { a.remove(); URL.revokeObjectURL(a.href); }, 4000); } },
    ]);
  }

  /* ---------- پنجره‌ها ---------- */
  function mount() {
    close(true); ov = el('div'); ov.id = 'cart'; ov.style.cssText = 'position:fixed;inset:0;z-index:31;background:#1b2330;color:#fff;display:flex;flex-direction:column;font-size:15px;overflow:hidden';
    const hd = el('div'); hd.style.cssText = 'display:flex;align-items:center;gap:8px;padding:8px 10px;background:#111826;flex:none';
    const ttl = el('b', '', '🎬 ' + Pj.name); ttl.style.cssText = 'flex:1;font-size:16px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap'; ttl.onclick = async () => { const t = await ask('نام کارتون', { input: true, ok: 'ذخیره', value: Pj.name }); if (t && String(t).trim()) { Pj.name = String(t).trim().slice(0, 40); ttl.textContent = '🎬 ' + Pj.name; save(); } };
    const mkh = (t, f, id) => { const b = el('button', '', t); b.type = 'button'; if (id) b.id = id; b.style.cssText = 'font:inherit;font-size:20px;border:0;border-radius:12px;padding:6px 12px;background:#ffffff1f;color:#fff'; b.onclick = f; return b; };
    hd.append(ttl, mkh('▶️', preview, 'cPlay'), mkh('🎬', exportVideo, 'cExp'), mkh('✕', () => close()));
    const wrap = el('div'); wrap.style.cssText = 'flex:1;min-height:80px;display:flex;align-items:center;justify-content:center;padding:4px'; cv = el('canvas'); cv.width = 800; cv.height = 480; cv.style.cssText = 'touch-action:none;max-width:100%;max-height:100%;border-radius:8px;background:#fff'; wrap.append(cv); cx = cv.getContext('2d');
    const sc = el('div'); sc.id = 'cSc'; sc.style.cssText = 'display:flex;gap:6px;overflow-x:auto;padding:4px 8px;flex:none;align-items:center'; const ac = row(); ac.id = 'cAct'; ac.style.padding = '0 8px';
    const tb = row(); tb.id = 'cTab'; tb.style.padding = '4px 8px'; const bd = el('div'); bd.id = 'cBody'; bd.style.cssText = 'display:flex;flex-direction:column;gap:8px;padding:6px 8px 14px;max-height:34vh;overflow-y:auto;flex:none';
    ov.append(hd, wrap, sc, ac, tb, bd); document.body.append(ov); bindCanvas(); ui(); redraw();
  }
  function close(silent) { stopPlay(); if (rec) { try { rec.mr.stop(); } catch (e) { /* ignore */ } } if (Pj && !silent) { clearTimeout(saveT); Pj.ts = Date.now(); dbop('readwrite', (s) => s.put(Pj)).catch(() => {}); } if (ov) { ov.remove(); ov = null; cv = cx = null; } }
  const make = (name) => ({ id: 'c' + Date.now(), name: name || 'کارتون من', ts: Date.now(), scenes: [newScene('day')] });
  async function open() {
    let all = []; try { all = (await dbop('readonly', (s) => s.getAll())) || []; } catch (e) { /* ignore */ } all.sort((a, b) => b.ts - a.ts);
    const items = [{ label: '➕ کارتون جدید', fn: () => { Pj = make(); si = 0; sel = -1; tab = 'st'; mount(); } }];
    all.slice(0, 8).forEach((p) => items.push({ label: '🎞️ ' + p.name + ' (' + FA(p.scenes.length) + ' صحنه)', fn: () => { Pj = p; si = 0; sel = -1; tab = 'st'; mount(); } }));
    if (all.length) items.push({ label: '🗑️ حذف همهٔ کارتون‌های ذخیره‌شده', fn: async () => { if (window.confirm('همهٔ کارتون‌های ذخیره‌شده حذف شود؟')) { for (const p of all) await dbop('readwrite', (s) => s.delete(p.id)); toast('حذف شد'); } } });
    openSheet('🎬 کارتون‌ساز', items);
  }
  return { open, close: () => close(), isOpen: () => !!ov, _t: { out: () => lastOut, send: sendVideo, P: () => Pj, scene: () => Pj && Pj.scenes[si], addItem, exportVideo, ui } };
})();
window.XT14 = XT14;
