/* ext9: مجموعهٔ بازی‌های گروهی — میزبان داور است؛ همهٔ پیام‌ها ctl رمزنگاری‌شده‌اند (k:'pg') */
const XT9 = (() => {
  const D = window.PGD || {};
  let G = null, ov = null, fab = null, tm = 0, tick = 0;
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const N = (n) => Number(n).toLocaleString(LOC());
  const rid = () => [...crypto.getRandomValues(new Uint8Array(6))].map((x) => x.toString(36).padStart(2, '0')).join('').slice(0, 10);
  const btn = (txt, fn, cls) => { const b = el('button', cls || 'primary', txt); b.type = 'button'; b.onclick = fn; return b; };
  const nm = (p) => (p === S.me ? 'من' : titleOf(p));
  const P = (p) => '⟦' + p + '⟧';
  const fmt = (s) => String(s).replace(/⟦(.+?)⟧/g, (_, p) => nm(p));
  const rnd = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = (a, n) => shuffle(a).slice(0, n);
  const norm = (s) => String(s || '').toLowerCase().replace(/[\u064B-\u065F\u200c\u200d\s.,!?؟،:;"'«»()\-_]/g, '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/آ/g, 'ا').replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const ROUNDS = () => window.__pgRounds || 0;

  const bc = (body) => { if (!G) return; for (const p of G.players) if (p !== S.me) sendCtl(p, { k: 'pg', sid: G.sid, ...body }); };
  const toHost = (body) => { if (!G) return; if (G.host === S.me) return recv({ from: S.me }, { k: 'pg', sid: G.sid, ...body }); sendCtl(G.host, { k: 'pg', sid: G.sid, ...body }); };
  const all = (body) => { bc(body); recv({ from: S.me }, { k: 'pg', sid: G.sid, ...body }); };

  /* ---------- فهرست بازی‌ها ---------- */
  const ch = (prompt, opts, rule, o) => ({ kind: 'choice', prompt, opts, rule, secs: 25, ...o });
  const cnt = (n) => ROUNDS() || n;
  const GAMES = [
    { id: 'quiz', ico: '🧠', name: 'کوییز دانستنی‌ها', min: 2, d: 'سؤال چهارگزینه‌ای؛ هر پاسخ درست ۱۰ امتیاز.', mk: () => pick(D.quiz, cnt(8)).map((q) => { const o = shuffle(q[1].map((t, i) => [t, i === q[2]])); return ch(q[0], o.map((x) => x[0]), 'correct', { ci: o.findIndex((x) => x[1]) }); }) },
    { id: 'caps', ico: '🌍', name: 'پایتخت‌ها', min: 2, d: 'پایتخت کشور را حدس بزن.', mk: () => pick(D.caps, cnt(8)).map(([c, cap]) => { const o = shuffle([cap, ...pick(D.caps.filter((x) => x[1] !== cap).map((x) => x[1]), 3)]); return ch('پایتخت «' + c + '» کجاست؟', o, 'correct', { ci: o.indexOf(cap) }); }) },
    { id: 'prov', ico: '📜', name: 'ضرب‌المثل کامل کن', min: 2, d: 'ادامهٔ ضرب‌المثل را پیدا کن.', mk: () => pick(D.proverb, cnt(8)).map((q) => { const o = shuffle(q[1].map((t, i) => [t, i === q[2]])); return ch(q[0], o.map((x) => x[0]), 'correct', { ci: o.findIndex((x) => x[1]) }); }) },
    { id: 'tf', ico: '✅', name: 'درست یا غلط', min: 2, d: 'جملهٔ درست را از غلط تشخیص بده.', mk: () => pick(D.tf, cnt(8)).map((q) => ch(q[0], ['✅ درست', '❌ غلط'], 'correct', { ci: q[1] ? 0 : 1, secs: 15 })) },
    { id: 'wyr', ico: '🤔', name: 'ترجیح می‌دی؟', min: 2, d: 'هرکس با اکثریت هم‌نظر باشد امتیاز می‌گیرد.', mk: () => pick(D.wyr, cnt(8)).map((q) => ch('ترجیح می‌دی…', q, 'majority')) },
    { id: 'rare', ico: '🦄', name: 'کمیاب‌ترین انتخاب', min: 3, d: 'هرکس انتخابش از همه کمیاب‌تر باشد برنده است.', mk: () => [ch('یک عدد انتخاب کن؛ کمیاب‌ترین عدد می‌برد!', ['۱', '۲', '۳', '۴', '۵'], 'minority'), ch('یک رنگ انتخاب کن؛ کمیاب‌ترین می‌برد!', ['🔴 قرمز', '🔵 آبی', '🟢 سبز', '🟡 زرد', '🟣 بنفش'], 'minority'), ch('یک میوه انتخاب کن؛ کمیاب‌ترین می‌برد!', ['🍎 سیب', '🍌 موز', '🍊 پرتقال', '🍉 هندوانه', '🍇 انگور'], 'minority'), ch('یک حیوان انتخاب کن؛ کمیاب‌ترین می‌برد!', ['🐱 گربه', '🐶 سگ', '🐴 اسب', '🐢 لاک‌پشت', '🦁 شیر'], 'minority'), ch('یک عدد انتخاب کن؛ کمیاب‌ترین عدد می‌برد!', ['۱', '۲', '۳', '۴', '۵'], 'minority')] },
    { id: 'who', ico: '🗳️', name: 'کی بیشتر…؟', min: 3, d: 'به یکی از اعضا رأی بده؛ بیشترین رأی برنده است.', mk: (pl) => pick(D.who, cnt(8)).map((q) => ({ kind: 'people', prompt: q, opts: pl, rule: 'most', secs: 25 })) },
    { id: 'never', ico: '🙈', name: 'من تا حالا هرگز…', min: 2, d: 'همه پاسخ می‌دهند؛ ببینید چند نفر کرده‌اند (بدون امتیاز).', mk: () => pick(D.never, cnt(8)).map((q) => ch('تا حالا… ' + q + '؟', ['🙋 آره، کرده‌ام', '🙅 نه، هرگز'], 'none', { secs: 15 })) },
    { id: 'td', ico: '🔥', name: 'حقیقت یا جرئت', min: 2, d: 'کارت حقیقت یا جرئت برای یک نفر. میزبان کارت بعدی را می‌دهد.', mk: (pl) => { const out = []; const ps = shuffle(pl); const n = cnt(10); for (let i = 0; i < n; i++) { const t = i % 2 === 0 ? 'truth' : 'dare'; out.push({ kind: 'card', label: t === 'truth' ? '🗣️ حقیقت' : '😈 جرئت', prompt: (t === 'truth' ? pick(D.truth, 1)[0] : pick(D.dare, 1)[0]), who: ps[i % ps.length], rule: 'card' }); } return out; } },
    { id: 'fill', ico: '✍️', name: 'جملهٔ ناتمام', min: 3, d: 'جمله را بامزه کامل کن، بعد به بهترین پاسخ رأی بده.', mk: () => pick(D.fill, cnt(5)).map((q) => ({ kind: 'text', prompt: q, rule: 'fill', secs: 60, vote: true })) },
    { id: 'meld', ico: '🧩', name: 'هم‌فکری', min: 3, d: 'هرچه کلمه‌هایتان بیشتر یکی باشد، امتیاز بیشتر.', mk: () => pick(D.meld, cnt(7)).map((q) => ({ kind: 'text', prompt: q + ' (فقط یک کلمه)', rule: 'meld', secs: 25 })) },
    { id: 'riddle', ico: '❓', name: 'چیستان', min: 2, d: 'جواب را تایپ کن؛ سریع‌ترین پاسخ درست بیشترین امتیاز را دارد.', mk: () => pick(D.riddle, cnt(6)).map((q) => ({ kind: 'text', prompt: q[0], rule: 'ans', acc: q[1].map(norm), show: q[1][0], secs: 40 })) },
    { id: 'num', ico: '🔢', name: 'حدس عدد', min: 2, d: 'نزدیک‌ترین عدد به جواب برنده است.', mk: () => pick(D.num, cnt(6)).map((q) => ({ kind: 'number', prompt: q[0], rule: 'num', target: q[1], secs: 30 })) },
    { id: 'bluff', ico: '🎭', name: 'بلوف؛ معنی کلمه', min: 3, d: 'برای کلمهٔ نادر یک معنی قابل‌باور بنویس؛ بعد معنی درست را پیدا کن.', mk: () => pick(D.bluff, cnt(4)).map((q) => ({ kind: 'text', prompt: 'معنی این کلمه چیست؟  «' + q[0] + '»\nیک معنی جعلی ولی قابل‌باور بنویس تا بقیه را گول بزنی.', rule: 'bluff', real: q[1], secs: 60, vote: true })) },
    { id: 'speed', ico: '⌨️', name: 'سرعت تایپ', min: 2, d: 'جمله را سریع و درست تایپ کن.', mk: () => pick(D.speed, cnt(5)).map((q) => ({ kind: 'speed', prompt: 'این جمله را دقیق و سریع تایپ کن:', text: q, rule: 'speed', secs: 40 })) },
    { id: 'mem', ico: '🧠', name: 'حافظهٔ تصویری', min: 2, d: 'ترتیب ایموجی‌ها را به خاطر بسپار و تکرار کن.', mk: () => [3, 4, 5, 6, 7].slice(0, ROUNDS() || 5).map((n) => ({ kind: 'seq', prompt: 'ترتیب را به خاطر بسپار!', seq: Array.from({ length: n }, () => D.mem[rnd(D.mem.length)]), rule: 'seq', secs: n * 1 + 18 })) },
    { id: 'react', ico: '⚡', name: 'واکنش سریع', min: 2, d: 'وقتی صفحه سبز شد اولین نفر بزن؛ زودتر بزنی حذف می‌شوی!', mk: () => Array.from({ length: cnt(5) }, () => ({ kind: 'react', prompt: 'صبر کن تا سبز شود…', wait: 2000 + rnd(4500), rule: 'react', secs: 14 })) },
    { id: 'rps', ico: '✊', name: 'سنگ‌کاغذ‌قیچی گروهی', min: 3, d: 'همه با هم؛ هر برد روی یک نفر ۵ امتیاز.', mk: () => Array.from({ length: cnt(5) }, () => ch('انتخاب کن!', ['✊ سنگ', '✋ کاغذ', '✌️ قیچی'], 'rps', { secs: 12 })) },
    { id: 'spy', ico: '🕵️', name: 'جاسوس', min: 3, d: 'یک نفر جاسوس است و مکان را نمی‌داند. با سؤال‌های هوشمندانه در چت او را پیدا کنید.', mk: (pl) => [(g) => spyDeal(g), (g) => ({ kind: 'people', prompt: '🕵️ به نظرت جاسوس کیست؟', opts: g.players, rule: 'spyvote', secs: 40, noSelf: true })] },
    { id: 'conf', ico: '🤫', name: 'اعتراف ناشناس', min: 3, d: 'همه ناشناس می‌نویسند؛ بعد حدس بزنید هر اعتراف مال کیست.', mk: () => [{ kind: 'text', prompt: pick(D.conf, 1)[0], rule: 'conf', secs: 70 }] },
    { id: 'tt', ico: '🤥', name: 'دو حقیقت و یک دروغ', min: 3, d: 'دو جملهٔ راست و یک دروغ دربارهٔ خودت بنویس؛ بقیه دروغ را پیدا می‌کنند.', mk: () => [{ kind: 'three', prompt: 'دو چیز راست و یک چیز دروغ دربارهٔ خودت بنویس و دروغ را مشخص کن.', rule: 'tt', secs: 90 }] },
  ];

  function spyDeal(g) {
    const loc = pick(D.spyLocs, 1)[0], spy = g.players[rnd(g.players.length)];
    g.spy = spy; g.loc = loc;
    for (const p of g.players) { const b = p === spy ? { t: 'sp', spy: true, locs: D.spyLocs } : { t: 'sp', loc }; if (p === S.me) recv({ from: S.me }, { k: 'pg', sid: g.sid, ...b }); else sendCtl(p, { k: 'pg', sid: g.sid, ...b }); }
    return { kind: 'spy', prompt: '🕵️ یکی از شما جاسوس است. بپرسید و جواب بدهید (در چت گروه) تا بفهمید کیست؛ جاسوس باید خودش را شبیه بقیه نشان دهد.', rule: 'spy', secs: 240 };
  }

  const PUB = ['kind', 'prompt', 'opts', 'secs', 'seq', 'text', 'wait', 'author', 'noSelf', 'label', 'who', 'vote'];
  const pv = (rd) => { const o = {}; PUB.forEach((k) => { if (rd[k] !== undefined) o[k] = rd[k]; }); return o; };

  /* ---------- ساخت و ورود ---------- */
  function build() {
    if (ov) return; ov = el('div'); ov.id = 'pgv'; ov.className = 'mfv'; ov.style.cssText = 'position:fixed;inset:0;z-index:30;overflow-y:auto;color:#fff;background:#10242e'; ov.hidden = true; document.body.append(ov);
    fab = el('button', 'mfFab', '🎲 بازگشت به بازی'); fab.type = 'button'; fab.hidden = true; fab.onclick = () => { fab.hidden = true; ov.hidden = false; document.body.classList.add('nfOpen'); render(); }; document.body.append(fab);
  }
  function open() { build(); ov.hidden = false; fab.hidden = true; document.body.classList.add('nfOpen'); render(); }
  function minimize() { if (!ov) return; ov.hidden = true; document.body.classList.remove('nfOpen'); if (G) fab.hidden = false; }
  function leave(send) { clearTimeout(tm); clearInterval(tick); if (G && send && G.host === S.me && G.stage !== 'over') bc({ t: 'quit' }); if (ov) { ov.hidden = true; ov.textContent = ''; } if (fab) fab.hidden = true; document.body.classList.remove('nfOpen'); G = null; }
  const confirmQuit = async () => { if (!G || ['over', 'invited'].includes(G.stage) || (await ask('از بازی خارج می‌شوی؟', { msg: G.host === S.me ? 'اگر میزبان خارج شود، بازی برای همه تمام می‌شود.' : 'بازی بدون تو ادامه پیدا می‌کند.', ok: 'خروج' }))) leave(true); };

  function menu(key) {
    if (!key || isBot(key) || isNotes(key)) return toast('بازی گروهی فقط در گروه یا گفتگو با آدم‌هاست');
    if (G) return open();
    const members = [S.me, ...recipients(key)];
    openSheet('🎲 بازی گروهی (' + N(members.length) + ' نفر در گفتگو)', GAMES.map((g) => ({ label: g.ico + ' ' + g.name + (g.min > members.length ? ' — حداقل ' + N(g.min) + ' نفر' : ''), fn: () => { if (g.min > members.length) return toast('این بازی حداقل ' + N(g.min) + ' نفر می‌خواهد'); create(key, g, members); } })));
  }
  function create(key, g, members) {
    G = { sid: rid(), gk: key, host: S.me, title: titleOf(key), invited: members, players: [S.me], stage: 'lobby', gid: g.id, gname: g.ico + ' ' + g.name, gd: g.d, min: g.min, sc: {}, n: 0, queue: [], born: Date.now(), acks: {} }; open();
  }
  function invite(again) {
    G.stage = 'wait'; G.acks = {}; for (const p of G.invited) if (p !== S.me) sendCtl(p, { k: 'pg', sid: G.sid, t: 'inv', gk: isGroup(G.gk) ? G.gk : '', title: G.title, host: S.me, gname: G.gname, gd: G.gd });
    if (!again) { try { sendMessage(G.gk, { t: '🎲 بازی گروهی: ' + G.gname + '\nپنجرهٔ پیوستن خودش باز می‌شود؛ اگر باز نشد اپ چت را کامل ببند و دوباره باز کن (باید نسخهٔ جدید باشد).' }); } catch {} } render();
  }
  function startGame() {
    const g = GAMES.find((x) => x.id === G.gid); if (G.players.length < g.min) return toast('حداقل ' + N(g.min) + ' نفر لازم است');
    G.players.forEach((p) => { G.sc[p] = 0; }); G.queue = g.mk(G.players.slice()); G.total = G.queue.length;
    all({ t: 'go', players: G.players }); hostNext();
  }

  /* ---------- منطق میزبان ---------- */
  function hostNext() {
    clearTimeout(tm); if (!G || G.host !== S.me) return;
    let rd = G.queue.shift(); if (typeof rd === 'function') rd = rd(G);
    if (!rd) return finish();
    G.n++; G.cur = { rd, ans: {}, ph: 1, t0: Date.now(), items: null };
    if (rd.kind === 'people' && rd.opts && rd.rule === 'spyvote') { /* همه */ }
    all({ t: 'r', n: G.n, total: G.total + (G.extra || 0), rd: pv(rd) });
    if (rd.kind !== 'card') tm = setTimeout(closeRound, (rd.secs || 30) * 1000 + 4000);
  }
  const expected = () => { const rd = G.cur.rd; if (rd.kind === 'card' || rd.kind === 'spy') return []; return G.players.filter((p) => p !== rd.author); };
  function onAnswer(from, b) {
    const c = G && G.cur; if (!c || b.n !== G.n || b.ph !== c.ph || G.stage !== 'round') return; if (!expected().includes(from) || c.ans[from] !== undefined) return;
    c.ans[from] = { v: b.v, t: Date.now() - c.t0 }; const left = expected().filter((p) => c.ans[p] === undefined).length;
    bc({ t: 'ac', n: G.n, c: expected().length - left, of: expected().length }); setAc(expected().length - left, expected().length);
    if (!left) { clearTimeout(tm); tm = setTimeout(closeRound, 700); }
  }
  function closeRound() {
    const c = G && G.cur; if (!c || G.stage !== 'round') return; clearTimeout(tm);
    if (c.ph === 1 && c.rd.vote) return startVote();
    resolve();
  }
  function startVote() {
    const c = G.cur, rd = c.rd; const items = [];
    for (const p of G.players) { const a = c.ans[p]; const t = a && String(a.v || '').trim().slice(0, 120); if (t) items.push({ a: p, text: t }); }
    if (rd.real) items.push({ a: '*', text: rd.real });
    if (items.length < 2) { c.items = []; c.ansP1 = c.ans; c.ans = {}; c.ph = 2; return resolve(); }
    c.items = shuffle(items); c.ph = 2; c.ans2 = {}; c.ans = c.ans || {}; const saved = c.ans; c.ansP1 = saved; c.ans = {};
    all({ t: 'vt', n: G.n, items: c.items.map((x) => x.text), secs: 40 }); tm = setTimeout(closeRound, 44000);
  }
  const add = (pts, p, v) => { pts[p] = (pts[p] || 0) + v; };
  const dist = (opts, picks) => opts.map((o, i) => (picks.filter((x) => x === i).length));
  function resolve() {
    const c = G.cur, rd = c.rd, pts = {}, rows = []; let head = '📊 نتیجه';
    const ans = c.ph === 2 ? c.ansP1 : c.ans; const val = (p) => (c.ans[p] ? c.ans[p].v : undefined);
    const ids = G.players;
    const chRows = () => { const picks = ids.map((p) => val(p)).filter((v) => v !== undefined); const d = dist(rd.opts, picks); rd.opts.forEach((o, i) => rows.push((rd.kind === 'people' ? P(o) : o) + ' ← ' + N(d[i]) + ' نفر' + (d[i] ? ' (' + ids.filter((p) => val(p) === i).map(P).join('، ') + ')' : ''))); return d; };
    try { switch (rd.rule) {
      case 'correct': { head = '✅ پاسخ درست: ' + rd.opts[rd.ci]; const ok = ids.filter((p) => val(p) === rd.ci); ok.sort((a, b) => c.ans[a].t - c.ans[b].t); ok.forEach((p, i) => add(pts, p, i === 0 ? 15 : 10)); rows.push(ok.length ? '🎯 درست: ' + ok.map(P).join('، ') : '😅 هیچ‌کس درست نگفت'); break; }
      case 'majority': { const d = chRows(); const mx = Math.max(...d); head = '🤝 اکثریت'; if (mx > 0) ids.filter((p) => val(p) !== undefined && d[val(p)] === mx).forEach((p) => add(pts, p, 10)); break; }
      case 'minority': { const d = chRows(); const pos = d.filter((x) => x > 0); const mn = pos.length ? Math.min(...pos) : 0; head = '🦄 کمیاب‌ترین'; if (mn) ids.filter((p) => val(p) !== undefined && d[val(p)] === mn).forEach((p) => add(pts, p, 10)); break; }
      case 'none': { chRows(); head = '📊 آمار'; break; }
      case 'most': { const d = chRows(); const mx = Math.max(...d); head = mx ? '🏆 بیشترین رأی: ' + rd.opts.filter((o, i) => d[i] === mx).map(P).join('، ') : 'کسی رأی نداد'; if (mx) rd.opts.forEach((o, i) => { if (d[i] === mx) add(pts, o, 10); }); break; }
      case 'spyvote': { const d = chRows(); const mx = Math.max(...d); const top = rd.opts.filter((o, i) => d[i] === mx && mx > 0); const caught = top.length === 1 && top[0] === G.spy; head = caught ? '🎉 جاسوس لو رفت!' : '😈 جاسوس فرار کرد!'; rows.push('🕵️ جاسوس: ' + P(G.spy) + ' — مکان: ' + G.loc); if (caught) ids.filter((p) => p !== G.spy).forEach((p) => add(pts, p, 10)); else add(pts, G.spy, 25); break; }
      case 'guess': { const a = rd.author; head = '🤫 این اعتراف مال ' + P(a) + ' بود'; let fooled = 0; ids.forEach((p) => { if (p === a || val(p) === undefined) return; if (rd.opts[val(p)] === a) add(pts, p, 10); else fooled++; }); add(pts, a, fooled * 5); rows.push(N(fooled) + ' نفر اشتباه حدس زدند'); break; }
      case 'tguess': { const a = rd.author; head = '🤥 دروغ این بود: «' + rd.opts[rd.ci] + '»'; let fooled = 0; ids.forEach((p) => { if (p === a || val(p) === undefined) return; if (val(p) === rd.ci) add(pts, p, 10); else fooled++; }); add(pts, a, fooled * 5); rows.push('نویسنده: ' + P(a) + ' — ' + N(fooled) + ' نفر گول خوردند'); break; }
      case 'rps': { const pk = ids.filter((p) => val(p) !== undefined); head = '✊✋✌️ نتیجه'; const beat = (x, y) => (x === 0 && y === 2) || (x === 1 && y === 0) || (x === 2 && y === 1); pk.forEach((p) => { pk.forEach((q) => { if (beat(val(p), val(q))) add(pts, p, 5); }); rows.push(P(p) + ' ← ' + rd.opts[val(p)]); }); break; }
      case 'ans': { head = '💡 جواب: ' + rd.show; const ok = ids.filter((p) => c.ans[p] && rd.acc.includes(norm(c.ans[p].v))); ok.sort((a, b) => c.ans[a].t - c.ans[b].t); ok.forEach((p, i) => add(pts, p, i === 0 ? 20 : 10)); rows.push(ok.length ? '🎯 درست: ' + ok.map(P).join('، ') : '😅 هیچ‌کس درست نگفت'); break; }
      case 'num': { head = '🎯 جواب: ' + N(rd.target); const g = ids.filter((p) => c.ans[p] && isFinite(parseFloat(c.ans[p].v))).map((p) => [p, parseFloat(c.ans[p].v)]); g.forEach(([p, v]) => rows.push(P(p) + ' ← ' + N(v))); if (g.length) { const best = Math.min(...g.map(([, v]) => Math.abs(v - rd.target))); g.forEach(([p, v]) => { if (Math.abs(v - rd.target) === best) add(pts, p, best === 0 ? 25 : 15); }); } break; }
      case 'speed': { head = '⌨️ نتیجه'; const ok = ids.filter((p) => c.ans[p] && c.ans[p].v && norm(c.ans[p].v.text) === norm(rd.text)).sort((a, b) => c.ans[a].v.ms - c.ans[b].v.ms); ok.forEach((p, i) => { add(pts, p, i === 0 ? 15 : i === 1 ? 10 : 5); rows.push((i + 1) + '. ' + P(p) + ' — ' + (c.ans[p].v.ms / 1000).toFixed(1) + ' ثانیه'); }); if (!ok.length) rows.push('هیچ‌کس درست تایپ نکرد'); break; }
      case 'react': { head = '⚡ واکنش'; const ok = ids.filter((p) => c.ans[p] && c.ans[p].v > 0).sort((a, b) => c.ans[a].v - c.ans[b].v); ok.forEach((p, i) => { add(pts, p, i === 0 ? 15 : i === 1 ? 10 : i === 2 ? 5 : 0); rows.push((i + 1) + '. ' + P(p) + ' — ' + Math.round(c.ans[p].v) + ' میلی‌ثانیه'); }); ids.filter((p) => c.ans[p] && c.ans[p].v < 0).forEach((p) => { add(pts, p, -5); rows.push('🚫 ' + P(p) + ' زودتر زد'); }); break; }
      case 'seq': { head = '🧠 ترتیب درست: ' + rd.seq.join(' '); const ok = ids.filter((p) => c.ans[p] && String(c.ans[p].v) === rd.seq.join('')).sort((a, b) => c.ans[a].t - c.ans[b].t); ok.forEach((p, i) => add(pts, p, i === 0 ? 15 : 10)); rows.push(ok.length ? '🎯 درست: ' + ok.map(P).join('، ') : '😅 هیچ‌کس درست نگفت'); break; }
      case 'meld': { head = '🧩 هم‌فکری'; const g = {}; ids.forEach((p) => { const a = c.ans[p]; if (a && norm(a.v)) (g[norm(a.v)] = g[norm(a.v)] || { w: String(a.v).trim().slice(0, 30), p: [] }).p.push(p); }); Object.values(g).sort((a, b) => b.p.length - a.p.length).forEach((x) => { rows.push('«' + x.w + '» ← ' + x.p.map(P).join('، ')); if (x.p.length > 1) x.p.forEach((p) => add(pts, p, (x.p.length - 1) * 10)); }); break; }
      case 'conf': { head = '🤫 اعترافات ثبت شد'; const writers = ids.filter((p) => c.ans[p] && String(c.ans[p].v || '').trim()); rows.push(N(writers.length) + ' اعتراف ناشناس آماده است؛ حالا حدس بزنید!'); const items = writers.map((p) => ({ p, t: String(c.ans[p].v).trim().slice(0, 140) })); shuffle(items).forEach((it) => G.queue.push({ kind: 'people', prompt: '🤫 این اعتراف مال کیست؟\n«' + it.t + '»', opts: ids.slice(), rule: 'guess', author: it.p, secs: 30, noSelf: true })); G.extra = (G.extra || 0) + items.length; break; }
      case 'tt': { head = '🤥 جمله‌ها ثبت شد'; const writers = ids.filter((p) => c.ans[p] && c.ans[p].v && Array.isArray(c.ans[p].v.s) && c.ans[p].v.s.length === 3 && c.ans[p].v.s.every((x) => String(x).trim()) && [0, 1, 2].includes(c.ans[p].v.lie)); rows.push(N(writers.length) + ' نفر نوشتند؛ حالا دروغ‌ها را پیدا کنید!'); shuffle(writers).forEach((p) => { const v = c.ans[p].v; const o = shuffle(v.s.map((t, i) => [String(t).trim().slice(0, 100), i === v.lie])); G.queue.push({ kind: 'choice', prompt: '🤥 کدام جملهٔ ' + P(p) + ' دروغ است؟', opts: o.map((x) => x[0]), ci: o.findIndex((x) => x[1]), rule: 'tguess', author: p, secs: 30 }); }); G.extra = (G.extra || 0) + writers.length; break; }
      case 'fill': case 'bluff': {
        head = rd.rule === 'bluff' ? '🎭 معنی درست: ' + rd.real : '🏆 نتیجهٔ رأی'; const votes = {}; c.items.forEach((it, i) => { votes[i] = []; });
        ids.forEach((p) => { const a = c.ans[p]; if (!a) return; const i = a.v; if (!Number.isInteger(i) || !c.items[i] || c.items[i].a === p) return; votes[i].push(p); });
        c.items.forEach((it, i) => { const vs = votes[i]; rows.push('«' + it.text + '» ← ' + (it.a === '*' ? '✅ معنی درست' : P(it.a)) + ' — ' + N(vs.length) + ' رأی'); if (it.a === '*') vs.forEach((p) => add(pts, p, 15)); else add(pts, it.a, vs.length * 10); });
        break; }
      case 'spy': return spyToVote();
      case 'card': break;
    } } catch (e) { console.warn('pg resolve', e); rows.push('⚠️ خطا در محاسبهٔ نتیجه'); }
    Object.entries(pts).forEach(([p, v]) => { if (p in G.sc) G.sc[p] += v; });
    if (typeof rd.onRes === 'function') rd.onRes(G, c.ans);
    G.stage = 'result'; all({ t: 'res', n: G.n, res: { head, rows, pts }, sc: G.sc });
    clearTimeout(tm); if (rd.kind !== 'card') tm = setTimeout(hostNext, 16000);
  }
  function spyToVote() { clearTimeout(tm); G.stage = 'result'; hostNext(); }
  function finish() { clearTimeout(tm); G.stage = 'over'; all({ t: 'over', sc: G.sc }); }

  /* ---------- دریافت پیام‌ها ---------- */
  function recv(d, b) {
    if (b.k !== 'pg') return;
    if (b.t === 'inv') { if (G && G.stage !== 'round' && G.stage !== 'result' && G.host !== S.me && G.stage !== 'wait' && G.stage !== 'lobby') { clearTimeout(tm); clearInterval(tick); G = null; } else if (G && G.sid !== String(b.sid) && Date.now() - (G.born || 0) > 20 * 60000 && G.host !== S.me) { G = null; } if (G) return; if (!findC(d.from) && !(b.gk && findC(b.gk))) return; G = { sid: String(b.sid), gk: b.gk || d.from, host: d.from, title: String(b.title || '').slice(0, 60), players: [d.from], stage: 'invited', gname: String(b.gname || '').slice(0, 60), gd: String(b.gd || '').slice(0, 200), sc: {}, n: 0, born: Date.now() }; sendCtl(d.from, { k: 'pg', sid: G.sid, t: 'ack' }); try { if (document.visibilityState !== 'visible') notify(d.from, { body: '🎲 دعوت به ' + G.gname }); } catch {} return open(); }
    if (!G || b.sid !== G.sid) return; const host = G.host === S.me, fromHost = d.from === G.host;
    switch (b.t) {
      case 'join': if (!host || !G.invited.includes(d.from) || G.players.includes(d.from) || G.stage !== 'wait') return; G.players.push(d.from); bc({ t: 'lob', players: G.players }); render(); break;
      case 'ack': if (!host) return; G.acks = G.acks || {}; G.acks[d.from] = 1; render(); break;
      case 'lob': if (!fromHost) return; G.players = b.players.map(String); render(); break;
      case 'quit': if (!fromHost) return; toast('میزبان بازی را بست'); leave(false); break;
      case 'go': if (!fromHost) return; G.players = b.players.map(String); G.players.forEach((p) => { G.sc[p] = 0; }); G.stage = 'round'; break;
      case 'r': if (!fromHost) return; G.n = b.n; G.total = b.total; G.rd = b.rd; G.ph = 1; G.stage = 'round'; G.answered = false; G.acN = 0; G.acOf = 0; G.res = null; G.items = null; G.mine = ''; G.dl = Date.now() + (b.rd.secs || 30) * 1000; render(); break;
      case 'vt': if (!fromHost || b.n !== G.n) return; G.ph = 2; G.items = b.items; G.answered = false; G.dl = Date.now() + (b.secs || 40) * 1000; render(); break;
      case 'a': if (host) onAnswer(d.from, b); break;
      case 'ac': if (!fromHost || b.n !== G.n) return; setAc(b.c, b.of); break;
      case 'sp': if (!fromHost) return; G.sp = b; break;
      case 'res': if (!fromHost || b.n !== G.n) return; G.res = b.res; G.sc = b.sc; G.stage = 'result'; render(); break;
      case 'over': if (!fromHost) return; G.sc = b.sc; G.stage = 'over'; render(); break;
    }
  }

  /* ---------- رابط ---------- */
  function setAc(c, of) { G.acN = c; G.acOf = of; const e = ov && ov.querySelector('.pgAc'); if (e) e.textContent = N(c) + ' از ' + N(of) + ' نفر پاسخ دادند'; }
  const hdr = () => { const h = el('div', 'nfHd'); const mn = el('button', 'stX', '🗨️'); mn.type = 'button'; mn.title = 'برو به چت'; mn.onclick = minimize; const x = el('button', 'stX', '✕'); x.type = 'button'; x.onclick = confirmQuit; h.append(el('b', '', G.gname || '🎲 بازی'), el('small', '', G.title), mn, x); return h; };
  const board = () => { const tb = el('div', 'nfRank'); Object.entries(G.sc).sort((a, b) => b[1] - a[1]).forEach(([p, s], i) => { const r = el('div', 'nfRow' + (i === 0 && s > 0 ? ' win' : '')); r.append(el('span', '', (i + 1) + '. ' + nm(p)), el('b', '', N(s))); tb.append(r); }); return tb; };
  function ansSend(v) { if (G.answered) return; G.answered = true; toHost({ t: 'a', n: G.n, ph: G.ph, v }); render(); }
  const tmEl = () => { const e = el('p', 'nfS pgTm'); return e; };
  function startTick() { clearInterval(tick); tick = setInterval(() => { const e = ov && ov.querySelector('.pgTm'); if (!e || !G || !G.dl) return; const s = Math.max(0, Math.ceil((G.dl - Date.now()) / 1000)); e.textContent = '⏱️ ' + N(s) + ' ثانیه'; }, 500); }

  function render() {
    if (!ov || !G || ov.hidden) { if (fab && G && !fab.hidden) fab.classList.add('pulse'); return; }
    ov.textContent = ''; const box = el('div', 'nfBox'); ov.append(box); box.append(hdr()); const st = G.stage, host = G.host === S.me;
    if (st === 'lobby') {
      box.append(el('p', 'nfT', G.gname), el('p', 'nfS', G.gd), btn('📨 ارسال دعوت', invite));
    } else if (st === 'invited') {
      box.append(el('div', 'nfBig', '🎲'), el('p', 'nfT', nm(G.host) + ' شما را به «' + G.gname + '» دعوت کرده'), el('p', 'nfS', G.gd), btn('✅ می‌آیم', () => { G.stage = 'joined'; sendCtl(G.host, { k: 'pg', sid: G.sid, t: 'join' }); render(); }), btn('نه', () => leave(false), 'ghost'));
    } else if (st === 'wait' || st === 'joined') {
      box.append(el('p', 'nfT', G.gname), el('p', 'nfS', st === 'wait' ? 'در انتظار پیوستن بازیکن‌ها…' : 'منتظر شروع از طرف میزبان…')); const pl = el('div', 'nfPl'); if (host && st === 'wait') G.invited.forEach((p) => pl.append(el('span', '', (p === G.host ? '👑 ' : G.players.includes(p) ? '✅ ' : (G.acks || {})[p] ? '📨 ' : '⏳ ') + nm(p)))); else G.players.forEach((p) => pl.append(el('span', '', (p === G.host ? '👑 ' : '') + nm(p)))); box.append(pl);
      if (host) { box.append(el('p', 'nfS', '✅ پیوسته · 📨 دعوت را دیده · ⏳ هنوز نرسیده (اپ او باید باز و به‌روز باشد)'), btn('▶️ شروع (' + N(G.players.length) + ' نفر)', startGame), btn('📨 ارسال دوبارهٔ دعوت', () => { const keep = G.players.slice(); invite(true); G.players = keep; toast('دعوت دوباره فرستاده شد'); }, 'ghost')); }
    } else if (st === 'round') {
      const rd = G.rd; if (!rd) return; box.append(el('p', 'nfS', 'مرحلهٔ ' + N(G.n) + ' از ' + N(G.total)));
      if (rd.label) box.append(el('div', 'nfBig', rd.label));
      const pr = el('p', 'nfT pgQ', fmt(G.ph === 2 ? (G.rd.prompt.startsWith('معنی') ? 'کدام معنی درست است؟' : 'به بهترین پاسخ رأی بده') : rd.prompt)); box.append(pr);
      if (rd.kind === 'card') { if (rd.who) box.append(el('p', 'nfT', '🎯 ' + nm(rd.who))); box.append(el('p', 'nfS', 'این کارت را اجرا کنید و در چت گروه بگویید؛ میزبان کارت بعدی را می‌دهد.')); if (host) box.append(btn('➡️ کارت بعدی', hostNext)); }
      else if (G.answered) { box.append(el('p', 'nfT', '✓ ثبت شد؛ منتظر بقیه…'), el('p', 'nfS pgAc', N(G.acN || 0) + ' از ' + N(G.acOf || G.players.length) + ' نفر پاسخ دادند'), tmEl()); }
      else if (rd.author === S.me) { box.append(el('p', 'nfT', 'این مال خودت است 😉 منتظر بقیه…'), tmEl()); }
      else UI(box, rd, host);
      if (rd.kind !== 'card') { if (!box.querySelector('.pgTm')) box.append(tmEl()); startTick(); }
      if (host && rd.kind !== 'card' && rd.kind !== 'spy') box.append(btn('⏭️ بستن مرحله', closeRound, 'ghost'));
    } else if (st === 'result') {
      const r = G.res || { head: '', rows: [], pts: {} }; box.append(el('p', 'nfT', fmt(r.head))); r.rows.forEach((x) => box.append(el('p', 'nfS pgRow', fmt(x))));
      const gains = Object.entries(r.pts || {}).filter(([, v]) => v).map(([p, v]) => nm(p) + ' ' + (v > 0 ? '+' : '') + N(v)); if (gains.length) box.append(el('p', 'mfInv', '⭐ ' + gains.join(' · ')));
      box.append(el('p', 'nfT', '🏅 امتیازها'), board());
      if (host) box.append(btn('➡️ ادامه', hostNext)); else box.append(el('p', 'nfS', 'منتظر ادامه از طرف میزبان…'));
    } else if (st === 'over') {
      const top = Object.entries(G.sc).sort((a, b) => b[1] - a[1])[0]; box.append(el('div', 'nfBig', '🏆'), el('p', 'nfT', top ? 'برنده: ' + nm(top[0]) : 'پایان بازی'), board(), btn('بستن', () => leave(false)));
      if (host) box.append(btn('📨 ارسال نتیجه در چت', () => { sendMessage(G.gk, { t: '🎲 نتیجهٔ ' + G.gname + ':\n' + Object.entries(G.sc).sort((a, b) => b[1] - a[1]).map(([p, s], i) => (i + 1) + '. ' + p + ' — ' + s).join('\n') }); toast('ارسال شد'); }, 'ghost'));
    }
  }

  function UI(box, rd, host) {
    const k = rd.kind;
    if (G.ph === 2) { const g = el('div', 'mfGrid pgList'); const mine = G.mine; G.items.forEach((t, i) => { const b = el('button', '', t); b.type = 'button'; if (mine && norm(t) === norm(mine)) { b.disabled = true; b.textContent = '✍️ ' + t + ' (مال تو)'; } b.onclick = () => ansSend(i); g.append(b); }); box.append(g); return; }
    if (k === 'choice' || k === 'people') {
      const g = el('div', 'mfGrid'); rd.opts.forEach((o, i) => { if (k === 'people' && rd.noSelf && o === S.me) return; const b = el('button', '', k === 'people' ? nm(o) : o); b.type = 'button'; b.onclick = () => ansSend(i); g.append(b); }); box.append(g);
      if (rd.author && rd.who && rd.who !== S.me) { /* two-truths: نویسنده مخفی می‌ماند */ }
    } else if (k === 'text' || k === 'number') {
      const inp = k === 'number' ? el('input', 'pgIn') : el('textarea', 'pgIn'); if (k === 'number') { inp.type = 'number'; inp.inputMode = 'decimal'; } else { inp.rows = 2; inp.maxLength = 120; } inp.placeholder = k === 'number' ? 'عدد…' : 'پاسخ…'; box.append(inp);
      box.append(btn('ارسال', () => { const v = inp.value.trim(); if (!v) return toast('چیزی بنویس'); if (rd.vote) G.mine = v; ansSend(v); })); setTimeout(() => inp.focus(), 100);
    } else if (k === 'speed') {
      box.append(el('p', 'pgBig', rd.text)); const inp = el('input', 'pgIn'); inp.placeholder = 'اینجا تایپ کن…'; inp.autocomplete = 'off'; box.append(inp); const t0 = Date.now(); const send = () => { const v = inp.value; if (!v.trim()) return; ansSend({ text: v, ms: Date.now() - t0 }); };
      inp.addEventListener('input', () => { if (norm(inp.value) === norm(rd.text)) send(); }); inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); }); box.append(btn('ارسال', send)); setTimeout(() => inp.focus(), 100);
    } else if (k === 'react') {
      const pad = el('div', 'pgReact', 'صبر کن…'); pad.style.background = '#c0392b'; box.append(pad); let go = 0, done = false; const tmr = setTimeout(() => { go = performance.now(); pad.style.background = '#27ae60'; pad.textContent = 'بزن!'; }, rd.wait);
      pad.onclick = () => { if (done) return; done = true; clearTimeout(tmr); if (!go) { pad.textContent = '🚫 زود زدی!'; ansSend(-1); } else ansSend(Math.max(1, Math.round(performance.now() - go))); };
    } else if (k === 'seq') {
      const show = el('p', 'pgBig', rd.seq.join(' ')); box.append(show); const got = []; const g = el('div', 'mfGrid'); g.style.display = 'none'; const out = el('p', 'pgBig', ''); box.append(out, g);
      (D.mem || []).forEach((e) => { const b = el('button', '', e); b.type = 'button'; b.onclick = () => { got.push(e); out.textContent = got.join(' '); if (got.length >= rd.seq.length) ansSend(got.join('')); }; g.append(b); });
      setTimeout(() => { if (!G || G.answered) return; show.textContent = '🙈 حالا تکرار کن:'; g.style.display = ''; }, rd.seq.length * 1000 + 800);
    } else if (k === 'three') {
      const ins = [0, 1, 2].map((i) => { const w = el('label', 'pgTT'); const r = el('input'); r.type = 'radio'; r.name = 'lie'; r.value = i; const t = el('input', 'pgIn'); t.placeholder = 'جملهٔ ' + N(i + 1); t.maxLength = 100; w.append(r, t); box.append(w); return { r, t }; });
      box.append(el('p', 'nfS', 'دایرهٔ کنار جملهٔ دروغ را انتخاب کن.')); box.append(btn('ارسال', () => { const s = ins.map((x) => x.t.value.trim()); const lie = ins.findIndex((x) => x.r.checked); if (s.some((x) => !x) || lie < 0) return toast('سه جمله بنویس و دروغ را مشخص کن'); ansSend({ s, lie }); }));
    } else if (k === 'spy') {
      const sp = G.sp; if (!sp) box.append(el('p', 'nfS', 'در حال دریافت نقش…')); else if (sp.spy) { box.append(el('div', 'nfBig', '🕵️'), el('p', 'nfT', 'تو جاسوسی!'), el('p', 'nfS', 'مکان را نمی‌دانی. از حرف بقیه بفهم و وانمود کن می‌دانی. مکان‌های ممکن: ' + sp.locs.join('، '))); } else { box.append(el('div', 'nfBig', '📍'), el('p', 'nfT', 'مکان: ' + sp.loc), el('p', 'nfS', 'جاسوس این را نمی‌داند. سؤال بپرس، ولی مکان را مستقیم نگو!')); }
      box.append(el('p', 'nfS', 'بحث را در چت گروه انجام دهید (با 🗨️ بالا).')); if (host) box.append(btn('🗳️ شروع رأی‌گیری', closeRound));
    }
  }
  return { menu, recv, leave, minimize, isOpen: () => !!(ov && !ov.hidden), games: () => GAMES.map((g) => g.id), _g: () => G, _ans: ansSend, _start: (key, id) => { const g = GAMES.find((x) => x.id === id); create(key, g, [S.me, ...recipients(key)]); }, _invite: () => invite(), _go: () => startGame(), _next: () => hostNext(), _close: () => closeRound() };
})();
window.XT9 = XT9;
