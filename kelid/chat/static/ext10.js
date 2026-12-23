/* ext10: 😂 کلیپ‌های خنده‌دار — سرور از یوتیوب کلیپ پیدا می‌کند؛ اینجا با پخش‌کنندهٔ رسمی یوتیوب نمایش داده می‌شود (دانلود نمی‌شود) */
const XT10 = (() => {
  const KEY = 'b:clips', TITLE = '😂 کلیپ‌های خنده‌دار';
  const LN = { fa: '🇮🇷 فارسی', tr: '🇹🇷 ترکی', az: '🇦🇿 آذری', en: '🇬🇧 انگلیسی' }, CN = { clip: '😂 کلیپ', cartoon: '🎨 کارتون', movie: '🎬 فیلم' };
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const getLangs = () => { try { const a = JSON.parse(localStorage.getItem('clipLangs') || 'null'); if (Array.isArray(a) && a.length) return a.filter((l) => LN[l]); } catch {} return Object.keys(LN); };
  const setLangs = (a) => { try { localStorage.setItem('clipLangs', JSON.stringify(a)); } catch {} };
  let busy = false;

  const st = document.createElement('style');
  st.textContent = '.clipC{width:min(340px,80vw)}.clipC .th{position:relative;aspect-ratio:16/9;border-radius:12px;overflow:hidden;background:#000 center/cover no-repeat;cursor:pointer}' +
    '.clipC .th i{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:44px;font-style:normal;color:#fff;text-shadow:0 2px 10px #000a}' +
    '.clipC iframe{width:100%;aspect-ratio:16/9;border:0;border-radius:12px;display:block;background:#000}' +
    '.clipC .tt{font-weight:600;margin:6px 2px 2px;line-height:1.5;overflow-wrap:anywhere}.clipC .sub{font-size:12px;opacity:.7;margin:0 2px 4px}' +
    '.clipC .acts{display:flex;gap:8px;flex-wrap:wrap}.clipC .acts button,.clipC .acts a{font:inherit;font-size:13px;padding:5px 10px;border-radius:14px;border:1px solid #8884;background:transparent;color:inherit;text-decoration:none}' +
    '#clipBar{display:flex;gap:6px;flex-wrap:wrap;justify-content:center;padding:8px;border-top:1px solid #8883}#clipBar button{font:inherit;font-size:14px;padding:7px 12px;border-radius:16px;border:1px solid #8884;background:transparent;color:inherit}';
  document.head.append(st);

  function cardEl(m) {
    const c = m.clip, box = el('div', 'clipC'), url = 'https://www.youtube.com/watch?v=' + c.vid;
    const th = el('div', 'th'); th.style.backgroundImage = 'url(https://i.ytimg.com/vi/' + c.vid + '/hqdefault.jpg)'; th.append(el('i', '', '▶'));
    th.onclick = () => {
      const f = document.createElement('iframe'); f.src = 'https://www.youtube-nocookie.com/embed/' + c.vid + '?autoplay=1&playsinline=1&rel=0'; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin';
      th.replaceWith(f);
    };
    const acts = el('div', 'acts'), a = el('a', '', '↗ یوتیوب'); a.href = url; a.target = '_blank'; a.rel = 'noopener';
    const sh = el('button', '', '📤 بفرست برای…'); sh.type = 'button'; sh.onclick = (e) => { e.stopPropagation(); share(c); };
    acts.append(a, sh);
    box.append(th, el('div', 'tt', c.title), el('div', 'sub', (LN[c.lang] || '') + ' · ' + (CN[c.cat] || '') + (c.chan ? ' · ' + c.chan : '')), acts);
    return box;
  }
  function share(c) {
    const list = S.contacts.filter((x) => !isBot(x.name) && !x.left && (!x.channel || x.admin === S.me)).sort((a, b) => b.ts - a.ts).slice(0, 40);
    if (!list.length) return toast('مخاطبی نیست');
    openSheet('ارسال کلیپ به…', list.map((x) => ({ label: titleOf(x.name), fn: async () => { try { await sendMessage(x.name, { t: '😂 ' + c.title + '\nhttps://youtu.be/' + c.vid }); toast('فرستاده شد'); } catch (e) { toast(e.message || 'خطا'); } } })));
  }

  async function ensure() {
    let c = findC(KEY);
    if (!c) { c = { name: KEY, bot: true, title: TITLE, last: '', ts: Date.now() - 1, unread: 0 }; S.contacts.push(c); await saveContacts(); }
    return c;
  }
  const toMsg = (c) => ({ id: 'clip:' + c.vid, me: false, from: '😂', clip: c, ts: Math.round(c.ts * 1000) || Date.now() });

  /* mode: new (تازه‌ها) | more (قدیمی‌تر) | first */
  async function sync(mode, quiet) {
    if (busy || !S.token) return 0; busy = true;
    try {
      await ensure(); const arr = await loadChat(KEY), clips = arr.filter((m) => m.clip);
      const langs = getLangs().join(',');
      let url = '/api/clips?langs=' + langs;
      if (mode === 'more') { const old = clips.length ? Math.min(...clips.map((m) => m.clip.ts)) : 0; url += '&n=8' + (old ? '&before=' + old : ''); }
      else { const nw = clips.length ? Math.max(...clips.map((m) => m.clip.ts)) : 0; url += '&n=' + (nw ? 10 : 8) + (nw ? '&after=' + nw : ''); }
      let r = await api(url);
      for (let i = 0; i < 4 && !r.items.length && r.busy && mode !== 'more'; i++) { if (!quiet && !i) toast('در حال پیدا کردن کلیپ‌ها… چند لحظه صبر کن'); await new Promise((z) => setTimeout(z, 8000)); r = await api(url); }
      const have = new Set(arr.map((m) => m.id)), fresh = r.items.filter((c) => !have.has('clip:' + c.vid));
      if (mode === 'more') {
        if (fresh.length) { arr.unshift(...fresh.map(toMsg).sort((a, b) => a.ts - b.ts)); await kvSet('chat:' + KEY, arr); if (S.cur === KEY) renderMsgs(true); }
      } else {
        for (const c of fresh.sort((a, b) => a.ts - b.ts)) await pushMsg(KEY, toMsg(c));
      }
      if (!quiet) toast(fresh.length ? fresh.length + ' کلیپ' + (mode === 'more' ? ' قدیمی‌تر' : ' تازه') : mode === 'more' ? 'کلیپ قدیمی‌تر نیست' : 'فعلاً کلیپ تازه‌ای نیست؛ سرور هر ۳ ساعت جست‌وجو می‌کند');
      return fresh.length;
    } catch (e) { if (!quiet) toast(e.message || 'خطا'); return 0; } finally { busy = false; }
  }

  function langSheet() {
    const cur = new Set(getLangs());
    openSheet('زبان کلیپ‌ها (لمس کن تا روشن/خاموش شود)', Object.keys(LN).map((l) => ({ label: (cur.has(l) ? '✅ ' : '⬜ ') + LN[l], fn: () => { if (cur.has(l)) cur.delete(l); else cur.add(l); if (!cur.size) cur.add(l); setLangs([...cur]); langSheet(); } })));
  }
  async function info() {
    try { const r = await api('/api/clips/status'); toast('در سرور ' + r.total + ' کلیپ هست'); const txt = (r.lines || []).join('\n') || 'هنوز جست‌وجویی انجام نشده'; await ask('وضعیت منابع', { msg: txt, ok: 'باشه' }); } catch (e) { toast(e.message || 'خطا'); }
  }
  async function refresh() {
    try { const r = await api('/api/clips/refresh', {}); toast(r.started ? 'سرور دارد جست‌وجو می‌کند؛ ۱ تا ۲ دقیقه بعد «تازه» را بزن' : r.msg || 'انجام شد'); } catch (e) { toast(e.message || 'خطا'); }
  }

  function roomUi(name) {
    const old = document.getElementById('clipBar'); if (old) old.remove();
    if (name !== KEY) return;
    $('#sendForm').hidden = true;
    const bar = el('div'); bar.id = 'clipBar';
    const mk = (t, fn) => { const b = el('button', '', t); b.type = 'button'; b.onclick = fn; bar.append(b); };
    mk('🔄 کلیپ تازه', () => sync('new')); mk('⬆️ قدیمی‌تر', () => sync('more')); mk('🌐 زبان', langSheet); mk('🔎 جست‌وجوی سرور', refresh); mk('ℹ️', info);
    $('#msgs').after(bar);
    sync('new', true);
  }
  async function open() { await ensure(); await openChat(KEY); }

  /* همگام‌سازی خودکار: بعد از راه‌اندازی، با بازگشت به برنامه، و هر ۲۰ دقیقه */
  const auto = () => { if (S.token && findC(KEY)) sync('new', true); };
  setTimeout(auto, 8000); setInterval(auto, 20 * 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(auto, 1500); });

  return { cardEl, roomUi, open, KEY, TITLE };
})();
