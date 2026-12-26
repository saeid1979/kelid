/* XT13: پازل مشترک — یک عکس تکه‌تکه می‌شود و دو نفر هم‌زمان و زنده آن را سر هم می‌کنند */
const XT13 = (() => {
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const W = 1000;
  let P = null;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, +v || 0));
  const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const send = (a, extra) => { if (P) sendCtl(P.peer, { k: 'pz', a, ...(extra || {}) }); };
  const beep = (f) => { try { const ac = P.ac || (P.ac = new (window.AudioContext || window.webkitAudioContext)()); const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.value = 0.08; o.connect(g); g.connect(ac.destination); o.start(); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.18); o.stop(ac.currentTime + 0.2); } catch (e) { /* ignore */ } };

  /* ---------- ساخت تکه‌ها ---------- */
  function edgeTo(cx, x0, y0, x1, y1, s, t) {
    if (!s) { cx.lineTo(x1, y1); return; }
    const L = Math.hypot(x1 - x0, y1 - y0), dx = (x1 - x0) / L, dy = (y1 - y0) / L, nx = dy, ny = -dx, h = s * t;
    const p = (a, b) => [x0 + dx * L * a + nx * b, y0 + dy * L * a + ny * b];
    let q;
    q = p(0.35, 0); cx.lineTo(q[0], q[1]);
    cx.bezierCurveTo(...p(0.35, 0.3 * h), ...p(0.27, 0.6 * h), ...p(0.33, 0.85 * h));
    cx.bezierCurveTo(...p(0.38, 1.2 * h), ...p(0.62, 1.2 * h), ...p(0.67, 0.85 * h));
    cx.bezierCurveTo(...p(0.73, 0.6 * h), ...p(0.65, 0.3 * h), ...p(0.65, 0));
    cx.lineTo(x1, y1);
  }
  function build(src) {
    const { cols, rows, H } = P, cw = W / cols, ch = H / rows, t = Math.min(cw, ch) * 0.24, rd = rng(P.seed);
    const hh = [], vv = [];
    for (let j = 0; j <= rows; j++) { hh.push([]); for (let i = 0; i < cols; i++) hh[j].push(j === 0 || j === rows ? 0 : (rd() < 0.5 ? 1 : -1)); }
    for (let j = 0; j < rows; j++) { vv.push([]); for (let i = 0; i <= cols; i++) vv[j].push(i === 0 || i === cols ? 0 : (rd() < 0.5 ? 1 : -1)); }
    P.cw = cw; P.ch = ch; P.t = t; P.pcs = [];
    const trayH = Math.max(420, Math.round(H * 1.05)); P.Hv = H + trayH;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const c = document.createElement('canvas'); c.width = Math.ceil(cw + 2 * t); c.height = Math.ceil(ch + 2 * t); const x = c.getContext('2d'); x.translate(t, t);
      x.beginPath(); x.moveTo(0, 0); edgeTo(x, 0, 0, cw, 0, hh[j][i], t); edgeTo(x, cw, 0, cw, ch, vv[j][i + 1], t); edgeTo(x, cw, ch, 0, ch, -hh[j + 1][i], t); edgeTo(x, 0, ch, 0, 0, -vv[j][i], t); x.closePath();
      x.save(); x.clip(); x.drawImage(src, -i * cw, -j * ch); x.restore(); x.lineWidth = 2; x.strokeStyle = 'rgba(0,0,0,.45)'; x.stroke(); x.lineWidth = 1; x.strokeStyle = 'rgba(255,255,255,.35)'; x.translate(-0.5, -0.5); x.stroke();
      const n = P.pcs.length; P.pcs.push({ n, i, j, hx: i * cw, hy: j * ch, x: 0, y: 0, l: 0, z: n, rh: 0, tex: c });
    }
    const r2 = rng(P.seed ^ 0x9e3779b9);
    const n = P.pcs.length, gc = Math.ceil(Math.sqrt((n * W) / trayH)), gr = Math.ceil(n / gc), sw = W / gc, sh = (trayH - 20) / gr, slots = [...Array(gc * gr).keys()];
    for (let i = slots.length - 1; i > 0; i--) { const k = Math.floor(r2() * (i + 1)); [slots[i], slots[k]] = [slots[k], slots[i]]; }
    P.pcs.forEach((p, idx) => { const sl = slots[idx], cx0 = (sl % gc) * sw + sw / 2, cy0 = H + 10 + Math.floor(sl / gc) * sh + sh / 2, jx = Math.max(0, (sw - cw) / 2), jy = Math.max(0, (sh - ch) / 2); p.x = Math.round(clamp(cx0 - cw / 2 + (r2() * 2 - 1) * jx, 0, W - cw)); p.y = Math.round(cy0 - ch / 2 + (r2() * 2 - 1) * jy); p.z = Math.floor(r2() * 1000); });
  }

  /* ---------- نقاشی ---------- */
  function draw() {
    if (!P || !P.cx) return; const cx = P.cx, { H, Hv, cw, ch, t } = P;
    cx.clearRect(0, 0, W, Hv); cx.fillStyle = '#26324a'; cx.fillRect(0, 0, W, H); cx.fillStyle = '#1b2330'; cx.fillRect(0, H, W, Hv - H);
    if (P.ghost) { cx.globalAlpha = 0.22; cx.drawImage(P.src, 0, 0); cx.globalAlpha = 1; }
    cx.strokeStyle = 'rgba(255,255,255,.18)'; cx.lineWidth = 2; cx.setLineDash([10, 8]); for (let i = 0; i <= P.cols; i++) { cx.beginPath(); cx.moveTo(i * cw, 0); cx.lineTo(i * cw, H); cx.stroke(); } for (let j = 0; j <= P.rows; j++) { cx.beginPath(); cx.moveTo(0, j * ch); cx.lineTo(W, j * ch); cx.stroke(); } cx.setLineDash([]);
    cx.strokeStyle = '#7c5cff'; cx.lineWidth = 6; cx.strokeRect(0, 0, W, H);
    const locked = P.pcs.filter((p) => p.l), free = P.pcs.filter((p) => !p.l).sort((a, b) => a.z - b.z);
    locked.forEach((p) => cx.drawImage(p.tex, p.x - t, p.y - t));
    free.forEach((p) => { cx.save(); if (p === P.hold || (p.rh && Date.now() - p.rh < 700)) { cx.shadowColor = p === P.hold ? 'rgba(124,92,255,.9)' : 'rgba(255,170,0,.9)'; cx.shadowBlur = 28; } else { cx.shadowColor = 'rgba(0,0,0,.5)'; cx.shadowBlur = 8; } cx.drawImage(p.tex, p.x - t, p.y - t); cx.restore(); });
    if (P.done) { cx.fillStyle = 'rgba(0,0,0,.45)'; cx.fillRect(0, 0, W, H); cx.fillStyle = '#fff'; cx.font = 'bold 110px sans-serif'; cx.textAlign = 'center'; cx.fillText('🎉 تمام شد! 🎉', W / 2, H / 2); }
    const nl = locked.length; if (P.cnt) P.cnt.textContent = nl + ' / ' + P.pcs.length;
  }
  function lockCheck(p) {
    const snap = Math.min(P.cw, P.ch) * 0.3;
    if (Math.abs(p.x - p.hx) < snap && Math.abs(p.y - p.hy) < snap) { p.x = p.hx; p.y = p.hy; p.l = 1; return true; } return false;
  }
  function finish() { if (P.done || !P.pcs.every((p) => p.l)) return; P.done = true; beep(660); setTimeout(() => P && beep(880), 200); setTimeout(() => P && beep(1100), 400); toast('🎉 پازل کامل شد! آفرین'); if (navigator.vibrate) try { navigator.vibrate([80, 60, 80, 60, 160]); } catch (e) { /* ignore */ } draw(); }

  /* ---------- رابط ---------- */
  function mount() {
    const box = el('div'); box.id = 'pzl'; box.style.cssText = 'position:fixed;inset:0;z-index:31;background:#1b2330;color:#fff;display:flex;flex-direction:column;font-size:15px';
    const hd = el('div'); hd.style.cssText = 'display:flex;align-items:center;gap:8px;padding:8px 10px;background:#111826';
    const ttl = el('b', '', '🧩 پازل با ' + titleOf(P.peer)); ttl.style.cssText = 'flex:1;font-size:16px';
    P.cnt = el('span', '', '0'); P.cnt.style.cssText = 'font-size:15px;background:#ffffff1f;border-radius:12px;padding:6px 10px';
    const mkh = (t, f) => { const b = el('button', '', t); b.type = 'button'; b.style.cssText = 'font:inherit;font-size:20px;border:0;border-radius:12px;padding:6px 12px;background:#ffffff1f;color:#fff'; b.onclick = f; return b; };
    const eye = mkh('👁️', () => { P.ghost = !P.ghost; eye.style.background = P.ghost ? '#7c5cff' : '#ffffff1f'; draw(); }); eye.id = 'pzEye';
    hd.append(ttl, P.cnt, eye, mkh('✕', () => end(true)));
    const wrap = el('div'); wrap.style.cssText = 'flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:4px';
    const cv = el('canvas'); cv.width = W; cv.height = P.Hv; cv.style.cssText = 'touch-action:none;max-width:100%;max-height:100%;background:#1b2330;border-radius:8px'; wrap.append(cv);
    box.append(hd, wrap); document.body.append(box); P.box = box; P.cv = cv; P.cx = cv.getContext('2d');
    const fit = () => { const r = wrap.getBoundingClientRect(), s = Math.min((r.width - 8) / W, (r.height - 8) / P.Hv); cv.style.width = Math.floor(W * s) + 'px'; cv.style.height = Math.floor(P.Hv * s) + 'px'; };
    fit(); P.fit = fit; window.addEventListener('resize', fit);
    const pt = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * P.Hv]; };
    let off = null, lastMv = 0;
    cv.addEventListener('pointerdown', (e) => {
      e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
      if (P.done || P.hold) return; const q = pt(e), now = Date.now();
      const cand = P.pcs.filter((p) => !p.l && !(p.rh && now - p.rh < 600) && q[0] >= p.x - P.t * 0.4 && q[0] <= p.x + P.cw + P.t * 0.4 && q[1] >= p.y - P.t * 0.4 && q[1] <= p.y + P.ch + P.t * 0.4).sort((a, b) => b.z - a.z)[0];
      if (!cand) return; P.hold = cand; P.zTop = (P.zTop || 2000) + 1; cand.z = P.zTop; off = [q[0] - cand.x, q[1] - cand.y]; draw();
    });
    cv.addEventListener('pointermove', (e) => {
      const p = P.hold; if (!p) return; const q = pt(e); p.x = Math.round(clamp(q[0] - off[0], -P.cw * 0.3, W - P.cw * 0.7)); p.y = Math.round(clamp(q[1] - off[1], -P.ch * 0.3, P.Hv - P.ch * 0.7)); draw();
      if (Date.now() - lastMv > 70) { lastMv = Date.now(); send('mv', { n: p.n, x: p.x, y: p.y }); }
    });
    const up = () => {
      const p = P.hold; if (!p) return; P.hold = null; const ok = lockCheck(p);
      send('dr', { n: p.n, x: p.x, y: p.y, l: ok ? 1 : 0 }); if (ok) { beep(520); if (navigator.vibrate) try { navigator.vibrate(30); } catch (e) { /* ignore */ } }
      draw(); finish();
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    P.tick = setInterval(() => { if (P && P.pcs && P.pcs.some((p) => p.rh && Date.now() - p.rh < 800)) draw(); }, 400);
  }
  function end(notify) { const p = P; if (!p) return; if (notify) send('end'); clearInterval(p.tick); if (p.fit) window.removeEventListener('resize', p.fit); P = null; if (p.box) p.box.remove(); toast('پازل بسته شد'); }

  /* ---------- شروع و دعوت ---------- */
  async function loadSrc(m) {
    const blob = await loadFile(m); const bmp = await createImageBitmap(blob);
    const c = document.createElement('canvas'); c.width = W; c.height = P.H; const x = c.getContext('2d');
    const s = Math.max(W / bmp.width, P.H / bmp.height), w = bmp.width * s, h = bmp.height * s; x.drawImage(bmp, (W - w) / 2, (P.H - h) / 2, w, h); return c;
  }
  const findMsg = (key, fid) => (S.chats.get(key) || []).find((x) => x.f && x.f.fid === fid);
  async function open(key, m, cols, rows, seed, H, host) {
    P = { peer: key, host, cols, rows, seed, H, fid: m.f.fid, pcs: [] };
    try { const src = await loadSrc(m); if (!P) return; P.src = src; build(src); mount(); draw(); } catch (e) { toast('نتوانستم عکس را باز کنم'); end(false); return false; }
    return true;
  }
  const SIZES = [[3, 2, '🟢 خیلی آسان — ۶ تکه'], [4, 3, '🟡 آسان — ۱۲ تکه'], [6, 4, '🟠 متوسط — ۲۴ تکه'], [8, 6, '🔴 سخت — ۴۸ تکه']];
  function invite(key, m) {
    if (isGroup(key) || isBot(key)) return toast('پازل مشترک فقط در گفتگوی دو نفره است');
    if (P) return toast('پازل باز است');
    openSheet('🧩 چند تکه باشد؟', SIZES.map(([c, r, l]) => ({ label: l, fn: async () => {
      if (P) return; const seed = (Math.random() * 4294967295) >>> 0, H = 700;
      const ok = await open(key, m, c, r, seed, H, true); if (!ok) return;
      send('inv', { fid: m.f.fid, c, r, seed, h: H }); toast('دعوت فرستاده شد؛ منتظر پیوستن ' + titleOf(key));
    } })));
  }
  const fromMsg = (key, m) => invite(key, m);
  function pickPhoto(key) {
    if (isGroup(key) || isBot(key)) return toast('پازل مشترک فقط در گفتگوی دو نفره است');
    let inp = document.getElementById('pzFile'); if (inp) inp.remove();
    inp = el('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.id = 'pzFile'; inp.style.display = 'none'; document.body.append(inp);
    inp.onchange = async () => {
      const f = inp.files && inp.files[0]; inp.remove(); if (!f) return;
      await sendFile(f, { key, kind: 'image' });
      const m = [...(S.chats.get(key) || [])].reverse().find((x) => x.me && x.f && x.f.kind === 'image' && !x.f.vo);
      if (!m) return toast('ارسال عکس انجام نشد'); invite(key, m);
    };
    inp.click();
  }
  function start(key) {
    openSheet('🧩 پازل مشترک', [
      { label: '📷 عکس جدید (گالری یا دوربین)', fn: () => pickPhoto(key) },
      { label: 'ℹ️ با عکس‌های همین چت: روی عکس نگه دار و «پازل مشترک» را بزن', fn: () => {} },
    ]);
  }
  function menuItems(m, items) { if (m.f && m.f.kind === 'image' && !m.f.vo && !/gif|svg/.test(m.f.mime || '') && !isGroup(S.cur) && !isBot(S.cur)) items.splice(Math.max(0, items.length - 1), 0, { label: '🧩 پازل مشترک با این عکس', fn: () => fromMsg(S.cur, m) }); }

  async function onCtl(d, b) {
    const from = d.from, a = String(b.a || '');
    if (a === 'inv') {
      if (P && P.peer === from) return; if (P || (typeof call !== 'undefined' && call)) return sendCtl(from, { k: 'pz', a: 'busy' });
      const c = clamp(b.c, 2, 8), r = clamp(b.r, 2, 6), seed = (+b.seed >>> 0), H = clamp(b.h, 500, 900), fid = String(b.fid || '');
      pushMsg(from, { id: uid(), me: false, sys: true, t: '🧩 ' + titleOf(from) + ' تو را به پازل مشترک دعوت کرد', ts: Date.now() });
      if (document.visibilityState !== 'visible') notify(titleOf(from), { body: '🧩 دعوت به پازل', tag: 'pz' });
      openSheet('🧩 ' + titleOf(from) + ' تو را به پازل دعوت کرد (' + c * r + ' تکه)', [
        { label: '✅ بپیوند', fn: async () => {
          if (P) return; let m = findMsg(from, fid); for (let i = 0; !m && i < 16; i++) { await new Promise((x) => setTimeout(x, 500)); m = findMsg(from, fid); }
          if (!m) return toast('عکس پازل هنوز نرسیده؛ کمی بعد دوباره امتحان کن');
          if (await open(from, m, c, r, seed, H, false)) send('acc');
        } },
        { label: '❌ رد', fn: () => sendCtl(from, { k: 'pz', a: 'rej' }) },
      ]);
      return;
    }
    if (!P || P.peer !== from) return;
    if (a === 'acc') toast(titleOf(from) + ' پیوست؛ شروع کنید!');
    else if (a === 'rej' || a === 'busy') { toast(a === 'rej' ? 'دعوت رد شد' : titleOf(from) + ' مشغول است'); end(false); }
    else if (a === 'end') { toast(titleOf(from) + ' پازل را بست'); end(false); if (typeof openChat === 'function') openChat(from); }
    else if (a === 'mv' || a === 'dr') {
      const p = P.pcs && P.pcs[clamp(b.n, 0, P.pcs.length - 1)]; if (!p || p.l) return;
      if (P.hold === p && a === 'mv') return; p.x = clamp(b.x, -P.cw, W + P.cw); p.y = clamp(b.y, -P.ch, P.Hv + P.ch);
      if (a === 'mv') p.rh = Date.now(); else { p.rh = 0; if (b.l) { p.x = p.hx; p.y = p.hy; p.l = 1; beep(440); if (P.hold === p) P.hold = null; } }
      draw(); if (a === 'dr') finish();
    }
  }
  return { start, invite, fromMsg, menuItems, onCtl, end, isOpen: () => !!P, close: () => end(true), _t: { P: () => P } };
})();
window.XT13 = XT13;
