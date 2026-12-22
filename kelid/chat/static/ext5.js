/* ext5: وضعیت (استوری) ۲۴ ساعته — عکس، ویدیو یا متن؛ رمزنگاری‌شده مثل پیام‌ها؛ لیست بینندگان با تاریخ و ساعت */
const XT5 = (() => {
  const DAY = 864e5, SEC = 5000;
  let ST = null, cur = null; // cur: { user, i, list, t, paused, url }
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const BGS = ['#128c7e', '#6a4c93', '#c8553d', '#2a6f97', '#bc6c25', '#344e41', '#7b2cbf', '#111827'];
  const rid = () => { const a = crypto.getRandomValues(new Uint8Array(9)); return [...a].map((x) => x.toString(36).padStart(2, '0')).join('').slice(0, 14); };

  async function load() {
    if (ST) return ST;
    ST = (await kvGet('stories')) || { mine: [], others: {} };
    ST.mine = ST.mine || []; ST.others = ST.others || {};
    await purge(); return ST;
  }
  const save = () => kvSet('stories', ST);
  async function purge() {
    if (!ST) return; const now = Date.now(); let ch = false;
    const gone = [];
    ST.mine = ST.mine.filter((s) => { if (s.exp > now) return true; gone.push(s.id); return false; });
    for (const u of Object.keys(ST.others)) {
      const keep = ST.others[u].filter((s) => { if (s.exp > now) return true; gone.push(s.id); return false; });
      if (keep.length !== ST.others[u].length) ch = true; if (keep.length) ST.others[u] = keep; else delete ST.others[u];
    }
    if (gone.length) { ch = true; for (const id of gone) { try { await kvDel('sb:' + id); } catch {} } }
    if (ch) await save();
  }

  /* ---------- مخاطبان هدف ---------- */
  const allContacts = () => S.contacts.filter((c) => !c.group && !isBot(c.name) && !isNotes(c.name)).map((c) => c.name);
  const audPref = () => { try { const v = JSON.parse(localStorage.getItem('stAud') || 'null'); return Array.isArray(v) ? v : null; } catch { return null; } };
  const audience = () => { const all = allContacts(), p = audPref(); return (p ? all.filter((x) => p.includes(x)) : all).slice(0, 50); };

  /* ---------- ساخت و انتشار ---------- */
  async function fetchBlob(st) {
    let b = await kvGet('sb:' + st.id); if (b) return b;
    const f = st.f; if (!f || !f.fid) throw new Error('no file');
    const r = await fetch('/api/blob/' + encodeURIComponent(f.fid), { headers: { Authorization: 'Bearer ' + S.token } });
    if (!r.ok) throw new Error('gone');
    const buf = new Uint8Array(await r.arrayBuffer());
    const k = await crypto.subtle.importKey('raw', fromB64(f.key), 'AES-GCM', false, ['decrypt']);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.subarray(0, 12) }, k, buf.subarray(12));
    b = new Blob([pt], { type: f.mime || 'application/octet-stream' });
    await kvSet('sb:' + st.id, b); return b;
  }

  async function publish(o) {
    await load();
    const to = audience(); if (!to.length) return toast('هنوز مخاطبی نداری که وضعیت را ببیند');
    const id = rid(), ts = Date.now(), st = { id, ts, exp: ts + DAY, kind: o.kind, cap: String(o.cap || '').slice(0, 300) };
    toast('در حال انتشار وضعیت…');
    try {
      if (o.kind === 'text') { st.t = String(o.text).slice(0, 700); st.bg = o.bg; }
      else {
        const blob = o.blob, raw = crypto.getRandomValues(new Uint8Array(32)), iv = crypto.getRandomValues(new Uint8Array(12));
        const ak = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
        const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, ak, await blob.arrayBuffer()));
        const body = new Uint8Array(12 + ct.length); body.set(iv); body.set(ct, 12);
        const r = await fetch('/api/blob?to=' + encodeURIComponent(to.join(',')), { method: 'POST', headers: { Authorization: 'Bearer ' + S.token, 'Content-Type': 'application/octet-stream' }, body });
        const j = await r.json().catch(() => ({})); if (!r.ok) return toast(j.error || 'انتشار وضعیت ناموفق بود');
        st.f = { fid: j.id, key: toB64(raw), mime: blob.type || (o.kind === 'video' ? 'video/mp4' : 'image/jpeg'), size: blob.size };
        await kvSet('sb:' + id, blob);
      }
      ST.mine.unshift({ ...st, to, views: {} }); await save();
      for (const p of to) sendCtl(p, { k: 'story', st });
      toast('✅ وضعیت منتشر شد (۲۴ ساعت می‌ماند)'); bar();
    } catch (e) { toast('انتشار وضعیت ناموفق بود: ' + (e.message || '')); }
  }

  function pickFile() {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*,video/*';
    inp.onchange = async () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      const isV = /^video\//.test(f.type);
      if (isV && f.size > 20 * 1048576) return toast('ویدیوی وضعیت حداکثر ۲۰ مگابایت باشد');
      let blob = f;
      if (!isV) { try { blob = await shrinkImage(f); } catch { return toast('این عکس خوانده نشد'); } }
      const cap = await ask('توضیح برای وضعیت (اختیاری)', { input: true, ok: 'انتشار', placeholder: 'یک جمله بنویس…' });
      if (cap === null) return;
      publish({ kind: isV ? 'video' : 'image', blob, cap });
    };
    inp.click();
  }

  function textCompose() {
    const ov = el('div', 'stComp'); let bg = BGS[0];
    const ta = el('textarea'); ta.placeholder = 'چیزی بنویس…'; ta.maxLength = 700; ta.dir = 'auto';
    const row = el('div', 'stCols'); const paint = () => { ov.style.background = bg; [...row.children].forEach((b) => b.classList.toggle('on', b.dataset.c === bg)); };
    BGS.forEach((c) => { const b = el('button'); b.type = 'button'; b.style.background = c; b.dataset.c = c; b.onclick = () => { bg = c; paint(); }; row.append(b); });
    const send = el('button', 'primary', 'انتشار وضعیت'), cancel = el('button', 'stX', '✕');
    cancel.onclick = () => ov.remove();
    send.onclick = () => { const t = ta.value.trim(); if (!t) return toast('متن خالی است'); ov.remove(); publish({ kind: 'text', text: t, bg }); };
    ov.append(cancel, ta, row, send); document.body.append(ov); paint(); ta.focus();
  }

  function compose() {
    const n = audience().length, p = audPref();
    openSheet('وضعیت جدید', [
      { label: '📷 عکس یا ویدیو', fn: pickFile },
      { label: '✍️ وضعیت متنی', fn: textCompose },
      { label: '👥 چه کسانی ببینند: ' + (p ? n + ' نفر' : 'همهٔ مخاطبین (' + n + ')'), fn: pickAudience },
    ]);
  }
  function pickAudience() {
    const list = S.contacts.filter((c) => !c.group && !isBot(c.name) && !isNotes(c.name));
    if (!list.length) return toast('مخاطبی نیست');
    XT3M.pick('👥 مخاطبینی که وضعیت را ببینند', list, (keys) => { try { localStorage.setItem('stAud', JSON.stringify(keys)); } catch {} toast(keys.length + ' نفر انتخاب شد'); });
  }

  /* ---------- دریافت ---------- */
  async function onCtl(d, b) {
    await load();
    if (b.k === 'story') {
      const s = b.st; if (!s || typeof s !== 'object') return;
      const st = { id: String(s.id || '').slice(0, 24), ts: +s.ts || Date.now(), exp: Math.min(+s.exp || 0, Date.now() + DAY + 6e4), kind: ['image', 'video', 'text'].includes(s.kind) ? s.kind : '', cap: String(s.cap || '').slice(0, 300) };
      if (!st.id || !st.kind || st.exp < Date.now()) return;
      if (st.kind === 'text') { st.t = String(s.t || '').slice(0, 700); st.bg = BGS.includes(s.bg) ? s.bg : BGS[0]; }
      else if (s.f && s.f.fid) st.f = { fid: String(s.f.fid), key: String(s.f.key || ''), mime: String(s.f.mime || ''), size: +s.f.size || 0 }; else return;
      const a = ST.others[d.from] || (ST.others[d.from] = []);
      if (a.some((x) => x.id === st.id)) return;
      a.push(st); a.sort((x, y) => x.ts - y.ts); await save(); bar();
      if (st.kind === 'image' && st.f) fetchBlob(st).catch(() => {});
    } else if (b.k === 'sdel') {
      const a = ST.others[d.from]; if (!a) return; const id = String(b.id || '');
      ST.others[d.from] = a.filter((x) => x.id !== id); if (!ST.others[d.from].length) delete ST.others[d.from];
      kvDel('sb:' + id).catch(() => {}); await save(); bar();
      if (cur && cur.user === d.from && cur.list[cur.i] && cur.list[cur.i].id === id) close();
    } else if (b.k === 'sview') {
      const s = ST.mine.find((x) => x.id === String(b.id || '')); if (!s || !s.to.includes(d.from)) return;
      if (!s.views) s.views = {}; if (!s.views[d.from]) s.views[d.from] = Math.min(Date.now(), +b.ts || Date.now());
      await save(); if (cur && cur.user === S.me) paintFooter();
    }
  }

  /* ---------- آواتار بالای صفحه (مثل واتساپ): حلقهٔ وضعیت من + دکمهٔ + ---------- */
  function header() {
    const av = document.getElementById('meAv'); if (!av) return;
    if (!av.parentNode.classList.contains('meWrap')) {
      const w = el('span', 'meWrap'); av.parentNode.insertBefore(w, av); w.append(av);
      const p = el('button', 'stPlus', '+'); p.type = 'button'; p.title = 'وضعیت جدید'; p.onclick = (ev) => { ev.stopPropagation(); compose(); }; w.append(p);
    }
    av.classList.toggle('stMine', !!(ST && ST.mine.length));
  }
  function meTap(fallback) {
    if (!ST || !ST.mine.length) return fallback();
    openSheet('وضعیت من', [{ label: '👁 دیدن وضعیت من و بینندگان', fn: () => show(S.me) }, { label: '➕ وضعیت جدید', fn: compose }, { label: '👤 پروفایل من', fn: fallback }]);
  }

  /* ---------- نوار وضعیت مخاطبین (فقط وقتی وضعیتی هست) ---------- */
  async function bar() {
    const box = document.getElementById('storyBar'); if (!box) return;
    await load(); await purge(); box.textContent = '';
    const mk = (name, label, ring, onclick, plus) => {
      const it = el('button', 'stIt'); it.type = 'button'; const w = el('span', 'stRing' + (ring ? ' ' + ring : '')); w.append(avEl(name, false));
      if (plus) { const p = el('i', 'stPlus', '+'); p.onclick = (ev) => { ev.stopPropagation(); compose(); }; w.append(p); }
      it.append(w, el('small', '', label)); it.onclick = onclick; box.append(it);
    };
    header();
    const users = Object.keys(ST.others).sort((a, b) => {
      const ua = ST.others[a].some((s) => !s.seen) ? 1 : 0, ub = ST.others[b].some((s) => !s.seen) ? 1 : 0;
      return ub - ua || ST.others[b][ST.others[b].length - 1].ts - ST.others[a][ST.others[a].length - 1].ts;
    });
    for (const u of users) mk(u, titleOf(u), ST.others[u].some((s) => !s.seen) ? 'un' : 'sn', () => show(u));
    box.hidden = !users.length;
  }

  /* ---------- نمایش‌دهنده ---------- */
  let ov = null;
  function build() {
    if (ov) return ov;
    ov = el('div'); ov.id = 'stv'; ov.hidden = true;
    ov.innerHTML = '<div class="stBars"></div><div class="stHd"><span class="stAv"></span><div class="stWho"><b></b><small></small></div><button class="stX" type="button">✕</button></div><div class="stBody"></div><div class="stCap"></div><div class="stFt"></div>';
    ov.querySelector('.stX').onclick = close;
    ov.querySelector('.stBody').onclick = (ev) => {
      if (!cur) return; if (cur.paused && cur.manual) { cur.paused = false; cur.manual = false; return run(); }
      const r = ev.currentTarget.getBoundingClientRect(); (ev.clientX - r.left < r.width / 2) ? step(1) : step(-1);
    };
    document.body.append(ov); return ov;
  }
  const q = (s) => ov.querySelector(s);

  async function show(user) {
    await load(); build();
    const list = user === S.me ? ST.mine.slice().reverse() : ST.others[user]; // مال خودم: قدیمی‌ترین اول
    if (!list || !list.length) return;
    let i = 0; if (user !== S.me) { const u = list.findIndex((s) => !s.seen); i = u >= 0 ? u : 0; }
    cur = { user, list, i, t: 0, paused: false, url: null };
    ov.hidden = false; document.body.classList.add('stOpen'); draw();
  }
  function clearT() { if (cur && cur.t) { clearTimeout(cur.t); cur.t = 0; } const v = q('.stBody video'); if (v) { try { v.pause(); } catch {} } }
  function close() {
    if (!ov || ov.hidden) return; clearT(); if (cur && cur.url) { try { URL.revokeObjectURL(cur.url); } catch {} }
    q('.stBody').textContent = ''; ov.hidden = true; document.body.classList.remove('stOpen'); cur = null; bar();
  }
  function step(d) {
    if (!cur) return; clearT(); const n = cur.i + d;
    if (n < 0) return draw(); if (n >= cur.list.length) return close();
    cur.i = n; draw();
  }
  const when = (ts) => lastSeenText(ts, true);

  async function draw() {
    const c = cur; if (!c) return; clearT(); const s = c.list[c.i];
    if (c.url) { try { URL.revokeObjectURL(c.url); } catch {} c.url = null; }
    const bars = q('.stBars'); bars.textContent = ''; c.list.forEach((_, k) => { const b = el('span', k < c.i ? 'done' : ''); b.append(el('i')); bars.append(b); });
    const av = q('.stAv'); av.textContent = ''; av.append(avEl(c.user, false, 'sm'));
    q('.stWho b').textContent = c.user === S.me ? 'وضعیت من' : titleOf(c.user); q('.stWho small').textContent = when(s.ts);
    const body = q('.stBody'); body.textContent = ''; body.style.background = ''; q('.stCap').textContent = s.cap || ''; q('.stCap').hidden = !s.cap;
    paintFooter();
    if (c.user !== S.me && !s.seen) { s.seen = true; await save(); if (!s.vs) { s.vs = 1; await save(); sendCtl(c.user, { k: 'sview', id: s.id, ts: Date.now() }); } }
    if (s.kind === 'text') { body.style.background = s.bg || BGS[0]; const t = el('div', 'stTxt', s.t); t.dir = 'auto'; body.append(t); return run(SEC); }
    const wait = el('div', 'stWait', '⏳'); body.append(wait);
    let b; try { b = await fetchBlob(s); } catch { if (cur === c && c.list[c.i] === s) { wait.textContent = 'این وضعیت دیگر در دسترس نیست'; c.t = setTimeout(() => step(1), 2200); } return; }
    if (cur !== c || c.list[c.i] !== s) return;
    c.url = URL.createObjectURL(b); body.textContent = '';
    if (s.kind === 'image') { const im = el('img'); im.src = c.url; im.draggable = false; body.append(im); run(SEC); }
    else {
      const v = el('video'); v.src = c.url; v.playsInline = true; v.autoplay = true; v.onended = () => step(1);
      v.ontimeupdate = () => { const f = q('.stBars span:nth-child(' + (c.i + 1) + ') i'); if (f && v.duration) f.style.width = Math.min(100, (v.currentTime / v.duration) * 100) + '%'; };
      v.onerror = () => { body.textContent = 'ویدیو پخش نشد'; }; body.append(v); v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
    }
  }
  function run(ms) {
    const c = cur; if (!c) return; if (ms) c.ms = ms; const f = q('.stBars span:nth-child(' + (c.i + 1) + ') i');
    if (f) { f.style.transition = 'none'; f.style.width = '0'; void f.offsetWidth; f.style.transition = 'width ' + c.ms + 'ms linear'; f.style.width = '100%'; }
    c.t = setTimeout(() => step(1), c.ms);
  }
  function pause() { if (!cur) return; clearT(); cur.paused = true; cur.manual = true; const f = q('.stBars span:nth-child(' + (cur.i + 1) + ') i'); if (f) { f.style.transition = 'none'; f.style.width = getComputedStyle(f).width; } }

  function paintFooter() {
    const c = cur; if (!c) return; const s = c.list[c.i], ft = q('.stFt'); ft.textContent = '';
    if (c.user === S.me) {
      const n = Object.keys(s.views || {}).length;
      const v = el('button', 'stBtn', '👁 ' + n.toLocaleString(LOC()) + ' بیننده'); v.type = 'button'; v.onclick = () => viewers(s);
      const d = el('button', 'stBtn danger', '🗑️'); d.type = 'button'; d.onclick = () => remove(s);
      ft.append(v, d);
    } else {
      const inp = el('input'); inp.placeholder = 'پاسخ به وضعیت…'; inp.dir = 'auto'; inp.onfocus = () => { clearT(); }; inp.onblur = () => { if (cur && !cur.paused) run(); };
      const go = el('button', 'stBtn', '➤'); go.type = 'button';
      go.onclick = async () => { const t = inp.value.trim(); if (!t) return; inp.value = ''; inp.blur(); const key = c.user; const ex = s.kind === 'text' ? s.t.slice(0, 80) : s.kind === 'video' ? '🎬 ویدیو' : '🖼️ عکس'; await sendMessage(key, { t: '↩️ پاسخ به وضعیت (' + ex + '):\n' + t }); toast('پاسخ ارسال شد'); };
      inp.onkeydown = (e) => { if (e.key === 'Enter') go.click(); };
      ft.append(inp, go);
    }
  }
  function viewers(s) {
    pause();
    const ents = Object.entries(s.views || {}).sort((a, b) => b[1] - a[1]);
    const items = ents.map(([u, ts]) => ({ label: '👁 ' + titleOf(u) + ' — ' + when(ts), fn: () => {} }));
    const un = (s.to || []).filter((u) => !s.views || !s.views[u]);
    if (un.length) items.push({ label: '⏳ هنوز ندیده‌اند (' + un.length.toLocaleString(LOC()) + '): ' + un.map(titleOf).join('، '), fn: () => {} });
    if (!items.length) items.push({ label: 'هنوز کسی این وضعیت را ندیده', fn: () => {} });
    openSheet('بینندگان وضعیت (' + ents.length.toLocaleString(LOC()) + ' از ' + (s.to || []).length.toLocaleString(LOC()) + ')', items);
  }
  async function remove(s) {
    pause(); if (!(await ask('حذف این وضعیت؟', { msg: 'از دید همهٔ مخاطبین هم پاک می‌شود.', ok: 'حذف' }))) return run();
    for (const p of s.to || []) sendCtl(p, { k: 'sdel', id: s.id });
    ST.mine = ST.mine.filter((x) => x.id !== s.id); kvDel('sb:' + s.id).catch(() => {}); await save();
    const c = cur; c.list = c.list.filter((x) => x.id !== s.id); if (!c.list.length) return close(); c.i = Math.min(c.i, c.list.length - 1); draw();
  }

  setInterval(() => { purge().then(() => { if (document.visibilityState === 'visible') bar(); }); }, 60000);
  return { meTap, publish, bar, onCtl, compose, show, close, isOpen: () => !!(ov && !ov.hidden), load };
})();
window.XT5 = XT5;
