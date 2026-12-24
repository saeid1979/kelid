/* ext7: پیام زمان‌بندی‌شده، سوال روز، چالش ۶۰ ثانیه‌ای */
const XT7 = (() => {
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const N = (n) => Number(n).toLocaleString(LOC());
  const rid = () => [...crypto.getRandomValues(new Uint8Array(6))].map((x) => x.toString(36).padStart(2, '0')).join('').slice(0, 10);
  const btn = (txt, fn, cls) => { const b = el('button', cls || 'primary', txt); b.type = 'button'; b.onclick = fn; return b; };
  const fmtAt = (ts) => { try { return new Date(ts).toLocaleString('fa-IR', { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch { return new Date(ts).toLocaleString(); } };

  /* ================= پیام زمان‌بندی‌شده ================= */
  let SC = null;
  async function scLoad() { if (!SC) SC = (await kvGet('sched')) || []; return SC; }
  const scSave = () => kvSet('sched', SC);
  async function scDue() {
    await scLoad(); const now = Date.now(); let ch = false;
    for (const e of SC) if (!e.shown && e.at <= now) { e.shown = true; ch = true; try { await pushMsg(e.key, { id: e.id, me: true, t: e.text, ts: e.at, st: 1 }); } catch {} }
    const keep = SC.filter((e) => !e.shown); if (keep.length !== SC.length) { SC = keep; ch = true; }
    if (ch) { await scSave(); }
  }
  let INFO = null, INFOCB = null;
  function onWs(d) {
    if (d.type === 'sched_ok') { scLoad().then(() => { const e = SC.find((z) => z.ids.includes(d.id)); if (e) { e.ok = true; scSave(); } }); }
    else if (d.type === 'sched_info') { INFO = d; if (INFOCB) INFOCB(d); }
    else if (d.type === 'sched_err') { toast(d.why === 'limit' ? 'سقف ۳۰۰ پیام زمان‌بندی‌شده پر است' : 'زمان باید بین ۲۰ ثانیه تا ۹۰ روز آینده باشد'); }
    else if (d.type === 'sched_deleted') { /* لغو تأیید شد */ }
  }
  function schedMenu(key) {
    openSheet('⏰ پیام زمان‌بندی‌شده', [
      { label: '➕ پیام جدید برای «' + titleOf(key) + '»', fn: () => schedNew(key) },
      { label: '📋 زمان‌بندی‌شده‌های من', fn: schedList },
    ]);
  }
  function schedNew(key) {
    const ovl = el('div', 'stComp x7'); ovl.style.background = '#16313b';
    const ta = el('textarea'); ta.placeholder = 'متن پیام…'; ta.maxLength = 1500; ta.dir = 'auto';
    const dt = el('input'); dt.type = 'datetime-local'; dt.className = 'x7dt';
    const pad = (n) => String(n).padStart(2, '0'), loc = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    const setIn = (ms) => { dt.value = loc(new Date(Date.now() + ms)); };
    const tom9 = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); dt.value = loc(d); };
    setIn(3600e3);
    const row = el('div', 'stCols x7chips');
    [['۱ ساعت دیگر', () => setIn(3600e3)], ['امشب ۲۱', () => { const d = new Date(); d.setHours(21, 0, 0, 0); if (d < Date.now()) d.setDate(d.getDate() + 1); dt.value = loc(d); }], ['فردا ۹ صبح', tom9], ['یک هفته دیگر', () => setIn(7 * 864e5)]].forEach(([l, f]) => { const b = el('button', '', l); b.type = 'button'; b.onclick = f; row.append(b); });
    const go = btn('⏰ زمان‌بندی کن', async () => {
      const text = ta.value.trim(); if (!text) return toast('متن خالی است');
      const at = new Date(dt.value).getTime(); if (!at || at < Date.now() + 30e3) return toast('زمان باید حداقل ۳۰ ثانیه بعد باشد');
      const r = await sendMessage(key, { t: text }, { at }); if (!r) return;
      await scLoad(); const ent = { id: r.id, ids: r.ids, key, title: titleOf(key), text, at, shown: false, ok: false }; SC.push(ent); await scSave(); ovl.remove(); toast('✅ زمان‌بندی شد: ' + fmtAt(at));
      setTimeout(() => { if (!ent.ok && SC.includes(ent)) toast('⚠️ سرور هنوز تأیید نکرده؛ اگر ادامه یافت، Kelid را روی گوشی سرور به‌روز کن'); }, 8000);
    });
    const x = el('button', 'stX', '✕'); x.onclick = () => ovl.remove();
    ovl.append(x, el('p', 'nfT', 'پیام برای «' + titleOf(key) + '»'), ta, dt, row, go); document.body.append(ovl); ta.focus();
    ovl.querySelector('.x7dt').style.cssText = 'padding:12px;border-radius:12px;border:0;font-size:16px;text-align:center';
  }
  async function schedList() {
    await scLoad(); const list = SC.filter((e) => !e.shown).sort((a, b) => a.at - b.at);
    if (!list.length) return toast('پیام زمان‌بندی‌شده‌ای نداری');
    const info = await new Promise((res) => { INFOCB = res; wsSend({ type: 'sched_list' }); setTimeout(() => res(null), 3500); }); INFOCB = null;
    const onSrv = info ? new Set(info.items.map((i) => i[0])) : null;
    const head = info ? '🖥️ سرور ' + N(info.items.length) + ' پیام نگه داشته؛ اختلاف ساعت گوشی و سرور: ' + N(Math.round(Date.now() / 1000 - info.now)) + ' ثانیه' : '⚠️ سرور به درخواست جواب نداد (احتمالاً نسخهٔ قدیمی)';
    openSheet(head, list.map((e) => ({
      label: (onSrv ? (e.ids.every((i) => onSrv.has(i)) ? '✅ ' : '❌ روی سرور نیست ') : '❔ ') + '⏰ ' + fmtAt(e.at) + ' ← ' + e.title + ': ' + e.text.slice(0, 40),
      fn: async () => { if (!(await ask('این پیام زمان‌بندی‌شده لغو شود؟', { ok: 'لغو پیام' }))) return; wsSend({ type: 'sched_del', ids: e.ids }); SC = SC.filter((z) => z !== e); await scSave(); toast('لغو شد'); },
    })));
  }

  /* ================= سوال روز ================= */
  const QS = ['اگر فردا یک میلیون یورو به حسابت بریزند اولین کارت چیست؟', 'بهترین خاطرهٔ کودکی‌ات چیست؟', 'اگر می‌توانستی فقط یک غذا تا آخر عمر بخوری، کدام؟', 'کدام کشور را دوست داری حتماً ببینی و چرا؟', 'یک عادت کوچک که زندگی‌ات را بهتر کرده چیست؟', 'اگر یک ابرقدرت داشتی چه بود؟', 'آخرین فیلم یا سریالی که واقعاً دوستش داشتی؟', 'چه آهنگی این روزها زیاد گوش می‌دهی؟', 'یک مهارت که دوست داری یاد بگیری؟', 'بهترین توصیه‌ای که تا حالا شنیدی چه بود؟', 'اگر می‌توانستی با یک آدم تاریخی شام بخوری، چه کسی؟', 'کدام را ترجیح می‌دهی: کوه یا دریا؟ چرا؟', 'یک چیز ساده که حال تو را خوب می‌کند؟', 'آخرین باری که از ته دل خندیدی کی بود؟', 'اگر می‌توانستی به ده سال پیش پیام بدهی، چه می‌نوشتی؟', 'چه کاری هست که همیشه به تعویق می‌اندازی؟', 'خانهٔ رویاهایت کجاست و چه شکلی است؟', 'یک کتاب یا فیلم که زندگی‌ات را تغییر داد؟', 'اگر یک روز نامرئی بودی چه می‌کردی؟', 'بهترین سفری که رفتی کدام بود؟', 'چه صدایی آرامت می‌کند؟ (باران، دریا، موسیقی…)', 'اگر شغلت را عوض می‌کردی، چه کاره می‌شدی؟', 'یک غذای مادرانه/پدرانه که هیچ‌وقت فراموش نمی‌کنی؟', 'سه کلمه که خودت را توصیف کند؟', 'کدام فصل را بیشتر دوست داری؟', 'اگر فردا تعطیل مطلق باشد، چه برنامه‌ای داری؟', 'چه چیزی تو را سریع عصبانی می‌کند؟', 'چه چیزی تو را سریع خوشحال می‌کند؟', 'اگر حیوان بودی، چه حیوانی؟', 'یک ترس کوچک و خنده‌دار که داری؟', 'بهترین هدیه‌ای که گرفتی؟', 'بهترین هدیه‌ای که دادی؟', 'صبح‌ها چای می‌خوری یا قهوه؟', 'اگر می‌توانستی یک زبان را فوراً بلد شوی، کدام؟', 'چه چیزی در این هفته بهت انرژی داد؟', 'کدام شهر دلت را برده؟', 'یک دروغ بی‌ضرر که همه می‌گویند؟', 'اگر می‌شد زمان را به عقب برد، کدام روز را دوباره زندگی می‌کردی؟', 'چه چیزی را بدون فکر دور می‌ریزی و بعد پشیمان می‌شوی؟', 'جملهٔ مورد علاقه‌ات چیست؟', 'اگر یک روز رئیس جمهور بودی، اولین قانونت؟', 'یک تصمیم سخت که بعداً فهمیدی درست بود؟', 'یک چیز که کاش همه از آن خبر داشتند؟', 'در یک جزیرهٔ دور افتاده چه سه چیزی می‌بردی؟', 'بهترین بازی کودکی‌ات؟', 'اگر لازم بود یک روز بدون گوشی بگذرانی، چه می‌کردی؟', 'یک آرزوی کوچک که این ماه برآورده می‌شود؟', 'کدام را ترجیح می‌دهی: همیشه یک ساعت زود برسی یا یک ساعت دیر؟', 'شبیه‌ترین شخصیت کارتونی به خودت؟', 'عجیب‌ترین غذایی که خوردی؟', 'یک کار که برای اولین بار این سال انجام دادی؟', 'اگر پول مسئله نبود، فردا کجا بودی؟', 'اولین چیزی که صبح‌ها نگاه می‌کنی؟', 'یک چیز که از بزرگ‌ترها یاد گرفتی؟', 'یک چیز که از بچه‌ها یاد گرفتی؟', 'خوشمزه‌ترین دسر دنیا؟', 'بهترین بوی دنیا برای تو؟', 'اگر می‌توانستی یک اختراع را از بین ببری، کدام؟', 'کدام شخصیت واقعی یا خیالی را الگوی خود می‌دانی؟', 'یک چیز که باعث افتخارت است؟', 'یک هدف برای سال آینده؟', 'اگر یک روز دیگر را می‌توانستی دو بار زندگی کنی؟', 'تا حالا چه کاری کرده‌ای که کسی باور نمی‌کند؟', 'بهترین دوستت چه ویژگی‌ای دارد؟', 'اگر فقط یک اپ در گوشی‌ات می‌ماند کدام؟'];
  const dayIdx = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
  function qotd(key) {
    let i = dayIdx() % QS.length, q = QS[i];
    const ovl = el('div', 'stComp x7'); ovl.style.background = 'linear-gradient(160deg,#42275a,#734b6d)';
    const x = el('button', 'stX', '✕'); x.onclick = () => ovl.remove();
    const big = el('div', 'x7q', q), lab = el('p', 'nfS', 'سوال امروز · ' + fmtAt(Date.now()).split('،')[0]);
    const row = el('div', 'x7row');
    row.append(btn('🎲 سوال دیگر', () => { i = (i + 1 + Math.floor(Math.random() * (QS.length - 1))) % QS.length; q = QS[i]; big.textContent = q; lab.textContent = 'سوال تصادفی'; }, 'ghost'),
      btn('✍️ سوال خودم', async () => { const v = await ask('سوالت را بنویس', { input: true, ok: 'تأیید' }); if (v) { q = v.trim().slice(0, 300); big.textContent = q; lab.textContent = 'سوال شخصی'; } }, 'ghost'));
    const send = btn('📨 ارسال به «' + titleOf(key) + '»', async () => { await sendMessage(key, { t: '❓ سوال روز:\n' + q + '\n\n👇 جوابت را بنویس!' }); ovl.remove(); toast('سوال فرستاده شد'); });
    ovl.append(x, lab, big, row, send); document.body.append(ovl);
  }

  /* ================= چالش ۶۰ ثانیه‌ای ================= */
  const MODES = { math: { name: '🧮 محاسبهٔ سریع', secs: 60 }, stroop: { name: '🎨 رنگ را بزن، نه کلمه را', secs: 60 }, tap: { name: '👆 ضربهٔ تند', secs: 20 } };
  const COL = [['قرمز', '#e53935'], ['آبی', '#1e88e5'], ['سبز', '#43a047'], ['زرد', '#fdd835']];
  const mulberry = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  let CH = null, cov = null, ctick = 0;
  const cbc = (body) => { if (!CH) return; for (const p of CH.players) if (p !== S.me) sendCtl(p, { k: 'ch', sid: CH.sid, ...body }); };
  const chToHost = (body) => { if (CH.host === S.me) return chCtl({ from: S.me }, { k: 'ch', sid: CH.sid, ...body }); sendCtl(CH.host, { k: 'ch', sid: CH.sid, ...body }); };
  function chOpen() { if (!cov) { cov = el('div'); cov.id = 'nfv'; cov.className = 'chv'; document.body.append(cov); } cov.hidden = false; document.body.classList.add('nfOpen'); chRender(); }
  function chClose(send = true) { clearInterval(ctick); if (CH && send && CH.host === S.me && CH.stage !== 'end') cbc({ t: 'quit' }); if (cov) { cov.hidden = true; cov.textContent = ''; } document.body.classList.remove('nfOpen'); CH = null; }
  function challenge(key) {
    if (!key || isBot(key) || isNotes(key)) return toast('این چالش فقط در گفتگو با آدم‌ها یا گروه است');
    if (CH) return chOpen();
    const members = [S.me, ...recipients(key)]; if (members.length < 2) return toast('کسی برای چالش نیست');
    CH = { sid: rid(), gk: key, host: S.me, title: titleOf(key), mode: 'math', invited: members, players: [S.me], stage: 'lobby', res: {} }; chOpen();
  }
  function chCtl(d, b) {
    if (b.k !== 'ch') return;
    if (b.t === 'inv') { if (CH) return; if (!findC(d.from) && !(b.gk && findC(b.gk))) return; if (!MODES[b.mode]) return; CH = { sid: String(b.sid), gk: b.gk || d.from, host: d.from, title: String(b.title || '').slice(0, 60), mode: b.mode, players: [d.from], stage: 'invited', res: {} }; try { if (document.visibilityState !== 'visible') notify(d.from, { body: '⚡ دعوت به چالش ' + MODES[b.mode].name }); } catch {} return chOpen(); }
    if (!CH || b.sid !== CH.sid) return;
    switch (b.t) {
      case 'join': if (CH.host !== S.me || !CH.invited.includes(d.from) || CH.players.includes(d.from)) return; CH.players.push(d.from); cbc({ t: 'lob', players: CH.players }); chRender(); break;
      case 'lob': if (d.from !== CH.host) return; CH.players = b.players.map(String); chRender(); break;
      case 'quit': if (d.from !== CH.host) return; toast('میزبان چالش را بست'); chClose(false); break;
      case 'go': if (d.from !== CH.host) return; CH.seed = b.seed | 0; chPlay(); break;
      case 'res': if (CH.host !== S.me || !CH.players.includes(d.from)) return; CH.res[d.from] = Math.max(-999, Math.min(9999, b.score | 0)); if (CH.players.every((p) => p in CH.res)) chFinish(); break;
      case 'fin': if (d.from !== CH.host) return; CH.res = b.res; CH.stage = 'end'; clearInterval(ctick); chRender(); break;
    }
  }
  function chFinish() { if (CH.stage === 'end') return; clearTimeout(CH.wt); CH.stage = 'end'; cbc({ t: 'fin', res: CH.res }); clearInterval(ctick); chRender(); }
  function chPlay() {
    const m = MODES[CH.mode], rnd = mulberry(CH.seed); CH.stage = 'play'; CH.score = 0; CH.endAt = Date.now() + m.secs * 1000 + 3000; CH.startAt = Date.now() + 3000; CH.rnd = rnd; CH.done = false; chRender();
    clearInterval(ctick); ctick = setInterval(() => {
      if (!CH || CH.stage !== 'play') return clearInterval(ctick); const now = Date.now();
      if (now < CH.startAt) { const e = cov.querySelector('.chCnt'); if (e) e.textContent = N(Math.ceil((CH.startAt - now) / 1000)); return; }
      if (!CH.started) { CH.started = true; chRound(); }
      const left = Math.max(0, CH.endAt - now), t = cov.querySelector('.nfTime'), bar = cov.querySelector('.nfBar i');
      if (t) t.textContent = N(Math.ceil(left / 1000)); if (bar) bar.style.width = (left / (m.secs * 1000)) * 100 + '%';
      const sc = cov.querySelector('.chSc'); if (sc) sc.textContent = N(CH.score);
      if (left <= 0 && !CH.done) { CH.done = true; clearInterval(ctick); chToHost({ t: 'res', score: CH.score }); CH.stage = 'wait2'; chRender(); if (CH.host === S.me) { CH.wt = setTimeout(chFinish, 12000); } }
    }, 200);
  }
  function chRound() {
    const area = cov.querySelector('.chArea'); if (!area || !CH || CH.stage !== 'play') return; area.textContent = ''; const r = CH.rnd;
    if (CH.mode === 'tap') { const b = el('button', 'chTap', '👆'); b.type = 'button'; b.onpointerdown = (e) => { e.preventDefault(); CH.score++; b.classList.add('p'); setTimeout(() => b.classList.remove('p'), 60); }; area.append(b); return; }
    if (CH.mode === 'math') {
      const op = ['+', '−', '×'][Math.floor(r() * 3)]; let a = 2 + Math.floor(r() * (op === '×' ? 11 : 50)), b2 = 2 + Math.floor(r() * (op === '×' ? 11 : 50)); if (op === '−' && b2 > a) [a, b2] = [b2, a];
      const ans = op === '+' ? a + b2 : op === '−' ? a - b2 : a * b2; const opts = new Set([ans]); while (opts.size < 4) { const d = Math.floor(r() * 9) - 4 || 5; opts.add(Math.max(0, ans + d * (op === '×' ? 1 + Math.floor(r() * 3) : 1))); }
      const arr = [...opts].sort(() => r() - 0.5); area.append(el('div', 'chQ', N(a) + ' ' + op + ' ' + N(b2) + ' = ؟'));
      const g = el('div', 'chOpts'); arr.forEach((v) => { const o = el('button', '', N(v)); o.type = 'button'; o.onclick = () => { CH.score += v === ans ? 1 : -1; chRound(); }; g.append(o); }); area.append(g);
    } else {
      const w = COL[Math.floor(r() * 4)], ink = COL[Math.floor(r() * 4)]; const q = el('div', 'chQ', w[0]); q.style.color = ink[1]; area.append(el('p', 'nfS', 'رنگِ نوشته را بزن (نه معنی کلمه)'), q);
      const g = el('div', 'chOpts'); COL.slice().sort(() => r() - 0.5).forEach((c) => { const o = el('button', '', ''); o.type = 'button'; o.style.background = c[1]; o.setAttribute('aria-label', c[0]); o.onclick = () => { CH.score += c === ink ? 1 : -1; chRound(); }; g.append(o); }); area.append(g);
    }
  }
  function chRender() {
    if (!cov || !CH) return; cov.textContent = ''; const box = el('div', 'nfBox'); cov.append(box);
    const hd = el('div', 'nfHd'); const x = el('button', 'stX', '✕'); x.type = 'button'; x.onclick = async () => { if (CH.stage === 'end' || CH.stage === 'invited' || await ask('از چالش خارج می‌شوی؟', { ok: 'خروج' })) chClose(true); }; hd.append(el('b', '', '⚡ چالش'), el('small', '', CH.title), x); box.append(hd);
    const st = CH.stage;
    if (st === 'lobby') {
      box.append(el('p', 'nfT', 'نوع چالش')); const chips = el('div', 'nfChips'); Object.entries(MODES).forEach(([k, m]) => { const c = el('button', CH.mode === k ? 'on' : '', m.name + ' (' + N(m.secs) + ' ثانیه)'); c.type = 'button'; c.onclick = () => { CH.mode = k; chRender(); }; chips.append(c); }); box.append(chips);
      box.append(el('p', 'nfS', 'همه سؤال‌های یکسان می‌گیرند؛ هر که امتیاز بیشتری بگیرد برنده است.'));
      box.append(btn('📨 ارسال دعوت', () => { CH.stage = 'wait'; for (const p of CH.invited) if (p !== S.me) sendCtl(p, { k: 'ch', sid: CH.sid, t: 'inv', gk: isGroup(CH.gk) ? CH.gk : '', title: CH.title, mode: CH.mode }); try { sendMessage(CH.gk, { t: '⚡ چالش ' + MODES[CH.mode].name + ' شروع شد! اگر اپ باز است پنجرهٔ پیوستن را ببین.' }); } catch {} chRender(); }));
    } else if (st === 'invited') {
      box.append(el('div', 'nfBig', '⚡'), el('p', 'nfT', titleOf(CH.host) + ' تو را به چالش دعوت کرده'), el('p', 'nfS', MODES[CH.mode].name + ' · ' + N(MODES[CH.mode].secs) + ' ثانیه'));
      box.append(btn('✅ می‌آیم', () => { CH.stage = 'joined'; sendCtl(CH.host, { k: 'ch', sid: CH.sid, t: 'join' }); chRender(); }), btn('نه', () => chClose(false), 'ghost'));
    } else if (st === 'wait' || st === 'joined') {
      box.append(el('p', 'nfT', st === 'wait' ? 'در انتظار پیوستن بازیکن‌ها…' : 'منتظر شروع…')); const pl = el('div', 'nfPl'); CH.players.forEach((p) => pl.append(el('span', '', (p === CH.host ? '👑 ' : '') + (p === S.me ? 'من' : titleOf(p))))); box.append(pl);
      if (CH.host === S.me) box.append(btn('▶️ شروع (' + N(CH.players.length) + ' نفر)', () => { if (CH.players.length < 2) return toast('هنوز کسی نپیوسته'); CH.seed = (Math.random() * 2 ** 31) | 0; cbc({ t: 'go', seed: CH.seed }); chPlay(); }));
    } else if (st === 'play') {
      const top = el('div', 'nfTop'); top.append(el('div', 'nfLetS chSc', '۰'), el('div', 'nfTime', N(MODES[CH.mode].secs)), el('div', 'chCnt', '۳')); box.append(top);
      const bar = el('div', 'nfBar'); bar.append(el('i')); box.append(bar); box.append(el('div', 'chArea'));
    } else if (st === 'wait2') {
      box.append(el('div', 'nfBig', '⏳'), el('p', 'nfT', 'منتظر بقیه…'), el('p', 'nfS', 'امتیاز تو: ' + N(CH.score || 0)));
    } else if (st === 'end') {
      box.append(el('div', 'nfBig', '🏆'), el('p', 'nfT', 'نتیجهٔ چالش')); const tb = el('div', 'nfRank');
      Object.entries(CH.res).sort((a, b) => b[1] - a[1]).forEach(([p, s], i) => { const r = el('div', 'nfRow' + (i === 0 ? ' win' : '')); r.append(el('span', '', (['🥇', '🥈', '🥉'][i] || N(i + 1)) + ' ' + (p === S.me ? 'من' : titleOf(p))), el('b', '', N(s))); tb.append(r); }); box.append(tb);
      box.append(btn('بستن', () => chClose(false)));
      if (CH.host === S.me) box.append(btn('📨 ارسال نتیجه در چت', () => { const o = Object.entries(CH.res).sort((a, b) => b[1] - a[1]); sendMessage(CH.gk, { t: '⚡ نتیجهٔ چالش ' + MODES[CH.mode].name + ':\n' + o.map(([p, s], i) => (['🥇', '🥈', '🥉'][i] || (i + 1) + '.') + ' ' + p + ': ' + s).join('\n') }); toast('ارسال شد'); }, 'ghost'));
    }
  }

  document.addEventListener('visibilitychange', () => { if (!document.hidden) scDue().catch(() => {}); });
  setInterval(() => { scDue().catch(() => {}); }, 20000); setTimeout(() => scDue().catch(() => {}), 4000);
  const addSched = async (ent) => { await scLoad(); SC.push(ent); await scSave(); };
  const cancelSched = async (ids) => { await scLoad(); const set = new Set(ids); wsSend({ type: 'sched_del', ids }); SC = SC.filter((z) => !z.ids.some((i) => set.has(i))); await scSave(); };
  return { addSched, cancelSched, schedMenu, qotd, challenge, chCtl, onWs, scDue, chClose, chOpen: () => !!(cov && !cov.hidden) };
})();
window.XT7 = XT7;
