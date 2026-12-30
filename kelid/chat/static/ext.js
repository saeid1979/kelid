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

  /* ----- قواعد شطرنج (بدون قلعه رفتن، آنپاسان و تکرار؛ ترفیع پیاده همیشه وزیر) ----- */
  const CHESS0 = 'rnbqkbnrpppppppp................................PPPPPPPPRNBQKBNR'.split('').map((x) => (x === '.' ? '' : x));
  const CHESS_G = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' };
  const isWhite = (p) => p === p.toUpperCase();
  const selMap = new Map();
  function chessPseudo(b, f, atk) {
    const p = b[f], white = isWhite(p), t = p.toLowerCase(), r = (f / 8) | 0, c = f % 8, out = [];
    const on = (rr, cc) => rr >= 0 && rr < 8 && cc >= 0 && cc < 8;
    const add = (rr, cc) => { if (!on(rr, cc)) return false; const q = b[rr * 8 + cc]; if (!q) { out.push(rr * 8 + cc); return true; } if (isWhite(q) !== white) out.push(rr * 8 + cc); return false; };
    if (t === 'p') {
      const d = white ? -1 : 1, st = white ? 6 : 1;
      for (const dc of [-1, 1]) if (on(r + d, c + dc)) { const q = b[(r + d) * 8 + c + dc]; if (atk || (q && isWhite(q) !== white)) out.push((r + d) * 8 + c + dc); }
      if (!atk && on(r + d, c) && !b[(r + d) * 8 + c]) { out.push((r + d) * 8 + c); if (r === st && !b[(r + 2 * d) * 8 + c]) out.push((r + 2 * d) * 8 + c); }
    } else if (t === 'n') for (const [dr, dc] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) add(r + dr, c + dc);
    else if (t === 'k') for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { if (dr || dc) add(r + dr, c + dc); }
    else {
      const dirs = t === 'b' ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : t === 'r' ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
      for (const [dr, dc] of dirs) { let rr = r + dr, cc = c + dc; while (on(rr, cc)) { if (!add(rr, cc)) break; rr += dr; cc += dc; } }
    }
    return out;
  }
  function chessCheck(b, white) {
    const k = b.indexOf(white ? 'K' : 'k'); if (k < 0) return false;
    for (let i = 0; i < 64; i++) if (b[i] && isWhite(b[i]) !== white && chessPseudo(b, i, true).includes(k)) return true;
    return false;
  }
  function chessLegal(b, f) {
    const p = b[f]; if (!p) return [];
    return chessPseudo(b, f, false).filter((t) => { const nb = b.slice(); nb[t] = nb[f]; nb[f] = ''; return !chessCheck(nb, isWhite(p)); });
  }
  /* ----- اتللو ----- */
  function revFlips(b, i, by) {
    if (b[i]) return []; const r = (i / 8) | 0, c = i % 8, o = by === 'h' ? 'g' : 'h', all = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue; const line = []; let rr = r + dr, cc = c + dc;
      while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === o) { line.push(rr * 8 + cc); rr += dr; cc += dc; }
      if (line.length && rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === by) all.push(...line);
    }
    return all;
  }
  const revMoves = (b, by) => { const o = []; for (let i = 0; i < 64; i++) if (!b[i] && revFlips(b, i, by).length) o.push(i); return o; };
  const GAMES = {

    chess: {
      name: 'شطرنج',
      init: () => ({ b: CHESS0.slice(), turn: 'h', w: null, last: null }),
      apply(s, by, mv) {
        const f = +mv.f, t = +mv.t;
        if (s.w || s.turn !== by || !(f >= 0 && f < 64 && t >= 0 && t < 64) || !s.b[f] || isWhite(s.b[f]) !== (by === 'h')) return false;
        if (!chessLegal(s.b, f).includes(t)) return false;
        let p = s.b[f]; const tr = (t / 8) | 0;
        if ((p === 'P' && tr === 0) || (p === 'p' && tr === 7)) p = p === 'P' ? 'Q' : 'q';
        s.b[t] = p; s.b[f] = ''; s.last = [f, t]; s.turn = other(by);
        const white = s.turn === 'h';
        let any = false; for (let i = 0; i < 64 && !any; i++) if (s.b[i] && isWhite(s.b[i]) === white && chessLegal(s.b, i).length) any = true;
        if (!any) s.w = chessCheck(s.b, white) ? by : 'draw';
        return true;
      },
      render({ s, box, st, me, say, mv, m }) {
        const white = me === 'h', sel = selMap.get(m.id), mine = s.turn === me && !s.w;
        const inChk = !s.w && chessCheck(s.b, s.turn === 'h');
        st.textContent = say() || (mine ? 'نوبت شماست' + (inChk ? ' — کیش!' : '') : 'منتظر ' + titleOf(S.cur || '') + (inChk ? ' — کیش!' : ''));
        const targets = sel != null && s.b[sel] ? chessLegal(s.b, sel) : [];
        const grid = el('div', 'chs');
        for (let k = 0; k < 64; k++) {
          const i = white ? k : 63 - k, r = (i / 8) | 0, c = i % 8, p = s.b[i];
          const b = el('button', 'sq ' + ((r + c) % 2 ? 'd' : 'l') + (sel === i ? ' sel' : '') + (targets.includes(i) ? ' tg' : '') + (s.last && s.last.includes(i) ? ' lm' : ''), p ? CHESS_G[p.toLowerCase()] : '');
          if (p) b.classList.add(isWhite(p) ? 'pw' : 'pb');
          b.type = 'button'; b.disabled = !mine;
          b.onclick = (e) => {
            e.stopPropagation();
            if (sel != null && targets.includes(i)) { selMap.delete(m.id); mv({ f: sel, t: i }); return; }
            if (p && isWhite(p) === white) selMap.set(m.id, i); else selMap.delete(m.id);
            refreshMsg(S.cur, m);
          };
          grid.append(b);
        }
        box.append(grid);
      },
    },
    rev: {
      name: 'اتللو',
      init: () => { const b = Array(64).fill(''); b[27] = 'g'; b[36] = 'g'; b[28] = 'h'; b[35] = 'h'; return { b, turn: 'h', w: null }; },
      apply(s, by, mv) {
        const i = +mv.i; if (s.w || s.turn !== by || !(i >= 0 && i < 64)) return false;
        const fl = revFlips(s.b, i, by); if (!fl.length) return false;
        s.b[i] = by; fl.forEach((k) => (s.b[k] = by));
        const o = other(by);
        if (revMoves(s.b, o).length) s.turn = o;
        else if (!revMoves(s.b, by).length) { const h = s.b.filter((x) => x === 'h').length, g = s.b.filter((x) => x === 'g').length; s.w = h === g ? 'draw' : h > g ? 'h' : 'g'; }
        return true;
      },
      render({ s, box, st, me, say, mv }) {
        const h = s.b.filter((x) => x === 'h').length, g = s.b.filter((x) => x === 'g').length, mineN = me === 'h' ? h : g;
        st.textContent = say() || (s.turn === me ? 'نوبت شماست' : 'منتظر ' + titleOf(S.cur || '')); st.textContent += '  ⚫ ' + faD(me === 'h' ? h : g) + ' · ⚪ ' + faD(me === 'h' ? g : h); void mineN;
        const ok = s.turn === me && !s.w ? revMoves(s.b, me) : [];
        const grid = el('div', 'rev');
        s.b.forEach((v, i) => { const b = el('button', 'sq' + (ok.includes(i) ? ' tg' : ''), v ? '●' : ''); if (v) b.classList.add(v === me ? 'mine' : 'theirs'); b.type = 'button'; b.disabled = !ok.includes(i); b.onclick = (e) => { e.stopPropagation(); mv({ i }); }; grid.append(b); });
        box.append(grid);
      },
    },
    mem: {
      name: 'بازی حافظه',
      init: () => { const sy = ['🍎', '🚗', '🐱', '⚽', '🌙', '🎵', '🔑', '🍕'], c = sy.concat(sy); for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; } return { c, m: Array(16).fill(''), f: [], turn: 'h', w: null, sc: { h: 0, g: 0 } }; },
      apply(s, by, mv) {
        const i = +mv.i; if (s.w || s.turn !== by || !(i >= 0 && i < 16) || s.m[i] || s.f.includes(i)) return false;
        if (s.f.length >= 2) s.f = [];
        s.f.push(i);
        if (s.f.length === 2) {
          if (s.c[s.f[0]] === s.c[s.f[1]]) { s.m[s.f[0]] = by; s.m[s.f[1]] = by; s.sc[by]++; s.f = []; if (s.m.every(Boolean)) s.w = s.sc.h === s.sc.g ? 'draw' : s.sc.h > s.sc.g ? 'h' : 'g'; }
          else s.turn = other(by);
        }
        return true;
      },
      render({ s, box, st, me, say, mv }) {
        st.textContent = say() || (s.turn === me ? 'نوبت شماست' : 'منتظر ' + titleOf(S.cur || '')); st.textContent += '  — ' + faD(s.sc[me]) + ' : ' + faD(s.sc[other(me)]);
        const grid = el('div', 'mem');
        s.c.forEach((v, i) => { const open = s.m[i] || s.f.includes(i), b = el('button', 'cd' + (open ? ' op' : '') + (s.m[i] ? (s.m[i] === me ? ' mine' : ' theirs') : ''), open ? v : '❓'); b.type = 'button'; b.disabled = !!open || !!s.w || s.turn !== me; b.onclick = (e) => { e.stopPropagation(); mv({ i }); }; grid.append(b); });
        box.append(grid);
      },
    },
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
  if (window.KIDG) Object.assign(GAMES, KIDG.games);
  const gameName = (t) => (GAMES[t] ? GAMES[t].name : 'بازی');
  const validGame = (t) => !!GAMES[t] && Object.prototype.hasOwnProperty.call(GAMES, t);
  const initGame = (t, s) => { if (t.startsWith('k_') && s && typeof s === 'object' && !Array.isArray(s) && s.w == null) { try { if (JSON.stringify(s).length < 9000) return JSON.parse(JSON.stringify(s)); } catch (e) { /* ignore */ } } return GAMES[t].init(); };

  function gameEl(m) {
    const g = GAMES[m.gm.type], s = m.gm.s || (m.gm.s = g.init()), box = el('div', 'game'), me = m.me ? 'h' : 'g', peer = S.cur || '';
    box.append(el('b', 'gmT', '🎮 ' + g.name));
    const st = el('div', 'gmS'); box.append(st);
    const say = () => (s.w ? (s.w === 'draw' ? '🤝 مساوی شد' : s.w === me ? '🏆 شما بردید!' : '😅 ' + titleOf(peer) + ' برد') : null);
    const mv = (x) => playMove(m, x);
    if (g.render) { try { g.render({ m, s, box, st, me, say, mv }); } catch (err) { st.textContent = 'بازی قابل نمایش نیست'; } }
    else if (m.gm.type === 'ttt') {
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
  function classicMenu() { openSheet('📜 بازی‌های کلاسیک دو نفره', [['rps', '✊ سنگ، کاغذ، قیچی'], ['chess', '♟️ شطرنج'], ['rev', '⚫ اتللو'], ['mem', '🧠 بازی حافظه']].map(([id, l]) => ({ label: l, fn: () => startGame(id) }))); }
  function gamesMenu() {
    if (!S.cur) return toast('اول یک گفتگو را باز کن');
    openSheet('🎮 بازی‌ها', [
      { label: '🔤 اسم و فامیل (سه‌بعدی و گرافیکی)', fn: () => XT6.start(S.cur) },
      { label: '👫 بازی‌های دو نفرهٔ سه‌بعدی و گرافیکی', fn: () => XT17.menu(() => classicMenu()) },
      { label: '🎨 نقاشی سه‌بعدی دو نفره با صدا', fn: () => XT12.invite(S.cur) },
      { label: '🧩 پازل مشترک با عکس خودمان', fn: () => XT13.start(S.cur) },
      { label: '🧒 بازی‌های کودکان (۶ تا ۱۲ سال) — ۳۸ بازی', fn: () => kidMenu() },
      { label: '👥 بازی‌های گروهی', fn: () => openSheet('👥 گروهی', [
        { label: '🎲 مجموعهٔ ۲۱ بازی گروهی', fn: () => XT9.menu(S.cur) },
        { label: '🎭 مافیا (حداقل ۴ نفر)', fn: () => XT8.start(S.cur) },
        { label: '⚡ چالش ۶۰ ثانیه‌ای', fn: () => XT7.challenge(S.cur) },
      ]) },
      { label: '📜 بازی‌های کلاسیک (دوز، شطرنج، اتللو…)', fn: () => classicMenu() },
    ]);
  }
  function storiesMenu() {
    openSheet('📖 قصه و درس', [
      { label: '🌙 قصه‌های صوتی آرام‌بخش کودکان (۶ تا ۹ سال)', fn: () => XTS.menu() },
      { label: '🧮 آموزش ابتدایی رزا — شهر ریاضی (بازی گرافیکی، دوم دبستان)', fn: () => XT23.open() },
      { label: '📚 درس‌های دوم ابتدایی (ریاضی و…)', fn: () => XT16.open() },
    ]);
  }
  function gamesHub() { openSheet('🎮 بازی‌ها و قصه‌ها', [{ label: '🎮 بازی‌ها', fn: () => gamesMenu() }, { label: '📖 قصه و درس', fn: () => storiesMenu() }]); }
  function kidMenu() {
    if (!window.KIDG) return;
    const { games, cats } = KIDG;
    openSheet('🧒 بازی‌های کودکان — دسته را انتخاب کن', cats.map(([c, t]) => ({ label: t + ' (' + Object.values(games).filter((g) => g.cat === c).length + ')', fn: () => openSheet(t, Object.keys(games).filter((id) => games[id].cat === c).map((id) => ({ label: games[id].name + ' · ' + games[id].age + ' سال', fn: () => startGame(id) }))) })));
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
    try { reply = (await api('/api/bot', { text, tz: (Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC') })).reply; } catch (e) { reply = '⚠️ ' + (e.message || 'خطا'); }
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
    if (!(await window.aiGate(60000, 'صدای این پیام برای تبدیل به متن فرستاده می‌شود.'))) return;
    toast('در حال تبدیل صدا به متن…');
    try {
      const wav = await toWav(await loadFile(m));
      const r = await fetch('/api/ai/transcribe', { method: 'POST', headers: { Authorization: 'Bearer ' + S.token, 'Content-Type': 'audio/wav' }, body: wav });
      const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'خطا ' + r.status);
      m.tr = (j.text || '').trim() || '(گفتاری شنیده نشد)'; await refreshMsg(key, m);
    } catch (e) { toast('تبدیل ناموفق بود: ' + (e.message || '')); }
  }

  async function sttBlob(blob) {
    if (!(await kvGet('sttOk'))) {
      if (!(await ask('تبدیل صدا به متن', { msg: 'صدا برای تبدیل به متن به سرویس هوش مصنوعی گوگل فرستاده می‌شود و از حالت کامل‌خصوصی خارج می‌شود. ادامه می‌دهی؟', ok: 'موافقم' }))) throw new Error('لغو شد');
      await kvSet('sttOk', true);
    }
    if (!(await window.aiGate())) throw new Error('لغو شد');
    const wav = await toWav(blob);
    const r = await fetch('/api/ai/transcribe', { method: 'POST', headers: { Authorization: 'Bearer ' + S.token, 'Content-Type': 'audio/wav' }, body: wav });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'خطا ' + r.status);
    return (j.text || '').trim();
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
  const PACKS = [
    { id: 'my', n: '⭐ من' },
    { id: 'em', n: '😀 حالت‌ها', e: '😀 😂 🤣 😍 🥰 😘 😎 🤩 🥳 😭 😡 😱 🤔 🙄 😴 🤗 😇 🤪 😬 🥺 😅 🙃 😏 🤯'.split(' ') },
    { id: 'hn', n: '👍 دست‌ها', e: '👍 👎 👏 🙌 🙏 💪 ✌️ 🤝 👌 🤞 🫶 👋 🤙 ☝️ ✊ 🫡'.split(' ') },
    { id: 'lv', n: '❤️ عشق', e: '❤️ 💕 💖 💘 💝 😻 💋 🌹 💐 💌 💞 🥂 💍 🫂 😚 💑'.split(' ') },
    { id: 'pt', n: '🎉 جشن', e: '🎉 🎊 🎂 🎁 🥳 🎈 🍾 🎆 🏆 🥇 🎵 🪩 🎯 🚀 ⭐ 🔥'.split(' ') },
    { id: 'an', n: '🐱 حیوانات', e: '🐱 🐶 🐻 🐼 🦊 🐵 🐸 🐧 🦁 🐯 🐰 🦄 🐢 🐙 🦋 🐥'.split(' ') },
    { id: 'fd', n: '🍔 غذا', e: '🍕 🍔 🍟 🌮 🍣 🍦 🍩 🍫 ☕ 🍉 🍓 🍗 🥙 🍜 🥗 🧁'.split(' ') },
    { id: 'tx', n: '💬 متنی', t: [['سلام 👋', '#1e88e5'], ['ممنون 🙏', '#43a047'], ['خسته نباشی 💪', '#fb8c00'], ['باشه ✅', '#00897b'], ['عالیه! 🔥', '#e53935'], ['منتظرم ⏳', '#8e24aa'], ['زنگ بزن 📞', '#3949ab'], ['بعداً حرف می‌زنیم', '#6d4c41'], ['دوستت دارم ❤️', '#d81b60'], ['شب بخیر 🌙', '#283593'], ['صبح بخیر ☀️', '#f9a825'], ['خدانگهدار 👋', '#546e7a'], ['ببخشید 🥺', '#7b1fa2'], ['مبارکه 🎉', '#c62828'], ['نه 🙅', '#455a64'], ['آره 👍', '#2e7d32']] },
  ];
  let stkTab = 'my';
  function drawSticker(it, size) {
    const c = el('canvas'); c.width = c.height = size; const g = c.getContext('2d');
    if (typeof it === 'string') { g.font = Math.round(size * 0.78) + 'px "Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(it, size / 2, size / 2 + size * 0.04); return c; }
    const [txt, col] = it, r = size * 0.12; g.fillStyle = col; g.beginPath(); g.roundRect(size * 0.05, size * 0.22, size * 0.9, size * 0.56, r); g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; let fs = size * 0.17; g.font = '700 ' + fs + 'px Vazirmatn,Tahoma,sans-serif';
    const words = txt.split(' '), lines = []; let cur = '';
    for (const w of words) { const t = cur ? cur + ' ' + w : w; if (g.measureText(t).width > size * 0.8 && cur) { lines.push(cur); cur = w; } else cur = t; } lines.push(cur);
    lines.forEach((l, i) => g.fillText(l, size / 2, size / 2 + (i - (lines.length - 1) / 2) * fs * 1.25)); return c;
  }
  async function sendPackSticker(it) {
    const c = drawSticker(it, 512); const blob = await new Promise((res) => c.toBlob(res, 'image/webp', 0.92)); $('#stk').hidden = true;
    sendFile(new File([blob], 'sticker.webp', { type: blob.type || 'image/webp' }), { kind: 'sticker' });
  }
  async function renderStk() {
    const grid = $('#stkGrid'); grid.textContent = ''; const tabs = $('#stkTabs');
    tabs.textContent = ''; PACKS.forEach((p) => { const b = el('button', p.id === stkTab ? 'on' : '', p.n); b.type = 'button'; b.onclick = () => { stkTab = p.id; renderStk(); }; tabs.append(b); });
    const pk = PACKS.find((p) => p.id === stkTab);
    if (pk && pk.id !== 'my') {
      const its = pk.e || pk.t; grid.classList.toggle('wide', !!pk.t);
      for (const it of its) { const bt = el('button', 'stkI'); bt.type = 'button'; bt.append(drawSticker(it, pk.t ? 200 : 160)); bt.onclick = () => sendPackSticker(it); grid.append(bt); }
      return;
    }
    grid.classList.remove('wide'); const l = await loadStk();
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
    const tabs = el('div'); tabs.id = 'stkTabs'; const grid = el('div'); grid.id = 'stkGrid'; const inp = el('input'); inp.type = 'file'; inp.id = 'stkIn'; inp.accept = 'image/*'; inp.hidden = true;
    inp.onchange = async () => { const f = inp.files[0]; inp.value = ''; if (f) await makeSticker(f); };
    p.append(h, tabs, grid, inp); document.body.append(p);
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
    if (XT11.kidOn()) return XT11.kidMenu();
    openSheet('منو', [
      { head: '🎮 بازی و قصه' },
      { label: '🎮 بازی‌ها (داخل یک گفتگو)', fn: () => gamesMenu() },
      { label: '📖 قصه و درس', fn: () => storiesMenu() },
      ...XT11.menuGroup(),
      { head: '💬 گفتگو', acc: true },
      { label: '👥 گروه جدید', fn: () => $('#btnGroup').click() },
      { label: '📢 کانال جدید', fn: () => XT2.createChannel() },
      { label: '👤 پروفایل من', fn: () => openProfile() },
      { head: '🧰 ابزارها', acc: true },
      { label: '⭐ پیام‌های ستاره‌دار', fn: () => XT2.showStarred() },
      { label: '🏠 املاک (کلید)', fn: openKelid },
      { label: '🏷️ استیکرهای من', fn: openStk },
      { label: '🎅 استیکر سه‌بعدی زنده', fn: () => XT22.openChat() },
      { label: '🎚️ کیفیت سه‌بعدی: ' + ['کم (روان‌تر)', 'متوسط', 'بالا (زیباتر)'][XTQ.tier()] + ' — برای تغییر بزن', fn: () => { XTQ.set((XTQ.tier() + 1) % 3); toast('کیفیت عوض شد؛ اپ دوباره باز می‌شود'); setTimeout(() => location.reload(), 700); } },
      { label: '📶 چه کسی در دسترس تماس است؟', fn: () => XT24.open() },
      { label: (()=>{try{return localStorage.getItem('no3d')==='1'}catch(e){return false}})() ? '🧊 حالت سبک: روشن (سه‌بعدی خاموش) — برای روشن‌کردن سه‌بعدی بزن' : '🧊 حالت سبک: خاموش‌کردن همهٔ سه‌بعدی‌ها (برای عیب‌یابی دوربین)', fn: () => { try { localStorage.setItem('no3d', localStorage.getItem('no3d') === '1' ? '0' : '1'); } catch (e) {} location.reload(); } },
      
      { label: '📝 یادداشت‌های من', fn: () => XT2.openNotes() },
      { label: '⏰ زمان‌بندی‌ها و یادآورها', fn: () => XT2.schedList() },
      { label: '🤖 ربات هوا و فوتبال', fn: () => { document.body.classList.add('inroom'); openChat('b:bot'); } },
      { head: '⚙️ تنظیمات', acc: true },
      ...settingsMenu('entries'),
      { head: '👤 حساب', acc: true },
      { label: '🚪 خروج از حساب', danger: true, fn: () => $('#btnLogout').click() },
      { label: '🗑️ حذف حساب کاربری', danger: true, fn: () => deleteAccount() },
    ]);
  }

  /* ================= منوها ================= */
  function attachSheet() {
    if (!S.cur) return;
    const bot = isBot(S.cur);
    if (bot) return toast('به ربات فقط متن بفرست');
    openSheet('افزودن', [
      { head: '🎮 بازی و قصه' },
      { label: '🎮 بازی‌ها (اسم و فامیل، سه‌بعدی، نقاشی…)', fn: () => gamesMenu() },
      { label: '📖 قصه و درس', fn: () => storiesMenu() },
      { head: '📎 ارسال' },
      { label: '🖼️ عکس و فایل', fn: () => $('#fileIn').click() },
      { label: '👁️ عکس یک‌بار دیدن', fn: () => { window.__vo = true; $('#fileIn').click(); } },
      { label: '📊 نظرسنجی', fn: () => XT2.newPoll() },
      { label: '🎥 ویدیو پیام گرد', fn: () => XT2.recVideo() },
      { label: '🏷️ استیکرها', fn: openStk },
      { label: '🎅 استیکر سه‌بعدی زنده', fn: () => XT22.openChat() },
      { label: '📶 چه کسی در دسترس تماس است؟', fn: () => XT24.open() },
      { label: (()=>{try{return localStorage.getItem('no3d')==='1'}catch(e){return false}})() ? '🧊 حالت سبک: روشن (سه‌بعدی خاموش) — برای روشن‌کردن سه‌بعدی بزن' : '🧊 حالت سبک: خاموش‌کردن همهٔ سه‌بعدی‌ها (برای عیب‌یابی دوربین)', fn: () => { try { localStorage.setItem('no3d', localStorage.getItem('no3d') === '1' ? '0' : '1'); } catch (e) {} location.reload(); } },
      
      { head: '🧰 بیشتر' },
      { label: '❓ سوال روز', fn: () => XT7.qotd(S.cur) },
      { label: '⏰ پیام زمان‌بندی‌شده', fn: () => XT7.schedMenu(S.cur) },
      { label: '⏳ کپسول زمان (قفل تا تاریخ دلخواه)', fn: () => XT11.capsuleNew() },
      { label: '🌐 ترجمهٔ متن نوشته‌شده (فارسی/اسپانیایی/انگلیسی)', fn: () => XT11.draftTr() },
      { label: '📍 موقعیت مکانی', fn: () => openSheet('موقعیت مکانی', [{ label: '📍 فقط موقعیت فعلی', fn: () => shareLoc(0) }, { label: '🔴 زنده — ۱۵ دقیقه', fn: () => shareLoc(15) }, { label: '🔴 زنده — ۱ ساعت', fn: () => shareLoc(60) }, { label: '🔴 زنده — ۸ ساعت', fn: () => shareLoc(480) }]) },
    ]);
  }
  function menuItems(m, items) {
    const key = S.cur;
    if (m.f && (m.f.kind === 'voice' || m.f.kind === 'audio')) items.unshift({ label: m.tr ? '📝 تبدیل دوباره به متن' : '📝 تبدیل به متن', fn: () => transcribe(m, key) });
    if (m.f && m.f.kind === 'sticker') items.unshift({ label: '➕ افزودن به استیکرهای من', fn: async () => { try { await addSticker(await loadFile(m)); toast('به استیکرهای تو اضافه شد'); } catch { toast('فایل در دسترس نیست'); } } });
    if (window.XT3M) XT3M.msgItems(m, items);
    if (m.tr) items.push({ label: '🧹 پاک کردن متن تبدیل‌شده', fn: () => { delete m.tr; refreshMsg(key, m); } });
  }
  function roomUi(name) {
    const bot = isBot(name);
    document.body.classList.toggle('botroom', bot);
    $('#msgIn').placeholder = bot ? '/help یا /weather سالامانکا' : 'پیام';
  }
  return { _g: GAMES, _play: playMove, openStk, sttBlob, closePanels, mainMenu, openTV, openKelid, attach: attachSheet, gameEl, gameName, validGame, initGame, locEl, cleanLoc, onCtl, onBot, botAsk, ensureBot, menuItems, roomUi };
})();
window.XT = XT;
