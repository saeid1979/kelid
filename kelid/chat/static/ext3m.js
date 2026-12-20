/* ext3m: ابزارهای کاربردی (لیست و هزینهٔ مشترک، اسکنر سند، یادآوری از متن) و موسیقی با هم */
const XT3M = (() => {
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const fa = (s) => String(s).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const money = (n) => (Math.round(n * 100) / 100).toLocaleString('fa-IR');

  /* ---------- صفحهٔ تمام‌صفحهٔ عمومی ---------- */
  let pg = null, onClose = null;
  function openPage(title, build, close) {
    closePage();
    pg = el('div', 'xpg'); pg.id = 'xpg';
    const h = el('div', 'xpgH'), x = el('button', 'icon', '✕'); x.type = 'button'; x.onclick = () => closePage();
    h.append(x, el('b', '', title)); const body = el('div', 'xpgB'); pg.append(h, body); document.body.append(pg);
    onClose = close || null; build(body); return body;
  }
  function closePage() { if (!pg) return; const p = pg, f = onClose; pg = null; onClose = null; p.remove(); try { f && f(); } catch {} }

  function pick(title, list, cb) {
    const sel = new Set();
    openPage(title, (body) => {
      const q = el('input'); q.placeholder = 'جستجو…'; const ul = el('div', 'pkL'); const go = el('button', 'primary pkGo', 'ارسال'); go.disabled = true; go.type = 'button';
      const paint = () => { ul.textContent = ''; const f = q.value.trim().toLowerCase(); for (const c of list) { const nm = titleOf(c.name); if (f && !nm.toLowerCase().includes(f)) continue;
        const r = el('label', 'pkR'), cb2 = el('input'); cb2.type = 'checkbox'; cb2.checked = sel.has(c.name); cb2.onchange = () => { cb2.checked ? sel.add(c.name) : sel.delete(c.name); go.disabled = !sel.size; go.textContent = sel.size ? 'ارسال به ' + sel.size + ' گفتگو' : 'ارسال'; };
        r.append(cb2, avEl(c.name, isGroup(c.name)), el('span', '', nm)); ul.append(r); } };
      q.oninput = paint; go.onclick = () => { const k = [...sel]; closePage(); cb(k); }; body.append(q, ul, go); paint();
    });
  }


  /* ---------- انتخاب چندپیامی (فوروارد، کپی، ستاره، حذف) ---------- */
  const SEL = { on: false, ids: new Set() };
  const selMsgs = async () => { const arr = await loadChat(S.cur); return arr.filter((x) => SEL.ids.has(x.id)); };
  function selPaint() {
    document.querySelectorAll('#msgs .msg').forEach((d) => d.classList.toggle('sel', SEL.on && SEL.ids.has(d.dataset.id)));
    const n = SEL.ids.size, c = document.getElementById('selCnt'); if (c) c.textContent = n + ' انتخاب‌شده';
    document.querySelectorAll('#selBar .sa').forEach((b) => { b.disabled = !n; });
    if (SEL.on && !n) selEnd();
  }
  function selBar() {
    let b = document.getElementById('selBar'); if (b) return b;
    b = el('div'); b.id = 'selBar';
    const mk = (t, title, fn, cls) => { const x = el('button', cls || 'sa', t); x.type = 'button'; x.title = title; x.onclick = fn; return x; };
    const cnt = el('b'); cnt.id = 'selCnt';
    b.append(mk('✕', 'لغو', () => selEnd(), 'sx'), cnt, mk('📋', 'کپی', selCopy), mk('⭐', 'ستاره', selStar), mk('↪️', 'فوروارد', selForward), mk('🗑️', 'حذف', selDelete));
    document.getElementById('room').append(b); return b;
  }
  function selStart(m) { SEL.on = true; SEL.ids = new Set(m && m.id ? [m.id] : []); document.body.classList.add('selmode'); selBar(); selPaint(); }
  function selEnd() { SEL.on = false; SEL.ids.clear(); document.body.classList.remove('selmode'); selPaint(); }
  function selToggle(id) { if (!id) return; SEL.ids.has(id) ? SEL.ids.delete(id) : SEL.ids.add(id); selPaint(); }
  async function selCopy() {
    const l = (await selMsgs()).filter((x) => x.t); if (!l.length) return toast('پیام متنی انتخاب نشده');
    const txt = l.length === 1 ? l[0].t : l.map((x) => '[' + new Date(x.ts).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) + '] ' + (x.me ? S.me : x.from || titleOf(S.cur)) + ': ' + x.t).join('\n');
    try { await navigator.clipboard.writeText(txt); toast('کپی شد (' + l.length + ' پیام)'); selEnd(); } catch { toast('کپی ممکن نشد'); }
  }
  async function selStar() {
    const l = await selMsgs(), all = l.every((x) => x.star);
    for (const x of l) if (!!x.star === all) await XT2.toggleStar(x);
    selEnd();
  }
  async function selForward() {
    const l = (await selMsgs()).filter((x) => x.t || x.f); if (!l.length) return toast('این نوع پیام فوروارد نمی‌شود');
    const list = S.contacts.filter((c) => !isBot(c.name) && !c.left && (!c.channel || c.admin === S.me)).sort((a, b) => b.ts - a.ts).slice(0, 40);
    const keep = l.slice().sort((a, b) => a.ts - b.ts); selEnd();
    pick('↪️ فوروارد ' + keep.length + ' پیام به…', list, async (keys) => { for (const k of keys) for (const x of keep) await XT2.doForward(x, k); toast('فوروارد شد'); });
  }
  async function selDelete() {
    const l = await selMsgs(), key = S.cur, ids = l.map((x) => x.id), mine = l.every((x) => x.me);
    const items = [{ label: '🗑️ حذف برای من', fn: async () => { await removeMsgs(key, ids); selEnd(); } }];
    if (mine) items.push({ label: '🗑️ حذف برای همه', danger: true, fn: async () => {
      if (!(await ask('حذف برای همه', { msg: ids.length + ' پیام از دستگاه گیرنده‌ها هم پاک می‌شود.', ok: 'حذف' }))) return;
      await removeMsgs(key, ids); recipients(key).forEach((r) => sendCtl(r, { k: 'del', ids, ...(isGroup(key) ? { g: key.slice(2) } : {}) })); selEnd(); } });
    openSheet('حذف ' + ids.length + ' پیام', items);
  }
  document.addEventListener('click', (e) => {
    if (!SEL.on) return; const d = e.target.closest && e.target.closest('#msgs .msg'); if (!d) return;
    e.preventDefault(); e.stopImmediatePropagation(); selToggle(d.dataset.id);
  }, true);
  window.addEventListener('load', () => {
    const orig = window.msgMenu; if (typeof orig === 'function') window.msgMenu = (m) => (SEL.on ? selToggle(m.id) : orig(m));
    const box = document.getElementById('msgs'); if (box) new MutationObserver(() => { if (SEL.on) selPaint(); }).observe(box, { childList: true });
    const bk = document.getElementById('btnBack'); if (bk) bk.addEventListener('click', () => { if (SEL.on) selEnd(); }, true);
  });

  /* ---------- لیست و هزینهٔ مشترک ---------- */
  const slKey = (k) => 'sl:' + k;
  async function slLoad(k) { return (await kvGet(slKey(k))) || { items: [] }; }
  function slMerge(st, items) {
    for (const it of items) { const i = st.items.findIndex((x) => x.id === it.id); if (i < 0) st.items.push(it); else if ((it.ts || 0) > (st.items[i].ts || 0)) st.items[i] = it; }
    if (st.items.length > 300) st.items = st.items.slice(-300);
  }
  let slCur = null;
  async function openList(key) {
    if (isGroup(key) || isBot(key)) return toast('فقط در گفتگوی دو نفره');
    const st = await slLoad(key); slCur = { key, st };
    openPage('🛒 لیست و هزینهٔ مشترک — ' + titleOf(key), (body) => {
      const f = el('form', 'slF'), t = el('input'), a = el('input'), ad = el('button', 'primary', 'افزودن');
      t.placeholder = 'مثلاً: شیر / اجارهٔ ماه'; a.placeholder = 'مبلغ (اختیاری)'; a.inputMode = 'decimal'; a.className = 'slA'; ad.type = 'submit';
      f.append(t, a, ad); const list = el('div', 'slL'), sum = el('div', 'slS'); body.append(f, list, sum); slCur.list = list; slCur.sum = sum;
      f.onsubmit = (e) => { e.preventDefault(); const tx = t.value.trim(); if (!tx) return; const amt = Math.max(0, parseFloat(fa(a.value).replace(/[^\d.]/g, '')) || 0);
        slChange({ id: uid(), t: tx.slice(0, 80), amt, by: S.me, done: false, ts: Date.now() }); t.value = ''; a.value = ''; t.focus(); };
      slPaint();
    }, () => { slCur = null; });
  }
  async function slChange(it) {
    if (!slCur) return; slMerge(slCur.st, [it]); await kvSet(slKey(slCur.key), slCur.st); slPaint(); sendCtl(slCur.key, { k: 'mu', a: 'sl', items: [it] });
  }
  function slPaint() {
    if (!slCur) return; const { st, list, sum, key } = slCur; list.textContent = '';
    const live = st.items.filter((x) => !x.del).sort((a, b) => a.ts - b.ts);
    if (!live.length) list.append(el('p', 'slE', 'هنوز چیزی نیست. هر چه اضافه کنی همان لحظه برای ' + titleOf(key) + ' هم دیده می‌شود.'));
    for (const it of live) {
      const r = el('div', 'slR' + (it.done ? ' done' : '')), c = el('input'); c.type = 'checkbox'; c.checked = !!it.done; c.onchange = () => slChange({ ...it, done: c.checked, ts: Date.now() });
      const tx = el('span', 'slT', it.t), by = el('small', '', it.by === S.me ? 'من' : titleOf(it.by)); const am = el('b', 'slAm', it.amt ? money(it.amt) : '');
      const del = el('button', 'icon', '🗑️'); del.type = 'button'; del.onclick = () => slChange({ ...it, del: true, ts: Date.now() });
      r.append(c, tx, by, am, del); list.append(r);
    }
    const paid = {}; paid[S.me] = 0; paid[key] = 0; let total = 0;
    for (const it of live) if (it.amt > 0) { paid[it.by] = (paid[it.by] || 0) + it.amt; total += it.amt; }
    sum.textContent = '';
    if (total > 0) {
      sum.append(el('div', '', 'جمع هزینه‌ها: ' + money(total)), el('div', '', 'من پرداخته‌ام: ' + money(paid[S.me] || 0) + ' — ' + titleOf(key) + ': ' + money(paid[key] || 0)));
      const diff = (paid[S.me] || 0) - total / 2;
      sum.append(el('b', '', Math.abs(diff) < 0.01 ? '✅ حساب‌ها برابر است' : diff > 0 ? '👉 ' + titleOf(key) + ' باید ' + money(diff) + ' به تو بدهد' : '👉 تو باید ' + money(-diff) + ' به ' + titleOf(key) + ' بدهی'));
      const clr = el('button', '', '🧹 تسویه شد؛ پاک‌کردن هزینه‌ها'); clr.type = 'button';
      clr.onclick = async () => { if (!(await ask('تسویهٔ حساب', { msg: 'مبلغ همهٔ ردیف‌ها صفر می‌شود (خودِ ردیف‌ها می‌مانند).', ok: 'پاک کن' }))) return; for (const it of live) if (it.amt > 0) await slChange({ ...it, amt: 0, ts: Date.now() }); };
      sum.append(clr);
    }
  }

  /* ---------- اسکنر سند (چند صفحه ← PDF) ---------- */
  function pdfBuild(pages) {
    const enc = new TextEncoder(), parts = [], offs = []; let len = 0;
    const push = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
    const obj = (n, fn) => { offs[n] = len; push(n + ' 0 obj\n'); fn(); push('\nendobj\n'); };
    push('%PDF-1.4\n'); const N = pages.length, kids = pages.map((_, i) => 3 + i * 3 + ' 0 R').join(' ');
    obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>')); obj(2, () => push('<< /Type /Pages /Kids [' + kids + '] /Count ' + N + ' >>'));
    pages.forEach((p, i) => {
      const o = 3 + i * 3, W = 595, H = Math.round(595 * p.h / p.w), cs = 'q ' + W + ' 0 0 ' + H + ' 0 0 cm /Im0 Do Q';
      obj(o, () => push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /XObject << /Im0 ' + (o + 1) + ' 0 R >> >> /Contents ' + (o + 2) + ' 0 R >>'));
      obj(o + 1, () => { push('<< /Type /XObject /Subtype /Image /Width ' + p.w + ' /Height ' + p.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + p.jpg.length + ' >>\nstream\n'); push(p.jpg); push('\nendstream'); });
      obj(o + 2, () => push('<< /Length ' + cs.length + ' >>\nstream\n' + cs + '\nendstream'));
    });
    const total = 3 + N * 3, xr = len; push('xref\n0 ' + total + '\n0000000000 65535 f \n');
    for (let n = 1; n < total; n++) push(String(offs[n]).padStart(10, '0') + ' 00000 n \n');
    push('trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xr + '\n%%EOF');
    return new Blob(parts, { type: 'application/pdf' });
  }
  async function scanPage(file, bw) {
    const bmp = await createImageBitmap(file), sc = Math.min(1, 1700 / Math.max(bmp.width, bmp.height)), w = Math.round(bmp.width * sc), h = Math.round(bmp.height * sc);
    const cv = el('canvas'); cv.width = w; cv.height = h; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(bmp, 0, 0, w, h);
    if (bw) {
      const sw = Math.max(8, Math.round(w / 24)), sh = Math.max(8, Math.round(h / 24)), sm = el('canvas'); sm.width = sw; sm.height = sh; const sx = sm.getContext('2d'); sx.drawImage(cv, 0, 0, sw, sh);
      const bg = el('canvas'); bg.width = w; bg.height = h; const bx = bg.getContext('2d', { willReadFrequently: true }); bx.imageSmoothingEnabled = true; bx.imageSmoothingQuality = 'high'; bx.drawImage(sm, 0, 0, w, h);
      const A = cx.getImageData(0, 0, w, h), B = bx.getImageData(0, 0, w, h), a = A.data, b = B.data;
      for (let i = 0; i < a.length; i += 4) {
        const g = (a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11), bgv = Math.max(40, (b[i] * 0.3 + b[i + 1] * 0.59 + b[i + 2] * 0.11));
        let v = (g / bgv) * 255; v = v > 235 ? 255 : v < 90 ? v * 0.6 : v; v = Math.max(0, Math.min(255, (v - 110) * 1.9 + 110)); a[i] = a[i + 1] = a[i + 2] = v;
      }
      cx.putImageData(A, 0, 0);
    }
    const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.82));
    return { w, h, jpg: new Uint8Array(await blob.arrayBuffer()) };
  }
  async function scanFlow(key) {
    const pages = []; let chosen; const bw = await new Promise((res) => {
      openSheet('اسکنر سند', [{ label: '📄 سند (سیاه‌وسفید و خوانا)', fn: () => { chosen = true; res(true); } }, { label: '🎨 رنگی', fn: () => { chosen = true; res(false); } }]);
      const iv = setInterval(() => { if ($('#sheet').hidden) { clearInterval(iv); setTimeout(() => { if (chosen === undefined) res(null); }, 200); } }, 100);
    });
    if (bw === null) return;
    for (;;) {
      const f = await new Promise((res) => { const i = el('input'); i.type = 'file'; i.accept = 'image/*'; i.setAttribute('capture', 'environment'); i.onchange = () => res(i.files[0] || null); i.addEventListener('cancel', () => res(null)); i.click(); });
      if (!f) break; toast('در حال پردازش صفحه ' + (pages.length + 1) + '…');
      try { pages.push(await scanPage(f, bw)); } catch { toast('این عکس خوانده نشد'); break; }
      if (pages.length >= 12 || !(await ask(pages.length + ' صفحه آماده است', { msg: 'صفحهٔ دیگری هم اضافه کنم؟', ok: '➕ صفحهٔ بعد' }))) break;
    }
    if (!pages.length) return;
    const pdf = pdfBuild(pages); await sendFile(new File([pdf], 'scan-' + new Date().toISOString().slice(0, 10) + '.pdf', { type: 'application/pdf' }), { key });
  }

  /* ---------- یادآوری از متن پیام ---------- */
  function guessTime(t) {
    t = fa(t || ''); let m = t.match(/(\d{1,2})\s*[:٫.]\s*(\d{2})/); if (m && +m[1] < 24 && +m[2] < 60) return String(+m[1]).padStart(2, '0') + ':' + m[2];
    m = t.match(/ساعت\s*(\d{1,2})/); if (m && +m[1] < 24) { let h = +m[1]; if (/عصر|بعدازظهر|شب/.test(t) && h < 12) h += 12; return String(h).padStart(2, '0') + ':00'; }
    m = t.match(/(\d{1,2})\s*(pm|am)/i); if (m) { let h = +m[1] % 12; if (/pm/i.test(m[2])) h += 12; return String(h).padStart(2, '0') + ':00'; } return '';
  }
  async function remindFrom(m) {
    const text = (m.t || m.tr || '').trim(); if (!text) return;
    const v = await ask('⏰ یادآوری این پیام', { input: true, placeholder: 'ساعت مثل 17:30 — یا تاریخ و ساعت مثل 2026-12-25 17:30', msg: '«' + text.slice(0, 60) + '»', ok: 'ثبت' }); if (v == null) return;
    const s = fa(v || guessTime(text)).trim(); let d, hm; const f = s.match(/^(\d{4}-\d{2}-\d{2})\s+(\d{1,2}):(\d{2})$/), g = s.match(/^(\d{1,2}):(\d{2})$/);
    if (f) { d = f[1]; hm = f[2].padStart(2, '0') + ':' + f[3]; } else if (g) { hm = g[1].padStart(2, '0') + ':' + g[2]; const n = new Date(), p = (x) => String(x).padStart(2, '0'); const cand = new Date(n.getFullYear(), n.getMonth(), n.getDate(), +g[1], +g[2]); if (cand <= n) cand.setDate(cand.getDate() + 1); d = cand.getFullYear() + '-' + p(cand.getMonth() + 1) + '-' + p(cand.getDate()); }
    else return toast('زمان را مثل 17:30 بنویس');
    try { const r = await api('/api/bot', { text: '/remind once ' + d + ' ' + hm + ' ' + text.replace(/\s+/g, ' ').slice(0, 100), tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' }); toast(String(r.reply || '').slice(0, 90)); }
    catch (e) { toast('ثبت نشد: ' + (e.message || '')); }
  }
  function msgItems(m, items) {
    if (m.id && !SEL.on) items.unshift({ label: '☑️ انتخاب (چند پیام)', fn: () => selStart(m) });
    if (m.t && !m.sys && m.t.length > 1) items.push({ label: '⏰ یادآوری این پیام' + (guessTime(m.t) ? ' (' + guessTime(m.t) + ')' : ''), fn: () => remindFrom(m) });
    if (m.f && m.f.kind === 'audio' && S.cur && !isGroup(S.cur) && !isBot(S.cur)) items.push({ label: '🎶 پخش همین موسیقی با هم', fn: () => musicStart(S.cur, m) });
  }

  /* ---------- موسیقی با هم ---------- */
  let mu = null;
  function fmt(s) { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  async function musicStart(key, m) {
    if (mu) return toast('یک پخش مشترک فعال است'); if (call) return toast('در حین تماس ممکن نیست');
    mu = { peer: key, mid: m.id, name: m.f.name, joined: false };
    sendCtl(key, { k: 'mu', a: 'inv', mid: m.id, name: String(m.f.name || '').slice(0, 80) }); toast('منتظر پذیرفتن ' + titleOf(key) + '…');
    setTimeout(() => { if (mu && !mu.joined && mu.peer === key) { toast('پاسخی نیامد'); musicEnd(false); } }, 60000);
  }
  async function musicOpen(m) {
    let url; try { url = URL.createObjectURL(await loadFile(m)); } catch { toast('فایل موسیقی بارگیری نشد'); return musicEnd(true); }
    const au = new Audio(url); au.preload = 'auto'; mu.au = au; mu.joined = true; let applying = false;
    openPage('🎶 موسیقی با ' + titleOf(mu.peer), (body) => {
      const nm = el('h3', 'muN', (m.f && m.f.name) || 'موسیقی'), bar = el('input', 'muB'), tm = el('div', 'muT', '0:00'), row = el('div', 'muR');
      bar.type = 'range'; bar.min = 0; bar.max = 1000; bar.value = 0;
      const pp = el('button', 'primary', '▶️ پخش'); pp.type = 'button'; const end = el('button', '', '⏹ پایان'); end.type = 'button'; row.append(pp, end);
      const send = (a) => { if (!applying && mu) sendCtl(mu.peer, { k: 'mu', a: 'st', p: !au.paused, t: au.currentTime, at: Date.now() }); };
      pp.onclick = () => { if (au.paused) au.play().catch(() => {}); else au.pause(); };
      au.onplay = () => { pp.textContent = '⏸ توقف'; send(); }; au.onpause = () => { pp.textContent = '▶️ پخش'; send(); };
      au.ontimeupdate = () => { if (au.duration) bar.value = Math.round(au.currentTime / au.duration * 1000); tm.textContent = fmt(au.currentTime) + ' / ' + fmt(au.duration); };
      bar.onchange = () => { if (au.duration) { au.currentTime = bar.value / 1000 * au.duration; send(); } };
      end.onclick = () => closePage(); mu.apply = (d) => { applying = true; try { const t = (+d.t || 0) + (d.p ? Math.max(0, Math.min(3, (Date.now() - d.at) / 1000)) : 0); if (Math.abs(au.currentTime - t) > 0.6) au.currentTime = t; if (d.p && au.paused) au.play().catch(() => {}); if (!d.p && !au.paused) au.pause(); } finally { setTimeout(() => (applying = false), 250); } };
      body.append(nm, el('p', 'muH', 'هر دو نفر می‌توانید پخش، توقف و جلو و عقب کنید؛ هر کار برای هر دو اعمال می‌شود.'), bar, tm, row);
    }, () => { musicEnd(true); });
    sendCtl(mu.peer, { k: 'mu', a: 'ready' });
  }
  function musicEnd(notify) {
    const x = mu; mu = null; if (!x) return; if (notify) sendCtl(x.peer, { k: 'mu', a: 'end' });
    try { x.au && (x.au.pause(), URL.revokeObjectURL(x.au.src)); } catch {} if (pg && pg.querySelector('.muN')) { const p = pg; pg = null; onClose = null; p.remove(); }
  }
  async function onCtl(d, b) {
    const from = d.from, a = String(b.a || '');
    if (a === 'sl') { const st = await slLoad(from); const items = (Array.isArray(b.items) ? b.items : []).slice(0, 50).map((i) => ({ id: String(i.id || '').slice(0, 40), t: String(i.t || '').slice(0, 80), amt: Math.max(0, +i.amt || 0), by: String(i.by || from).slice(0, 40), done: !!i.done, del: !!i.del, ts: +i.ts || Date.now() })).filter((i) => i.id);
      slMerge(st, items); await kvSet(slKey(from), st); if (slCur && slCur.key === from) { slCur.st = st; slPaint(); } else toast('🛒 لیست مشترک با ' + titleOf(from) + ' به‌روز شد'); return; }
    if (a === 'inv') {
      if (mu || call) return sendCtl(from, { k: 'mu', a: 'busy' });
      const ok = await ask('🎶 موسیقی با هم', { msg: titleOf(from) + ' می‌خواهد «' + String(b.name || 'یک موسیقی').slice(0, 60) + '» را همزمان با تو گوش کند.', ok: '✅ بپیوند' });
      if (!ok) return sendCtl(from, { k: 'mu', a: 'rej' });
      const arr = await loadChat(from); const m = arr.find((x) => x.id === String(b.mid)); if (!m || !m.f) return toast('فایل این موسیقی هنوز نرسیده'), sendCtl(from, { k: 'mu', a: 'rej' });
      mu = { peer: from, mid: m.id, joined: false }; musicOpen(m); return;
    }
    if (!mu || mu.peer !== from) return;
    if (a === 'rej') { toast('رد شد'); musicEnd(false); } else if (a === 'busy') { toast('او مشغول است'); musicEnd(false); }
    else if (a === 'end') { toast('پخش مشترک تمام شد'); const p = pg; musicEnd(false); void p; closePage(); }
    else if (a === 'acc' || a === 'ready') { if (!mu.joined && a === 'ready') { if (window.acceptedAlert) acceptedAlert(titleOf(from), 'موسیقی با هم'); const arr = await loadChat(from); const m = arr.find((x) => x.id === mu.mid); if (m) musicOpen(m); } }
    else if (a === 'st' && mu.apply) mu.apply(b);
  }

  function roomItems(key) {
    if (isBot(key)) return [];
    return [
      { label: '📄 اسکن سند (عکس ← PDF)', fn: () => scanFlow(key) },
      ...(isGroup(key) ? [] : [{ label: '🛒 لیست و هزینهٔ مشترک', fn: () => openList(key) }]),
    ];
  }
  return { selEnd, isSel: () => SEL.on, pick, roomItems, msgItems, onCtl, closePage, openList, scanFlow, _t: { scanPage, pdfBuild, remindFrom, musicStart } };
})();
window.XT3M = XT3M;
