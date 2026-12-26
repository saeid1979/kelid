/* افزونه‌های ۲: ویرایش، فوروارد، سنجاق، ستاره، ناپدیدشونده، نظرسنجی، منشن، بایگانی، پیش‌نویس،
   ترجمه و پاسخ سریع، پیش‌نمایش لینک، ویدیو پیام، پس‌زمینه، کانال، جستجوی داخل گفتگو، اشتراک صفحه.
   قبل از app.js بارگذاری می‌شود؛ هنگام بارگذاری به $ و S دست نمی‌زند. */
'use strict';
const XT2 = (() => {
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const EDIT_MS = 15 * 60 * 1000;
  const TTLS = [[0, 'خاموش'], [86400, '۲۴ ساعت'], [604800, '۷ روز'], [2592000, '۳۰ روز']];
  const ttlLabel = (v) => (TTLS.find((x) => x[0] === v) || [0, v ? Math.round(v / 3600) + ' ساعت' : 'خاموش'])[1];
  const gOf = (key) => (isGroup(key) ? { g: key.slice(2) } : {});
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch {} };

  async function refresh(key, m) {
    const arr = S.chats.get(key); if (arr) await kvSet('chat:' + key, arr);
    if (S.cur !== key || !m.id) return;
    const node = $('#msgs').querySelector('[data-id="' + CSS.escape(m.id) + '"]');
    if (node) { const n = msgEl(m, arr[arr.indexOf(m) - 1] || null); node.replaceWith(n); }
  }
  const ctlKey = (d, b) => (b.g ? 'g:' + String(b.g) : d.from);
  const memberOk = (key, from) => { if (!isGroup(key)) return true; const c = findC(key); return !!(c && c.members.includes(from)); };

  /* ---------- داده‌های ورودی و خروجی پیام ---------- */
  function cleanPoll(p) {
    if (!p || typeof p !== 'object' || !Array.isArray(p.o)) return null;
    const o = p.o.map((x) => String(x).slice(0, 80)).filter(Boolean).slice(0, 8); if (o.length < 2) return null;
    return { q: String(p.q || '').slice(0, 200), o, mu: !!p.mu, v: {} };
  }
  function cleanLp(l) {
    if (!l || typeof l !== 'object') return null;
    const u = String(l.u || ''); if (!/^https?:\/\//i.test(u)) return null;
    return { t: String(l.t || '').slice(0, 140), d: String(l.d || '').slice(0, 220), h: String(l.h || '').slice(0, 80), u: u.slice(0, 500) };
  }
  function inFields(body, m, key, d) {
    const c = findC(key);
    if (c && c.channel && d.from !== c.admin) return false;          // در کانال فقط مدیر می‌نویسد
    if (typeof body.fw === 'string' && body.fw) m.fw = body.fw.slice(0, 40);
    const pl = cleanPoll(body.pl); if (pl) m.pl = pl;
    const lp = cleanLp(body.lp); if (lp) m.lp = lp;
    XT11.inFields(body, m); XTS.inFields(body, m);
    const ex = +body.ex; if (ex >= 60 && ex <= 31536000) m.exp = Date.now() + ex * 1000;
    if (isGroup(key) && m.t && new RegExp('(^|[^a-z0-9_])@' + S.me + '(?![a-z0-9_])', 'i').test(m.t)) m.mn = true;
    return true;
  }
  function outFields(key, body, full, m) {
    const c = findC(key);
    XT11.outFields(body, full, m); XTS.outFields(body, full, m);
    if (body.fw) m.fw = String(body.fw).slice(0, 40);
    if (body.pl) { const p = cleanPoll(body.pl); if (p) { m.pl = p; full.pl = { q: p.q, o: p.o, mu: p.mu }; } }
    if (body.lp) { const l = cleanLp(body.lp); if (l) m.lp = l; }
    if (c && c.ttl) { full.ex = c.ttl; m.exp = m.ts + c.ttl * 1000; }
  }

  /* ---------- نمایش متن (لینک و منشن) ---------- */
  function richText(txt) {
    const span = el('span'); span.dir = 'auto';
    const re = /(https?:\/\/[^\s<>]+)|(@[a-z0-9_]{3,20})/gi; let i = 0, x;
    while ((x = re.exec(txt))) {
      if (x.index > i) span.append(txt.slice(i, x.index));
      if (x[1]) {
        let u = x[1], tail = ''; const t = u.match(/[.,;:!?)»،؛؟]+$/); if (t) { tail = t[0]; u = u.slice(0, -tail.length); }
        const a = el('a', 'lnk', u); a.href = u; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.addEventListener('click', (e) => e.stopPropagation()); span.append(a); if (tail) span.append(tail);
      } else { const nm = x[2].slice(1).toLowerCase(); span.append(el('b', 'mnt' + (nm === S.me ? ' me' : ''), x[2])); }
      i = x.index + x[0].length;
    }
    if (i < txt.length) span.append(txt.slice(i));
    return span;
  }
  function decorate(d, m) {                       // قبل از متن
    if (m.fw) d.append(el('div', 'fwd', '↪️ فوروارد شده از ' + m.fw));
    if (m.mn) d.classList.add('mn');
  }
  function extras(d, m) {                          // بعد از متن
    if (m.pl) d.append(pollEl(m));
    if (m.lp) d.append(lpEl(m));
    if (m.tl) { const t = el('div', 'tr', '🌐 ' + m.tl.t); t.dir = 'auto'; d.append(t); }
  }
  function metaMarks(meta, m) {
    if (m.ed) meta.prepend('ویرایش‌شده · ');
    if (m.star) meta.prepend('⭐ ');
    if (m.exp) meta.prepend('⏱️ ');
  }
  function lpEl(m) {
    const a = el('a', 'lp'); a.href = m.lp.u; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.addEventListener('click', (e) => e.stopPropagation());
    a.append(el('b', '', m.lp.t || m.lp.h)); if (m.lp.d) a.append(el('span', '', m.lp.d)); a.append(el('small', '', m.lp.h)); return a;
  }

  /* ---------- نظرسنجی ---------- */
  function pollEl(m) {
    const p = m.pl, box = el('div', 'poll'), faN = (n) => Number(n).toLocaleString(LOC());
    box.append(el('b', 'pq', '📊 ' + p.q)); box.append(el('small', 'ph2', p.mu ? 'می‌توانید چند گزینه انتخاب کنید' : 'یک گزینه'));
    const votes = Object.values(p.v || {}), voters = votes.filter((a) => a && a.length).length, mine = (p.v && p.v[S.me]) || [];
    p.o.forEach((o, i) => {
      const n = votes.filter((a) => a && a.includes(i)).length, pct = voters ? Math.round((n * 100) / voters) : 0;
      const b = el('button', 'pOpt' + (mine.includes(i) ? ' on' : '')); b.type = 'button';
      const bar = el('i', 'pBar'); bar.style.width = pct + '%';
      b.append(bar, el('span', 'pT', (mine.includes(i) ? '✓ ' : '') + o), el('span', 'pN', faN(n)));
      b.onclick = (e) => { e.stopPropagation(); vote(m, i); };
      box.append(b);
    });
    box.append(el('small', 'ph2', faN(voters) + ' رأی'));
    return box;
  }
  async function vote(m, i) {
    const key = S.cur, p = m.pl; if (!p) return; p.v = p.v || {};
    let mine = [...(p.v[S.me] || [])];
    if (p.mu) mine = mine.includes(i) ? mine.filter((x) => x !== i) : [...mine, i]; else mine = mine.includes(i) ? [] : [i];
    if (mine.length) p.v[S.me] = mine; else delete p.v[S.me];
    await refresh(key, m);
    recipients(key).forEach((r) => sendCtl(r, { k: 'vote', id: m.id, i: mine, ...gOf(key) }));
  }
  async function newPoll() {
    if (!S.cur || isBot(S.cur)) return;
    const q = await ask('نظرسنجی', { input: true, placeholder: 'سؤال' }); if (!q) return;
    const raw = await ask('گزینه‌ها', { input: true, msg: 'گزینه‌ها را با | یا ، از هم جدا کنید (۲ تا ۸ گزینه)', placeholder: 'بله | نه | شاید' }); if (!raw) return;
    const o = [...new Set(raw.split(/[|،,\n]/).map((x) => x.trim()).filter(Boolean))].slice(0, 8);
    if (o.length < 2) return toast('حداقل دو گزینه لازم است');
    const mu = await ask('نوع نظرسنجی', { msg: 'اجازهٔ انتخاب چند گزینه باشد؟ («انصراف» = فقط یک گزینه)', ok: 'چند گزینه' });
    sendMessage(S.cur, { t: '', pl: { q: q.slice(0, 200), o, mu: !!mu } }, { noReply: true });
  }

  /* ---------- پیام‌های دریافتی کنترلی ---------- */
  async function onCtl(d, b) {
    const key = ctlKey(d, b); if (!memberOk(key, d.from)) return;
    const c = findC(key);
    if (b.k === 'edit') {
      const arr = await loadChat(key), m = arr.find((x) => x.id === String(b.id) && !x.me && (x.from || d.from) === d.from); if (!m) return;
      m.t = String(b.t || '').slice(0, 4000); m.ed = Date.now(); await refresh(key, m); updateLast(key);
    } else if (b.k === 'vote') {
      const arr = await loadChat(key), m = arr.find((x) => x.id === String(b.id) && x.pl); if (!m) return;
      let idx = (Array.isArray(b.i) ? b.i : []).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < m.pl.o.length);
      idx = [...new Set(idx)]; if (!m.pl.mu) idx = idx.slice(0, 1);
      m.pl.v = m.pl.v || {}; if (idx.length) m.pl.v[d.from] = idx; else delete m.pl.v[d.from]; await refresh(key, m);
    } else if (b.k === 'wt') { wtOnCtl(d, b);
    } else if (b.k === 'wb') { wbOnCtl(d, b);
    } else if (b.k === 'pin') {
      if (!c || (c.channel && d.from !== c.admin)) return;
      c.pin = b.on ? { id: String(b.id || '').slice(0, 64), t: String(b.t || '').slice(0, 80), by: d.from } : null; await saveContacts(); if (S.cur === key) renderPin();
    } else if (b.k === 'ttl') {
      if (!c || (isGroup(key) && d.from !== c.admin)) return;
      const v = +b.v || 0; if (v && !TTLS.some((x) => x[0] === v)) return;
      c.ttl = v; await saveContacts();
      pushMsg(key, { id: '', me: false, sys: true, t: '⏱️ ' + d.from + ' پیام‌های ناپدیدشونده را ' + (v ? 'روی ' + ttlLabel(v) + ' گذاشت' : 'خاموش کرد'), ts: Date.now() });
      if (S.cur === key) roomUi(key);
    }
  }

  /* ---------- ویرایش ---------- */
  let editing = null;
  const canEdit = (m) => m.me && m.t && !m.f && !m.gm && !m.loc && !m.pl && Date.now() - m.ts < EDIT_MS;
  function startEdit(m) {
    clearReply(); editing = { key: S.cur, id: m.id };
    $('#replyBar').hidden = false; $('#replyTxt').textContent = '✏️ ویرایش پیام: ' + m.t.slice(0, 60);
    const i = $('#msgIn'); i.value = m.t; syncSend(); i.focus();
  }
  function cancelEdit() { if (!editing) return; editing = null; $('#msgIn').value = ''; syncSend(); $('#replyBar').hidden = true; }
  const isEditing = () => !!editing;
  async function commitEdit(text) {
    const e = editing; editing = null; $('#replyBar').hidden = true; text = String(text || '').trim(); if (!e || !text) return;
    const arr = await loadChat(e.key), m = arr.find((x) => x.id === e.id && x.me); if (!m) return;
    if (Date.now() - m.ts > EDIT_MS) return toast('زمان ویرایش (۱۵ دقیقه) گذشته است');
    if (text === m.t) return;
    m.t = text.slice(0, 4000); m.ed = Date.now(); await refresh(e.key, m); updateLast(e.key);
    recipients(e.key).forEach((r) => sendCtl(r, { k: 'edit', id: m.id, t: m.t, ...gOf(e.key) }));
  }

  /* ---------- فوروارد ---------- */
  function forward(m) {
    const list = S.contacts.filter((c) => !isBot(c.name) && !c.left && (!c.channel || c.admin === S.me)).sort((a, b) => b.ts - a.ts).slice(0, 40);
    if (!list.length) return toast('گفتگویی برای فوروارد نیست');
    XT3M.pick('↪️ فوروارد به…', list, async (keys) => { for (const k of keys) await doForward(m, k); if (keys.length > 1) toast('برای ' + keys.length + ' گفتگو فوروارد شد'); });
  }
  async function doForward(m, key) {
    const fw = m.me ? S.me : m.from || S.cur;
    try {
      if (m.f) { const b = await loadFile(m); await sendFile(new File([b], m.f.name, { type: m.f.mime }), { kind: m.f.kind, key, dur: m.f.dur, fw, rd: m.f.rd }); }
      else if (m.t) await sendMessage(key, { t: m.t, fw }, { noReply: true });
      else return toast('این نوع پیام فوروارد نمی‌شود');
      toast('فوروارد شد');
    } catch { toast('فایل در دسترس نیست'); }
  }

  /* ---------- ستاره و سنجاق ---------- */
  async function toggleStar(m) { m.star = !m.star; await refresh(S.cur, m); toast(m.star ? '⭐ ستاره‌دار شد' : 'ستاره برداشته شد'); }
  async function showStarred() {
    const hits = [];
    for (const c of S.contacts) for (const m of await loadChat(c.name)) if (m.star) hits.push({ key: c.name, m });
    if (!hits.length) return toast('پیام ستاره‌داری نیست؛ روی پیام نگه دارید و «ستاره» را بزنید');
    hits.sort((a, b) => b.m.ts - a.m.ts);
    openSheet('⭐ ستاره‌دارها', hits.slice(0, 30).map((h) => ({ label: '⭐ ' + titleOf(h.key) + ': ' + sumOf(h.m).slice(0, 40), fn: async () => { await openChat(h.key); setTimeout(() => scrollToMsg(h.m.id), 200); } })));
  }
  async function pinMsg(m) {
    const key = S.cur, c = findC(key); if (!c) return;
    if (c.channel && c.admin !== S.me) return toast('فقط مدیر کانال');
    const on = !(c.pin && c.pin.id === m.id); c.pin = on ? { id: m.id, t: sumOf(m).slice(0, 80), by: S.me } : null;
    await saveContacts(); renderPin();
    recipients(key).forEach((r) => sendCtl(r, { k: 'pin', id: m.id, on, t: on ? c.pin.t : '', ...gOf(key) }));
  }
  function renderPin() {
    let bar = $('#pinBar'); if (!bar) { bar = el('div'); bar.id = 'pinBar'; bar.hidden = true; $('#msgs').before(bar); }
    const c = S.cur && findC(S.cur), p = c && c.pin; bar.hidden = !p; bar.textContent = ''; if (!p) return;
    const t = el('span', 'pt', '📌 ' + p.t); t.onclick = () => scrollToMsg(p.id);
    const x = el('button', 'icon', '✕'); x.type = 'button'; x.title = 'برداشتن سنجاق';
    x.onclick = async () => { if (c.channel && c.admin !== S.me) return; c.pin = null; await saveContacts(); renderPin(); recipients(S.cur).forEach((r) => sendCtl(r, { k: 'pin', id: p.id, on: false, ...gOf(S.cur) })); };
    bar.append(t, x);
  }

  /* ---------- ناپدیدشونده ---------- */
  async function setTtl(key, v) {
    const c = findC(key); if (!c) return;
    if (isGroup(key) && c.admin !== S.me) return toast('فقط مدیر گروه می‌تواند');
    c.ttl = v; await saveContacts();
    await pushMsg(key, { id: '', me: false, sys: true, t: '⏱️ شما پیام‌های ناپدیدشونده را ' + (v ? 'روی ' + ttlLabel(v) + ' گذاشتید' : 'خاموش کردید'), ts: Date.now() });
    recipients(key).forEach((r) => sendCtl(r, { k: 'ttl', v, ...gOf(key) })); if (S.cur === key) roomUi(key);
  }
  async function sweep() {
    const now = Date.now();
    for (const c of S.contacts) {
      const arr = S.chats.get(c.name) || (await loadChat(c.name)), ids = arr.filter((m) => m.exp && m.exp < now && m.id).map((m) => m.id);
      if (ids.length) await removeMsgs(c.name, ids);
    }
  }

  /* ---------- پیش‌نویس، بایگانی، سنجاق گفتگو ---------- */
  let dTimer = 0;
  function leaveRoom(key) { const c = key && findC(key); if (c) { c.draft = $('#msgIn').value.slice(0, 2000); kvSet('contacts', S.contacts); } }
  function enterRoom(key) { const c = findC(key); $('#msgIn').value = (c && c.draft) || ''; syncSend(); const i = $('#msgIn'); i.style.height = '44px'; if (i.value) i.style.height = Math.max(44, Math.min(120, i.scrollHeight)) + 'px'; }
  function clearDraft() { const c = S.cur && findC(S.cur); if (c) c.draft = ''; }
  function onInput() {
    const c = S.cur && findC(S.cur); if (c) { c.draft = $('#msgIn').value.slice(0, 2000); clearTimeout(dTimer); dTimer = setTimeout(() => kvSet('contacts', S.contacts), 700); }
    mentionPop();
  }
  async function toggleArch(key) { const c = findC(key); c.arch = !c.arch; await saveContacts(); toast(c.arch ? '📦 به بایگانی رفت' : 'از بایگانی درآمد'); }
  async function togglePinChat(key) { const c = findC(key); c.pinned = !c.pinned; await saveContacts(); toast(c.pinned ? '📌 بالای فهرست سنجاق شد' : 'سنجاق برداشته شد'); }
  function decorateList(ul, list) {                // هنگام renderContacts
    const arch = S.contacts.filter((c) => c.arch).length;
    if (S.showArch) { const li = el('li', 'archRow', '← بازگشت به گفتگوها'); li.onclick = () => { S.showArch = false; renderContacts(); }; ul.prepend(li); }
    else if (arch) { const li = el('li', 'archRow', '📦 بایگانی‌شده‌ها (' + Number(arch).toLocaleString(LOC()) + ')'); li.onclick = () => { S.showArch = true; renderContacts(); }; ul.append(li); }
  }

  /* ---------- منشن ---------- */
  function mentionPop() {
    let pop = $('#mnPop'); if (!pop) { pop = el('div'); pop.id = 'mnPop'; $('#sendForm').before(pop); }
    pop.hidden = true; if (!S.cur || !isGroup(S.cur)) return;
    const inp = $('#msgIn'), before = inp.value.slice(0, inp.selectionStart || 0), m = /(^|\s)@([a-z0-9_]*)$/i.exec(before); if (!m) return;
    const c = findC(S.cur), q = m[2].toLowerCase(), list = ((c && c.members) || []).filter((u) => u !== S.me && u.startsWith(q)).slice(0, 6); if (!list.length) return;
    pop.textContent = ''; pop.hidden = false;
    list.forEach((u) => { const b = el('button', '', '@' + u); b.type = 'button'; b.onmousedown = (e) => e.preventDefault();
      b.onclick = () => { const pos = (inp.selectionStart || 0) - q.length; inp.value = inp.value.slice(0, pos) + u + ' ' + inp.value.slice(inp.selectionStart || 0); pop.hidden = true; syncSend(); inp.focus(); onInput(); }; pop.append(b); });
  }

  /* ---------- هوش مصنوعی روی پیام: ترجمه و پاسخ سریع ---------- */
  async function aiConsent() {
    if (await kvGet('aiTxOk')) return true;
    const ok = await ask('هوش مصنوعی روی این پیام', { msg: 'متن همین یک پیام به سرور و از آنجا به سرویس هوش مصنوعی گوگل فرستاده می‌شود (رمزنگاری سرتاسری فقط برای همین پیام کنار می‌رود). ادامه می‌دهید؟', ok: 'ادامه' });
    if (ok) await kvSet('aiTxOk', true); return ok;
  }
  async function aiText(prompt) { const r = await api('/api/ai', { messages: [{ role: 'user', content: prompt }] }); return String(r.reply || '').trim(); }
  const LANGS = [['Persian (Farsi)', 'فارسی'], ['English', 'English'], ['Spanish', 'Español'], ['Turkish', 'Türkçe']];
  async function translate(m) {
    if (m.tl) { delete m.tl; return refresh(S.cur, m); }
    openSheet('ترجمه به…', LANGS.map(([n, lab]) => ({ label: '🌐 ' + lab, fn: async () => {
      if (!(await aiConsent())) return; const key = S.cur; toast('در حال ترجمه…');
      try { const t = await aiText('Translate the following chat message into ' + n + '. Output only the translation, nothing else.\n\n' + m.t.slice(0, 3000)); if (!t) return toast('ترجمه‌ای نیامد'); m.tl = { l: n, t: t.slice(0, 4000) }; await refresh(key, m); } catch (e) { toast(e.message || 'ترجمه ناموفق بود'); }
    } })));
  }
  async function smartReplies(m) {
    if (!(await aiConsent())) return; toast('در حال ساخت پیشنهاد…');
    try {
      const t = await aiText('A friend sent this chat message:\n"""' + m.t.slice(0, 1500) + '"""\nWrite exactly 3 different short possible replies (max 8 words each), in the same language as the message, natural and casual. Output one reply per line, with no numbering, bullets or quotes.');
      const lines = t.split('\n').map((x) => x.replace(/^[\s\-•*\d.)"«]+|["»\s]+$/g, '')).filter(Boolean).slice(0, 3);
      if (!lines.length) return toast('پیشنهادی نیامد');
      openSheet('پاسخ پیشنهادی', lines.map((x) => ({ label: '💬 ' + x, fn: () => { const i = $('#msgIn'); i.value = x; syncSend(); i.focus(); } })));
    } catch (e) { toast(e.message || 'ناموفق بود'); }
  }

  /* ---------- پیش‌نمایش لینک (اختیاری؛ لینک برای خواندن عنوان به سرور می‌رود) ---------- */
  const lpOn = () => ls('lp') === '1';
  async function previewFor(text) {
    if (!lpOn()) return null; const u = (text.match(/https?:\/\/[^\s<>]+/i) || [])[0]; if (!u) return null;
    try { const r = await Promise.race([api('/api/preview', { u }), sleep(3500).then(() => null)]); if (r && (r.t || r.d)) return cleanLp({ t: r.t, d: r.d, h: r.h, u: r.u || u }); } catch {}
    return null;
  }

  /* ---------- ویدیو پیام گرد ---------- */
  async function recVideo() {
    if (!S.cur || isBot(S.cur)) return;
    let stream; try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 480 } }, audio: true }); } catch { return toast('دسترسی به دوربین یا میکروفون داده نشد'); }
    const mt = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
    let mr; try { mr = new MediaRecorder(stream, { ...(mt ? { mimeType: mt } : {}), videoBitsPerSecond: 600000 }); } catch { stream.getTracks().forEach((t) => t.stop()); return toast('ضبط ویدیو در این دستگاه ممکن نیست'); }
    const key = S.cur, chunks = [], t0 = Date.now(); let cancel = false;
    const ov = el('div'); ov.id = 'vmRec'; const v = el('video'); v.muted = true; v.playsInline = true; v.srcObject = stream; v.autoplay = true; v.style.transform = 'scaleX(-1)';
    const tm = el('div', 'vmT', '0:00'), bar = el('div', 'vmB'), no = el('button', '', '✕ انصراف'), ok = el('button', 'primary', '⏹ ارسال'); no.type = ok.type = 'button'; bar.append(no, ok); ov.append(v, tm, bar); document.body.append(ov);
    const stop = (c) => { cancel = !!c; try { mr.stop(); } catch {} };
    const iv = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); tm.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); if (s >= 60) stop(false); }, 300);
    no.onclick = () => stop(true); ok.onclick = () => stop(false);
    mr.ondataavailable = (e) => e.data && e.data.size && chunks.push(e.data);
    mr.onstop = () => {
      clearInterval(iv); stream.getTracks().forEach((t) => t.stop()); ov.remove(); const dur = Math.round((Date.now() - t0) / 1000);
      if (cancel || !chunks.length || dur < 1) return; const type = (mr.mimeType || mt || 'video/webm').split(';')[0];
      sendFile(new File([new Blob(chunks, { type })], 'vm-' + Date.now() + (type.includes('mp4') ? '.mp4' : '.webm'), { type }), { kind: 'video', dur, key, rd: 1 });
    };
    mr.start();
  }

  /* ---------- پس‌زمینهٔ گفتگو ---------- */
  const WALLS = [['', 'پیش‌فرض'], ['w1', 'سبز شب'], ['w2', 'آبی اقیانوس'], ['w3', 'بنفش غروب'], ['w4', 'نارنجی گرم'], ['w5', 'خاکستری ساده'], ['w6', 'خطوط']];
  function applyWall() { const w = ls('wp') || ''; const b = $('#msgs'); if (b) b.className = w; }
  function wallMenu() { openSheet('پس‌زمینهٔ گفتگو', WALLS.map(([id, lab]) => ({ label: (ls('wp') || '') === id ? '✓ ' + lab : '🖼️ ' + lab, fn: () => { ls('wp', id); applyWall(); } }))); }

  /* ---------- کانال ---------- */
  async function createChannel() {
    const name = await ask('کانال جدید', { input: true, msg: 'فقط شما می‌نویسید؛ اعضا می‌خوانند و ری‌اکشن می‌دهند.', placeholder: 'نام کانال' }); if (!name) return;
    const list = await ask('اعضا', { input: true, msg: 'نام کاربری اعضا را با کاما جدا کنید', placeholder: 'ali,sara' }); if (!list) return;
    const names = [...new Set(list.toLowerCase().split(/[,،\s]+/).filter(Boolean))].filter((x) => x !== S.me);
    if (!names.length || names.length > 50) return toast('حداقل یک عضو لازم است');
    for (const n of names) { try { await getPeer(n); } catch { return toast('کاربر «' + n + '» پیدا نشد'); } }
    const gid = uid().replace(/-/g, '').slice(0, 12), c = { name: 'g:' + gid, group: true, channel: true, title: '📢 ' + name.slice(0, 38), members: [S.me, ...names], admin: S.me, last: '', ts: Date.now(), unread: 0 };
    S.contacts.push(c); await saveContacts(); broadcastGroup(c);
    await pushMsg(c.name, { id: '', me: false, sys: true, t: '📢 کانال «' + c.title + '» ساخته شد', ts: Date.now() }); openChat(c.name);
  }

  /* ---------- جستجو داخل گفتگو ---------- */
  let rs = null;
  function searchBar() {
    let bar = $('#rsBar'); if (bar) return bar;
    bar = el('div'); bar.id = 'rsBar'; bar.hidden = true;
    const inp = el('input'); inp.placeholder = 'جستجو در این گفتگو'; inp.id = 'rsIn';
    const cnt = el('span', 'rc'), up = el('button', 'icon', '▲'), dn = el('button', 'icon', '▼'), x = el('button', 'icon', '✕'); [up, dn, x].forEach((b) => (b.type = 'button'));
    bar.append(inp, cnt, up, dn, x); $('#msgs').before(bar);
    const go = (d) => { if (!rs || !rs.hits.length) return; rs.i = (rs.i + d + rs.hits.length) % rs.hits.length; show(); };
    const show = () => {
      const id = rs.hits[rs.i]; cnt.textContent = (rs.i + 1).toLocaleString(LOC()) + '/' + rs.hits.length.toLocaleString(LOC());
      const arr = S.chats.get(S.cur) || [], idx = arr.findIndex((m) => m.id === id); const need = arr.length - idx + 5; if ((MLIM[S.cur] || 60) < need) { MLIM[S.cur] = need; renderMsgs(); }
      scrollToMsg(id);
    };
    inp.oninput = () => {
      const q = inp.value.trim().toLowerCase(); const arr = S.chats.get(S.cur) || [];
      rs = { hits: q ? arr.filter((m) => m.id && ((m.t || '') + ' ' + (m.f ? m.f.name : '') + ' ' + (m.pl ? m.pl.q : '')).toLowerCase().includes(q)).map((m) => m.id).reverse() : [], i: 0 };
      cnt.textContent = q ? (rs.hits.length ? '' : 'نیست') : ''; if (rs.hits.length) show();
    };
    inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); go(1); } };
    up.onclick = () => go(1); dn.onclick = () => go(-1); x.onclick = () => closeSearch();
    return bar;
  }
  function openSearch() { const b = searchBar(); b.hidden = false; $('#rsIn').value = ''; $('#rsIn').focus(); rs = null; }
  function closeSearch() { const b = $('#rsBar'); if (b) b.hidden = true; rs = null; }

  /* ---------- اشتراک صفحه در تماس یک‌به‌یک (فقط مرورگرهای رومیزی) ---------- */
  let sharing = null;
  async function shareScreen() {
    const c = typeof call !== 'undefined' ? call : null;
    if (!c || !c.pc || !c.video) return toast('اشتراک صفحه فقط در تماس تصویری ممکن است');
    const sender = c.pc.getSenders().find((s) => s.track && s.track.kind === 'video'); if (!sender) return;
    if (sharing) return stopShare();
    let ds; try { ds = await navigator.mediaDevices.getDisplayMedia({ video: true }); } catch { return; }
    const tr = ds.getVideoTracks()[0]; sharing = { ds, sender, cam: c.stream.getVideoTracks()[0] };
    await sender.replaceTrack(tr); el_lv().srcObject = new MediaStream([tr]); el_lv().classList.add('rear'); tr.onended = stopShare; $('#cShare').classList.add('off');
  }
  const el_lv = () => $('#localV');
  async function stopShare() {
    if (!sharing) return; const s = sharing; sharing = null; s.ds.getTracks().forEach((t) => t.stop());
    try { await s.sender.replaceTrack(s.cam); } catch {} if (s.cam) { el_lv().srcObject = new MediaStream([s.cam]); el_lv().classList.remove('rear'); } $('#cShare').classList.remove('off');
  }

  /* ---------- منوی پیام و منوی گفتگو ---------- */
  function menuItems(m, items) {                  // پیش از «حذف»
    const key = S.cur, c = findC(key), out = [];
    if (m.t || m.f) out.push({ label: '↪️ فوروارد', fn: () => forward(m) });
    out.push({ label: m.star ? '⭐ برداشتن ستاره' : '⭐ ستاره‌دار کردن', fn: () => toggleStar(m) });
    if (c && !(c.channel && c.admin !== S.me)) out.push({ label: c.pin && c.pin.id === m.id ? '📌 برداشتن سنجاق' : '📌 سنجاق پیام', fn: () => pinMsg(m) });
    if (canEdit(m)) out.push({ label: '✏️ ویرایش', fn: () => startEdit(m) });
    if (m.t) out.push({ label: m.tl ? '🌐 حذف ترجمه' : '🌐 ترجمه', fn: () => translate(m) });
    if (m.t && !m.me && !isBot(key)) out.push({ label: '✨ پاسخ پیشنهادی', fn: () => smartReplies(m) });
    const i = items.findIndex((x) => /حذف/.test(x.label || '')); items.splice(i < 0 ? items.length : i, 0, ...out);
  }
  function roomItems(key, items) {
    const c = findC(key); if (!c || isBot(key)) return;
    const mine = !c.channel || c.admin === S.me;
    items.unshift(
      { label: '🔎 جستجو در این گفتگو', fn: openSearch },
      ...(window.XT3 ? XT3.roomItems(key) : []),
      { label: isMuted(key) ? '🔔 روشن کردن صدای این گفتگو' : '🔕 بی‌صدا کردن این گفتگو', fn: () => (isMuted(key) ? (async () => { c.mute = 0; await saveContacts(); toast('صدا روشن شد'); })() : muteMenu(key)) },
      ...(isGroup(key) ? [] : [{ label: '🎵 زنگ مخصوص این مخاطب' + (c.rt ? ': ' + (MELODIES.find((m) => m.id === c.rt) || {}).name : ''), fn: () => ringMenu(key) }]),
      ...(isGroup(key) ? [] : [{ label: '📺 تماشا با هم (تلویزیون)', fn: () => wtInvite(key) }, { label: '🖍️ تخته‌ی سفید مشترک', fn: () => wbInvite(key) }]),
      { label: '🧠 خلاصهٔ گفتگو با هوش مصنوعی', fn: () => summarize(key) },
      { label: c.pinned ? '📌 برداشتن سنجاق گفتگو' : '📌 سنجاق گفتگو (بالای فهرست)', fn: () => togglePinChat(key) },
      { label: c.arch ? '📦 خروج از بایگانی' : '📦 بایگانی گفتگو', fn: () => toggleArch(key) },
      { label: '⏱️ پیام‌های ناپدیدشونده: ' + ttlLabel(c.ttl || 0), fn: () => {
        if (isGroup(key) && c.admin !== S.me) return toast('فقط مدیر گروه می‌تواند');
        openSheet('پیام‌های ناپدیدشونده', TTLS.map(([v, lab]) => ({ label: ((c.ttl || 0) === v ? '✓ ' : '⏱️ ') + lab, fn: () => setTtl(key, v) })));
      } },
    );
    void mine;
  }
  function roomUi(name) {
    const c = findC(name); document.body.classList.toggle('chanro', !!(c && c.channel && c.admin !== S.me));
    $('#peerName').textContent = titleOf(name) + (c && c.ttl ? ' ⏱️' : '');
    renderPin(); closeSearch(); mentionPop();
  }

  /* ---------- دکمهٔ برگشت: هر بار یک لایه عقب (منو، پنل، چت …) و نه خروج از برنامه ---------- */
  function initNav() {
    const byEl = (id, close) => ({ id, open: () => { const e = document.querySelector(id); return !!e && !e.hidden; }, close });
    const L = [
      { id: 'room', open: () => document.body.classList.contains('inroom') && !$('#room').hidden, close: () => $('#btnBack').click() },
      byEl('#ai', () => $('#aiBack').click()), byEl('#wbBox', () => wbEnd(true)), byEl('#xpg', () => XT3M.closePage()), byEl('#vidView', () => closeVid()), { id: 'sel', open: () => document.body.classList.contains('selmode'), close: () => XT3M.selEnd() }, byEl('#stk', () => { $('#stk').hidden = true; }),
      { id: 'pnl', open: () => !!document.querySelector('.pnl:not([hidden])'), close: () => XT.closePanels() },
      byEl('#viewer', () => $('#viewClose').click()), byEl('#prof', () => $('#profNo').click()), byEl('#cprof', () => $('#cpClose').click()),
      byEl('#modal', () => $('#modalClose').click()), byEl('#fxPanel', () => $('#fxClose').click()),
      byEl('#rsBar', () => closeSearch()), byEl('#sheet', () => { $('#sheet').hidden = true; }), byEl('#fmv', () => XT11.close()), byEl('#stv', () => XTS.close()), byEl('#pnt', () => XT12.close()), byEl('#pzl', () => XT13.close()), byEl('#cart', () => XT14.close()), byEl('#lsn', () => XT16.back()), byEl('#g2', () => XT17.close()), byEl('#syn', () => XT15.close()), byEl('#ask', () => $('#askNo').click()),
    ];
    const stack = []; let skip = 0, raf = 0, tm = 0; window.__nav = () => [stack.map((l) => l.id), skip];
    const sync = () => {
      raf = 0;
      if (skip > 0) return;
      for (const l of L) {
        const o = l.open(), i = stack.indexOf(l);
        if (o && i < 0) { stack.push(l); history.pushState({ n: stack.length }, ''); }
        else if (!o && i >= 0) { stack.splice(i, 1); skip++; history.back(); clearTimeout(tm); tm = setTimeout(() => { if (skip > 0) { skip = 0; kick(); } }, 1500); break; }
      }
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(sync); };
    document.addEventListener('click', (ev) => {
      const t = ev.target, m = { sheet: () => { $('#sheet').hidden = true; }, ask: () => $('#askNo').click(), modal: () => $('#modalClose').click(), prof: () => $('#profNo').click(), cprof: () => $('#cpClose').click() };
      if (t && t.id && m[t.id] && !t.hidden) m[t.id]();
    });
    new MutationObserver(kick).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });
    new MutationObserver(kick).observe(document.body, { childList: true });
    window.addEventListener('popstate', () => {
      if (skip > 0) { skip--; clearTimeout(tm); kick(); return; }
      const l = stack.pop(); if (l) { try { l.close(); } catch {} kick(); }
    });
  }


  /* ---------- بی‌صدا، زنگ اختصاصی، زمان‌بندی، یادداشت، خلاصه، یک‌بار دیدن، @ai، مدرس ---------- */
  const isMuted = (k) => { const c = findC(k); return !!c && (c.mute || 0) > Date.now(); };
  function muteMenu(key) {
    openSheet('بی‌صدا کردن', [['۱ ساعت', 3600e3], ['۸ ساعت', 8 * 3600e3], ['۱ هفته', 7 * 86400e3], ['همیشه', 3e15]].map(([l, ms]) => ({ label: '🔕 ' + l, fn: async () => { findC(key).mute = Date.now() + ms; await saveContacts(); toast('بی‌صدا شد: ' + l); } })));
  }
  function ringMenu(key) {
    const c = findC(key), cur = c.rt || '';
    openSheet('زنگ این مخاطب', [{ id: '', name: 'پیش‌فرض (طبق تنظیمات)' }, ...MELODIES].map((m) => ({ label: (cur === m.id ? '✓ ' : '🎵 ') + m.name, fn: async () => { if (m.id) c.rt = m.id; else delete c.rt; await saveContacts(); if (m.id) { ring(true, '', key); setTimeout(() => ring(false), 2600); } toast('ذخیره شد'); } })));
  }
  /* زمان‌بندی: {id, key, t, at, kind:'send'|'remind'} */
  let sched = [];
  const fmtAt = (at) => new Date(at).toLocaleString(LOC(), { weekday: 'short', hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' });
  async function loadSched() { sched = (await kvGet('sched')) || []; }
  const saveSched = () => kvSet('sched', sched);
  function pickWhen(cb) {
    const at = (h, add) => { const d = new Date(); if (add) d.setDate(d.getDate() + add); d.setHours(h, 0, 0, 0); if (d.getTime() < Date.now() + 60e3) d.setDate(d.getDate() + 1); return d.getTime(); };
    const tomorrow8 = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(8, 0, 0, 0); return d.getTime(); };
    openSheet('چه زمانی؟', [['۱۰ دقیقه دیگر', () => Date.now() + 600e3], ['۱ ساعت دیگر', () => Date.now() + 3600e3], ['۳ ساعت دیگر', () => Date.now() + 3 * 3600e3], ['امشب ساعت ۲۰', () => at(20)], ['فردا ساعت ۸ صبح', tomorrow8]].map(([l, f]) => ({ label: '⏰ ' + l, fn: () => cb(f()) })));
  }
  async function schedSend(key) {
    let t = $('#msgIn').value.trim();
    if (!t) { t = ((await ask('متن پیام زمان‌بندی‌شده', { input: true, placeholder: 'پیام' })) || '').trim(); if (!t) return; }
    pickWhen(async (at) => { sched.push({ id: uid(), key, t, at, kind: 'send' }); await saveSched(); $('#msgIn').value = ''; toast('ارسال می‌شود: ' + fmtAt(at) + ' (اپ باید باز یا در پس‌زمینه باشد)'); });
  }
  async function remind() {
    const t = ((await ask('یادآور', { input: true, placeholder: 'چه چیزی یادت بیندازم؟' })) || '').trim(); if (!t) return;
    pickWhen(async (at) => { sched.push({ id: uid(), key: '', t, at, kind: 'remind' }); await saveSched(); toast('یادآور تنظیم شد: ' + fmtAt(at)); });
  }
  function schedList() {
    const items = [{ label: '⏰ یادآور جدید', fn: remind }];
    sched.slice().sort((a, b) => a.at - b.at).forEach((s0) => items.push({ label: (s0.kind === 'send' ? '✉️ ' + titleOf(s0.key) + ': ' : '⏰ ') + s0.t.slice(0, 30) + ' — ' + fmtAt(s0.at) + '  ✖ لغو', fn: async () => { sched = sched.filter((x) => x !== s0); await saveSched(); toast('لغو شد'); } }));
    openSheet('زمان‌بندی‌ها و یادآورها', items);
  }
  async function tick() {
    const now = Date.now(), due = sched.filter((x) => x.at <= now); if (!due.length || !S.token) return;
    sched = sched.filter((x) => x.at > now); await saveSched();
    for (const x of due) {
      if (x.kind === 'remind') { toast('⏰ ' + x.t); notify('⏰ ' + x.t, { body: '', tag: 'rem-' + x.id }); ring(true); setTimeout(() => ring(false), 2800); }
      else { const id = await sendMessage(x.key, { t: x.t }); if (!id) { x.at = now + 120e3; sched.push(x); await saveSched(); } }
    }
  }
  /* یادداشت‌های من (فقط روی همین دستگاه) */
  async function openNotes() {
    let c = findC('b:notes');
    if (!c) { c = { name: 'b:notes', bot: true, title: '📝 یادداشت‌های من', last: '', ts: Date.now() - 2, unread: 0 }; S.contacts.push(c); await saveContacts(); }
    document.body.classList.add('inroom'); openChat('b:notes');
  }
  const noteAdd = async (t) => { await pushMsg('b:notes', { id: uid(), me: true, t, ts: Date.now(), st: 1 }); return 1; };
  /* خلاصهٔ گفتگو */
  async function summarize(key) {
    if (!(await aiConsent())) return;
    const arr = (await loadChat(key)).filter((m) => m.t && !m.sys).slice(-80); if (arr.length < 3) return toast('پیام کافی نیست');
    toast('در حال خلاصه‌سازی…');
    try {
      const lines = arr.map((m) => (m.me ? 'Me' : (m.from || titleOf(key))) + ': ' + m.t.slice(0, 300)).join('\n').slice(0, 9000);
      const t = await aiText('Summarize this chat conversation in Persian as 4-7 short bullet points (start each with "•"). Mention decisions, questions and anything I must do. Output only the summary.\n\n' + lines);
      if (!t) return toast('خلاصه‌ای نیامد'); ask('🧠 خلاصهٔ گفتگو', { msg: t, ok: 'باشه' });
    } catch (e) { toast('خلاصه‌سازی ناموفق بود: ' + (e.message || '')); }
  }
  /* @ai در هر گفتگو */
  async function maybeAI(key, text) {
    const m = /^@ai\s+([\s\S]{2,1500})$/i.exec(text.trim()); if (!m || isBot(key)) return;
    if (!(await aiConsent())) return; toast('هوش مصنوعی در حال پاسخ…');
    try { const r = await aiText('Answer briefly (at most 6 lines), in the same language as the question.\n\n' + m[1]); if (r) await sendMessage(key, { t: '🤖 ' + r.slice(0, 1500) }, { noReply: true }); } catch (e) { toast('پاسخ AI ناموفق بود'); }
  }
  /* عکس یک‌بار دیدن */
  function voEl(m, loadFile, openViewer) {
    const box = el('div', 'media file'), ph = el('div', 'ph'); box.append(ph); ph.style.cursor = 'pointer';
    if (m.me) { ph.textContent = '🔒 عکس یک‌بار دیدن — ارسال شد'; ph.style.cursor = ''; return box; }
    if (m.f.voDone) { ph.textContent = '🔥 دیده شد'; ph.style.cursor = ''; return box; }
    ph.textContent = '🔒 عکس یک‌بار دیدن — لمس کن';
    ph.onclick = async () => {
      ph.onclick = null; ph.textContent = 'در حال بارگیری…';
      try {
        const b = await loadFile(m), url = URL.createObjectURL(b); openViewer(url, b, 'x.jpg'); $('#viewSave').hidden = true;
        const iv = setInterval(async () => { if (!$('#viewer').hidden) return; clearInterval(iv); $('#viewSave').hidden = false; URL.revokeObjectURL(url); m.f.voDone = 1; await kvDel('blob:' + m.id); refresh(S.cur, m); }, 400);
      } catch { ph.textContent = '⚠️ فایل در دسترس نیست'; }
    };
    return box;
  }
  /* مدرس اسپانیایی در تب هوش مصنوعی */
  const TUTOR = 'You are a friendly Spanish tutor for a Persian-speaking beginner (A1-A2). Reply in simple Spanish, and put a short Persian translation on the next line. If the user writes Spanish, first correct any mistakes briefly in Persian, then continue the conversation with one short question. Keep answers short.\n\nUser: ';
  const tutorOn = () => ls('tut') === '1';
  function initTutor() {
    const clr = $('#aiClear'); if (!clr || $('#aiTut')) return;
    const b = el('button', 'icon', '🎓'); b.id = 'aiTut'; b.type = 'button'; b.title = 'مدرس اسپانیایی';
    const paint = () => { b.style.opacity = tutorOn() ? '1' : '.45'; };
    b.onclick = () => { ls('tut', tutorOn() ? '0' : '1'); paint(); toast(tutorOn() ? 'مدرس اسپانیایی روشن شد؛ به اسپانیایی (یا فارسی) بنویس' : 'مدرس اسپانیایی خاموش شد'); };
    clr.before(b); paint();
  }


  /* ---------- تماشا با هم (تلویزیون همگام) ---------- */
  let wt = null;                                   // { peer, joined, ch, bar }
  const tvWin = () => { const f = document.querySelector('#pnl_tv iframe'); return f && f.contentWindow; };
  const tvSend = (o) => { const w = tvWin(); if (w) w.postMessage({ wt: 1, ...o }, '*'); };
  const cleanCh = (c) => (c && typeof c === 'object' && typeof c.url === 'string' && c.url ? { name: String(c.name || '').slice(0, 80), url: c.url.slice(0, 600), ref: String(c.ref || '').slice(0, 300), ua: String(c.ua || '').slice(0, 200) } : null);
  function wtFloat(txt) {
    const p = document.getElementById('pnl_tv'); if (!p) return;
    let f = p.querySelector('.wtFloat'); if (!f) { f = el('div', 'wtFloat'); p.append(f); }
    const b = el('div', 'wtB', txt); f.append(b); setTimeout(() => b.remove(), 5000);
  }
  function wtMount() {
    const p = document.getElementById('pnl_tv'); if (!p || p.querySelector('.wtBar')) return;
    const bar = el('div', 'wtBar'), lab = el('span', 'wtL', '👥 ' + T('تماشا با') + ' ' + titleOf(wt.peer));
    const row = el('div', 'wtR');
    ['👍', '😂', '😮', '❤️', '👏'].forEach((e0) => { const b = el('button', '', e0); b.type = 'button'; b.onclick = () => { if (wt && wt.joined) { sendCtl(wt.peer, { k: 'wt', a: 'say', t: e0 }); wtFloat('من: ' + e0); } else toast('هنوز نپیوسته'); }; row.append(b); });
    const inp = el('input'); inp.placeholder = T('پیام کوتاه…'); inp.maxLength = 80;
    inp.onkeydown = (ev) => { if (ev.key === 'Enter' && inp.value.trim() && wt && wt.joined) { const t = inp.value.trim(); sendCtl(wt.peer, { k: 'wt', a: 'say', t }); wtFloat('من: ' + t); inp.value = ''; } };
    const end = el('button', 'wtEnd', '⏹ ' + T('پایان')); end.type = 'button'; end.onclick = () => wtEnd(true);
    bar.append(lab, row, inp, end); p.querySelector('.tvH').after(bar);
    wt.bar = bar;
    new MutationObserver(() => { if (p.hidden && wt) wtEnd(true); }).observe(p, { attributes: true, attributeFilter: ['hidden'] });
  }
  function wtOpen() {
    XT.openTV(); wtMount();
    const f = document.querySelector('#pnl_tv iframe'); if (f && !f._wt) { f._wt = 1; f.addEventListener('load', () => { if (wt && wt.ch) tvSend({ act: 'play', ch: wt.ch }); }); }
  }
  function wtEnd(notifyPeer) {
    const w = wt; wt = null; if (!w) return;
    if (notifyPeer) sendCtl(w.peer, { k: 'wt', a: 'end' });
    const p = document.getElementById('pnl_tv'); if (p) { const b = p.querySelector('.wtBar'); if (b) b.remove(); const f = p.querySelector('.wtFloat'); if (f) f.remove(); if (!p.hidden) XT.closePanels(); }
    toast('تماشای مشترک تمام شد');
  }
  function accepted(name, what) {
    const msg = '✅ ' + name + ' ' + what + ' را پذیرفت';
    toast(msg);
    try { navigator.vibrate && navigator.vibrate([120, 80, 120]); } catch {}
    try { const ac = new (window.AudioContext || window.webkitAudioContext)(); [660, 880].forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.value = 0.15; o.connect(g); g.connect(ac.destination); o.start(ac.currentTime + i * 0.16); o.stop(ac.currentTime + i * 0.16 + 0.14); }); setTimeout(() => ac.close(), 800); } catch {}
    if (document.visibilityState !== 'visible') notify('✅ پذیرفته شد', { body: msg, tag: 'accepted' });
  }
  window.acceptedAlert = accepted;
  function wtInvite(key) {
    if (isGroup(key) || isBot(key)) return toast('تماشا با هم فقط در گفتگوی دو نفره ممکن است');
    if (wt) return toast('یک تماشای مشترک باز است');
    wt = { peer: key, joined: false, host: true }; sendCtl(key, { k: 'wt', a: 'inv' }); toast('⏳ دعوت فرستاده شد؛ منتظر پذیرفتن ' + titleOf(key) + ' می‌مانم…');
    setTimeout(() => { if (wt && wt.host && !wt.joined && wt.peer === key) { toast('پاسخی نیامد؛ دعوت لغو شد'); wt = null; } }, 60000);
  }
  function wtOnCtl(d, b) {
    const from = d.from, a = String(b.a || '');
    if (a === 'inv') {
      if (wt || call || g) return sendCtl(from, { k: 'wt', a: 'busy' });
      pushMsg(from, { id: uid(), me: false, sys: true, t: '📺 ' + titleOf(from) + ' تو را به تماشا با هم دعوت کرد', ts: Date.now() });
      if (document.visibilityState !== 'visible') notify(titleOf(from), { body: '📺 دعوت به تماشا با هم', tag: 'wt' });
      openSheet('📺 ' + titleOf(from) + ' تو را به تماشا با هم دعوت کرد', [
        { label: '✅ بپیوند', fn: () => { if (wt) return; wt = { peer: from, joined: true }; sendCtl(from, { k: 'wt', a: 'acc' }); wtOpen(); } },
        { label: '❌ رد', fn: () => sendCtl(from, { k: 'wt', a: 'rej' }) },
      ]);
      return;
    }
    if (!wt || wt.peer !== from) return;
    if (a === 'acc') { wt.joined = true; accepted(titleOf(from), 'تماشا با هم'); if (wt.host) wtOpen(); if (wt.ch) sendCtl(from, { k: 'wt', a: 'ch', ch: wt.ch }); else tvSend({ act: 'get' }); }
    else if (a === 'rej' || a === 'busy') { toast(a === 'rej' ? 'دعوت رد شد' : titleOf(from) + ' مشغول است'); wtEnd(false); }
    else if (a === 'end') wtEnd(false);
    else if (a === 'ch') { const c = cleanCh(b.ch); if (c && wt.joined) { wt.ch = c; tvSend({ act: 'play', ch: c }); wtFloat('📺 ' + c.name); } }
    else if (a === 'say') { const t = String(b.t || '').slice(0, 80); if (t) wtFloat(titleOf(from) + ': ' + t); }
  }
  window.addEventListener('message', (ev) => {
    const w = tvWin(); if (!w || ev.source !== w || !ev.data || ev.data.wt !== 1 || !wt) return;
    if (ev.data.ev === 'cur') { const c = cleanCh(ev.data.ch); if (!c) return; wt.ch = c; if (wt.joined) sendCtl(wt.peer, { k: 'wt', a: 'ch', ch: c }); }
    else if (ev.data.ev === 'missing') toast('این کانال در فهرست تو نیست: ' + String(ev.data.name || '').slice(0, 40));
  });

  /* ---------- بلندی صدای طرف مقابل در تماس ---------- */
  function initVol() {
    const mk = (host) => {
      const box = el('div', 'volBox'), ic = el('span', '', '🔊'), r = el('input'); r.type = 'range'; r.min = '0'; r.max = '100'; r.title = 'بلندی صدای تماس';
      r.value = String(Math.round(parseFloat(ls('cv') || '1') * 100)); r.oninput = () => { ls('cv', String(r.value / 100)); applyVol(); ic.textContent = r.value == 0 ? '🔇' : '🔊'; };
      ['click', 'pointerdown', 'touchstart'].forEach((e) => r.addEventListener(e, (ev) => ev.stopPropagation()));
      box.append(ic, r); host.append(box);
    };
    mk($('#call')); mk($('#gcall'));
    setInterval(applyVol, 1000);
  }
  function applyVol() {
    const v = Math.max(0, Math.min(1, parseFloat(ls('cv') || '1')));
    document.querySelectorAll('#remoteV, #gGrid video:not(.self)').forEach((e) => { try { if (e.volume !== v) e.volume = v; } catch {} });
  }

  /* ================= تخته‌ی سفید مشترک (گفتگوی دو نفره) ================= */
  let wb = null; // {peer, joined, strokes:[], cv, cx, col, wd, box}
  const WB_COLORS = ['#111111', '#e53935', '#1e88e5', '#43a047', '#fb8c00', '#8e24aa'];
  function wbDraw(st) {
    if (!wb || !wb.cx || !st.p.length) return; const cx = wb.cx; cx.strokeStyle = st.c; cx.lineWidth = st.w; cx.lineCap = 'round'; cx.lineJoin = 'round'; cx.beginPath();
    cx.moveTo(st.p[0][0], st.p[0][1]); if (st.p.length === 1) cx.lineTo(st.p[0][0] + 0.1, st.p[0][1]); for (let i = 1; i < st.p.length; i++) cx.lineTo(st.p[i][0], st.p[i][1]); cx.stroke();
  }
  function wbRedraw() { if (!wb || !wb.cx) return; wb.cx.fillStyle = '#fff'; wb.cx.fillRect(0, 0, 1000, 1000); wb.strokes.forEach(wbDraw); }
  const wbClean = (b) => { const p = (Array.isArray(b.p) ? b.p : []).slice(0, 400).map((q) => [Math.max(0, Math.min(1000, +q[0] || 0)), Math.max(0, Math.min(1000, +q[1] || 0))]); const c = WB_COLORS.concat(['#ffffff']).includes(b.c) ? b.c : '#111111'; return { p, c, w: Math.max(2, Math.min(60, +b.w || 6)) }; };
  function wbMount() {
    if (wb.box) return;
    const box = el('div', 'wbBox'); box.id = 'wbBox';
    const head = el('div', 'wbH'), ttl = el('b', '', '🖍️ ' + T('تخته‌ی سفید') + ' — ' + titleOf(wb.peer)), x = el('button', '', '✕'); x.type = 'button'; x.onclick = () => wbEnd(true); head.append(ttl, x);
    const cv = el('canvas'); cv.width = 1000; cv.height = 1000; wb.cv = cv; wb.cx = cv.getContext('2d');
    const bar = el('div', 'wbT');
    WB_COLORS.forEach((c) => { const b = el('button', 'wbC'); b.style.background = c; b.type = 'button'; b.onclick = () => { wb.col = c; wb.er = false; bar.querySelectorAll('.on').forEach((e) => e.classList.remove('on')); b.classList.add('on'); }; if (c === wb.col) b.classList.add('on'); bar.append(b); });
    const mkb = (t, f) => { const b = el('button', 'wbB', t); b.type = 'button'; b.onclick = f; bar.append(b); return b; };
    mkb('✏️', () => { wb.wd = wb.wd >= 16 ? 4 : wb.wd + 6; toast('ضخامت قلم: ' + wb.wd); });
    mkb('🧽', () => { wb.col = '#ffffff'; wb.er = true; bar.querySelectorAll('.on').forEach((e) => e.classList.remove('on')); });
    mkb('🗑️', () => { wb.strokes = []; wbRedraw(); sendCtl(wb.peer, { k: 'wb', a: 'clr' }); });
    box.append(head, cv, bar); document.body.append(box); wb.box = box; wbRedraw();
    let cur = null, last = 0;
    const pt = (e) => { const r = cv.getBoundingClientRect(); return [Math.round(((e.clientX - r.left) / r.width) * 1000), Math.round(((e.clientY - r.top) / r.height) * 1000)]; };
    cv.style.touchAction = 'none';
    cv.addEventListener('pointerdown', (e) => { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch {} cur = { p: [pt(e)], c: wb.col, w: wb.er ? 30 : wb.wd }; wbDraw(cur); });
    cv.addEventListener('pointermove', (e) => { if (!cur) return; const q = pt(e), l = cur.p[cur.p.length - 1]; if (Math.abs(q[0] - l[0]) + Math.abs(q[1] - l[1]) < 3) return; cur.p.push(q); wbRedraw(); wb.strokes.length; wbDraw(cur); last = Date.now(); void last; });
    const up = () => {
      if (!cur) return; const st = cur; cur = null; wb.strokes.push(st); if (wb.strokes.length > 300) wb.strokes.shift(); wbRedraw();
      const step = Math.max(1, Math.ceil(st.p.length / 150)), p = st.p.filter((_, i) => i % step === 0 || i === st.p.length - 1);
      if (wb.joined) sendCtl(wb.peer, { k: 'wb', a: 's', c: st.c, w: st.w, p });
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  }
  function wbEnd(notifyPeer) {
    const w = wb; wb = null; if (!w) return;
    if (notifyPeer) sendCtl(w.peer, { k: 'wb', a: 'end' });
    if (w.box) w.box.remove(); toast('تخته‌ی سفید بسته شد');
  }
  function wbInvite(key) {
    if (isGroup(key) || isBot(key)) return toast('تخته‌ی سفید فقط در گفتگوی دو نفره است');
    if (wb) return toast('تخته‌ی سفید باز است');
    wb = { peer: key, joined: false, strokes: [], col: WB_COLORS[0], wd: 6 }; sendCtl(key, { k: 'wb', a: 'inv' }); toast('دعوت فرستاده شد؛ منتظر پیوستن ' + titleOf(key)); wbMount();
  }
  async function wbSendAll() { const list = wb.strokes.slice(-80); for (const st of list) { if (!wb) return; sendCtl(wb.peer, { k: 'wb', a: 's', c: st.c, w: st.w, p: st.p.filter((_, i) => i % Math.max(1, Math.ceil(st.p.length / 150)) === 0) }); await new Promise((r) => setTimeout(r, 60)); } }
  function wbOnCtl(d, b) {
    const from = d.from, a = String(b.a || '');
    if (a === 'inv') {
      if (wb && wb.peer === from) { wb.joined = true; sendCtl(from, { k: 'wb', a: 'acc' }); return; }
      if (wb || call || g) return sendCtl(from, { k: 'wb', a: 'busy' });
      pushMsg(from, { id: uid(), me: false, sys: true, t: '🖍️ ' + titleOf(from) + ' تو را به تخته‌ی سفید دعوت کرد', ts: Date.now() });
      if (document.visibilityState !== 'visible') notify(titleOf(from), { body: '🖍️ دعوت به تخته‌ی سفید', tag: 'wb' });
      openSheet('🖍️ ' + titleOf(from) + ' تو را به تخته‌ی سفید دعوت کرد', [
        { label: '✅ بپیوند', fn: () => { if (wb) return; wb = { peer: from, joined: true, strokes: [], col: WB_COLORS[0], wd: 6 }; sendCtl(from, { k: 'wb', a: 'acc' }); wbMount(); } },
        { label: '❌ رد', fn: () => sendCtl(from, { k: 'wb', a: 'rej' }) },
      ]);
      return;
    }
    if (!wb || wb.peer !== from) return;
    if (a === 'acc') { wb.joined = true; toast(titleOf(from) + ' پیوست'); wbSendAll(); }
    else if (a === 'rej' || a === 'busy') { toast(a === 'rej' ? 'دعوت رد شد' : titleOf(from) + ' مشغول است'); wbEnd(false); }
    else if (a === 'end') wbEnd(false);
    else if (a === 'clr') { wb.strokes = []; wbRedraw(); }
    else if (a === 's') { const st = wbClean(b); wb.strokes.push(st); if (wb.strokes.length > 300) wb.strokes.shift(); wbDraw(st); }
  }
  let inited = false;
  function init() {
    if (inited) return; inited = true;
    initNav(); initVol(); initTutor(); loadSched().then(() => { tick(); setInterval(tick, 15000); });
    $('#msgIn').addEventListener('input', onInput); applyWall();
    if (!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) || /Android|iPhone|iPad/i.test(navigator.userAgent)) { const b = $('#cShare'); if (b) b.hidden = true; }
    else $('#cShare').onclick = shareScreen;
    setTimeout(() => sweep().catch(() => {}), 1500); setInterval(() => sweep().catch(() => {}), 30000);
  }
  const lpToggle = () => { ls('lp', lpOn() ? '0' : '1'); toast(lpOn() ? 'پیش‌نمایش لینک روشن شد (لینک برای خواندن عنوان به سرور می‌رود)' : 'پیش‌نمایش لینک خاموش شد'); };

  function rowItems(key) {
    const c = findC(key); if (!c) return [];
    return [{ label: c.pinned ? '📌 برداشتن سنجاق' : '📌 سنجاق به بالای فهرست', fn: async () => { await togglePinChat(key); renderContacts(); } },
      { label: c.arch ? '📦 درآوردن از بایگانی' : '📦 بایگانی', fn: async () => { await toggleArch(key); renderContacts(); } }];
  }
  return { forward, doForward, toggleStar, rowItems, isMuted, noteAdd, openNotes, schedList, maybeAI, voEl, tutorOn, TUTOR, init, inFields, outFields, richText, decorate, extras, metaMarks, onCtl, menuItems, roomItems, roomUi, newPoll, recVideo, createChannel, showStarred, wallMenu, lpOn, lpToggle, previewFor,
    isEditing, commitEdit, cancelEdit, leaveRoom, enterRoom, clearDraft, decorateList, stopShare };
})();
window.XT2 = XT2;
