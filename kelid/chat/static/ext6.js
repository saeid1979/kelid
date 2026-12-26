/* ext6: بازی «اسم و فامیل» گروهی — میزبان داور و جمع‌کنندهٔ پاسخ‌هاست؛ همه از طریق پیام‌های کنترلی رمزنگاری‌شده بازی می‌کنند */
const XT6 = (() => {
  const LET = 'ابپتجچحخدرزسشطعفقکگلمنهوی'.split('');
  const CATS = ['اسم', 'فامیل', 'شهر', 'کشور', 'غذا', 'حیوان', 'میوه', 'رنگ', 'اشیا', 'گل و گیاه', 'شغل', 'ماشین'];
  const DEF = 7, GRACE = 5000;
  const ICO = { 'اسم': '🧑', 'فامیل': '👨‍👩‍👧', 'شهر': '🏙️', 'کشور': '🌍', 'غذا': '🍕', 'حیوان': '🦁', 'میوه': '🍎', 'رنگ': '🎨', 'اشیا': '🧸', 'گل و گیاه': '🌷', 'شغل': '👷', 'ماشین': '🚗' };
  const flip = (e) => { e.classList.remove('flip'); void e.offsetWidth; e.classList.add('flip'); };
  const confetti = (box) => { const w = el('div', 'nfConf'); for (let i = 0; i < 34; i++) { const c = el('i'); c.style.cssText = '--x:' + ((Math.random() * 100) | 0) + '%;--d:' + (Math.random() * 1.6).toFixed(2) + 's;--c:hsl(' + ((Math.random() * 360) | 0) + ' 90% 60%);--r:' + ((Math.random() * 720 - 360) | 0) + 'deg'; w.append(c); } box.append(w); };
  let G = null, ov = null, tick = 0;
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const N = (n) => Number(n).toLocaleString(LOC());
  const rid = () => [...crypto.getRandomValues(new Uint8Array(6))].map((x) => x.toString(36).padStart(2, '0')).join('').slice(0, 10);
  const norm = (s) => String(s || '').normalize('NFKC').replace(/[\u064B-\u065F\u0670\u200c\u200d\s]/g, '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه');
  const okWord = (w, letter) => { const n = norm(w); return n.length >= 2 && n[0] === norm(letter)[0]; };

  const bc = (body, skip) => { if (!G) return; for (const p of G.players) if (p !== S.me && p !== skip) sendCtl(p, { k: 'nf', sid: G.sid, ...body }); };
  const toHost = (body) => { if (G.host === S.me) return onCtl({ from: S.me }, { k: 'nf', sid: G.sid, ...body }); sendCtl(G.host, { k: 'nf', sid: G.sid, ...body }); };

  function build() {
    if (ov) return ov;
    ov = el('div'); ov.id = 'nfv'; ov.hidden = true; document.body.append(ov); return ov;
    /* حروف سه‌بعدی شناور پس‌زمینه */
  }
  function open() { build(); ov.hidden = false; document.body.classList.add('nfOpen'); render(); }
  function leave(send = true) {
    if (!ov || ov.hidden) return; clearInterval(tick);
    if (G && send && G.host === S.me && G.stage !== 'end') bc({ t: 'quit' });
    ov.hidden = true; ov.textContent = ''; document.body.classList.remove('nfOpen'); G = null;
  }
  const close = () => leave(true);
  const confirmQuit = async () => { if (!G || G.stage === 'end' || G.stage === 'invited') return close(); if (await ask('از بازی خارج می‌شوی؟', { ok: 'خروج' })) close(); };

  /* ---------- شروع (میزبان) ---------- */
  function start(key) {
    if (!key || isBot(key) || isNotes(key)) return toast('این بازی فقط در گفتگو با آدم‌ها یا گروه است');
    if (G) return open();
    const members = [S.me, ...recipients(key)]; if (members.length < 2) return toast('کسی برای بازی نیست');
    G = { sid: rid(), gk: key, host: S.me, title: titleOf(key), cats: CATS.slice(0, DEF), rounds: 5, secs: 90, invited: members, players: [S.me], stage: 'lobby', n: 0, used: [], total: {}, ans: {}, votes: {} };
    open();
  }
  function sendInvite() {
    G.stage = 'wait'; for (const p of G.invited) if (p !== S.me) sendCtl(p, { k: 'nf', sid: G.sid, t: 'inv', gk: isGroup(G.gk) ? G.gk : '', title: G.title, cats: G.cats, rounds: G.rounds, secs: G.secs, host: S.me });
    try { sendMessage(G.gk, { t: '🔤 بازی اسم و فامیل شروع شد! اگر اپ باز است، پنجرهٔ پیوستن را می‌بینی (' + G.cats.length + ' دسته، ' + G.rounds + ' دور).' }); } catch {}
    render();
  }

  /* ---------- دریافت پیام‌ها ---------- */
  function onCtl(d, b) {
    if (b.k !== 'nf') return;
    if (b.t === 'inv') {
      if (G) return; if (!findC(d.from) && !(b.gk && findC(b.gk))) return; if (!Array.isArray(b.cats) || !b.cats.length) return;
      G = { sid: String(b.sid), gk: b.gk || d.from, host: d.from, title: String(b.title || titleOf(d.from)).slice(0, 60), cats: b.cats.slice(0, 12).map((c) => String(c).slice(0, 20)), rounds: Math.min(10, +b.rounds || 5), secs: Math.min(240, +b.secs || 90), players: [d.from], stage: 'invited', n: 0, total: {}, ans: {}, votes: {} };
      try { if (document.visibilityState !== 'visible') notify(d.from, { body: '🔤 دعوت به بازی اسم و فامیل' }); } catch {}
      return open();
    }
    if (!G || b.sid !== G.sid) return;
    const me = S.me;
    switch (b.t) {
      case 'join': if (G.host !== me) return; if (!G.players.includes(d.from) && G.invited.includes(d.from)) { G.players.push(d.from); bc({ t: 'lob', players: G.players }); render(); } break;
      case 'lob': if (d.from !== G.host) return; G.players = b.players.map(String); render(); break;
      case 'quit': if (d.from !== G.host) return; toast('میزبان بازی را بست'); close_(); break;
      case 'rnd': if (d.from !== G.host) return; startRound(b); break;
      case 'stop': if (G.stage === 'play' && b.n === G.n) grace(d.from); break;
      case 'ans': if (G.host !== me || b.n !== G.n) return; if (!G.players.includes(d.from)) return; (G.ans[G.n] || (G.ans[G.n] = {}))[d.from] = cleanAns(b.a); maybeReview(); break;
      case 'rev': if (d.from !== G.host) return; G.all = b.all; G.stage = 'review'; G.myRej = new Set(); G.voted = false; clearInterval(tick); render(); break;
      case 'vote': if (G.host !== me || b.n !== G.n) return; (G.votes[G.n] || (G.votes[G.n] = {}))[d.from] = (Array.isArray(b.rej) ? b.rej : []).slice(0, 200).map((x) => [String(x[0]), String(x[1])]); maybeScore(); break;
      case 'sc': if (d.from !== G.host) return; G.det = b.det; G.pts = b.pts; G.total = b.tot; G.stage = 'score'; clearInterval(tick); render(); break;
      case 'end': if (d.from !== G.host) return; G.total = b.tot; G.stage = 'end'; clearInterval(tick); render(); break;
    }
  }
  const close_ = () => { if (!ov) return; clearInterval(tick); ov.hidden = true; ov.textContent = ''; document.body.classList.remove('nfOpen'); G = null; };
  const cleanAns = (a) => { const o = {}; if (a && typeof a === 'object') for (const c of G.cats) o[c] = String(a[c] || '').slice(0, 30); return o; };

  /* ---------- دور بازی ---------- */
  function hostNextRound() {
    const pool = LET.filter((x) => !G.used.includes(x)); const letter = (pool.length ? pool : LET)[Math.floor(Math.random() * (pool.length || LET.length))];
    G.used.push(letter); G.n += 1; G.ans[G.n] = {}; G.votes[G.n] = {}; G.letter = letter;
    const body = { t: 'rnd', n: G.n, letter, players: G.players }; bc(body); startRound({ ...body });
  }
  function startRound(b) {
    G.n = b.n; G.letter = b.letter; if (b.players) G.players = b.players; G.stage = 'spin'; G.mine = {}; G.submitted = false; G.stopped = false; G.det = null; render();
    let k = 0; const spin = setInterval(() => { const e = ov.querySelector('.nfLet'); if (e) { e.textContent = LET[(Math.random() * LET.length) | 0]; flip(e); } if (++k > 14) { clearInterval(spin); const e2 = ov && ov.querySelector('.nfLet'); if (e2) { e2.textContent = G.letter; flip(e2); e2.classList.add('fin'); } setTimeout(beginPlay, 700); } }, 85);
  }
  function beginPlay() { if (!G || G.stage !== 'spin') return; G.stage = 'play'; G.endAt = Date.now() + G.secs * 1000; render(); clearInterval(tick); tick = setInterval(timer, 250); const f = ov.querySelector('.nfIn input'); if (f) f.focus(); }
  function collect() { const a = {}; if (ov) ov.querySelectorAll('.nfIn input').forEach((i) => { a[i.dataset.c] = i.value.trim(); }); return a; }
  function timer() {
    if (!G || G.stage !== 'play') return clearInterval(tick);
    const left = Math.max(0, G.endAt - Date.now()), t = ov.querySelector('.nfTime'), bar = ov.querySelector('.nfBar i');
    if (t) t.textContent = N(Math.ceil(left / 1000)); if (bar) bar.style.width = Math.min(100, (left / (G.secs * 1000)) * 100) + '%';
    if (left <= 0) submit();
  }
  function grace(who) { if (!G || G.stage !== 'play') return; const e = Date.now() + GRACE; if (G.endAt > e) { G.endAt = e; toast('⏱️ ' + (who === S.me ? 'استپ زدی' : titleOf(who) + ' استپ زد') + ' — ' + N(GRACE / 1000) + ' ثانیه فرصت داری'); } }
  function stopBtn() { if (!G || G.stage !== 'play' || G.stopped) return; G.stopped = true; bc({ t: 'stop', n: G.n }); grace(S.me); }
  function submit() {
    if (!G || G.submitted) return; G.submitted = true; clearInterval(tick); G.stage = 'wait2'; const a = collect(); G.mine = a; render();
    toHost({ t: 'ans', n: G.n, a });
    if (G.host === S.me) { clearTimeout(G.revT); G.revT = setTimeout(() => doReview(true), 9000); }
  }
  function maybeReview() { if (G.players.every((p) => G.ans[G.n][p])) doReview(false); }
  function doReview(force) {
    if (G.stage === 'review' || G.stage === 'score' || (G.reviewed === G.n)) return; if (!force && !G.players.every((p) => G.ans[G.n][p])) return;
    G.reviewed = G.n; clearTimeout(G.revT); const all = {}; for (const p of G.players) all[p] = G.ans[G.n][p] || cleanAns({});
    bc({ t: 'rev', n: G.n, all }); G.all = all; G.stage = 'review'; G.myRej = new Set(); G.voted = false; render();
    clearTimeout(G.voteT); G.voteT = setTimeout(() => doScore(true), 30000);
  }
  function sendVote() { if (G.voted) return; G.voted = true; toHost({ t: 'vote', n: G.n, rej: [...G.myRej].map((k) => k.split('\u0001')) }); render(); }
  function maybeScore() { if (G.players.every((p) => G.votes[G.n][p])) doScore(false); }
  function doScore(force) {
    if (G.scored === G.n) return; if (!force && !G.players.every((p) => G.votes[G.n][p])) return; G.scored = G.n; clearTimeout(G.voteT);
    const L = G.letter, det = {}, pts = {}; for (const p of G.players) { det[p] = {}; pts[p] = 0; }
    const rejected = (p, c) => { let n = 0; for (const q of G.players) if (q !== p && (G.votes[G.n][q] || []).some((x) => x[0] === p && x[1] === c)) n++; return n * 2 > G.players.length - 1; };
    for (const c of G.cats) {
      const ent = G.players.map((p) => { const raw = (G.all[p] || {})[c] || ''; return { p, raw, w: norm(raw), ok: !!raw && okWord(raw, L) && !rejected(p, c) }; });
      const valid = ent.filter((e) => e.ok), cnt = {}; valid.forEach((e) => { cnt[e.w] = (cnt[e.w] || 0) + 1; });
      for (const e of ent) { let s = 0; if (e.ok) s = valid.length === 1 ? 15 : cnt[e.w] === 1 ? 10 : 5; det[e.p][c] = [e.raw, e.raw ? (e.ok ? s : -1) : 0]; pts[e.p] += s; }
    }
    for (const p of G.players) G.total[p] = (G.total[p] || 0) + pts[p];
    const last = G.n >= G.rounds; G.det = det; G.pts = pts; G.stage = 'score';
    bc({ t: 'sc', n: G.n, det, pts, tot: G.total }); clearInterval(tick); render();
  }
  function finish() { bc({ t: 'end', tot: G.total }); G.stage = 'end'; render(); }

  /* ---------- رابط ---------- */
  const head = (txt) => { const h = el('div', 'nfHd'); const x = el('button', 'stX', '✕'); x.type = 'button'; x.onclick = confirmQuit; h.append(el('b', '', txt || '🔤 اسم و فامیل'), el('small', '', G ? G.title : ''), x); return h; };
  const btn = (txt, fn, cls) => { const b = el('button', cls || 'primary', txt); b.type = 'button'; b.onclick = fn; return b; };
  const chips = (arr, sel, cb, fmt) => { const r = el('div', 'nfChips'); arr.forEach((v) => { const c = el('button', sel(v) ? 'on' : '', fmt ? fmt(v) : ICO[v] ? ICO[v] + ' ' + v : v); c.type = 'button'; c.onclick = () => { cb(v); render(); }; r.append(c); }); return r; };
  const plist = () => { const r = el('div', 'nfPl'); G.players.forEach((p) => r.append(el('span', p === G.host ? 'host' : '', (p === G.host ? '👑 ' : '') + (p === S.me ? 'من' : titleOf(p))))); return r; };

  function render() {
    if (!ov || !G) return; ov.textContent = ''; const box = el('div', 'nfBox'); ov.append(box); box.append(head());
    const st = G.stage;
    if (st === 'lobby') {
      box.append(el('p', 'nfT', 'دسته‌ها'));
      box.append(chips(CATS, (c) => G.cats.includes(c), (c) => { const i = G.cats.indexOf(c); if (i >= 0) { if (G.cats.length > 3) G.cats.splice(i, 1); else toast('حداقل ۳ دسته'); } else if (G.cats.length < 10) G.cats.push(c); else toast('حداکثر ۱۰ دسته'); }));
      box.append(el('p', 'nfT', 'تعداد دور')); box.append(chips([3, 5, 8], (v) => G.rounds === v, (v) => { G.rounds = v; }, N));
      box.append(el('p', 'nfT', 'زمان هر دور (ثانیه)')); box.append(chips([60, 90, 120], (v) => G.secs === v, (v) => { G.secs = v; }, N));
      box.append(el('p', 'nfS', 'به ' + (G.invited.length - 1 === 1 ? titleOf(G.invited.find((x) => x !== S.me)) : N(G.invited.length - 1) + ' نفر') + ' دعوت می‌فرستیم.'));
      box.append(btn('📨 ارسال دعوت', sendInvite));
    } else if (st === 'invited') {
      box.append(el('div', 'nfBig', '🔤'), el('p', 'nfT', titleOf(G.host) + ' شما را به بازی «اسم و فامیل» دعوت کرده'), el('p', 'nfS', N(G.cats.length) + ' دسته · ' + N(G.rounds) + ' دور · ' + N(G.secs) + ' ثانیه'));
      box.append(btn('✅ می‌آیم', () => { G.stage = 'joined'; sendCtl(G.host, { k: 'nf', sid: G.sid, t: 'join' }); render(); }), btn('نه', close, 'ghost'));
    } else if (st === 'wait' || st === 'joined') {
      box.append(el('p', 'nfT', st === 'wait' ? 'در انتظار پیوستن بازیکن‌ها…' : 'منتظر شروع از طرف میزبان…'), plist());
      if (G.host === S.me) box.append(el('p', 'nfS', 'هر وقت آماده بودید شروع کن. حداقل ۲ نفر لازم است.'), btn('▶️ شروع بازی (' + N(G.players.length) + ' نفر)', () => { if (G.players.length < 2) return toast('هنوز کسی نپیوسته'); G.invited = G.invited.filter((x) => G.players.includes(x)); hostNextRound(); }));
    } else if (st === 'spin') {
      box.append(el('p', 'nfS', 'دور ' + N(G.n) + ' از ' + N(G.rounds)), el('div', 'nfLet', '؟'), el('p', 'nfT', 'حرف این دور…'));
    } else if (st === 'play') {
      const top = el('div', 'nfTop'); top.append(el('div', 'nfLetS flip', G.letter), el('div', 'nfTime', N(G.secs)), el('span', 'nfS', 'دور ' + N(G.n) + '/' + N(G.rounds))); box.append(top);
      const bar = el('div', 'nfBar'); bar.append(el('i')); box.append(bar);
      const form = el('div', 'nfForm'); G.cats.forEach((c, i) => { const r = el('label', 'nfIn'); const i1 = el('input'); i1.dataset.c = c; i1.placeholder = 'با «' + G.letter + '»…'; i1.autocomplete = 'off'; i1.dir = 'rtl'; i1.enterKeyHint = i === G.cats.length - 1 ? 'done' : 'next'; i1.onkeydown = (e) => { if (e.key === 'Enter') { const n = form.querySelectorAll('input')[i + 1]; if (n) n.focus(); else i1.blur(); } }; const sp = el('span'); sp.append(el('i', 'nfIc', ICO[c] || '✏️'), document.createTextNode(c)); r.append(sp, i1); form.append(r); }); box.append(form);
      box.append(btn('✋ استپ!', stopBtn, 'primary stp'));
    } else if (st === 'wait2') {
      box.append(el('div', 'nfBig', '⏳'), el('p', 'nfT', 'منتظر بقیه…'));
    } else if (st === 'review') {
      box.append(el('p', 'nfT', 'حرف «' + G.letter + '» — کلمه‌ای که غلط است را لمس کن تا رد شود'));
      const list = el('div', 'nfRev'); G.cats.forEach((c) => {
        const card = el('div', 'nfCard'); card.append(el('b', '', c));
        G.players.forEach((p) => { const raw = (G.all[p] || {})[c] || '', bad = raw && !okWord(raw, G.letter), key = p + '\u0001' + c, rj = G.myRej.has(key);
          const r = el('button', 'nfW' + (!raw ? ' e' : '') + (bad ? ' bad' : '') + (rj ? ' rj' : ''), (p === S.me ? 'من' : titleOf(p)) + ': ' + (raw || '—') + (bad ? ' ⛔' : '')); r.type = 'button';
          if (raw && !bad && p !== S.me && !G.voted) r.onclick = () => { G.myRej.has(key) ? G.myRej.delete(key) : G.myRej.add(key); r.classList.toggle('rj'); }; card.append(r); });
        list.append(card); }); box.append(list);
      box.append(G.voted ? el('p', 'nfS', 'رأی ثبت شد؛ منتظر بقیه…') : btn('✅ ثبت رأی', sendVote));
    } else if (st === 'score') {
      box.append(el('p', 'nfT', 'نتیجهٔ دور ' + N(G.n)));
      const tb = el('div', 'nfRank'); const order = Object.entries(G.total).sort((a, b) => b[1] - a[1]);
      order.forEach(([p, t], i) => { const r = el('div', 'nfRow'); r.append(el('span', '', (['🥇', '🥈', '🥉'][i] || N(i + 1)) + ' ' + (p === S.me ? 'من' : titleOf(p))), el('b', '', N(t)), el('small', '', '+' + N((G.pts || {})[p] || 0))); tb.append(r); }); box.append(tb);
      const dt = el('details', 'nfDet'); dt.append(el('summary', '', 'جزئیات امتیاز')); G.cats.forEach((c) => { const row = el('div', 'nfDr'); row.append(el('b', '', c)); G.players.forEach((p) => { const v = (G.det[p] || {})[c] || ['', 0]; row.append(el('span', v[1] < 0 ? 'x' : '', (p === S.me ? 'من' : titleOf(p)) + ': ' + (v[0] || '—') + (v[1] > 0 ? ' (+' + N(v[1]) + ')' : v[1] < 0 ? ' ✗' : ''))); }); dt.append(row); }); box.append(dt);
      if (G.host === S.me) box.append(btn(G.n >= G.rounds ? '🏁 پایان و نتیجهٔ نهایی' : '▶️ دور بعد', () => (G.n >= G.rounds ? finish() : hostNextRound()))); else box.append(el('p', 'nfS', G.n >= G.rounds ? 'منتظر اعلام نتیجهٔ نهایی…' : 'منتظر دور بعد…'));
    } else if (st === 'end') {
      box.append(el('div', 'nfBig nfTrophy', '🏆'), el('p', 'nfT', 'نتیجهٔ نهایی')); confetti(box);
      { const ord = Object.entries(G.total).sort((a, b) => b[1] - a[1]); if (ord.length >= 2) { const pd = el('div', 'nfPod'); [1, 0, 2].forEach((i) => { const o = ord[i]; if (!o) return; const col = el('div', 'pc p' + (i + 1)); col.append(el('small', '', o[0] === S.me ? 'من' : titleOf(o[0])), el('b', '', N(o[1]))); const blk = el('div', 'blk', ['🥇', '🥈', '🥉'][i]); col.append(blk); pd.append(col); }); box.append(pd); } }
      const tb = el('div', 'nfRank'); Object.entries(G.total).sort((a, b) => b[1] - a[1]).forEach(([p, t], i) => { const r = el('div', 'nfRow' + (i === 0 ? ' win' : '')); r.append(el('span', '', (['🥇', '🥈', '🥉'][i] || N(i + 1)) + ' ' + (p === S.me ? 'من' : titleOf(p))), el('b', '', N(t))); tb.append(r); }); box.append(tb);
      const top = Object.entries(G.total).sort((a, b) => b[1] - a[1])[0]; if (top) box.append(el('p', 'nfS', '👑 برندهٔ بازی: ' + (top[0] === S.me ? 'تو!' : titleOf(top[0]))));
      box.append(btn('بستن', close));
      if (G.host === S.me) box.append(btn('📨 ارسال نتیجه در چت', () => { const o = Object.entries(G.total).sort((a, b) => b[1] - a[1]); sendMessage(G.gk, { t: '🏆 نتیجهٔ اسم و فامیل:\n' + o.map(([p, t], i) => (['🥇', '🥈', '🥉'][i] || (i + 1) + '.') + ' ' + p + ': ' + t).join('\n') }); toast('ارسال شد'); }, 'ghost'));
    }
  }

  return { start, onCtl, close, isOpen: () => !!(ov && !ov.hidden) };
})();
window.XT6 = XT6;
