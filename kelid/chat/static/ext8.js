/* ext8: بازی مافیا — میزبان نقش راوی را دارد؛ نقش‌ها و کارهای شبانه محرمانه و رمزنگاری‌شده فقط بین خود بازیکن و میزبان رد و بدل می‌شود */
const XT8 = (() => {
  const ROLE = {
    mafia: ['🔪', 'مافیا', 'هر شب با هم‌تیمی‌هایت یک نفر را حذف کن و روز خودت را شهروند نشان بده.'],
    citizen: ['🙂', 'شهروند', 'روز با بحث و رأی مافیا را پیدا کن.'],
    doctor: ['🩺', 'دکتر', 'هر شب یک نفر را (حتی خودت را) از مرگ نجات بده.'],
    detective: ['🕵️', 'کارآگاه', 'هر شب از یک نفر استعلام بگیر: مافیاست یا نه.'],
  };
  const NIGHT = 45000, DAYV = 120000;
  let M = null, ov = null, fab = null, tm = 0;
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const N = (n) => Number(n).toLocaleString(LOC());
  const rid = () => [...crypto.getRandomValues(new Uint8Array(6))].map((x) => x.toString(36).padStart(2, '0')).join('').slice(0, 10);
  const btn = (txt, fn, cls) => { const b = el('button', cls || 'primary', txt); b.type = 'button'; b.onclick = fn; return b; };
  const nm = (p) => (p === S.me ? 'من' : titleOf(p));
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  const bc = (body) => { if (!M) return; for (const p of M.players) if (p !== S.me) sendCtl(p, { k: 'mf', sid: M.sid, ...body }); };
  const toHost = (body) => { if (M.host === S.me) return onCtl({ from: S.me }, { k: 'mf', sid: M.sid, ...body }); sendCtl(M.host, { k: 'mf', sid: M.sid, ...body }); };
  function build() {
    if (ov) return; ov = el('div'); ov.id = 'mfv'; ov.className = 'mfv'; ov.hidden = true; document.body.append(ov);
    fab = el('button', 'mfFab', '🎭 بازگشت به مافیا'); fab.type = 'button'; fab.hidden = true; fab.onclick = () => { fab.hidden = true; ov.hidden = false; document.body.classList.add('nfOpen'); render(); }; document.body.append(fab);
  }
  function open() { build(); ov.hidden = false; fab.hidden = true; document.body.classList.add('nfOpen'); render(); }
  function minimize() { if (!ov) return; ov.hidden = true; document.body.classList.remove('nfOpen'); if (M) fab.hidden = false; }
  function leave(send) { clearTimeout(tm); if (M && send && M.host === S.me && M.stage !== 'over') bc({ t: 'quit' }); if (ov) { ov.hidden = true; ov.textContent = ''; } if (fab) fab.hidden = true; document.body.classList.remove('nfOpen'); M = null; }
  const confirmQuit = async () => { if (!M || ['over', 'invited'].includes(M.stage) || (await ask('از بازی خارج می‌شوی؟', { msg: M.host === S.me ? 'اگر میزبان خارج شود، بازی برای همه تمام می‌شود.' : 'بازی بدون تو ادامه پیدا می‌کند.', ok: 'خروج' }))) leave(true); };

  /* ---------- میزبان: شروع ---------- */
  function start(key) {
    if (!key || isBot(key) || isNotes(key)) return toast('مافیا فقط در گروه یا گفتگو با آدم‌هاست');
    if (M) return open();
    const members = [S.me, ...recipients(key)]; if (members.length < 4) return toast('مافیا حداقل ۴ نفر می‌خواهد');
    M = { sid: rid(), gk: key, host: S.me, title: titleOf(key), invited: members, players: [S.me], stage: 'lobby', alive: [], log: [] }; open();
  }
  function invite() {
    M.stage = 'wait'; for (const p of M.invited) if (p !== S.me) sendCtl(p, { k: 'mf', sid: M.sid, t: 'inv', gk: isGroup(M.gk) ? M.gk : '', title: M.title, host: S.me });
    try { sendMessage(M.gk, { t: '🎭 بازی مافیا شروع شد! اگر اپ باز است پنجرهٔ پیوستن را می‌بینی. (حداقل ۴ نفر)\nبحث روز را همین‌جا در چت انجام می‌دهیم.' }); } catch {} render();
  }
  function assign() {
    const n = M.players.length, mc = n >= 10 ? 3 : n >= 6 ? 2 : 1; const roles = []; for (let i = 0; i < mc; i++) roles.push('mafia'); roles.push('detective'); if (n >= 5) roles.push('doctor'); while (roles.length < n) roles.push('citizen');
    shuffle(roles); M.roles = {}; M.players.forEach((p, i) => { M.roles[p] = roles[i]; });
    const mafs = M.players.filter((p) => M.roles[p] === 'mafia');
    for (const p of M.players) { const r = M.roles[p]; if (p === S.me) { M.myRole = r; M.mates = r === 'mafia' ? mafs.filter((x) => x !== S.me) : []; } else sendCtl(p, { k: 'mf', sid: M.sid, t: 'role', role: r, mates: r === 'mafia' ? mafs.filter((x) => x !== p) : [] }); }
    M.alive = M.players.slice(); M.day = 0; M.stage = 'role'; M.inv = []; M.pub = []; bc({ t: 'players', players: M.players, alive: M.alive }); render();
  }

  /* ---------- دریافت ---------- */
  function onCtl(d, b) {
    if (b.k !== 'mf') return;
    if (b.t === 'inv') { if (M) return; if (!findC(d.from) && !(b.gk && findC(b.gk))) return; M = { sid: String(b.sid), gk: b.gk || d.from, host: d.from, title: String(b.title || '').slice(0, 60), players: [d.from], stage: 'invited', alive: [], log: [] }; try { if (document.visibilityState !== 'visible') notify(d.from, { body: '🎭 دعوت به بازی مافیا' }); } catch {} return open(); }
    if (!M || b.sid !== M.sid) return; const host = M.host === S.me, fromHost = d.from === M.host;
    switch (b.t) {
      case 'join': if (!host || !M.invited.includes(d.from) || M.players.includes(d.from) || M.stage !== 'wait') return; M.players.push(d.from); bc({ t: 'lob', players: M.players }); render(); break;
      case 'lob': if (!fromHost) return; M.players = b.players.map(String); render(); break;
      case 'quit': if (!fromHost) return; toast('میزبان بازی را بست'); leave(false); break;
      case 'role': if (!fromHost || !ROLE[b.role]) return; M.myRole = b.role; M.mates = (b.mates || []).map(String); M.stage = 'role'; M.inv = []; M.pub = []; render(); break;
      case 'players': if (!fromHost) return; M.players = b.players.map(String); M.alive = b.alive.map(String); break;
      case 'night': if (!fromHost) return; M.day = b.d; M.alive = b.alive.map(String); M.stage = 'night'; M.acted = false; render(); break;
      case 'act': if (host) hostAct(d.from, b); break;
      case 'invr': if (!fromHost) return; M.inv.push({ d: M.day, to: String(b.to), mafia: !!b.mafia }); render(); break;
      case 'day': if (!fromHost) return; M.day = b.d; M.alive = b.alive.map(String); M.stage = 'day'; M.voted = false; M.pub.push({ d: b.d, text: b.dead ? '🌅 صبح شد؛ ' + nm(b.dead) + ' شبانه کشته شد.' : '🌅 صبح شد؛ این شب هیچ‌کس نمرد.' }); M.voteCnt = 0; M.dayEnd = Date.now() + DAYV; render(); break;
      case 'vote': if (host) hostVote(d.from, b); break;
      case 'vcount': if (!fromHost) return; M.voteCnt = b.n | 0; if (M.stage === 'day') { const e = ov && ov.querySelector('.mfVc'); if (e) e.textContent = N(M.voteCnt) + ' از ' + N(M.alive.length) + ' نفر رأی دادند'; } break;
      case 'elim': if (!fromHost) return; M.alive = M.alive.filter((x) => x !== b.name); M.pub.push({ d: M.day, text: b.name ? '⚖️ ' + nm(b.name) + ' با رأی مردم حذف شد؛ نقشش: ' + ROLE[b.role][0] + ' ' + ROLE[b.role][1] : '⚖️ رأی‌ها مساوی بود؛ کسی حذف نشد.' }); M.stage = 'elim'; M.lastElim = b.name ? { name: b.name, role: b.role } : null; render(); break;
      case 'over': if (!fromHost) return; M.winner = b.winner; M.roles = b.roles; M.stage = 'over'; render(); break;
    }
  }

  /* ---------- منطق میزبان ---------- */
  const isMaf = (p) => M.roles[p] === 'mafia';
  const alive = () => M.alive.slice();
  function hostNight() {
    M.day += 1; M.acts = {}; M.stage = 'night'; M.acted = false; clearTimeout(tm);
    bc({ t: 'night', d: M.day, alive: M.alive }); render(); tm = setTimeout(() => resolveNight(), NIGHT);
  }
  const need = () => M.alive.filter((p) => ['mafia', 'doctor', 'detective'].includes(M.roles[p]));
  function hostAct(from, b) {
    if (M.stage !== 'night' || b.d !== M.day || !M.alive.includes(from)) return; const r = M.roles[from], kind = b.kind, to = String(b.to || '');
    if (!M.alive.includes(to)) return; if ((kind === 'kill' && r !== 'mafia') || (kind === 'save' && r !== 'doctor') || (kind === 'inv' && r !== 'detective')) return;
    if (kind === 'kill' && M.roles[to] === 'mafia') return;
    M.acts[from] = { kind, to }; if (need().every((p) => M.acts[p])) { clearTimeout(tm); tm = setTimeout(resolveNight, 800); }
  }
  function resolveNight() {
    if (M.stage !== 'night') return; clearTimeout(tm);
    const kills = {}; let save = null, invs = [];
    for (const [p, a] of Object.entries(M.acts)) { if (a.kind === 'kill') kills[a.to] = (kills[a.to] || 0) + 1; else if (a.kind === 'save') save = a.to; else if (a.kind === 'inv') invs.push([p, a.to]); }
    let target = null, best = 0; const top = Object.entries(kills).filter(([, c]) => { if (c > best) best = c; return true; }).filter(([, c]) => c === best).map(([t]) => t);
    if (top.length) target = top[Math.floor(Math.random() * top.length)];
    let dead = null; if (target && target !== save) { dead = target; M.alive = M.alive.filter((x) => x !== dead); }
    for (const [p, t] of invs) { const body = { t: 'invr', to: t, mafia: isMaf(t) }; if (p === S.me) onCtl({ from: S.me }, { k: 'mf', sid: M.sid, ...body }); else sendCtl(p, { k: 'mf', sid: M.sid, ...body }); }
    M.votes = {};
    if (winCheck()) return;
    bc({ t: 'day', d: M.day, dead, alive: M.alive }); M.pub.push({ d: M.day, text: dead ? '🌅 صبح شد؛ ' + nm(dead) + ' شبانه کشته شد.' : '🌅 صبح شد؛ این شب هیچ‌کس نمرد.' }); M.stage = 'day'; M.voted = false; M.voteCnt = 0; M.dayEnd = Date.now() + DAYV; render();
    tm = setTimeout(resolveVote, DAYV + 30000);
  }
  function hostVote(from, b) {
    if (M.stage !== 'day' || b.d !== M.day || !M.alive.includes(from)) return; const to = String(b.to || ''); if (to && !M.alive.includes(to)) return; M.votes[from] = to;
    const n = Object.keys(M.votes).length; bc({ t: 'vcount', n }); M.voteCnt = n; if (ov && M.stage === 'day') { const e = ov.querySelector('.mfVc'); if (e) e.textContent = N(n) + ' از ' + N(M.alive.length) + ' نفر رأی دادند'; }
    if (M.alive.every((p) => p in M.votes)) { clearTimeout(tm); tm = setTimeout(resolveVote, 800); }
  }
  function resolveVote() {
    if (M.stage !== 'day') return; clearTimeout(tm); const cnt = {}; Object.values(M.votes).forEach((t) => { if (t) cnt[t] = (cnt[t] || 0) + 1; });
    let best = 0; Object.values(cnt).forEach((c) => { if (c > best) best = c; }); const top = Object.entries(cnt).filter(([, c]) => c === best).map(([t]) => t);
    let name = null; if (best > 0 && top.length === 1) name = top[0];
    if (name) M.alive = M.alive.filter((x) => x !== name);
    const body = { t: 'elim', name: name || '', role: name ? M.roles[name] : 'citizen' }; bc(body); onCtl({ from: S.me }, { k: 'mf', sid: M.sid, ...body });
    M.alive = name ? M.alive : M.alive; if (name && !M.alive.includes(name)) { /* همگام‌سازی در onCtl انجام شد */ }
    clearTimeout(tm); M.afterElim = true;
  }
  function winCheck() {
    const maf = M.alive.filter(isMaf).length, oth = M.alive.length - maf; let w = null; if (maf === 0) w = 'citizens'; else if (maf >= oth) w = 'mafia';
    if (!w) return false; clearTimeout(tm); bc({ t: 'over', winner: w, roles: M.roles }); M.winner = w; M.stage = 'over'; render(); return true;
  }
  function afterElim() { if (M.host !== S.me) return; if (winCheck()) return; hostNight(); }

  /* ---------- رابط ---------- */
  const hdr = () => { const h = el('div', 'nfHd'); const mn = el('button', 'stX', '🗨️'); mn.type = 'button'; mn.title = 'برو به چت'; mn.onclick = minimize; const x = el('button', 'stX', '✕'); x.type = 'button'; x.onclick = confirmQuit; h.append(el('b', '', '🎭 مافیا'), el('small', '', M.title), mn, x); return h; };
  const amAlive = () => M.alive.includes(S.me);
  function pickList(box, title, cands, cb, cls) { box.append(el('p', 'nfT', title)); const g = el('div', 'mfGrid'); cands.forEach((p) => { const b = el('button', cls || '', nm(p)); b.type = 'button'; b.onclick = () => cb(p, b); g.append(b); }); box.append(g); }

  function render() {
    if (ov && M && ov.hidden) { if (fab && !fab.hidden) fab.classList.add('pulse'); return; }
    if (!ov || !M || ov.hidden) return; ov.textContent = ''; const box = el('div', 'nfBox'); ov.append(box); box.append(hdr()); const st = M.stage, host = M.host === S.me;
    if (st === 'lobby') {
      box.append(el('p', 'nfT', 'بازی مافیا'), el('p', 'nfS', 'حداقل ۴ نفر لازم است. نقش‌ها: مافیا، کارآگاه، دکتر (از ۵ نفر) و شهروند. بحث روز در همین چت انجام می‌شود؛ با 🗨️ بالا به چت بروید و برگردید.'));
      box.append(btn('📨 ارسال دعوت', invite));
    } else if (st === 'invited') {
      box.append(el('div', 'nfBig', '🎭'), el('p', 'nfT', nm(M.host) + ' شما را به بازی مافیا دعوت کرده'), btn('✅ می‌آیم', () => { M.stage = 'joined'; sendCtl(M.host, { k: 'mf', sid: M.sid, t: 'join' }); render(); }), btn('نه', () => leave(false), 'ghost'));
    } else if (st === 'wait' || st === 'joined') {
      box.append(el('p', 'nfT', st === 'wait' ? 'در انتظار پیوستن بازیکن‌ها…' : 'منتظر شروع از طرف میزبان…')); const pl = el('div', 'nfPl'); M.players.forEach((p) => pl.append(el('span', '', (p === M.host ? '👑 ' : '') + nm(p)))); box.append(pl);
      if (host) box.append(btn('▶️ شروع (' + N(M.players.length) + ' نفر)', () => { if (M.players.length < 4) return toast('حداقل ۴ نفر لازم است'); assign(); }));
    } else if (st === 'role') {
      const r = ROLE[M.myRole]; box.append(el('div', 'nfBig', r[0]), el('p', 'nfT', 'نقش تو: ' + r[1]), el('p', 'nfS', r[2]));
      if (M.myRole === 'mafia') box.append(el('p', 'nfS', M.mates.length ? '🔪 هم‌تیمی‌ها: ' + M.mates.map(nm).join('، ') : '🔪 تو تنها مافیا هستی.'));
      box.append(el('p', 'nfS', '🤫 نقشت را به کسی نگو!')); if (host) box.append(btn('🌙 شروع شب اول', hostNight)); else box.append(el('p', 'nfS', 'منتظر شروع شب از طرف میزبان…'));
    } else if (st === 'night') {
      box.append(el('div', 'mfSky', '🌙'), el('p', 'nfT', 'شب ' + N(M.day)));
      const r = M.myRole, others = M.alive.filter((p) => p !== S.me);
      if (!amAlive()) box.append(el('p', 'nfS', '👻 تو حذف شده‌ای؛ فقط تماشا می‌کنی.'));
      else if (M.acted) box.append(el('p', 'nfT', '✓ ثبت شد؛ منتظر صبح…'));
      else if (r === 'mafia') pickList(box, '🔪 قربانی امشب؟ (با هم‌تیمی‌ها هماهنگ شو)', M.alive.filter((p) => !(M.mates || []).includes(p) && p !== S.me), (p) => { toHost({ t: 'act', d: M.day, kind: 'kill', to: p }); M.acted = true; render(); });
      else if (r === 'doctor') pickList(box, '🩺 چه کسی را نجات می‌دهی؟', M.alive, (p) => { toHost({ t: 'act', d: M.day, kind: 'save', to: p }); M.acted = true; render(); });
      else if (r === 'detective') pickList(box, '🕵️ از چه کسی استعلام می‌گیری؟', others, (p) => { toHost({ t: 'act', d: M.day, kind: 'inv', to: p }); M.acted = true; render(); });
      else box.append(el('p', 'nfS', 'همه چشم‌ها بسته… منتظر بمان. 😴'));
      if (host) box.append(btn('☀️ پایان شب (بدون انتظار)', resolveNight, 'ghost'));
    } else if (st === 'day') {
      box.append(el('div', 'mfSky', '☀️'), el('p', 'nfT', 'روز ' + N(M.day))); M.pub.filter((x) => x.d === M.day).forEach((x) => box.append(el('p', 'nfS mfPub', x.text)));
      M.inv.filter((x) => x.d === M.day).forEach((x) => box.append(el('p', 'mfInv', '🕵️ استعلام: ' + nm(x.to) + (x.mafia ? ' مافیاست!' : ' مافیا نیست.'))));
      box.append(el('p', 'nfS', 'در چت بحث کنید (با 🗨️ بالا) و بعد رأی بدهید. زنده‌ها: ' + M.alive.map(nm).join('، ')));
      if (!amAlive()) box.append(el('p', 'nfS', '👻 تو حذف شده‌ای؛ فقط تماشا می‌کنی.'));
      else if (M.voted) box.append(el('p', 'nfT', '✓ رأیت ثبت شد'));
      else { pickList(box, '⚖️ به چه کسی رأی می‌دهی؟', M.alive.filter((p) => p !== S.me), (p) => { toHost({ t: 'vote', d: M.day, to: p }); M.voted = true; render(); }); box.append(btn('رأی ممتنع', () => { toHost({ t: 'vote', d: M.day, to: '' }); M.voted = true; render(); }, 'ghost')); }
      box.append(el('p', 'nfS mfVc', N(M.voteCnt || 0) + ' از ' + N(M.alive.length) + ' نفر رأی دادند'));
      if (host) box.append(btn('⏹️ بستن رأی‌گیری', resolveVote, 'ghost'));
    } else if (st === 'elim') {
      const e = M.lastElim; box.append(el('div', 'nfBig', e ? ROLE[e.role][0] : '⚖️'), el('p', 'nfT', e ? nm(e.name) + ' حذف شد' : 'کسی حذف نشد'), el('p', 'nfS', e ? 'نقش او: ' + ROLE[e.role][1] : 'رأی‌ها مساوی بود.'));
      if (host) box.append(btn('➡️ ادامه', afterElim)); else box.append(el('p', 'nfS', 'منتظر ادامه از طرف میزبان…'));
    } else if (st === 'over') {
      box.append(el('div', 'nfBig', M.winner === 'mafia' ? '🔪' : '🎉'), el('p', 'nfT', M.winner === 'mafia' ? 'مافیا برنده شد!' : 'شهروندان برنده شدند!'));
      const tb = el('div', 'nfRank'); Object.entries(M.roles).forEach(([p, r]) => { const row = el('div', 'nfRow' + (r === 'mafia' ? ' win' : '')); row.append(el('span', '', ROLE[r][0] + ' ' + nm(p)), el('b', '', ROLE[r][1])); tb.append(row); }); box.append(tb);
      box.append(btn('بستن', () => leave(false)));
      if (host) box.append(btn('📨 ارسال نتیجه در چت', () => { sendMessage(M.gk, { t: '🎭 نتیجهٔ مافیا: ' + (M.winner === 'mafia' ? 'مافیا' : 'شهروندان') + ' برنده شدند!\n' + Object.entries(M.roles).map(([p, r]) => ROLE[r][0] + ' ' + p + ' — ' + ROLE[r][1]).join('\n') }); toast('ارسال شد'); }, 'ghost'));
    }
  }
  return { _m: () => M, start, onCtl, leave, minimize, isOpen: () => !!(ov && !ov.hidden) };
})();
window.XT8 = XT8;
