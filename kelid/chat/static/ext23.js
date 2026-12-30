/* XT23: شهر ریاضی رزا — ریاضی دوم دبستان به شکل بازی‌های گرافیکی. محتوا اصل است (نه کپی کتاب). */
const XT23 = (() => {
  const FA = (n) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = (a) => a[rnd(0, a.length - 1)];
  const shuf = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const svg = (w, h, s) => '<svg viewBox="0 0 ' + w + ' ' + h + '" style="width:100%;max-width:' + w + 'px;height:auto" xmlns="http://www.w3.org/2000/svg">' + s + '</svg>';
  const KEY = 'rzMath';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };
  const save = (p) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* ignore */ } };
  const ROUNDS = 8;
  let box = null;
  const say = (t) => { try { const u = new SpeechSynthesisUtterance(t); u.lang = 'fa-IR'; u.rate = 0.9; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { /* ignore */ } };

  /* ---------- تصویرهای هر بازی ---------- */
  // ۱) باغ: سینی‌های ده‌تایی + تک‌ها
  function orchard(n, e) {
    const tens = Math.floor(n / 10), ones = n % 10; let s = '', x = 6;
    for (let t = 0; t < tens; t++) {
      s += '<rect x="' + x + '" y="8" width="62" height="112" rx="10" fill="#ffe0b2" stroke="#e65100" stroke-width="2"/>';
      for (let i = 0; i < 10; i++) s += '<text x="' + (x + 8 + (i % 2) * 26) + '" y="' + (32 + Math.floor(i / 2) * 21) + '" font-size="19">' + e + '</text>';
      x += 70;
    }
    for (let i = 0; i < ones; i++) s += '<text x="' + (x + (i % 5) * 26) + '" y="' + (34 + Math.floor(i / 5) * 30) + '" font-size="24">' + e + '</text>';
    return svg(Math.max(120, x + (ones ? 140 : 0)), 130, s);
  }
  // ۲) قورباغه روی خط عدد
  function hop(a, b) {
    const max = Math.max(a + b, 20), W = 330, u = (W - 30) / max, X = (v) => 15 + v * u; let s = '<line x1="10" y1="80" x2="' + (W - 5) + '" y2="80" stroke="#37474f" stroke-width="3"/>';
    for (let v = 0; v <= max; v += max > 30 ? 5 : 1) s += '<line x1="' + X(v) + '" y1="74" x2="' + X(v) + '" y2="86" stroke="#37474f"/><text x="' + X(v) + '" y="102" font-size="9" text-anchor="middle" fill="#37474f">' + FA(v) + '</text>';
    s += '<path d="M' + X(0) + ' 70 Q' + (X(0) + X(a)) / 2 + ' 5 ' + X(a) + ' 70" fill="none" stroke="#ef5350" stroke-width="3" stroke-dasharray="5 4"/><text x="' + (X(0) + X(a)) / 2 + '" y="22" font-size="13" text-anchor="middle" fill="#c62828">+' + FA(a) + '</text>';
    s += '<path d="M' + X(a) + ' 70 Q' + (X(a) + X(a + b)) / 2 + ' 5 ' + X(a + b) + ' 70" fill="none" stroke="#1e88e5" stroke-width="3" stroke-dasharray="5 4"/><text x="' + (X(a) + X(a + b)) / 2 + '" y="22" font-size="13" text-anchor="middle" fill="#1565c0">+' + FA(b) + '</text>';
    s += '<text x="' + (X(a + b) - 10) + '" y="72" font-size="22">🐸</text>';
    return svg(W, 112, s);
  }
  // ۳) بادکنک
  function balloons(n, k) {
    let s = ''; const cols = ['#ef5350', '#ffa726', '#66bb6a', '#42a5f5', '#ab47bc', '#ec407a'];
    for (let i = 0; i < n; i++) {
      const x = 22 + (i % 10) * 31, y = 24 + Math.floor(i / 10) * 52, gone = i >= n - k;
      s += gone ? '<text x="' + (x - 11) + '" y="' + (y + 8) + '" font-size="22" opacity=".85">💥</text>' : '<ellipse cx="' + x + '" cy="' + y + '" rx="12" ry="15" fill="' + cols[i % 6] + '"/><line x1="' + x + '" y1="' + (y + 15) + '" x2="' + x + '" y2="' + (y + 26) + '" stroke="#555"/>';
    }
    return svg(340, 28 + Math.ceil(n / 10) * 52, s);
  }
  // ۴) بشقاب‌ها
  function plates(g, c, e) {
    let s = '';
    for (let i = 0; i < g; i++) {
      const x = 8 + (i % 4) * 82, y = 4 + Math.floor(i / 4) * 78;
      s += '<circle cx="' + (x + 36) + '" cy="' + (y + 36) + '" r="34" fill="#fff" stroke="#8d6e63" stroke-width="3"/>';
      for (let j = 0; j < c; j++) { const a = (j / c) * 6.283; s += '<text x="' + (x + 36 + Math.cos(a) * (c > 1 ? 15 : 0) - 8) + '" y="' + (y + 36 + Math.sin(a) * (c > 1 ? 15 : 0) + 7) + '" font-size="17">' + e + '</text>'; }
    }
    return svg(340, 8 + Math.ceil(g / 4) * 78, s);
  }
  // ۵) ساعت
  function clock(h, m) {
    let s = '<circle cx="80" cy="80" r="72" fill="#fffde7" stroke="#f57f17" stroke-width="5"/>';
    for (let i = 1; i <= 12; i++) { const a = i * Math.PI / 6; s += '<text x="' + (80 + Math.sin(a) * 56) + '" y="' + (86 - Math.cos(a) * 56) + '" font-size="16" text-anchor="middle" font-weight="bold" fill="#5d4037">' + i + '</text>'; }
    const ha = ((h % 12) + m / 60) * Math.PI / 6, ma = m * Math.PI / 30;
    s += '<line x1="80" y1="80" x2="' + (80 + Math.sin(ha) * 34) + '" y2="' + (80 - Math.cos(ha) * 34) + '" stroke="#c62828" stroke-width="7" stroke-linecap="round"/><line x1="80" y1="80" x2="' + (80 + Math.sin(ma) * 52) + '" y2="' + (80 - Math.cos(ma) * 52) + '" stroke="#1565c0" stroke-width="4" stroke-linecap="round"/><circle cx="80" cy="80" r="5" fill="#333"/>';
    return svg(160, 160, s);
  }
  // ۶) ارزش مکانی: میله‌ها
  function placeSvg(t, o) {
    let s = '', x = 6;
    for (let i = 0; i < t; i++) { s += '<rect x="' + x + '" y="6" width="14" height="70" rx="3" fill="#64b5f6" stroke="#1565c0"/>'; for (let k = 1; k < 10; k++) s += '<line x1="' + x + '" y1="' + (6 + k * 7) + '" x2="' + (x + 14) + '" y2="' + (6 + k * 7) + '" stroke="#1565c0" stroke-width=".6"/>'; x += 19; }
    x += 14; for (let i = 0; i < o; i++) { s += '<rect x="' + x + '" y="' + (64 - Math.floor(i / 5) * 0) + '" width="12" height="12" rx="2" fill="#81c784" stroke="#2e7d32"/>'; x += 15; }
    return svg(Math.max(120, x + 6), 84, s);
  }

  /* ---------- تولید پرسش‌ها ---------- */
  const FR = ['🍎', '🍊', '🍓', '🍐', '🍋'], CK = ['🍪', '🍓', '🧁', '🍬'];
  function opts(ans, lo, hi) { const s = new Set([ans]); let g = 0; while (s.size < 3 && g++ < 60) { const d = pick([-10, -2, -1, 1, 2, 10]); const v = ans + d; if (v >= lo && v <= hi) s.add(v); } while (s.size < 3) s.add(ans + s.size); return shuf([...s]); }
  const G = [
    { id: 'orchard', ico: '🍎', title: 'باغ میوه', sub: 'ده‌تایی و یکی', col: '#e53935', intro: 'در باغ، هر سینی ده‌تا میوه دارد. سینی‌ها و تک‌ها را بشمار!',
      q(r) { const n = r < 3 ? rnd(11, 39) : r < 6 ? rnd(30, 79) : rnd(60, 99), e = pick(FR); return { img: orchard(n, e), text: 'چند میوه داریم؟', ans: n, o: opts(n, 10, 99), hint: FA(Math.floor(n / 10)) + ' سینی ده‌تایی = ' + FA(Math.floor(n / 10) * 10) + '، و ' + FA(n % 10) + ' تا هم تک. جمعاً ' + FA(n) }; } },
    { id: 'frog', ico: '🐸', title: 'قورباغهٔ جهنده', sub: 'جمع', col: '#43a047', intro: 'قورباغه روی خط عدد می‌پرد. هر پرش یعنی جمع!',
      q(r) { const a = r < 3 ? rnd(2, 9) : rnd(11, 38), b = r < 3 ? rnd(2, 9) : r < 6 ? rnd(2, 9) : rnd(11, 29); return { img: hop(a, b), text: FA(a) + ' + ' + FA(b) + ' = ؟', ans: a + b, o: opts(a + b, 2, 99), hint: 'از ' + FA(a) + ' شروع کن و ' + FA(b) + ' تا جلو برو: ' + FA(a + b) }; } },
    { id: 'balloon', ico: '🎈', title: 'بادکنک‌ترکان', sub: 'تفریق', col: '#8e24aa', intro: 'چند بادکنک ترکیدند؟ بقیه را بشمار. این یعنی تفریق!',
      q(r) { const n = r < 4 ? rnd(8, 20) : rnd(21, 40), k = rnd(2, Math.min(9, n - 2)); return { img: balloons(n, k), text: 'از ' + FA(n) + ' بادکنک، ' + FA(k) + ' تا ترکید. چندتا ماند؟', ans: n - k, o: opts(n - k, 0, 99), hint: FA(n) + ' − ' + FA(k) + ' = ' + FA(n - k) }; } },
    { id: 'cake', ico: '🍪', title: 'مهمانی شیرینی', sub: 'ضرب', col: '#fb8c00', intro: 'چند بشقاب، در هر بشقاب چند شیرینی. جمع تکراری می‌شود ضرب!',
      q(r) { const g = r < 4 ? rnd(2, 4) : rnd(3, 8), c = r < 4 ? pick([2, 5, 10]) : rnd(2, 6), e = pick(CK); return { img: plates(g, c, e), text: FA(g) + ' بشقاب و در هر کدام ' + FA(c) + ' تا. روی هم چندتا؟', ans: g * c, o: opts(g * c, 2, 99), hint: Array(g).fill(FA(c)).join(' + ') + ' = ' + FA(g * c) + '  (' + FA(g) + ' × ' + FA(c) + ')' }; } },
    { id: 'clock', ico: '🕐', title: 'ساعت‌شناس', sub: 'ساعت', col: '#039be5', intro: 'عقربهٔ کوتاه ساعت را نشان می‌دهد و عقربهٔ بلند دقیقه را.',
      q(r) { const h = rnd(1, 12), m = r < 4 ? 0 : pick([0, 30]); const lab = (hh, mm) => FA(hh) + (mm ? ' و نیم' : ''); const ans = h * 100 + m; const o = new Set([ans]); while (o.size < 3) { const hh = rnd(1, 12), mm = pick([0, 30]); o.add(hh * 100 + mm); } return { img: clock(h, m), text: 'ساعت چند است؟', ans, o: shuf([...o]), fmt: (v) => lab(Math.floor(v / 100), v % 100), hint: 'عقربهٔ کوتاه روی ' + FA(h) + (m ? ' و بلند روی ۶ است، یعنی نیم' : ' و بلند روی ۱۲ است، یعنی دقیق') }; } },
    { id: 'place', ico: '🧱', title: 'برج‌ساز', sub: 'ارزش مکانی', col: '#00897b', intro: 'هر میلهٔ آبی ۱۰ تاست و هر مکعب سبز ۱ تا. عدد را بساز!', build: true,
      q(r) { const n = r < 3 ? rnd(11, 49) : rnd(30, 99); return { text: 'عدد ' + FA(n) + ' را بساز', ans: n, hint: FA(n) + ' = ' + FA(Math.floor(n / 10)) + ' میله + ' + FA(n % 10) + ' مکعب' }; } },
  ];

  /* ---------- رابط ---------- */
  const css = '#rzm{position:fixed;inset:0;z-index:99990;background:linear-gradient(#b3e5fc,#e1f5fe 45%,#c8e6c9);overflow:auto;font-family:inherit;color:#263238;direction:rtl}#rzm .bt{border:0;border-radius:18px;font:inherit;font-weight:bold;cursor:pointer;padding:12px 16px;box-shadow:0 4px 0 rgba(0,0,0,.2);transition:transform .1s}#rzm .bt:active{transform:translateY(3px);box-shadow:0 1px 0 rgba(0,0,0,.2)}#rzm .top{display:flex;align-items:center;gap:8px;padding:10px 12px;position:sticky;top:0;background:#ffffffcc;backdrop-filter:blur(4px)}#rzm .isl{width:46%;margin:2%;border-radius:26px;padding:14px 6px;color:#fff;text-align:center;box-shadow:0 6px 0 rgba(0,0,0,.22);cursor:pointer;border:0;font:inherit;transform:rotate(var(--r))}#rzm .isl b{display:block;font-size:17px;margin-top:2px}#rzm .card{margin:10px auto;max-width:420px;background:#fff;border-radius:24px;padding:14px;box-shadow:0 6px 0 rgba(0,0,0,.12);text-align:center}#rzm .ch{display:block;width:100%;margin:8px 0;font-size:24px;color:#fff}#rzm .pop{animation:rzp .5s}@keyframes rzp{0%{transform:scale(.6)}60%{transform:scale(1.15)}100%{transform:scale(1)}}@keyframes rzf{to{transform:translateY(110vh) rotate(540deg)}}#rzm .cf{position:fixed;top:-30px;font-size:26px;animation:rzf 2.4s linear forwards;pointer-events:none}@keyframes rzb{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}#rzm .mas{font-size:64px;display:inline-block;animation:rzb 2s ease-in-out infinite}';
  const stars = (n) => '⭐'.repeat(n) + '☆'.repeat(3 - n);
  function mount() {
    if (box) return; const st = document.createElement('style'); st.textContent = css; document.head.append(st);
    box = document.createElement('div'); box.id = 'rzm'; document.body.append(box);
  }
  function bt(txt, fn, bg, ex) { const b = document.createElement('button'); b.className = 'bt'; b.innerHTML = txt; b.style.cssText = 'background:' + (bg || '#fff') + ';color:' + (bg ? '#fff' : '#263238') + ';' + (ex || ''); b.onclick = fn; return b; }
  function confetti() { for (let i = 0; i < 26; i++) { const c = document.createElement('div'); c.className = 'cf'; c.textContent = pick(['🎉', '⭐', '🌸', '💖', '✨', '🎈']); c.style.left = rnd(2, 94) + '%'; c.style.animationDelay = (Math.random() * 0.8) + 's'; box.append(c); setTimeout(() => c.remove(), 3500); } }
  function top(title, back) { const t = document.createElement('div'); t.className = 'top'; const x = bt('→', back, '#546e7a', 'padding:6px 14px;font-size:18px'); const h = document.createElement('b'); h.style.cssText = 'flex:1;font-size:17px'; h.textContent = title; t.append(x, h); return t; }

  function home() {
    box.innerHTML = ''; const p = load(); const tot = G.reduce((s, g) => s + (p[g.id] || 0), 0);
    box.append(top('🧮 شهر ریاضی رزا', close));
    const hd = document.createElement('div'); hd.style.cssText = 'text-align:center;padding:6px 14px';
    hd.innerHTML = '<div class="mas">👧</div><div style="font-size:19px;font-weight:bold">سلام رزا! به شهر ریاضی خوش آمدی 🌈</div><div style="margin-top:4px">یک جزیره انتخاب کن و بازی کن. ستاره‌هایت: <b>' + FA(tot) + ' / ' + FA(G.length * 3) + '</b> ⭐</div>';
    box.append(hd);
    const w = document.createElement('div'); w.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:center;padding:6px';
    G.forEach((g, i) => { const b = document.createElement('button'); b.className = 'isl'; b.style.cssText = 'background:' + g.col + ';--r:' + (i % 2 ? 2 : -2) + 'deg'; b.innerHTML = '<div style="font-size:52px;line-height:1.1">' + g.ico + '</div><b>' + g.title + '</b><div style="font-size:13px;opacity:.9">' + g.sub + '</div><div style="margin-top:4px;font-size:18px">' + stars(p[g.id] || 0) + '</div>'; b.onclick = () => play(g); w.append(b); });
    box.append(w);
  }

  function play(g) {
    let r = 0, ok = 0, tries = 0;
    const next = () => {
      if (r >= ROUNDS) return end();
      box.innerHTML = ''; box.append(top(g.ico + ' ' + g.title, home));
      const q = g.q(r), c = document.createElement('div'); c.className = 'card';
      const bar = '<div style="height:10px;background:#eceff1;border-radius:6px;margin-bottom:8px"><div style="width:' + (r / ROUNDS * 100) + '%;height:100%;background:' + g.col + ';border-radius:6px"></div></div>';
      c.innerHTML = bar + (r === 0 ? '<div style="background:#fff8e1;border-radius:14px;padding:8px;margin-bottom:8px">👧 ' + g.intro + '</div>' : '') + (q.img ? '<div>' + q.img + '</div>' : '') + '<div style="font-size:21px;font-weight:bold;margin:8px 0">' + q.text + '</div>';
      const fb = document.createElement('div'); fb.style.cssText = 'min-height:44px;font-size:17px;margin-top:8px';
      tries = 0;
      const answer = (v, el) => {
        if (v === q.ans) { if (tries === 0) ok++; if (el) el.classList.add('pop'); fb.innerHTML = '<span style="color:#2e7d32">🎉 آفرین رزا! درست بود</span>'; say('آفرین'); [...c.querySelectorAll('button')].forEach((b) => b.disabled = true); setTimeout(() => { r++; next(); }, 1100); }
        else { tries++; fb.innerHTML = '<span style="color:#c62828">اشکال نداره، دوباره امتحان کن 💪</span><br><small>' + (tries > 1 ? '💡 ' + q.hint : 'یک بار دیگر فکر کن') + '</small>'; if (el) { el.style.opacity = '.35'; el.disabled = true; } }
      };
      if (g.build) {
        let t = 0, o = 0; const vis = document.createElement('div'); vis.style.minHeight = '90px'; const cnt = document.createElement('div'); cnt.style.cssText = 'font-size:28px;font-weight:bold;margin:4px';
        const upd = () => { vis.innerHTML = placeSvg(t, o); cnt.textContent = FA(t * 10 + o); };
        const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:8px;justify-content:center;flex-wrap:wrap';
        row.append(bt('➕ میله (۱۰)', () => { if (t < 9) t++; upd(); }, '#1e88e5'), bt('➖ میله', () => { if (t) t--; upd(); }, '#90a4ae'), bt('➕ مکعب (۱)', () => { if (o < 9) o++; upd(); }, '#43a047'), bt('➖ مکعب', () => { if (o) o--; upd(); }, '#90a4ae'));
        c.append(vis, cnt, row, bt('✅ همین است!', () => answer(t * 10 + o), g.col, 'width:100%;margin-top:10px;font-size:20px')); upd();
      } else q.o.forEach((v, i) => { const b = bt(q.fmt ? q.fmt(v) : FA(v), function () { answer(v, this); }, ['#e53935', '#1e88e5', '#43a047'][i], ''); b.classList.add('ch'); c.append(b); });
      c.append(fb); box.append(c);
    };
    const end = () => {
      const s = ok >= 7 ? 3 : ok >= 5 ? 2 : 1, p = load(); p[g.id] = Math.max(p[g.id] || 0, s); save(p);
      box.innerHTML = ''; box.append(top(g.title, home)); const c = document.createElement('div'); c.className = 'card';
      c.innerHTML = '<div class="mas">' + (s === 3 ? '🏆' : s === 2 ? '🌟' : '💪') + '</div><div style="font-size:30px;margin:6px">' + stars(s) + '</div><div style="font-size:19px;font-weight:bold">' + (s === 3 ? 'عالی بود رزا! ریاضی‌دان کوچولو 🎊' : s === 2 ? 'خیلی خوب بود! یک بار دیگر ۳ ستاره می‌شوی' : 'تمرین می‌خواهد، اما تو می‌توانی!') + '</div><div style="margin:6px">بدون اشتباه: ' + FA(ok) + ' از ' + FA(ROUNDS) + '</div>';
      c.append(bt('🔁 دوباره بازی', () => play(g), g.col, 'margin:6px'), bt('🏝️ جزیره‌ها', home, '#546e7a', 'margin:6px')); box.append(c); if (s >= 2) confetti(); say('آفرین');
    };
    next();
  }
  function close() { if (box) { box.remove(); box = null; } }
  function open() { mount(); home(); }
  return { open, close, G, _t: { opts, hop, clock, orchard } };
})();
