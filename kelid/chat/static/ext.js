/* افزونه‌ها: ربات، بازی دو نفره، موقعیت زنده، استیکر، تبدیل صوت به متن */
'use strict';
const XT = (() => {
  const faD = (n) => Number(n).toLocaleString(LOC());
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const msgBox = () => $('#msgs');

  async function refreshMsg(key, m) {
    const arr = S.chats.get(key); if (arr) await kvSet('chat:' + key, arr);
    if (S.cur !== key || !m.id) return;
    const node = msgBox().querySelector('[data-id="' + CSS.escape(m.id) + '"]');
    if (node) { const keep = node.classList.contains('new'); const n = msgEl(m, null); if (keep) n.classList.add('new'); node.replaceWith(n); }
  }
  async function findMsg(key, pred) { const arr = await loadChat(key); return arr.find(pred) || null; }

  /* ================= بازی‌ها ================= */
  const winLines = (w, h, n) => {
    const L = [];
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      const cells = []; for (let k = 0; k < n; k++) { const rr = r + dr * k, cc = c + dc * k; if (rr < 0 || rr >= h || cc < 0 || cc >= w) break; cells.push(rr * w + cc); }
      if (cells.length === n) L.push(cells);
    }
    return L;
  };
  const TTT = winLines(3, 3, 3), C4 = winLines(7, 6, 4);
  const lineWin = (b, lines) => { for (const l of lines) { const v = b[l[0]]; if (v && l.every((i) => b[i] === v)) return v; } return null; };
  const other = (by) => (by === 'h' ? 'g' : 'h');
  const GAMES = {
    ttt: {
      name: 'دوز', init: () => ({ b: Array(9).fill(''), turn: 'h', w: null }),
      apply(s, by, mv) {
        const i = +mv.i; if (s.w || s.turn !== by || !(i >= 0 && i < 9) || s.b[i]) return false;
        s.b[i] = by; const w = lineWin(s.b, TTT); s.w = w || (s.b.every(Boolean) ? 'draw' : null); s.turn = other(by); return true;
      },
    },
    c4: {
      name: 'چهار در ردیف', init: () => ({ b: Array(42).fill(''), turn: 'h', w: null }),
      apply(s, by, mv) {
        const c = +mv.c; if (s.w || s.turn !== by || !(c >= 0 && c < 7)) return false;
        let r = 5; while (r >= 0 && s.b[r * 7 + c]) r--; if (r < 0) return false;
        s.b[r * 7 + c] = by; const w = lineWin(s.b, C4); s.w = w || (s.b.every(Boolean) ? 'draw' : null); s.turn = other(by); return true;
      },
    },
    rps: {
      name: 'سنگ، کاغذ، قیچی', init: () => ({ h: '', g: '', w: null }),
      apply(s, by, mv) {
        if (s.w || s[by] || !['r', 'p', 's'].includes(mv.c)) return false;
        s[by] = mv.c;
        if (s.h && s.g) { const beat = { r: 's', s: 'p', p: 'r' }; s.w = s.h === s.g ? 'draw' : beat[s.h] === s.g ? 'h' : 'g'; }
        return true;
      },
    },
  };
  const gameName = (t) => (GAMES[t] ? GAMES[t].name : 'بازی');
  const validGame = (t) => !!GAMES[t] && Object.prototype.hasOwnProperty.call(GAMES, t);
  const initGame = (t) => GAMES[t].init();

  function gameEl(m) {
    const g = GAMES[m.gm.type], s = m.gm.s || (m.gm.s = g.init()), box = el('div', 'game'), me = m.me ? 'h' : 'g', peer = S.cur || '';
    box.append(el('b', 'gmT', '🎮 ' + g.name));
    const st = el('div', 'gmS'); box.append(st);
    const say = () => (s.w ? (s.w === 'draw' ? '🤝 مساوی شد' : s.w === me ? '🏆 شما بردید!' : '😅 ' + titleOf(peer) + ' برد') : null);
    const mv = (x) => playMove(m, x);
    if (m.gm.type === 'ttt') {
      st.textContent = say() || (s.turn === me ? 'نوبت شماست' : 'منتظر ' + titleOf(peer));
      const grid = el('div', 'ttt');
      s.b.forEach((v, i) => { const b = el('button', v === 'h' ? 'x' : v === 'g' ? 'o' : '', v === 'h' ? '✕' : v === 'g' ? '◯' : ''); b.type = 'button'; b.disabled = !!v || !!s.w || s.turn !== me; b.onclick = (e) => { e.stopPropagation(); mv({ i }); }; grid.append(b); });
      box.append(grid);
    } else if (m.gm.type === 'c4') {
      st.textContent = say() || (s.turn === me ? 'نوبت شماست — ستون را لمس کن' : 'منتظر ' + titleOf(peer));
      const grid = el('div', 'c4');
      for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) { const v = s.b[r * 7 + c], d = el('button', 'cell ' + (v === 'h' ? 'rd' : v === 'g' ? 'yl' : '')); d.type = 'button'; d.disabled = !!s.w || s.turn !== me; d.onclick = (e) => { e.stopPropagation(); mv({ c }); }; grid.append(d); }
      box.append(grid);
    } else {
      const mine = s[me], theirs = s[other(me)], ic = { r: '✊', p: '✋', s: '✌️' };
      st.textContent = say() || (mine ? (theirs ? '' : 'منتظر انتخاب ' + titleOf(peer)) : 'انتخاب کن');
      if (s.w) { const row = el('div', 'rpsr'); row.append(el('span', '', ic[me === 'h' ? s.h : s.g]), el('i', '', 'در برابر'), el('span', '', ic[me === 'h' ? s.g : s.h])); box.append(row); }
      else {
        const row = el('div', 'rps');
        ['r', 'p', 's'].forEach((c) => { const b = el('button', mine === c ? 'on' : '', ic[c]); b.type = 'button'; b.disabled = !!mine; b.onclick = (e) => { e.stopPropagation(); mv({ c }); }; row.append(b); });
        box.append(row); if (theirs) box.append(el('small', '', '✔ حریف انتخاب کرده'));
      }
    }
    if (s.w) { const b = el('button', 'again', '🔁 بازی دوباره'); b.type = 'button'; b.onclick = (e) => { e.stopPropagation(); startGame(m.gm.type); }; box.append(b); }
    return box;
  }
  async function playMove(m, mv) {
    const key = S.cur, g = GAMES[m.gm.type], me = m.me ? 'h' : 'g';
    if (!g.apply(m.gm.s, me, mv)) return;
    await refreshMsg(key, m); sendCtl(key, { k: 'gmv', gid: m.id, mv });
  }
  function startGame(type) {
    if (!S.cur || isBot(S.cur)) return;
    if (isGroup(S.cur)) return toast('بازی فقط در گفتگوی دو نفره ممکن است');
    sendMessage(S.cur, { t: '', gm: { type, s: GAMES[type].init() } }, { noReply: true });
  }

  /* ================= موقعیت مکانی ================= */
  const cleanLoc = (l) => ({ sid: String(l.sid || '').slice(0, 64), lat: +l.lat || 0, lng: +l.lng || 0, acc: +l.acc || 0, ts: +l.ts || Date.now(), until: +l.until || 0 });
  const live = new Map(); // sid -> {wid, key, mid, until, last}
  const isLiveNow = (l) => l.until && l.until > Date.now() && !l.end;
  function tiles(lat, lng, z) {
    const n = 2 ** z, x = ((lng + 180) / 360) * n, rad = (lat * Math.PI) / 180, y = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n;
    return { tx: Math.floor(x), ty: Math.floor(y), fx: x - Math.floor(x), fy: y - Math.floor(y), n };
  }
  function mapEl(lat, lng) {
    const W = 260, H = 150, box = el('div', 'map'), z = 16, t = tiles(lat, lng, z), mos = el('div', 'mos');
    mos.style.transform = `translate(${W / 2 - (1 + t.fx) * 256}px, ${H / 2 - (1 + t.fy) * 256}px)`;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = (t.tx + dx + t.n) % t.n, y = t.ty + dy; if (y < 0 || y >= t.n) continue;
      const im = new Image(); im.loading = 'lazy'; im.decoding = 'async'; im.alt = ''; im.draggable = false; im.src = `https://tile.openstreetmap.org/${z}/${x}/${y}.png`; im.style.left = (dx + 1) * 256 + 'px'; im.style.top = (dy + 1) * 256 + 'px'; mos.append(im);
    }
    box.append(mos, el('i', 'pin', '📍')); return box;
  }
  function openMap(lat, lng) {
    if (window.AndroidApp) { location.href = `geo:${lat},${lng}?q=${lat},${lng}`; return; }
    window.open(`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`, '_blank', 'noopener');
  }
  function locEl(m) {
    const l = m.loc, box = el('div', 'loc'), liveNow = isLiveNow(l), hhmm = (ts) => new Date(ts).toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit' });
    box.append(mapEl(l.lat, l.lng));
    const info = el('div', 'li');
    if (l.until) {
      info.textContent = liveNow ? '🔴 موقعیت زنده — تا ساعت ' + hhmm(l.until) : '⏹ اشتراک موقعیت زنده پایان یافت';
      if (liveNow) info.append(el('small', '', 'آخرین به‌روزرسانی ' + hhmm(l.ts)));
    } else info.textContent = '📍 موقعیت مکانی';
    box.append(info);
    const bar = el('div', 'mbar'), ob = el('button', '', '🧭 باز کردن در نقشه'); ob.type = 'button'; ob.onclick = (e) => { e.stopPropagation(); openMap(l.lat, l.lng); }; bar.append(ob);
    if (m.me && liveNow && live.has(l.sid)) { const sb = el('button', 'danger', '⏹ توقف اشتراک'); sb.type = 'button'; sb.onclick = (e) => { e.stopPropagation(); stopLive(l.sid); }; bar.append(sb); }
    box.append(bar); return box;
  }
  const getPos = (hi) => new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error('این دستگاه موقعیت‌یابی ندارد'));
    navigator.geolocation.getCurrentPosition(res, (e) => rej(new Error(e.code === 1 ? 'دسترسی به موقعیت مکانی داده نشد' : 'موقعیت پیدا نشد؛ GPS را روشن کنید')), { enableHighAccuracy: !!hi, timeout: 20000, maximumAge: 15000 });
  });
  async function shareLoc(mins) {
    const key = S.cur; if (!key || isBot(key)) return;
    toast('در حال پیدا کردن موقعیت…');
    let pos; try { pos = await getPos(true); } catch (e) { return toast(e.message); }
    const sid = uid(), until = mins ? Date.now() + mins * 60000 : 0;
    const loc = { sid, lat: pos.coords.latitude, lng: pos.coords.longitude, acc: Math.round(pos.coords.accuracy || 0), ts: Date.now(), until };
    const mid = await sendMessage(key, { t: '', loc }, { noReply: true }); if (!mid) return;
    if (mins) startLive(key, mid, sid, until);
  }
  function startLive(key, mid, sid, until) {
    const st = { key, mid, until, last: Date.now(), wid: null };
    st.wid = navigator.geolocation.watchPosition(async (pos) => {
      const now = Date.now(); if (now >= until) return stopLive(sid);
      if (now - st.last < 20000) return; st.last = now;
      const arr = await loadChat(key), m = arr.find((x) => x.id === mid); if (!m) return stopLive(sid);
      m.loc.lat = pos.coords.latitude; m.loc.lng = pos.coords.longitude; m.loc.acc = Math.round(pos.coords.accuracy || 0); m.loc.ts = now;
      refreshMsg(key, m); sendLoc(key, m.loc, false);
    }, () => {}, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
    st.timer = setTimeout(() => stopLive(sid), Math.max(1000, until - Date.now()) + 500);
    live.set(sid, st);
  }
  function sendLoc(key, l, end) { const g = isGroup(key); recipients(key).forEach((r) => sendCtl(r, { k: 'loc', sid: l.sid, lat: l.lat, lng: l.lng, acc: l.acc, ts: l.ts, end: !!end, ...(g ? { g: key.slice(2) } : {}) })); }
  async function stopLive(sid) {
    const st = live.get(sid); if (!st) return; live.delete(sid); clearTimeout(st.timer); try { navigator.geolocation.clearWatch(st.wid); } catch {}
    const arr = await loadChat(st.key), m = arr.find((x) => x.id === st.mid);
    if (m) { m.loc.end = true; m.loc.until = Math.min(m.loc.until, Date.now()); refreshMsg(st.key, m); sendLoc(st.key, m.loc, true); }
  }

  /* ================= رویدادهای کنترلی ================= */
  async function onCtl(d, b) {
    if (b.k === 'gmv') {
      const key = d.from, m = await findMsg(key, (x) => x.id === String(b.gid) && x.gm); if (!m || !GAMES[m.gm.type]) return;
      if (GAMES[m.gm.type].apply(m.gm.s, m.me ? 'g' : 'h', b.mv && typeof b.mv === 'object' ? b.mv : {})) {
        await refreshMsg(key, m); if (S.cur !== key && document.visibilityState !== 'visible') notify(titleOf(key), { body: '🎮 حرکت جدید در بازی', tag: 'game-' + key });
      }
    } else if (b.k === 'loc') {
      const key = b.g ? 'g:' + b.g : d.from, c = findC(key); if (b.g && !(c && c.members.includes(d.from))) return;
      const sid = String(b.sid || ''), m = await findMsg(key, (x) => x.loc && x.loc.sid === sid && !x.me && (x.from || d.from) === d.from); if (!m) return;
      if (b.end) { m.loc.end = true; m.loc.until = Math.min(m.loc.until || 0, Date.now()); } else { m.loc.lat = +b.lat || m.loc.lat; m.loc.lng = +b.lng || m.loc.lng; m.loc.acc = +b.acc || 0; m.loc.ts = +b.ts || Date.now(); }
      await refreshMsg(key, m);
    }
  }

  /* ================= ربات ================= */
  async function ensureBot() {
    let c = findC('b:bot');
    if (!c) { c = { name: 'b:bot', bot: true, title: '🤖 ربات', last: '', ts: Date.now() - 1, unread: 0 }; S.contacts.push(c); await saveContacts(); pushMsg('b:bot', { id: uid(), me: false, from: 'ربات', t: 'سلام! من ربات هوا و فوتبال هستم 🤖\n/help را بفرست تا دستورها را ببینی.\n\nتوجه: گفتگو با ربات، برخلاف چت با آدم‌ها، رمزنگاری سرتاسری نیست (سرور باید دستور را بخواند).', ts: Date.now() }); }
  }
  async function botAsk(text) {
    pushMsg('b:bot', { id: uid(), me: true, t: text, ts: Date.now(), st: 1 });
    let reply;
    try { reply = (await api('/api/bot', { text })).reply; } catch (e) { reply = '⚠️ ' + (e.message || 'خطا'); }
    pushMsg('b:bot', { id: uid(), me: false, from: 'ربات', t: String(reply || ''), ts: Date.now() });
  }
  function onBot(d) {
    ensureBot().then(() => pushMsg('b:bot', { id: uid(), me: false, from: 'ربات', t: String(d.text || '').slice(0, 4000), ts: Math.round((d.ts || Date.now() / 1000) * 1000) || Date.now() }))
      .then(() => { if (document.visibilityState !== 'visible') notify('🤖 ربات', { body: String(d.text || '').slice(0, 80), tag: 'bot' }); });
  }

  /* ================= تبدیل صوت به متن ================= */
  async function toWav(blob) {
    const AC = window.AudioContext || window.webkitAudioContext, ac = new AC(); let buf;
    try { buf = await ac.decodeAudioData(await blob.arrayBuffer()); } finally { try { ac.close(); } catch {} }
    if (buf.duration > 330) throw new Error('پیام صوتی بیشتر از ۵ دقیقه است');
    const rate = 16000, oc = new OfflineAudioContext(1, Math.max(1, Math.ceil(buf.duration * rate)), rate), src = oc.createBufferSource(); src.buffer = buf; src.connect(oc.destination); src.start();
    const pcm = (await oc.startRendering()).getChannelData(0), out = new DataView(new ArrayBuffer(44 + pcm.length * 2));
    const w = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); out.setUint32(4, 36 + pcm.length * 2, true); w(8, 'WAVE'); w(12, 'fmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
    out.setUint32(24, rate, true); out.setUint32(28, rate * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, pcm.length * 2, true);
    for (let i = 0; i < pcm.length; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 32767, true);
    return new Blob([out.buffer], { type: 'audio/wav' });
  }
  async function transcribe(m, key) {
    if (!(await kvGet('sttOk'))) {
      if (!(await ask('تبدیل صدا به متن', { msg: 'صدای این پیام برای تبدیل به متن به سرویس هوش مصنوعی گوگل فرستاده می‌شود و از حالت کاملاً خصوصی خارج می‌شود. ادامه می‌دهید؟', ok: 'ادامه' }))) return;
      await kvSet('sttOk', true);
    }
    toast('در حال تبدیل صدا به متن…');
    try {
      const wav = await toWav(await loadFile(m));
      const r = await fetch('/api/ai/transcribe', { method: 'POST', headers: { Authorization: 'Bearer ' + S.token, 'Content-Type': 'audio/wav' }, body: wav });
      const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'خطا ' + r.status);
      m.tr = (j.text || '').trim() || '(گفتاری شنیده نشد)'; await refreshMsg(key, m);
    } catch (e) { toast('تبدیل ناموفق بود: ' + (e.message || '')); }
  }

  /* ================= استیکر ================= */
  let stkList = null;
  const loadStk = async () => (stkList = stkList || (await kvGet('stickers')) || []);
  async function addSticker(blob) { const id = uid(); await kvSet('stk:' + id, blob); const l = await loadStk(); l.unshift(id); await kvSet('stickers', l); return id; }
  async function makeSticker(file) {
    toast('در حال ساخت استیکر…');
    try {
      const bmp = await createImageBitmap(file), c = await FX.cutout(bmp, 512);
      const blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('img'))), 'image/webp', 0.92));
      await addSticker(blob); toast('استیکر ساخته شد ✓'); if (!$('#stk').hidden) renderStk();
    } catch (e) { toast(e.message === 'noperson' ? 'آدمی در عکس پیدا نشد؛ عکسی با صورت و بدن واضح انتخاب کن' : 'ساخت استیکر ناموفق بود'); }
  }
  async function sendSticker(id) {
    const b = await kvGet('stk:' + id); if (!b) return; $('#stk').hidden = true;
    sendFile(new File([b], 'sticker.webp', { type: b.type || 'image/webp' }), { kind: 'sticker' });
  }
  async function renderStk() {
    const grid = $('#stkGrid'); grid.textContent = ''; const l = await loadStk();
    if (!l.length) grid.append(el('p', 'stkEmpty', 'هنوز استیکری نداری. «ساخت استیکر از عکس» را بزن و عکس خودت (یا هر کسی) را انتخاب کن.'));
    for (const id of l) {
      const b = await kvGet('stk:' + id); if (!b) continue;
      const bt = el('button', 'stkI'); bt.type = 'button'; const im = new Image(); im.src = URL.createObjectURL(b); im.onload = () => URL.revokeObjectURL(im.src); bt.append(im);
      bt.onclick = () => sendSticker(id);
      let tm; bt.addEventListener('touchstart', () => { tm = setTimeout(async () => { if (await ask('حذف استیکر', { msg: 'این استیکر از مجموعهٔ تو پاک شود؟', ok: 'حذف' })) { stkList = (await loadStk()).filter((x) => x !== id); await kvSet('stickers', stkList); kvDel('stk:' + id); renderStk(); } }, 600); }, { passive: true });
      ['touchend', 'touchmove', 'touchcancel'].forEach((ev) => bt.addEventListener(ev, () => clearTimeout(tm), { passive: true }));
      bt.oncontextmenu = (e) => { e.preventDefault(); bt.dispatchEvent(new Event('touchstart')); }; grid.append(bt);
    }
  }
  function buildStk() {
    if ($('#stk')) return;
    const p = el('div'); p.id = 'stk'; p.hidden = true;
    const h = el('div', 'stkH'); h.append(el('b', '', 'استیکرها'));
    const mk = el('button', 'stkMk', '✂️ ساخت استیکر از عکس'); mk.type = 'button'; mk.onclick = () => $('#stkIn').click();
    const cl = el('button', 'icon', '✕'); cl.type = 'button'; cl.onclick = () => (p.hidden = true); h.append(mk, cl);
    const grid = el('div'); grid.id = 'stkGrid'; const inp = el('input'); inp.type = 'file'; inp.id = 'stkIn'; inp.accept = 'image/*'; inp.hidden = true;
    inp.onchange = async () => { const f = inp.files[0]; inp.value = ''; if (f) await makeSticker(f); };
    p.append(h, grid, inp); document.body.append(p);
  }
  function openStk() { buildStk(); $('#stk').hidden = false; renderStk(); }


  /* ================= پنل‌های تمام‌صفحه (تلویزیون، املاک) ================= */
  const PANELS = {
    tv: { title: '📺 جاوید تیوی', src: '/tv/index.html', allow: 'autoplay; fullscreen; picture-in-picture; encrypted-media' },
    kelid: { title: '🏠 املاک — کلید', src: 'https://kelid.casadekebab.com/', allow: 'fullscreen; geolocation; microphone; clipboard-write' },
  };
  function openPanel(k) {
    const d = PANELS[k], id = 'pnl_' + k;
    if (k === 'tv') try {   // تلویزیونِ داخل چت زبان گوشی (انگلیسی) را برنمی‌دارد؛ هم‌زبان با خود چت باز می‌شود
      if (!localStorage.getItem('uiLang')) localStorage.setItem('uiLang', JSON.stringify(typeof EN !== 'undefined' && EN ? 'en' : 'fa'));
      if (!localStorage.getItem('myChannels') && localStorage.getItem('seedIran1') && !localStorage.getItem('tvSeedFix')) { localStorage.removeItem('seedIran1'); localStorage.setItem('tvSeedFix', '1'); }
    } catch {}
    let p = document.getElementById(id);
    if (!p) {
      p = el('div'); p.id = id; p.className = 'pnl';
      const bar = el('div', 'tvH'), cl = el('button', 'icon', '✕'); cl.type = 'button'; cl.title = 'بستن'; cl.onclick = () => closePanels();
      bar.append(el('b', '', d.title), cl);
      const fr = el('iframe'); fr.className = 'pnlF'; fr.setAttribute('allow', d.allow); fr.setAttribute('allowfullscreen', '');
      p.append(bar, fr); document.body.append(p);
    }
    p.hidden = false; const fr = p.querySelector('iframe'); if (!fr.getAttribute('src')) fr.src = d.src;
  }
  function closePanels() {
    document.querySelectorAll('.pnl:not([hidden])').forEach(p => {
      p.hidden = true; const fr = p.querySelector('iframe'); fr.src = 'about:blank'; fr.removeAttribute('src');
    });
  }
  const openTV = () => openPanel('tv'), openKelid = () => openPanel('kelid');

  function mainMenu() {
    openSheet('منو', [
      { head: 'گفتگو' },
      { label: '👥 گروه جدید', fn: () => $('#btnGroup').click() },
      { label: '📢 کانال جدید', fn: () => XT2.createChannel() },
      { label: '👤 پروفایل من', fn: () => openProfile() },
      { head: 'ابزارها' },
      { label: '⭐ پیام‌های ستاره‌دار', fn: () => XT2.showStarred() },
      { label: '🏠 املاک (کلید)', fn: openKelid },
      { label: '🏷️ استیکرهای من', fn: openStk },
      { label: '📝 یادداشت‌های من', fn: () => XT2.openNotes() },
      { label: '⏰ زمان‌بندی‌ها و یادآورها', fn: () => XT2.schedList() },
      { label: '🤖 ربات هوا و فوتبال', fn: () => { document.body.classList.add('inroom'); openChat('b:bot'); } },
      { head: 'تنظیمات' },
      { label: '⚙️ تنظیمات برنامه', fn: () => settingsMenu() },
      { head: 'حساب' },
      { label: '🚪 خروج از حساب', danger: true, fn: () => $('#btnLogout').click() },
    ]);
  }

  /* ================= منوها ================= */
  function attachSheet() {
    if (!S.cur) return;
    const bot = isBot(S.cur);
    if (bot) return toast('به ربات فقط متن بفرست');
    openSheet('افزودن', [
      { label: '🖼️ عکس و فایل', fn: () => $('#fileIn').click() },
      { label: '👁️ عکس یک‌بار دیدن', fn: () => { window.__vo = true; $('#fileIn').click(); } },
      { label: '📊 نظرسنجی', fn: () => XT2.newPoll() },
      { label: '🎥 ویدیو پیام گرد', fn: () => XT2.recVideo() },
      { label: '🏷️ استیکرها', fn: openStk },
      { label: '🎮 بازی دو نفره', fn: () => openSheet('بازی', [{ label: '❌ دوز', fn: () => startGame('ttt') }, { label: '🔴 چهار در ردیف', fn: () => startGame('c4') }, { label: '✊ سنگ، کاغذ، قیچی', fn: () => startGame('rps') }]) },
      { label: '📍 موقعیت مکانی', fn: () => openSheet('موقعیت مکانی', [{ label: '📍 فقط موقعیت فعلی', fn: () => shareLoc(0) }, { label: '🔴 زنده — ۱۵ دقیقه', fn: () => shareLoc(15) }, { label: '🔴 زنده — ۱ ساعت', fn: () => shareLoc(60) }, { label: '🔴 زنده — ۸ ساعت', fn: () => shareLoc(480) }]) },
    ]);
  }
  function menuItems(m, items) {
    const key = S.cur;
    if (m.f && (m.f.kind === 'voice' || m.f.kind === 'audio')) items.unshift({ label: m.tr ? '📝 تبدیل دوباره به متن' : '📝 تبدیل به متن', fn: () => transcribe(m, key) });
    if (m.f && m.f.kind === 'sticker') items.unshift({ label: '➕ افزودن به استیکرهای من', fn: async () => { try { await addSticker(await loadFile(m)); toast('به استیکرهای تو اضافه شد'); } catch { toast('فایل در دسترس نیست'); } } });
    if (m.tr) items.push({ label: '🧹 پاک کردن متن تبدیل‌شده', fn: () => { delete m.tr; refreshMsg(key, m); } });
  }
  function roomUi(name) {
    const bot = isBot(name);
    document.body.classList.toggle('botroom', bot);
    $('#msgIn').placeholder = bot ? '/help یا /weather سالامانکا' : 'پیام';
  }
  return { closePanels, mainMenu, openTV, openKelid, attach: attachSheet, gameEl, gameName, validGame, initGame, locEl, cleanLoc, onCtl, onBot, botAsk, ensureBot, menuItems, roomUi };
})();
window.XT = XT;
