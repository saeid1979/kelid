/* XT23: شهر ریاضی رزا — بازی‌های گرافیکی بر اساس ۸ فصل کتاب ریاضی دوم دبستان (عنوان فصل‌ها از فهرست رسمی؛ سؤال‌ها و تصویرها اصل‌اند، نه کپی کتاب). */
const XT23 = (() => {
  const FA = (n) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = (a) => a[rnd(0, a.length - 1)];
  const shuf = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const svg = (w, h, s) => '<svg viewBox="0 0 ' + w + ' ' + h + '" style="width:100%;max-width:' + w + 'px;height:auto" xmlns="http://www.w3.org/2000/svg">' + s + '</svg>';
  const T = (x, y, t, o) => '<text x="' + x + '" y="' + y + '" ' + (o || '') + '>' + t + '</text>';
  const KEY = 'rzMath2', ROUNDS = 6;
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };
  const save = (p) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* ignore */ } };
  const say = (t) => { try { const u = new SpeechSynthesisUtterance(t); u.lang = 'fa-IR'; u.rate = 0.9; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { /* ignore */ } };
  const W = (n) => { try { return XT16._t.words(n); } catch (e) { return FA(n); } };
  let box = null;

  function opts(ans, lo, hi, steps) { const s = new Set([ans]); let g = 0; const st = steps || [-10, -2, -1, 1, 2, 10]; while (s.size < 3 && g++ < 80) { const v = ans + pick(st); if (v >= lo && v <= hi) s.add(v); } let k = 1; while (s.size < 3) s.add(ans + k++); return shuf([...s]); }
  const txt3 = (o, ans) => shuf([...new Set([ans, ...o])].slice(0, 3).concat(o.includes(ans) ? [] : [])).slice(0, 3);
  const choose = (ans, pool) => { const o = shuf(pool.filter((x) => x !== ans)).slice(0, 2); o.push(ans); return shuf(o); };

  /* ---------- تصویرها ---------- */
  function tray(n, e) { // سینی‌های ده‌تایی (۲ ستون × ۵ ردیف) + تک‌ها
    const tens = Math.floor(n / 10), ones = n % 10; let s = '', x = 6;
    for (let t = 0; t < tens; t++) {
      s += '<rect x="' + x + '" y="6" width="66" height="136" rx="10" fill="#ffe0b2" stroke="#e65100" stroke-width="2.5"/>';
      for (let i = 0; i < 10; i++) s += T(x + 20 + (i % 2) * 27, 28 + Math.floor(i / 2) * 25, e, 'font-size="21" text-anchor="middle" dominant-baseline="central"');
      x += 74;
    }
    x += 6;
    for (let i = 0; i < ones; i++) s += T(x + 14 + (i % 5) * 30, 28 + Math.floor(i / 5) * 32, e, 'font-size="25" text-anchor="middle" dominant-baseline="central"');
    return svg(Math.max(130, x + (ones ? 160 : 0)), 148, s);
  }
  function hop(a, b) {
    const max = Math.max(a + b, 20), Wd = 330, u = (Wd - 30) / max, X = (v) => 15 + v * u; let s = '<line x1="10" y1="80" x2="' + (Wd - 5) + '" y2="80" stroke="#37474f" stroke-width="3"/>';
    for (let v = 0; v <= max; v += max > 30 ? 5 : 1) s += '<line x1="' + X(v) + '" y1="74" x2="' + X(v) + '" y2="86" stroke="#37474f"/>' + T(X(v), 102, FA(v), 'font-size="9" text-anchor="middle" fill="#37474f"');
    const arc = (p, q, c, l) => '<path d="M' + X(p) + ' 70 Q' + (X(p) + X(q)) / 2 + ' 5 ' + X(q) + ' 70" fill="none" stroke="' + c + '" stroke-width="3" stroke-dasharray="5 4"/>' + T((X(p) + X(q)) / 2, 22, l, 'font-size="13" text-anchor="middle" fill="' + c + '"');
    return svg(Wd, 112, arc(0, a, '#c62828', '+' + FA(a)) + arc(a, a + b, '#1565c0', '+' + FA(b)) + s + T(X(a + b) - 10, 72, '🐸', 'font-size="22"'));
  }
  function balloons(n, k) {
    let s = ''; const cols = ['#ef5350', '#ffa726', '#66bb6a', '#42a5f5', '#ab47bc', '#ec407a'];
    for (let i = 0; i < n; i++) { const x = 22 + (i % 10) * 31, y = 24 + Math.floor(i / 10) * 52, gone = i >= n - k; s += gone ? T(x - 11, y + 8, '💥', 'font-size="22" opacity=".85"') : '<ellipse cx="' + x + '" cy="' + y + '" rx="12" ry="15" fill="' + cols[i % 6] + '"/><line x1="' + x + '" y1="' + (y + 15) + '" x2="' + x + '" y2="' + (y + 26) + '" stroke="#555"/>'; }
    return svg(340, 28 + Math.ceil(n / 10) * 52, s);
  }
  function plates(g, c, e) {
    let s = '';
    for (let i = 0; i < g; i++) { const x = 8 + (i % 4) * 82, y = 4 + Math.floor(i / 4) * 78; s += '<circle cx="' + (x + 36) + '" cy="' + (y + 36) + '" r="34" fill="#fff" stroke="#8d6e63" stroke-width="3"/>'; for (let j = 0; j < c; j++) { const a = (j / c) * 6.283; s += T(x + 36 + Math.cos(a) * (c > 1 ? 15 : 0), y + 36 + Math.sin(a) * (c > 1 ? 15 : 0), e, 'font-size="17" text-anchor="middle" dominant-baseline="central"'); } }
    return svg(340, 8 + Math.ceil(g / 4) * 78, s);
  }
  function clock(h, m) {
    let s = '<circle cx="80" cy="80" r="72" fill="#fffde7" stroke="#f57f17" stroke-width="5"/>';
    for (let i = 1; i <= 12; i++) { const a = i * Math.PI / 6; s += T(80 + Math.sin(a) * 56, 86 - Math.cos(a) * 56, i, 'font-size="16" text-anchor="middle" font-weight="bold" fill="#5d4037"'); }
    const ha = ((h % 12) + m / 60) * Math.PI / 6, ma = m * Math.PI / 30;
    return svg(160, 160, s + '<line x1="80" y1="80" x2="' + (80 + Math.sin(ha) * 34) + '" y2="' + (80 - Math.cos(ha) * 34) + '" stroke="#c62828" stroke-width="7" stroke-linecap="round"/><line x1="80" y1="80" x2="' + (80 + Math.sin(ma) * 52) + '" y2="' + (80 - Math.cos(ma) * 52) + '" stroke="#1565c0" stroke-width="4" stroke-linecap="round"/><circle cx="80" cy="80" r="5" fill="#333"/>');
  }
  function blocks(h, t, o) { // صدتایی (مربع)، دهتایی (میله)، یکی (مکعب)
    let s = '', x = 6;
    for (let i = 0; i < h; i++) { s += '<rect x="' + x + '" y="6" width="56" height="56" rx="4" fill="#ffcc80" stroke="#ef6c00"/>'; for (let k = 1; k < 10; k++) s += '<line x1="' + (x + k * 5.6) + '" y1="6" x2="' + (x + k * 5.6) + '" y2="62" stroke="#ef6c00" stroke-width=".4"/><line x1="' + x + '" y1="' + (6 + k * 5.6) + '" x2="' + (x + 56) + '" y2="' + (6 + k * 5.6) + '" stroke="#ef6c00" stroke-width=".4"/>'; x += 62; }
    if (h) x += 8;
    for (let i = 0; i < t; i++) { s += '<rect x="' + x + '" y="6" width="13" height="56" rx="3" fill="#64b5f6" stroke="#1565c0"/>'; for (let k = 1; k < 10; k++) s += '<line x1="' + x + '" y1="' + (6 + k * 5.6) + '" x2="' + (x + 13) + '" y2="' + (6 + k * 5.6) + '" stroke="#1565c0" stroke-width=".5"/>'; x += 18; }
    if (t) x += 8;
    for (let i = 0; i < o; i++) { s += '<rect x="' + x + '" y="50" width="12" height="12" rx="2" fill="#81c784" stroke="#2e7d32"/>'; x += 15; }
    return svg(Math.max(120, x + 6), 70, s);
  }
  const SHP = { circle: ['دایره', (c) => '<circle cx="40" cy="40" r="32" fill="' + c + '" stroke="#333" stroke-width="2.5"/>', 0], square: ['مربع', (c) => '<rect x="10" y="10" width="60" height="60" fill="' + c + '" stroke="#333" stroke-width="2.5"/>', 4], rect: ['مستطیل', (c) => '<rect x="4" y="20" width="72" height="40" fill="' + c + '" stroke="#333" stroke-width="2.5"/>', 4], tri: ['مثلث', (c) => '<polygon points="40,8 74,70 6,70" fill="' + c + '" stroke="#333" stroke-width="2.5"/>', 3], pent: ['پنج‌ضلعی', (c) => '<polygon points="40,6 74,31 61,70 19,70 6,31" fill="' + c + '" stroke="#333" stroke-width="2.5"/>', 5], hex: ['شش‌ضلعی', (c) => '<polygon points="22,8 58,8 76,40 58,72 22,72 4,40" fill="' + c + '" stroke="#333" stroke-width="2.5"/>', 6] };
  const COL = ['#ffd54f', '#81d4fa', '#f48fb1', '#a5d6a7', '#ce93d8'];
  const shp = (k, c, sz) => '<svg viewBox="0 0 80 80" width="' + (sz || 80) + '" height="' + (sz || 80) + '">' + SHP[k][1](c || pick(COL)) + '</svg>';
  function ruler(cm) {
    const u = 21; let s = '<rect x="12" y="12" width="' + (cm * u) + '" height="22" rx="5" fill="#ef5350" stroke="#7f0000"/><rect x="4" y="44" width="' + (15 * u + 16) + '" height="38" fill="#fff8e1" stroke="#8d6e63"/>';
    for (let i = 0; i <= 15; i++) { const x = 12 + i * u; s += '<line x1="' + x + '" y1="44" x2="' + x + '" y2="' + (i % 5 === 0 ? 66 : 58) + '" stroke="#5d4037"/>' + T(x, 78, FA(i), 'font-size="10" text-anchor="middle"'); }
    return svg(15 * u + 24, 90, s);
  }
  function scale(a, b, e) {
    const pan = (cx, n, y) => '<rect x="' + (cx - 46) + '" y="' + (y + 40) + '" width="92" height="8" rx="4" fill="#8d6e63"/>' + Array.from({ length: n }, (_, i) => T(cx - 38 + (i % 4) * 24, y + 36 - Math.floor(i / 4) * 24, e, 'font-size="21"')).join('');
    const ya = a > b ? 30 : a < b ? 8 : 20, yb = b > a ? 30 : b < a ? 8 : 20;
    return svg(300, 120, '<rect x="146" y="30" width="8" height="85" fill="#6d4c41"/><rect x="100" y="112" width="100" height="8" rx="4" fill="#6d4c41"/><line x1="55" y1="' + (ya + 48) + '" x2="245" y2="' + (yb + 48) + '" stroke="#6d4c41" stroke-width="5"/>' + pan(55, a, ya) + pan(245, b, yb));
  }
  function pie(n, k) {
    let s = ''; const cx = 50, cy = 50, r = 44;
    for (let i = 0; i < n; i++) { const a0 = i / n * 6.2832 - 1.5708, a1 = (i + 1) / n * 6.2832 - 1.5708; s += '<path d="M50 50 L' + (cx + r * Math.cos(a0)).toFixed(1) + ' ' + (cy + r * Math.sin(a0)).toFixed(1) + ' A44 44 0 0 1 ' + (cx + r * Math.cos(a1)).toFixed(1) + ' ' + (cy + r * Math.sin(a1)).toFixed(1) + ' Z" fill="' + (i < k ? '#ff8a65' : '#fff3e0') + '" stroke="#bf360c" stroke-width="2"/>'; }
    return svg(100, 100, s);
  }
  function bag(r, b) {
    let s = '<path d="M30 40 Q10 60 14 100 Q60 125 106 100 Q110 60 90 40 Z" fill="#bcaaa4" stroke="#5d4037" stroke-width="3"/><path d="M38 40 Q60 22 82 40" fill="none" stroke="#5d4037" stroke-width="5"/>'; const all = shuf([...Array(r).fill('#e53935'), ...Array(b).fill('#1e88e5')]);
    all.forEach((c, i) => { s += '<circle cx="' + (34 + (i % 4) * 17) + '" cy="' + (62 + Math.floor(i / 4) * 17) + '" r="7" fill="' + c + '"/>'; }); return svg(120, 130, s);
  }
  function bars(names, vals) {
    const Wd = 50 + names.length * 70, mx = Math.max(...vals); let s = '<line x1="34" y1="130" x2="' + (Wd - 4) + '" y2="130" stroke="#555"/>'; const u = mx > 10 ? 9 : 12;
    for (let g = 0; g <= mx + 1; g += mx > 10 ? 2 : 1) s += '<line x1="34" y1="' + (130 - g * u) + '" x2="' + (Wd - 4) + '" y2="' + (130 - g * u) + '" stroke="#e0e0e0"/>' + T(28, 133 - g * u, FA(g), 'font-size="9" text-anchor="end"');
    names.forEach((nm, i) => { const x = 46 + i * 70, h = vals[i] * u; s += '<rect x="' + x + '" y="' + (130 - h) + '" width="44" height="' + h + '" rx="5" fill="' + ['#42a5f5', '#ffa726', '#66bb6a', '#ec407a'][i] + '"/>' + T(x + 22, 152, nm, 'font-size="20" text-anchor="middle"'); });
    return svg(Wd, 162, s);
  }
  function tally(n) { let s = '', x = 8; for (let g = 0; g < Math.floor(n / 5); g++) { for (let i = 0; i < 4; i++) s += '<line x1="' + (x + i * 9) + '" y1="8" x2="' + (x + i * 9) + '" y2="52" stroke="#3e2723" stroke-width="3.5" stroke-linecap="round"/>'; s += '<line x1="' + (x - 5) + '" y1="44" x2="' + (x + 36) + '" y2="16" stroke="#c62828" stroke-width="3.5" stroke-linecap="round"/>'; x += 58; } for (let i = 0; i < n % 5; i++) s += '<line x1="' + (x + i * 9) + '" y1="8" x2="' + (x + i * 9) + '" y2="52" stroke="#3e2723" stroke-width="3.5" stroke-linecap="round"/>'; return svg(Math.max(120, x + 52), 62, s); }
  const vert = (a, b, op) => '<table dir="ltr" style="margin:6px auto;font-size:30px;font-weight:bold;border-collapse:collapse">' + [FA(a), op + ' ' + FA(b)].map((r, i) => '<tr><td style="text-align:right;padding:0 10px;' + (i ? 'border-bottom:3px solid #333' : '') + '">' + r + '</td></tr>').join('') + '<tr><td style="text-align:right;padding:0 10px;color:#9e9e9e">؟</td></tr></table>';
  const big = (s) => '<div dir="ltr" style="font-size:34px;font-weight:bold;margin:8px">' + s + '</div>';

  /* ---------- فصل‌ها و بازی‌ها ---------- */
  const FR = ['🍎', '🍊', '🍓', '🍐', '🍋'], CK = ['🍪', '🧁', '🍬', '🍩'];
  const DAYS = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];
  const mk = (img, text, ans, o, hint, fmt) => ({ img, text, ans, o, hint, fmt });
  const num = (img, text, ans, hint, lo, hi, steps) => mk(img, text, ans, opts(ans, lo == null ? 0 : lo, hi || 999, steps), hint);
  const CMP = ['بزرگ‌تر است', 'کوچک‌تر است', 'مساوی است'];
  const clockLab = (h, m) => m === 0 ? FA(h) + ' دقیق' : m === 15 ? FA(h) + ' و ربع' : m === 30 ? FA(h) + ' و نیم' : 'ربع به ' + FA(h % 12 + 1);
  const STORY = [['رزا', 'گل', '🌷'], ['رزا', 'مداد', '✏️'], ['مادر', 'سیب', '🍎'], ['پدر', 'بادکنک', '🎈'], ['معلم', 'برچسب', '⭐'], ['رزا', 'صدف', '🐚']];
  const prob = [['فردا خورشید طلوع می‌کند', 'حتماً'], ['با یک تاس معمولی عدد ۷ بیاید', 'غیرممکن'], ['سکه را بیندازیم و «رو» بیاید', 'ممکن است'], ['از کیسه‌ای که همه‌اش توپ قرمز است، توپ آبی درآوریم', 'غیرممکن'], ['از کیسه‌ای که همه‌اش توپ قرمز است، توپ قرمز درآوریم', 'حتماً'], ['فردا باران ببارد', 'ممکن است'], ['بعد از شنبه، یکشنبه بیاید', 'حتماً'], ['یک گربه بتواند حرف بزند و درس بدهد', 'غیرممکن'], ['در بازی، تاس ۶ بیاید', 'ممکن است']];

  const CH = [
    { id: 'c1', n: 'فصل ۱', title: 'عدد و رقم', ico: '🍎', col: '#e53935', games: [
      { t: '🍎 باغ میوه', intro: 'هر سینی ده‌تا میوه دارد. سینی‌ها و تک‌ها را بشمار!', q(r) { const n = r < 2 ? rnd(11, 39) : r < 4 ? rnd(30, 79) : rnd(60, 99); return num(tray(n, pick(FR)), 'چند میوه داریم؟', n, FA(Math.floor(n / 10)) + ' سینی ده‌تایی = ' + FA(Math.floor(n / 10) * 10) + '، و ' + FA(n % 10) + ' تا تک. جمعاً ' + FA(n), 10, 99); } },
      { t: '🔤 عدد از روی حروف', intro: 'عدد نوشته‌شده با حروف را پیدا کن.', q() { const n = rnd(11, 99); return num('', '«' + W(n) + '» کدام عدد است؟', n, 'دهگان و یکان را جدا بخوان: ' + W(n), 10, 99, [-10, -1, 1, 10, 9, -9]); } },
      { t: '⚖️ بزرگ‌تر یا کوچک‌تر', intro: 'دو عدد را با هم مقایسه کن. اول دهگان‌ها را ببین.', q(r) { const a = rnd(10, 99), b = r % 3 === 2 ? a : (r % 2 ? a + pick([-1, 1, 10, -10, 7]) : rnd(10, 99)); const bb = Math.min(99, Math.max(10, b)); const ans = a > bb ? CMP[0] : a < bb ? CMP[1] : CMP[2]; return mk('', '<span dir="ltr">' + FA(a) + '</span> نسبت به <span dir="ltr">' + FA(bb) + '</span> …', ans, shuf(CMP), 'اول دهگان را مقایسه کن؛ اگر برابر بود، یکان را.'); } },
      { t: '🔢 ردیف کن', kind: 'order', intro: 'عددها را از کوچک به بزرگ، یکی‌یکی لمس کن.', q() { const s = new Set(); while (s.size < 4) s.add(rnd(10, 99)); const a = [...s]; return { text: 'از کوچک‌ترین شروع کن', items: shuf(a), ans: a.slice().sort((x, y) => x - y), hint: 'کوچک‌ترین عدد، دهگان کوچک‌تری دارد.' }; } },
      { t: '🧩 الگوی عددی', intro: 'قاعدهٔ شمارش را پیدا کن و جای خالی را پر کن.', q() { const st = pick([2, 5, 10, 3]), s0 = rnd(0, 10), i = rnd(1, 4), seq = Array.from({ length: 6 }, (_, k) => s0 + k * st), ans = seq[i]; return num(big(seq.map((v, k) => k === i ? '؟' : FA(v)).join(' ، ')), 'کدام عدد جای «؟» می‌آید؟', ans, 'هر بار ' + FA(st) + ' تا اضافه می‌شود.', 0, 99, [-st, st, 1, -1, 2 * st]); } },
    ] },
    { id: 'c2', n: 'فصل ۲', title: 'جمع و تفریق دو رقمی', ico: '➕', col: '#43a047', games: [
      { t: '🐸 قورباغهٔ جهنده', intro: 'هر پرش یعنی جمع. روی خط عدد جلو برو!', q(r) { const a = r < 2 ? rnd(2, 9) : rnd(11, 38), b = r < 3 ? rnd(2, 9) : rnd(11, 29); return num(hop(a, b), '<span dir="ltr">' + FA(a) + ' + ' + FA(b) + '</span> = ؟', a + b, 'از ' + FA(a) + ' شروع کن و ' + FA(b) + ' تا جلو برو: ' + FA(a + b), 2, 99); } },
      { t: '🎈 بادکنک‌ترکان', intro: 'بادکنک‌های ترکیده را کم کن. این یعنی تفریق!', q(r) { const n = r < 3 ? rnd(8, 20) : rnd(21, 40), k = rnd(2, Math.min(9, n - 2)); return num(balloons(n, k), 'از ' + FA(n) + ' بادکنک، ' + FA(k) + ' تا ترکید. چندتا ماند؟', n - k, FA(n) + ' − ' + FA(k) + ' = ' + FA(n - k)); } },
      { t: '🧱 جمع با مکعب', intro: 'دهتایی‌ها را با هم و یکی‌ها را با هم جمع کن.', q(r) { const a = rnd(11, 49), b = rnd(11, 49 - (r > 3 ? 0 : 10)); return num('<div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap"><div>' + blocks(0, Math.floor(a / 10), a % 10) + '</div><div style="font-size:30px;align-self:center">+</div><div>' + blocks(0, Math.floor(b / 10), b % 10) + '</div></div>', 'روی هم چندتاست؟', a + b, 'دهتایی‌ها: ' + FA(Math.floor(a / 10) + Math.floor(b / 10)) + ' ، یکی‌ها: ' + FA(a % 10 + b % 10) + ' ← ' + FA(a + b), 10, 99); } },
      { t: '❓ جای خالی', intro: 'عدد گم‌شده را پیدا کن.', q(r) { const c = rnd(20, 90), b = rnd(5, c - 6); return r % 2 ? num(big('؟ − ' + FA(b) + ' = ' + FA(c - b)), 'عدد گم‌شده چیست؟', c, 'جواب + ' + FA(b) + ' برابر ' + FA(c - b) + '، پس ' + FA(c), 6, 99) : num(big(FA(b) + ' + ؟ = ' + FA(c)), 'عدد گم‌شده چیست؟', c - b, FA(c) + ' − ' + FA(b) + ' = ' + FA(c - b), 1, 99); } },
      { t: '📖 مسئلهٔ داستانی', intro: 'داستان را بخوان و حساب کن.', q(r) { const [who, what, e] = pick(STORY), a = rnd(15, 60), b = rnd(5, 14), add = r % 2 === 0; return num('<div style="font-size:30px">' + e + e + e + '</div>', who + ' ' + FA(a) + ' ' + what + ' داشت. ' + (add ? FA(b) + ' تا هم گرفت. حالا چندتا دارد؟' : FA(b) + ' تا را بخشید. چندتا ماند؟'), add ? a + b : a - b, add ? 'جمع: ' + FA(a) + ' + ' + FA(b) : 'تفریق: ' + FA(a) + ' − ' + FA(b), 1, 99); } },
    ] },
    { id: 'c3', n: 'فصل ۳', title: 'اشکال هندسی', ico: '🔷', col: '#8e24aa', games: [
      { t: '🔷 اسم شکل', intro: 'اسم هر شکل را بگو.', q() { const k = pick(Object.keys(SHP)); return mk(shp(k, pick(COL), 110), 'این شکل چه نام دارد؟', SHP[k][0], choose(SHP[k][0], Object.values(SHP).map((v) => v[0])), 'دقت کن: چند ضلع و چند گوشه دارد؟'); } },
      { t: '📐 ضلع‌ها را بشمار', intro: 'ضلع، همان خط‌های دور شکل است.', q() { const k = pick(['square', 'rect', 'tri', 'pent', 'hex']); return num(shp(k, pick(COL), 110), 'این شکل چند ضلع دارد؟', SHP[k][2], SHP[k][0] + ' ' + FA(SHP[k][2]) + ' ضلع دارد.', 3, 8, [-1, 1, 2, -2]); } },
      { t: '🏠 شکل در زندگی', intro: 'این چیزها شبیه کدام شکل‌اند؟', q(r, st) { const L = st.p || (st.p = shuf([['🪙', 'دایره'], ['⚽', 'دایره'], ['🕐', 'دایره'], ['📺', 'مستطیل'], ['📱', 'مستطیل'], ['🚪', 'مستطیل'], ['🧀', 'مثلث'], ['🚩', 'مثلث'], ['🍕', 'مثلث'], ['🪟', 'مربع']])); const [e, a] = L[r % L.length]; return mk('<div style="font-size:64px">' + e + '</div>', 'شکل این چیز شبیه کدام است؟', a, choose(a, ['دایره', 'مربع', 'مستطیل', 'مثلث']), 'لبه‌ها و گوشه‌هایش را ببین.'); } },
      { t: '🔺 شکل‌ها را بشمار', intro: 'فقط شکل خواسته‌شده را بشمار.', q() { const names = ['circle', 'tri', 'square'], n = names.map(() => rnd(1, 5)), k = rnd(0, 2); let s = ''; const cells = shuf(names.flatMap((nm, i) => Array(n[i]).fill(nm))); cells.forEach((nm, i) => { s += '<g transform="translate(' + (8 + (i % 8) * 40) + ' ' + (4 + Math.floor(i / 8) * 40) + ') scale(.45)">' + SHP[nm][1](COL[i % 5]) + '</g>'; }); return num(svg(340, 8 + Math.ceil(cells.length / 8) * 40, s), 'چند ' + SHP[names[k]][0] + ' می‌بینی؟', n[k], 'یکی‌یکی بشمار و علامت بزن.', 1, 9, [-1, 1, 2]); } },
      { t: '🎨 الگوی شکل‌ها', intro: 'شکل بعدی کدام است؟', q() { const a = pick(['circle', 'square', 'tri']), b = pick(['circle', 'square', 'tri'].filter((x) => x !== a)), ptn = pick([[a, b], [a, a, b]]), seq = Array.from({ length: 6 }, (_, i) => ptn[i % ptn.length]), ans = SHP[ptn[6 % ptn.length]][0]; return mk('<div style="display:flex;justify-content:center;gap:2px;flex-wrap:wrap">' + seq.map((k) => shp(k, '#ffcc80', 42)).join('') + '<span style="font-size:36px">؟</span></div>', 'شکل بعدی کدام است؟', ans, choose(ans, ['دایره', 'مربع', 'مثلث']), 'الگو را از اول تکرار کن.'); } },
    ] },
    { id: 'c4', n: 'فصل ۴', title: 'عددهای سه رقمی', ico: '💯', col: '#fb8c00', games: [
      { t: '🏗️ برج‌ساز صدتایی', kind: 'build', cols: [['صدتایی', 100, '#fb8c00'], ['دهتایی', 10, '#1e88e5'], ['یکی', 1, '#43a047']], intro: 'مربع نارنجی ۱۰۰ تا، میلهٔ آبی ۱۰ تا و مکعب سبز ۱ تا. عدد را بساز!', q() { const n = rnd(101, 399); return { text: 'عدد ' + FA(n) + ' را بساز', ans: n, hint: FA(Math.floor(n / 100)) + ' صدتایی + ' + FA(Math.floor(n / 10) % 10) + ' دهتایی + ' + FA(n % 10) + ' یکی' }; } },
      { t: '🔤 عدد سه رقمی با حروف', intro: 'عدد را از روی حروف پیدا کن.', q() { const n = pick([rnd(1, 9) * 100 + rnd(0, 9) * 10 + rnd(0, 9), rnd(1, 9) * 100 + rnd(11, 19)]); return num('', '«' + W(n) + '» کدام عدد است؟', n, W(n) + ' = ' + FA(n), 100, 999, [-100, -10, -1, 1, 10, 100]); } },
      { t: '⚖️ مقایسهٔ سه رقمی', intro: 'اول صدگان، بعد دهگان، بعد یکان.', q(r) { const a = rnd(100, 999), b = r % 3 === 2 ? a : pick([a + pick([-1, 1, 10, -10, 100, -100]), rnd(100, 999)]), bb = Math.min(999, Math.max(100, b)), ans = a > bb ? CMP[0] : a < bb ? CMP[1] : CMP[2]; return mk('', '<span dir="ltr">' + FA(a) + '</span> نسبت به <span dir="ltr">' + FA(bb) + '</span> …', ans, shuf(CMP), 'از چپ (صدگان) شروع به مقایسه کن.'); } },
      { t: '📍 ارزش رقم', intro: 'هر رقم جای مخصوص دارد: صدگان، دهگان، یکان.', q() { const n = rnd(100, 999), p = pick([['صدگان', 100], ['دهگان', 10], ['یکان', 1]]), d = Math.floor(n / p[1]) % 10; return mk(big(FA(n)), 'رقم ' + p[0] + ' در این عدد کدام است؟', d, opts(d, 0, 9, [-2, -1, 1, 2, 3]), 'از راست: یکان، دهگان، صدگان.', (v) => FA(v)); } },
      { t: '🧩 الگوی سه رقمی', intro: 'شمارش ۱۰تا۱۰تا یا ۱۰۰تا۱۰۰تا.', q() { const st = pick([10, 100, 5, 20]), s0 = rnd(1, 4) * 100 + pick([0, 5, 10]), i = rnd(1, 4), seq = Array.from({ length: 6 }, (_, k) => s0 + k * st), ans = seq[i]; return num(big(seq.map((v, k) => k === i ? '؟' : FA(v)).join(' ، ')), 'جای «؟» چه عددی می‌آید؟', ans, 'هر بار ' + FA(st) + ' تا اضافه می‌شود.', 100, 999, [-st, st, 2 * st, -2 * st]); } },
    ] },
    { id: 'c5', n: 'فصل ۵', title: 'اندازه‌گیری', ico: '📏', col: '#039be5', games: [
      { t: '📏 خط‌کش', intro: 'یک سر نوار روی صفر است. به عدد پایان آن نگاه کن.', q() { const n = rnd(2, 14); return num(ruler(n), 'طول نوار قرمز چند سانتی‌متر است؟', n, 'پایان نوار روی عدد ' + FA(n) + ' است.', 1, 15, [-1, 1, 2, -2]); } },
      { t: '🕐 ساعت دقیق و نیم', intro: 'عقربهٔ کوتاه ساعت، عقربهٔ بلند دقیقه.', q(r) { const h = rnd(1, 12), m = r < 3 ? 0 : pick([0, 30]), ans = h * 100 + m, o = new Set([ans]); while (o.size < 3) o.add(rnd(1, 12) * 100 + pick([0, 30])); return mk(clock(h, m), 'ساعت چند است؟', ans, shuf([...o]), 'عقربهٔ بلند روی ' + (m ? '۶ یعنی نیم' : '۱۲ یعنی دقیق'), (v) => clockLab(Math.floor(v / 100), v % 100)); } },
      { t: '🕑 ربع و نیم', intro: 'ربع یعنی ۱۵ دقیقه، نیم یعنی ۳۰ دقیقه.', q() { const h = rnd(1, 12), m = pick([15, 30, 45]), ans = h * 100 + m, o = new Set([ans]); while (o.size < 3) o.add(rnd(1, 12) * 100 + pick([0, 15, 30, 45])); return mk(clock(h, m), 'ساعت را بخوان', ans, shuf([...o]), 'بلند روی ' + FA(m / 5) + ' است: ' + FA(m) + ' دقیقه', (v) => clockLab(Math.floor(v / 100), v % 100)); } },
      { t: '📐 کدام واحد؟', intro: 'برای اندازه‌گیری هر چیز واحد مناسب را بگو.', q(r, st) { const L = st.p || (st.p = shuf([['طول مداد', 'سانتی‌متر'], ['طول حیاط مدرسه', 'متر'], ['وزن هندوانه', 'کیلوگرم'], ['عرض دفتر', 'سانتی‌متر'], ['ارتفاع در', 'متر'], ['وزن کیف مدرسه', 'کیلوگرم'], ['طول پاک‌کن', 'سانتی‌متر'], ['وزن گونی برنج', 'کیلوگرم']])); const [t, a] = L[r % L.length]; return mk('', t + ' را با کدام واحد اندازه می‌گیریم؟', a, shuf(['سانتی‌متر', 'متر', 'کیلوگرم']), 'چیز کوچک: سانتی‌متر، بزرگ: متر، سنگینی: کیلوگرم.'); } },
      { t: '⚖️ ترازو و روز و ماه', intro: 'کفهٔ سنگین‌تر پایین می‌آید.', q(r) { if (r % 2 === 0) { const a = rnd(1, 7), b = r === 4 ? a : rnd(1, 7), e = pick(['🍎', '🍊', '⚽']), ans = a > b ? 'کفهٔ چپ' : a < b ? 'کفهٔ راست' : 'مساوی'; return mk(scale(a, b, e), 'کدام کفه سنگین‌تر است؟', ans, ['کفهٔ چپ', 'کفهٔ راست', 'مساوی'], 'کفه‌ای که پایین‌تر است سنگین‌تر است.'); } const d = rnd(0, 6), nx = r % 4 === 1; return mk('', nx ? 'بعد از ' + DAYS[d] + ' کدام روز است؟' : 'قبل از ' + DAYS[d] + ' کدام روز است؟', DAYS[(d + (nx ? 1 : 6)) % 7], choose(DAYS[(d + (nx ? 1 : 6)) % 7], DAYS), 'هفته از شنبه شروع می‌شود و جمعه تمام می‌شود.'); } },
    ] },
    { id: 'c6', n: 'فصل ۶', title: 'جمع و تفریق سه رقمی', ico: '🧮', col: '#00897b', games: [
      { t: '➕ جمع بدون رقم نقلی', intro: 'یکان با یکان، دهگان با دهگان، صدگان با صدگان.', q() { const a = rnd(1, 4) * 100 + rnd(0, 4) * 10 + rnd(0, 4), b = rnd(1, 4) * 100 + rnd(0, 5) * 10 + rnd(0, 5); return num(vert(a, b, '+'), 'جواب را پیدا کن', a + b, 'از راست جمع کن: ' + FA(a + b), 100, 999, [-10, 10, -100, 100, 1, -1]); } },
      { t: '🎒 جمع با نقلی', intro: 'اگر یکان‌ها از ۹ بیشتر شد، یک دهتایی به دهگان می‌رود.', q() { const a = rnd(1, 4) * 100 + rnd(1, 8) * 10 + rnd(5, 9), b = rnd(1, 3) * 100 + rnd(1, 3) * 10 + rnd(5, 9); return num(vert(a, b, '+'), 'جواب را پیدا کن', a + b, 'یکان‌ها ' + FA(a % 10 + b % 10) + ' شد: یک دهتایی نقلی. جواب ' + FA(a + b), 100, 999, [-10, 10, -1, 1, -100]); } },
      { t: '➖ تفریق ساده', intro: 'از راست شروع کن و کم کن.', q() { const a = rnd(4, 9) * 100 + rnd(4, 9) * 10 + rnd(4, 9), b = rnd(1, 3) * 100 + rnd(0, 3) * 10 + rnd(0, 3); return num(vert(a, b, '−'), 'جواب را پیدا کن', a - b, 'جواب: ' + FA(a - b), 100, 999, [-10, 10, 1, -1, 100]); } },
      { t: '🔁 تفریق با قرض', intro: 'اگر یکان بالا کوچک‌تر بود، از دهگان یکی قرض بگیر.', q() { const a = rnd(5, 9) * 100 + rnd(3, 9) * 10 + rnd(0, 3), b = rnd(1, 4) * 100 + rnd(0, 2) * 10 + rnd(5, 9); return num(vert(a, b, '−'), 'جواب را پیدا کن', a - b, 'یکان بالا کوچک بود، از دهگان قرض گرفتیم. جواب ' + FA(a - b), 100, 999, [-10, 10, -1, 1, -100]); } },
      { t: '📖 مسئلهٔ سه رقمی', intro: 'بخوان و حساب کن.', q(r) { const [who, what, e] = pick(STORY), a = rnd(150, 600), add = r % 2 === 0, b = add ? rnd(50, 349) : rnd(50, Math.min(349, a - 20)); return num('<div style="font-size:30px">' + e + e + e + '</div>', who + ' ' + FA(a) + ' ' + what + ' داشت. ' + (add ? FA(b) + ' تا هم به او دادند. حالا چندتا دارد؟' : FA(b) + ' تا از آن‌ها را فروخت. چندتا ماند؟'), add ? a + b : a - b, add ? FA(a) + ' + ' + FA(b) : FA(a) + ' − ' + FA(b), 10, 999, [-10, 10, -100, 100, 1, -1]); } },
    ] },
    { id: 'c7', n: 'فصل ۷', title: 'کسر و احتمال', ico: '🍕', col: '#e64a19', games: [
      { t: '🍕 کدام کسر؟', intro: 'تکه‌های رنگی را نسبت به همهٔ تکه‌ها بگو.', q() { const L = { 2: { 1: 'نصف' }, 3: { 1: 'یک‌سوم', 2: 'دو‌سوم' }, 4: { 1: 'یک‌چهارم', 2: 'دو‌چهارم', 3: 'سه‌چهارم' } }, n = pick([2, 3, 4]), k = pick(Object.keys(L[n]).map(Number)), ans = L[n][k]; return mk(pie(n, k), 'قسمت رنگی چه کسری از پیتزاست؟', ans, choose(ans, ['نصف', 'یک‌سوم', 'یک‌چهارم', 'سه‌چهارم', 'دو‌سوم']), 'پیتزا ' + FA(n) + ' تکه است و ' + FA(k) + ' تکه رنگی.'); } },
      { t: '🍬 نصف و یک‌چهارم', intro: 'نصف یعنی دو قسمت مساوی. یک‌چهارم یعنی چهار قسمت مساوی.', q() { const t = pick([['نصف', 2], ['یک‌سوم', 3], ['یک‌چهارم', 4]]), n = t[1] * rnd(2, 5), e = pick(['🍬', '⭐', '🍓']); return num('<div style="font-size:20px;direction:ltr">' + Array(n).fill(e).join('') + '</div>', t[0] + ' این ' + FA(n) + ' تا چندتاست؟', n / t[1], FA(n) + ' را به ' + FA(t[1]) + ' قسمت مساوی کن: ' + FA(n / t[1]), 1, 20, [-1, 1, 2, -2]); } },
      { t: '🥧 کدام بیشتر؟', intro: 'هرچه تکه‌ها کمتر باشد، هر تکه بزرگ‌تر است.', q() { const P = [['نصف', 2], ['یک‌سوم', 3], ['یک‌چهارم', 4]], [a, b] = shuf(P).slice(0, 2); return mk('<div style="display:flex;justify-content:center;gap:18px"><div>' + pie(a[1], 1) + '<div>' + a[0] + '</div></div><div>' + pie(b[1], 1) + '<div>' + b[0] + '</div></div></div>', 'کدام تکه بزرگ‌تر است؟', a[1] < b[1] ? a[0] : b[0], [a[0], b[0]], 'پیتزا به تکه‌های کمتر تقسیم شده، تکه‌ها بزرگ‌ترند.'); } },
      { t: '🎲 کیسهٔ توپ‌ها', intro: 'رنگی که بیشتر است، شانس بیشتری دارد.', q(r) { const a = rnd(1, 8), b = r % 3 === 2 ? a : rnd(1, 8), ans = a > b ? 'قرمز' : a < b ? 'آبی' : 'هر دو مساوی'; return mk(bag(a, b), 'چشم‌بسته یک توپ برمی‌داری. شانس کدام رنگ بیشتر است؟', ans, ['قرمز', 'آبی', 'هر دو مساوی'], 'قرمز ' + FA(a) + ' تا، آبی ' + FA(b) + ' تا.'); } },
      { t: '🔮 حتماً، ممکن، غیرممکن', intro: 'هر رویداد را دسته‌بندی کن.', q(r, st) { const L = st.p || (st.p = shuf(prob)), [t, a] = L[r % L.length]; return mk('', t, a, ['حتماً', 'ممکن است', 'غیرممکن'], 'فکر کن: همیشه رخ می‌دهد؟ گاهی؟ هرگز؟'); } },
    ] },
    { id: 'c8', n: 'فصل ۸', title: 'آمار و نمودار', ico: '📊', col: '#5e35b1', games: [
      { t: '📊 نمودار را بخوان', intro: 'ارتفاع هر ستون یعنی تعداد.', q() { const e = shuf(['🍎', '🍌', '🍇', '🍓']).slice(0, 3), v = e.map(() => rnd(2, 9)), i = rnd(0, 2); return num(bars(e, v), 'چند ' + e[i] + ' داریم؟', v[i], 'ستون ' + e[i] + ' تا عدد ' + FA(v[i]) + ' بالا رفته.', 1, 12, [-1, 1, 2, -2]); } },
      { t: '🏆 بیشترین و کمترین', intro: 'بلندترین ستون بیشترین است.', q(r) { const e = shuf(['🐶', '🐱', '🐰', '🐟']).slice(0, 3), s = new Set(); while (s.size < 3) s.add(rnd(2, 9)); const v = [...s], mx = r % 2 === 0, t = e[v.indexOf(mx ? Math.max(...v) : Math.min(...v))]; return mk(bars(e, v), mx ? 'کدام را بیشتر داریم؟' : 'کدام را کمتر داریم؟', t, e, mx ? 'بلندترین ستون' : 'کوتاه‌ترین ستون'); } },
      { t: '➖ تفاوت ستون‌ها', intro: 'اختلاف دو ستون را پیدا کن.', q() { const e = ['🍎', '🍌'], a = rnd(3, 9), b = rnd(1, a - 1); return num(bars(e, [a, b]), e[0] + ' چندتا از ' + e[1] + ' بیشتر است؟', a - b, FA(a) + ' − ' + FA(b) + ' = ' + FA(a - b), 1, 9, [-1, 1, 2]); } },
      { t: '🖼️ نمودار تصویری', intro: 'هر تصویر یعنی ۲ تا!', q() { const e = pick(['🌟', '🍎', '🐟']), rows = [['شنبه', rnd(1, 5)], ['دوشنبه', rnd(1, 5)], ['چهارشنبه', rnd(1, 5)]], i = rnd(0, 2), all = r2 => 0; return num('<div style="text-align:right;display:inline-block">' + rows.map((r) => '<div style="font-size:22px;margin:3px"><b style="font-size:15px;display:inline-block;width:80px">' + r[0] + '</b>' + e.repeat(r[1]) + '</div>').join('') + '</div><div style="font-size:13px">هر ' + e + ' = ۲ تا</div>', 'در ' + rows[i][0] + ' چندتا بود؟', rows[i][1] * 2, FA(rows[i][1]) + ' تصویر × ۲ = ' + FA(rows[i][1] * 2), 2, 20, [-2, 2, 4, 1, -1]); } },
      { t: '✍️ شمارش خط‌خطی', intro: 'هر ۵ تا، یک دسته با خط مورب است.', q() { const n = rnd(3, 24); return num(tally(n), 'چند تا شمرده شده؟', n, 'هر دسته ۵ تاست: ' + FA(Math.floor(n / 5)) + ' دسته و ' + FA(n % 5) + ' تا', 1, 30, [-5, 5, 1, -1]); } },
    ] },
    { id: 'cx', n: 'ویژه', title: 'شروع ضرب', ico: '✖️', col: '#d81b60', games: [
      { t: '🍪 مهمانی شیرینی', intro: 'چند بشقاب با تعداد مساوی. جمع تکراری می‌شود ضرب!', q(r) { const g = r < 3 ? rnd(2, 4) : rnd(3, 7), c = r < 3 ? pick([2, 5, 10]) : rnd(2, 6); return num(plates(g, c, pick(CK)), FA(g) + ' بشقاب، هر کدام ' + FA(c) + ' تا. روی هم چندتا؟', g * c, Array(g).fill(FA(c)).join(' + ') + ' = ' + FA(g * c), 2, 99); } },
      { t: '🦘 شمارش جهشی', intro: 'دو تا دو تا، پنج تا پنج تا یا ده تا ده تا.', q() { const st = pick([2, 5, 10, 3]), i = rnd(2, 4), seq = Array.from({ length: 6 }, (_, k) => (k + 1) * st); return num(big(seq.map((v, k) => k === i ? '؟' : FA(v)).join(' ، ')), 'عدد گم‌شده؟', seq[i], 'هر بار ' + FA(st) + ' تا اضافه می‌شود.', 2, 60, [-st, st, 1, -1]); } },
      { t: '🔲 ردیف و ستون', intro: 'تعداد ردیف‌ها × تعداد هر ردیف.', q() { const a = rnd(2, 5), b = rnd(2, 6); let s = ''; for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) s += '<circle cx="' + (18 + j * 30) + '" cy="' + (18 + i * 30) + '" r="11" fill="' + COL[i % 5] + '" stroke="#555"/>'; return num(svg(20 + b * 30, 20 + a * 30, s), 'چند نقطه داریم؟ (' + FA(a) + ' ردیف، هر ردیف ' + FA(b) + ' تا)', a * b, FA(a) + ' × ' + FA(b) + ' = ' + FA(a * b), 2, 40); } },
      { t: '👯 دو برابر', intro: 'دو برابر یعنی دو بار همان عدد.', q() { const n = rnd(2, 15), e = pick(['🌷', '🍬', '🎈']); return num('<div style="font-size:20px">' + Array(n).fill(e).join('') + '</div>', 'دو برابر ' + FA(n) + ' چند می‌شود؟', n * 2, FA(n) + ' + ' + FA(n) + ' = ' + FA(n * 2), 2, 40, [-2, 2, 1, -1, 4]); } },
      { t: '📦 مسئلهٔ جعبه', intro: 'چند جعبه، در هر جعبه چندتا.', q() { const a = rnd(2, 6), b = pick([2, 3, 4, 5, 10]); return num('<div style="font-size:30px">' + '📦'.repeat(a) + '</div>', FA(a) + ' جعبه داریم و در هر جعبه ' + FA(b) + ' مداد است. جمعاً چند مداد؟', a * b, Array(a).fill(FA(b)).join(' + ') + ' = ' + FA(a * b), 2, 60); } },
    ] },
  ];


  /* ---------- بخش ویژه: آمادگی ارزشیابی (۹ مبحث آزمون) ---------- */
  const uniq = (ans, pool) => { const o = [...new Set(pool.filter((x) => x !== ans))]; return shuf([ans, ...shuf(o).slice(0, 2)]); };
  const card = (t, col) => '<span style="display:inline-block;min-width:50px;padding:8px 6px;margin:3px;border:3px solid ' + (col || '#e91e63') + ';border-radius:12px;background:#fff;font-size:28px;font-weight:bold;box-shadow:0 3px 0 rgba(0,0,0,.15)">' + t + '</span>';
  const KIT = { circle: ['دایرهٔ قرمز', '#e53935'], tri: ['مثلث زرد', '#fdd835'], square: ['مربع آبی', '#1e88e5'] };
  function line100(a, segs) { // خط عدد ۰ تا ۱۰۰ با پرش‌ها
    const X = (v) => 14 + v * 3.1; let s = '<line x1="8" y1="82" x2="332" y2="82" stroke="#37474f" stroke-width="3"/>';
    for (let v = 0; v <= 100; v += 10) s += '<line x1="' + X(v) + '" y1="76" x2="' + X(v) + '" y2="88" stroke="#37474f"/>' + T(X(v), 104, FA(v), 'font-size="10" text-anchor="middle"');
    segs.forEach(([p, q], i) => { const c = ['#c62828', '#1565c0', '#2e7d32'][i % 3], m = (X(p) + X(q)) / 2, hgt = 30 + i * 6; s += '<path d="M' + X(p) + ' 78 Q' + m + ' ' + (78 - hgt * 1.6) + ' ' + X(q) + ' 78" fill="none" stroke="' + c + '" stroke-width="3" stroke-dasharray="5 4"/>' + T(m, 78 - hgt * 0.8 - 4, (q > p ? '+' : '−') + FA(Math.abs(q - p)), 'font-size="12" text-anchor="middle" fill="' + c + '" font-weight="bold"'); });
    return svg(340, 112, s + T(X(a) - 8, 70, '📍', 'font-size="16"'));
  }
  function coinSvg(v) { const c = v === 100 ? ['#cfd8dc', '#607d8b', 36] : v === 10 ? ['#ffd54f', '#f57f17', 32] : ['#eceff1', '#90a4ae', 27]; return '<svg viewBox="0 0 44 44" width="' + (c[2] + 8) + '" height="' + (c[2] + 8) + '"><circle cx="22" cy="22" r="' + (c[2] / 2 + 5) + '" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="3"/><text x="22" y="27" font-size="' + (v === 100 ? 13 : 15) + '" text-anchor="middle" font-weight="bold" fill="' + c[1] + '">' + FA(v) + '</text></svg>'; }
  const coins = (h, t, o) => '<div style="display:flex;flex-wrap:wrap;gap:2px;justify-content:center;align-items:center;direction:ltr">' + coinSvg(100).repeat(h) + (h && t ? '<span style="width:8px"></span>' : '') + coinSvg(10).repeat(t) + (t && o ? '<span style="width:8px"></span>' : '') + coinSvg(1).repeat(o) + '</div>';
  const EX_G = [
    { t: '↔️ قبل و بعد', intro: 'عددِ قبل یکی کمتر و عددِ بعد یکی بیشتر است.', q(r) { const hi = r < 4 ? 98 : 998, n = rnd(12, hi), k = r % 3; if (k === 0) return num('<div dir="ltr">' + card('؟', '#8e24aa') + ' ◀ ' + card(FA(n)) + '</div>', 'عددِ قبل از ' + FA(n) + ' کدام است؟', n - 1, 'یکی کمتر: ' + FA(n) + ' − ۱ = ' + FA(n - 1), 0, 999, [-2, -1, 1, 2, -10]); if (k === 1) return num('<div dir="ltr">' + card(FA(n)) + ' ◀ ' + card('؟', '#8e24aa') + '</div>', 'عددِ بعد از ' + FA(n) + ' کدام است؟', n + 1, 'یکی بیشتر: ' + FA(n) + ' + ۱ = ' + FA(n + 1), 0, 999, [-2, -1, 1, 2, 10]); return num('<div dir="ltr">' + card(FA(n - 1)) + card('؟', '#8e24aa') + card(FA(n + 1)) + '</div>', 'کدام عدد جای «؟» می‌آید؟ (عددِ بین دو عدد)', n, 'بین ' + FA(n - 1) + ' و ' + FA(n + 1) + ' عدد ' + FA(n) + ' است.', 0, 999, [-2, -1, 1, 2, 10]); } },
    { t: '✍️ عدد و حروف', intro: 'عدد را به حروف بنویس یا از روی حروف عدد را پیدا کن.', q(r) { const n = r < 4 ? rnd(11, 99) : rnd(101, 999); if (r % 2 === 0) { const a = W(n); return mk(big(FA(n)), 'این عدد با حروف کدام است؟', a, uniq(a, [W(n + 1), W(n - 1), W(n + 10), W(n - 10), W(n + 100)]), 'یکان، دهگان و صدگان را جدا بخوان.'); } return num('', '«' + W(n) + '» کدام عدد است؟', n, W(n) + ' = ' + FA(n), 10, 999, [-10, -1, 1, 10, 100, -100]); } },
    { t: '🐸 محور جمع و تفریق', intro: 'روی محور تا ۱۰۰ پرش کن: جلو برای جمع، عقب برای تفریق.', q(r) { const plus = r % 3 !== 2; if (plus) { const a = rnd(2, 6) * 10 + rnd(0, 9), t = rnd(1, 3) * 10, o = r < 4 ? 0 : rnd(2, 8), e = Math.min(100, a + t + o); const segs = [[a, a + t]].concat(o ? [[a + t, e]] : []); return num(line100(a, segs), 'از ' + FA(a) + ' شروع کن و ' + FA(t) + (o ? ' و بعد ' + FA(e - a - t) : '') + ' تا جلو برو. به کدام عدد می‌رسی؟', e, FA(a) + ' + ' + FA(e - a) + ' = ' + FA(e), 0, 100, [-10, 10, -1, 1, 2]); } const a = rnd(5, 9) * 10 + rnd(0, 9), t = rnd(1, 3) * 10, o = r < 4 ? 0 : rnd(2, 8), e = a - t - o; return num(line100(a, [[a, a - t]].concat(o ? [[a - t, e]] : [])), 'از ' + FA(a) + ' شروع کن و ' + FA(t) + (o ? ' و بعد ' + FA(o) : '') + ' تا عقب بیا. به کدام عدد می‌رسی؟', e, FA(a) + ' − ' + FA(t + o) + ' = ' + FA(e), 0, 100, [-10, 10, -1, 1, 2]); } },
    { t: '🔷 تفاوت و شباهت شکل‌ها', intro: 'شکل‌ها را با هم مقایسه کن: ضلع‌ها، گوشه‌ها و شکل کلی.', q(r) { if (r % 2 === 0) { const ks = ['circle', 'tri', 'square', 'rect', 'pent', 'hex'], A = pick(ks), B = pick(ks.filter((x) => x !== A)), arr = shuf([A, A, A, B]); return mk('<div style="display:flex;justify-content:center;gap:4px;flex-wrap:wrap">' + arr.map((k, i) => shp(k, COL[(i + rnd(0, 4)) % 5], 60 + (i % 2) * 14)).join('') + '</div>', 'کدام شکل با بقیه فرق دارد؟', SHP[B][0], uniq(SHP[B][0], [SHP[B][0], SHP[A][0], pick(Object.values(SHP).map((v) => v[0]).filter((x) => x !== SHP[A][0] && x !== SHP[B][0]))]), 'سه شکل ' + SHP[A][0] + ' است و یکی ' + SHP[B][0]); } const ks = ['square', 'rect', 'tri', 'pent', 'hex'], a = pick(ks), b = pick(ks), sa = SHP[a][2], sb = SHP[b][2], ans = sa === sb ? 'تعداد ضلع‌ها مساوی است' : sa > sb ? SHP[a][0] + ' ضلع بیشتری دارد' : SHP[b][0] + ' ضلع بیشتری دارد'; return mk('<div style="display:flex;justify-content:center;gap:18px">' + shp(a, COL[0], 90) + shp(b, COL[1], 90) + '</div>', 'این دو شکل را با هم مقایسه کن:', ans, uniq(ans, ['تعداد ضلع‌ها مساوی است', SHP[a][0] + ' ضلع بیشتری دارد', SHP[b][0] + ' ضلع بیشتری دارد']), SHP[a][0] + ' ' + FA(sa) + ' ضلع و ' + SHP[b][0] + ' ' + FA(sb) + ' ضلع دارد.'); } },
    { t: '🃏 کارت و رقم', intro: 'با کارت‌های رقم، بزرگ‌ترین یا کوچک‌ترین عدد را بساز.', q(r) { const n = r < 4 ? 2 : 3, d = shuf([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, n), perms = (a) => a.length < 2 ? [a] : a.flatMap((x, i) => perms(a.filter((_, j) => j !== i)).map((p) => [x, ...p])), L = perms(d).map((p) => +p.join('')), mx = r % 2 === 0, ans = mx ? Math.max(...L) : Math.min(...L), o = uniq(ans, L); return mk('<div dir="ltr">' + d.map((x, i) => card(FA(x), ['#e53935', '#1e88e5', '#43a047'][i])).join('') + '</div>', mx ? 'بزرگ‌ترین عددی که با این کارت‌ها می‌شود؟' : 'کوچک‌ترین عددی که با این کارت‌ها می‌شود؟', ans, o, mx ? 'بزرگ‌ترین رقم را در جای صدگان/دهگان بگذار.' : 'کوچک‌ترین رقم را اول بگذار.', (v) => FA(v)); } },
    { t: '🪙 سکهٔ صدتایی، ده‌تایی و یکی', intro: 'سکهٔ بزرگ ۱۰۰ تا، سکهٔ زرد ۱۰ تا و سکهٔ کوچک ۱ تا ارزش دارد.', q(r) { if (r % 2 === 0) { const h = rnd(0, 3), t = rnd(1, 6), o = rnd(0, 9), n = h * 100 + t * 10 + o; return num(coins(h, t, o), 'ارزش همهٔ سکه‌ها چقدر است؟', n, FA(h) + '×۱۰۰ + ' + FA(t) + '×۱۰ + ' + FA(o) + ' = ' + FA(n), 10, 999, [-10, 10, -1, 1, 100, -100]); } const k = rnd(11, 19), ans = '۱ صدتایی و ' + FA(k - 10) + ' ده‌تایی'; return mk(coins(0, k > 14 ? 9 : k, 0) + (k > 14 ? '<small>…</small>' : ''), FA(k) + ' سکهٔ ده‌تایی دارم. آن‌ها را با سکهٔ صدتایی عوض می‌کنم. چه می‌شود؟', ans, uniq(ans, ['۱ صدتایی و ' + FA(k - 10) + ' ده‌تایی', FA(k - 10) + ' صدتایی و ۱ ده‌تایی', '۱ صدتایی و ' + FA(k - 10) + ' یکی']), '۱۰ سکهٔ ده‌تایی = ۱ سکهٔ صدتایی. بقیه می‌ماند: ' + FA(k - 10) + ' ده‌تایی'); } },
    { t: '🧩 الگو', intro: 'قاعدهٔ تکرار را پیدا کن.', q(r) { if (r % 2 === 0) { const ks = shuf(Object.keys(KIT)), ptn = pick([[0, 1], [0, 0, 1], [0, 1, 2], [0, 1, 1]]).map((i) => ks[i]), seq = Array.from({ length: 7 }, (_, i) => ptn[i % ptn.length]), mid = r % 4 === 2, qi = mid ? rnd(3, 5) : 7, ans = KIT[ptn[qi % ptn.length]][0], vis = seq.slice(0, mid ? 7 : 6).map((k, i) => mid && i === qi ? '<span style="font-size:34px;font-weight:bold;color:#8e24aa">؟</span>' : shp(k, KIT[k][1], 44)); if (!mid) vis.push('<span style="font-size:34px;font-weight:bold;color:#8e24aa">؟</span>'); return mk('<div style="display:flex;justify-content:center;gap:2px;flex-wrap:wrap;align-items:center">' + vis.join('') + '</div>', mid ? 'جای خالی کدام است؟' : 'شکل بعدی کدام است؟', ans, uniq(ans, Object.values(KIT).map((v) => v[0])), 'الگو را از اول تکرار کن.'); } const st = pick([2, 3, 4, 5, 10]), down = r % 3 === 2, s0 = down ? rnd(6, 9) * st : rnd(1, 9), seq = Array.from({ length: 6 }, (_, i) => down ? s0 - i * st : s0 + i * st), i = rnd(2, 5), ans = seq[i]; return num(big(seq.map((v, k) => k === i ? '؟' : FA(v)).join(' ، ')), 'کدام عدد جای «؟» می‌آید؟', ans, 'هر بار ' + FA(st) + ' تا ' + (down ? 'کم' : 'زیاد') + ' می‌شود.', 0, 120, [-st, st, 1, -1]); } },
    { t: '🕐 ساعت', intro: 'عقربهٔ کوتاه ساعت و عقربهٔ بلند دقیقه را نشان می‌دهد.', q(r) { const h = rnd(1, 12), m = r < 3 ? pick([0, 30]) : pick([0, 15, 30, 45]), ans = h * 100 + m, o = new Set([ans]); while (o.size < 3) o.add(rnd(1, 12) * 100 + pick([0, 15, 30, 45])); return mk(clock(h, m), 'ساعت چند است؟', ans, shuf([...o]), 'بلند روی ' + FA(m / 5 || 12) + ' است: ' + (m ? FA(m) + ' دقیقه' : 'ساعت دقیق'), (v) => clockLab(Math.floor(v / 100), v % 100)); } },
    { t: '🧮 جمع و تفریق فرایندی', intro: 'ستونی حساب کن؛ از یکان شروع کن. نقلی و قرض را فراموش نکن.', q(r) { if (r % 2 === 0) { const a = rnd(1, 5) * 10 + rnd(1, 9), b = rnd(1, 3) * 10 + rnd(10 - (a % 10), 9), s = a + b; return num(vert(a, b, '+'), 'جواب را پیدا کن', s, 'یکان‌ها: ' + FA(a % 10) + ' + ' + FA(b % 10) + ' = ' + FA(a % 10 + b % 10) + ' (نقلی). جواب ' + FA(s), 10, 99, [-10, 10, 1, -1]); } const a = rnd(5, 9) * 10 + rnd(0, 4), b = rnd(1, 4) * 10 + rnd(5, 9); return num(vert(a, b, '−'), 'جواب را پیدا کن', a - b, 'یکان بالا کوچک بود: از دهگان قرض می‌گیریم. جواب ' + FA(a - b), 1, 99, [-10, 10, 1, -1]); } },
  ];
  EX_G.forEach((g) => { g.rounds = 8; });
  EX_G.push({ t: '🏆 آزمون ترکیبی', rounds: 10, intro: 'از هر ۹ مبحث سؤال می‌آید. مثل آزمون واقعی!', q(r, st) { const order = st.o || (st.o = shuf(EX_G.slice(0, 9).map((_, i) => i))), i = order[r % 9]; st['s' + i] = st['s' + i] || {}; return EX_G[i].q(r + 1, st['s' + i]); } });
  CH.unshift({ id: 'ex', n: 'ویژه', title: 'آمادگی ارزشیابی ریاضی', ico: '📝', col: '#ad1457', games: EX_G });

  /* ---------- رابط ---------- */
  const css = '#rzm{position:fixed;inset:0;z-index:99990;background:linear-gradient(#b3e5fc,#e1f5fe 45%,#c8e6c9);overflow:auto;font-family:inherit;color:#263238;direction:rtl}#rzm .bt{border:0;border-radius:18px;font:inherit;font-weight:bold;cursor:pointer;padding:12px 16px;box-shadow:0 4px 0 rgba(0,0,0,.2);transition:transform .1s}#rzm .bt:active{transform:translateY(3px);box-shadow:0 1px 0 rgba(0,0,0,.2)}#rzm .top{display:flex;align-items:center;gap:8px;padding:10px 12px;position:sticky;top:0;z-index:2;background:#ffffffcc;backdrop-filter:blur(4px)}#rzm .isl{width:46%;margin:2%;border-radius:26px;padding:12px 6px;color:#fff;text-align:center;box-shadow:0 6px 0 rgba(0,0,0,.22);cursor:pointer;border:0;font:inherit;transform:rotate(var(--r))}#rzm .isl b{display:block;font-size:16px;margin-top:2px}#rzm .card{margin:10px auto;max-width:420px;background:#fff;border-radius:24px;padding:14px;box-shadow:0 6px 0 rgba(0,0,0,.12);text-align:center}#rzm .ch{display:block;width:100%;margin:8px 0;font-size:22px;color:#fff}#rzm .pop{animation:rzp .5s}@keyframes rzp{0%{transform:scale(.6)}60%{transform:scale(1.1)}100%{transform:scale(1)}}@keyframes rzf{to{transform:translateY(110vh) rotate(540deg)}}#rzm .cf{position:fixed;top:-30px;font-size:26px;animation:rzf 2.4s linear forwards;pointer-events:none}@keyframes rzb{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}#incoming,#sheet,#modal,#ask,#toast{z-index:100000!important}#rzm .ban{margin:8px;padding:10px 12px;border-radius:16px;background:#fff3cd;border:2px solid #f9a825;font-size:17px;font-weight:bold}#rzt{position:fixed;inset:0;z-index:99995;background:#eceff1;overflow:auto;direction:rtl;color:#263238;font-family:inherit}#rzt .lg div{padding:6px 8px;border-bottom:1px solid #eee;font-size:14px;text-align:right;cursor:pointer}#rzt input{font:inherit;width:100%;box-sizing:border-box;padding:10px;border-radius:12px;border:1px solid #b0bec5}#rzm .mas{font-size:60px;display:inline-block;animation:rzb 2s ease-in-out infinite}';
  const stars = (n) => '⭐'.repeat(n) + '☆'.repeat(3 - n);
  let sty = null;
  function ensureCss() { if (sty) return; sty = document.createElement('style'); sty.textContent = css; document.head.append(sty); }
  function mount() { if (box) return; ensureCss(); box = document.createElement('div'); box.id = 'rzm'; document.body.append(box); }
  function bt(txt, fn, bg, ex) { const b = document.createElement('button'); b.className = 'bt'; b.innerHTML = txt; b.style.cssText = 'background:' + (bg || '#fff') + ';color:' + (bg ? '#fff' : '#263238') + ';' + (ex || ''); b.onclick = fn; return b; }
  function confetti() { for (let i = 0; i < 26; i++) { const c = document.createElement('div'); c.className = 'cf'; c.textContent = pick(['🎉', '⭐', '🌸', '💖', '✨', '🎈']); c.style.left = rnd(2, 94) + '%'; c.style.animationDelay = (Math.random() * 0.8) + 's'; box.append(c); setTimeout(() => c.remove(), 3500); } }
  function top(title, back) { const t = document.createElement('div'); t.className = 'top'; const h = document.createElement('b'); h.style.cssText = 'flex:1;font-size:16px'; h.textContent = title; t.append(bt('→', back, '#546e7a', 'padding:6px 14px;font-size:18px'), h); return t; }
  const cstars = (p, ch) => ch.games.reduce((s, _, i) => s + (p[ch.id + '.' + i] || 0), 0);

  function home() {
    box.innerHTML = ''; const p = load(), tot = CH.reduce((s, c) => s + cstars(p, c), 0), mx = CH.reduce((s, c) => s + c.games.length * 3, 0);
    box.append(top('🧮 شهر ریاضی رزا', close));
    const hd = document.createElement('div'); hd.style.cssText = 'text-align:center;padding:6px 14px';
    hd.innerHTML = '<div class="mas">👧</div><div style="font-size:18px;font-weight:bold">سلام رزا! به شهر ریاضی خوش آمدی 🌈</div><div style="font-size:13px;margin-top:3px">بخش «آمادگی ارزشیابی» (۹ مبحث آزمون) + ۸ فصل کتاب ریاضی دوم دبستان</div><div style="margin-top:4px">ستاره‌هایت: <b>' + FA(tot) + ' / ' + FA(mx) + '</b> ⭐</div>';
    box.append(hd, tools());
    const w = document.createElement('div'); w.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:center;padding:6px';
    CH.forEach((c, i) => { const b = document.createElement('button'); b.className = 'isl'; b.style.cssText = 'background:' + c.col + ';--r:' + (i % 2 ? 2 : -2) + 'deg'; b.innerHTML = '<div style="font-size:13px;opacity:.9">' + c.n + '</div><div style="font-size:44px;line-height:1.1">' + c.ico + '</div><b>' + c.title + '</b><div style="margin-top:3px;font-size:14px">' + FA(cstars(p, c)) + ' / ' + FA(c.games.length * 3) + ' ⭐</div>'; b.onclick = () => chapter(c); w.append(b); });
    box.append(w);
  }
  function chapter(c) {
    box.innerHTML = ''; box.append(top(c.n + ': ' + c.title, home), tools()); const p = load();
    const hd = document.createElement('div'); hd.style.cssText = 'text-align:center;font-size:48px;padding:6px'; hd.textContent = c.ico; box.append(hd);
    c.games.forEach((g, i) => { const k = c.id + '.' + i; const b = bt('<span style="font-size:18px">' + g.t + '</span><br><small style="opacity:.9">' + FA(g.rounds || ROUNDS) + ' سؤال — ' + stars(p[k] || 0) + '</small>', () => play(c, i), c.col, 'display:block;width:90%;max-width:420px;margin:10px auto;padding:14px'); box.append(b); });
  }

  function play(c, gi) {
    const g = c.games[gi]; let r = 0, ok = 0, tries = 0; const st = {}, wrongs = [], R = g.rounds || ROUNDS;
    const next = () => {
      if (r >= R) return end();
      box.innerHTML = ''; box.append(top(c.title + ' — ' + g.t, () => chapter(c)));
      const q = g.q(r, st); if (Tt.teacher) box.append(tools()); const fm = (x) => (q.fmt ? q.fmt(x) : typeof x === 'number' ? FA(x) : x); tSend({ a: 'q', n: R, ans: g.kind === 'order' ? q.ans.map(FA).join(' < ') : String(fm(q.ans)), ch: c.title, g: g.t, r, img: (q.img || '').length < 18000 ? q.img || '' : '', text: q.text || '', o: g.kind === 'order' ? q.items.map(FA) : g.kind === 'build' ? null : q.o.map((x) => (q.fmt ? q.fmt(x) : typeof x === 'number' ? FA(x) : x)) });
      const card = document.createElement('div'); card.className = 'card';
      card.innerHTML = '<div style="height:10px;background:#eceff1;border-radius:6px;margin-bottom:8px"><div style="width:' + (r / R * 100) + '%;height:100%;background:' + c.col + ';border-radius:6px"></div></div>' + (r === 0 ? '<div style="background:#fff8e1;border-radius:14px;padding:8px;margin-bottom:8px">👧 ' + g.intro + '</div>' : '') + (q.img ? '<div>' + q.img + '</div>' : '') + '<div style="font-size:20px;font-weight:bold;margin:8px 0">' + q.text + '</div>';
      const fb = document.createElement('div'); fb.style.cssText = 'min-height:44px;font-size:17px;margin-top:8px'; tries = 0;
      const good = () => { if (tries === 0) ok++; else wrongs.push((q.text || '').replace(/<[^>]+>/g, '').slice(0, 40)); tSend({ a: 'ok', tries }); fb.innerHTML = '<span style="color:#2e7d32">🎉 آفرین رزا! درست بود</span>'; say('آفرین'); [...card.querySelectorAll('button')].forEach((b) => { b.disabled = true; }); setTimeout(() => { r++; next(); }, 1100); };
      const bad = (el) => { tries++; tSend({ a: 'w', text: (q.text || '').replace(/<[^>]+>/g, ''), pick: el ? el.textContent : 'پاسخ ساخته‌شده/ترتیب', tries }); fb.innerHTML = '<span style="color:#c62828">اشکال نداره، دوباره امتحان کن 💪</span><br><small>' + (tries > 1 ? '💡 ' + q.hint : 'یک بار دیگر فکر کن') + '</small>'; if (el) { el.style.opacity = '.35'; el.disabled = true; } };
      if (g.kind === 'order') {
        const got = [], row = document.createElement('div'); row.style.cssText = 'min-height:40px;font-size:24px;font-weight:bold;direction:ltr;margin:6px'; const pool = document.createElement('div'); pool.style.cssText = 'display:flex;gap:10px;justify-content:center;flex-wrap:wrap';
        q.items.forEach((v, i) => pool.append(bt(FA(v), function () { if (v === q.ans[got.length]) { got.push(v); this.disabled = true; this.style.opacity = '.3'; row.textContent = got.map(FA).join(' < '); if (got.length === q.ans.length) good(); } else bad(null); }, ['#e53935', '#1e88e5', '#43a047', '#8e24aa'][i], 'font-size:26px;min-width:70px')));
        card.append(row, pool);
      } else if (g.kind === 'build') {
        const v = g.cols.map(() => 0), vis = document.createElement('div'), cnt = document.createElement('div'); cnt.style.cssText = 'font-size:30px;font-weight:bold;margin:4px';
        const upd = () => { vis.innerHTML = blocks(v[0], v[1], v[2]); cnt.textContent = FA(v.reduce((s, x, i) => s + x * g.cols[i][1], 0)); };
        card.append(vis, cnt); g.cols.forEach((cl, i) => { const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:8px;justify-content:center;margin:4px'; row.append(bt('➖', () => { if (v[i]) v[i]--; upd(); }, '#90a4ae', 'padding:8px 14px'), bt('➕ ' + cl[0] + ' (' + FA(cl[1]) + ')', () => { if (v[i] < 9) v[i]++; upd(); }, cl[2], 'flex:1')); card.append(row); });
        card.append(bt('✅ همین است!', () => { const tot = v.reduce((s, x, i) => s + x * g.cols[i][1], 0); tot === q.ans ? good() : bad(null); }, c.col, 'width:100%;margin-top:10px;font-size:20px')); upd();
      } else q.o.forEach((o, i) => { const b = bt(q.fmt ? q.fmt(o) : (typeof o === 'number' ? FA(o) : o), function () { if (o === q.ans) { this.classList.add('pop'); good(); } else bad(this); }, ['#e53935', '#1e88e5', '#43a047'][i % 3], ''); b.classList.add('ch'); card.append(b); });
      card.append(fb); box.append(card);
    };
    const end = () => {
      const s = ok >= R * 0.8 ? 3 : ok >= R * 0.5 ? 2 : 1, p = load(), k = c.id + '.' + gi; p[k] = Math.max(p[k] || 0, s); save(p); tSend({ a: 'end', g: c.title + ' — ' + g.t, s, ok, wrong: wrongs });
      box.innerHTML = ''; box.append(top(g.t, () => chapter(c))); const card = document.createElement('div'); card.className = 'card';
      card.innerHTML = '<div class="mas">' + (s === 3 ? '🏆' : s === 2 ? '🌟' : '💪') + '</div><div style="font-size:30px;margin:6px">' + stars(s) + '</div><div style="font-size:19px;font-weight:bold">' + (s === 3 ? 'عالی بود رزا! ریاضی‌دان کوچولو 🎊' : s === 2 ? 'خیلی خوب بود! یک بار دیگر ۳ ستاره می‌شوی' : 'تمرین می‌خواهد، اما تو می‌توانی!') + '</div><div style="margin:6px">بار اول درست: ' + FA(ok) + ' از ' + FA(R) + '</div>';
      card.append(bt('🔁 دوباره', () => play(c, gi), c.col, 'margin:6px'));
      if (gi + 1 < c.games.length) card.append(bt('بازی بعدی ◀', () => play(c, gi + 1), '#43a047', 'margin:6px'));
      card.append(bt('📚 فصل', () => chapter(c), '#546e7a', 'margin:6px')); box.append(card); if (s >= 2) confetti(); say('آفرین');
    };
    next();
  }

  /* ---------- حالت دانش‌آموز و معلم ---------- */
  const SK = 'rzTeacher';
  const Tt = { teacher: (() => { try { return localStorage.getItem(SK) || ''; } catch (e) { return ''; } })(), live: false };
  const tSend = (o) => { if (Tt.live && Tt.teacher) { try { sendCtl(Tt.teacher, Object.assign({ k: 'mt' }, o)); } catch (e) { /* ignore */ } } };
  const curCall = () => { try { return typeof call !== 'undefined' ? call : null; } catch (e) { return null; } };
  const callPeer = (name, video) => { try { openChat(name).then(() => startCall(!!video)); } catch (e) { /* ignore */ } };
  const people = () => (typeof S !== 'undefined' ? S.contacts.filter((c) => !c.group && !String(c.name).startsWith('g:') && !/^(bot|notes)/i.test(c.name)) : []);
  const clean = (h) => String(h || '').replace(/<\s*(script|iframe|object|embed|link|style|form)[\s\S]*?(<\/\s*\1\s*>|$)/gi, '').replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '').replace(/javascript:/gi, '');
  const plain = (h) => String(h || '').replace(/<[^>]+>/g, '');
  let TP = null, tbox = null;
  function banner(txt) { if (!box) return; const old = box.querySelector('.ban'); if (old) old.remove(); const b = document.createElement('div'); b.className = 'ban'; b.textContent = '👨‍🏫 معلم: ' + txt; const t = box.querySelector('.top'); if (t) t.after(b); say(txt); }
  function pickTeacher() {
    const L = people(); if (!L.length) { toast('اول یک مخاطب (معلم) اضافه کن'); return; }
    openSheet('👨‍🏫 معلم من کیست؟', L.map((c) => ({ label: '👤 ' + c.name, fn: () => { Tt.teacher = c.name; Tt.live = false; try { localStorage.setItem(SK, c.name); } catch (e) { /* ignore */ } try { sendCtl(c.name, { k: 'mt', a: 'join', st: starsAll() }); } catch (e) { /* ignore */ } toast('درخواست برای ' + c.name + ' فرستاده شد؛ منتظر قبول معلم'); home(); } })).concat(Tt.teacher ? [{ label: '❌ قطع ارتباط با معلم', fn: () => { tSend({ a: 'leave' }); Tt.teacher = ''; Tt.live = false; try { localStorage.removeItem(SK); } catch (e) { /* ignore */ } if (box) home(); } }] : []));
  }
  const starsAll = () => { const p = load(); return CH.reduce((s, c) => s + cstars(p, c), 0); };
  function tools() { // نوار ابزار معلم برای دانش‌آموز
    const w = document.createElement('div'); w.style.cssText = 'display:flex;gap:6px;justify-content:center;flex-wrap:wrap;padding:4px 8px';
    w.append(bt(Tt.teacher ? '👨‍🏫 ' + Tt.teacher + (Tt.live ? ' ✅' : ' …') : '👨‍🏫 معلم', pickTeacher, '#5e35b1', 'padding:7px 12px;font-size:14px'));
    if (Tt.teacher && Tt.live) { w.append(bt('✋ کمک', () => { tSend({ a: 'help' }); toast('به معلم خبر دادم'); }, '#f9a825', 'padding:7px 12px;font-size:14px'), bt('📞 صحبت', () => callPeer(Tt.teacher, false), '#2e7d32', 'padding:7px 12px;font-size:14px')); }
    if (curCall()) w.append(bt('🔴 قطع تماس', () => { try { endCall(); } catch (e) { /* ignore */ } }, '#c62828', 'padding:7px 12px;font-size:14px'));
    return w;
  }
  function teacherPanel(st) {
    ensureCss(); if (!tbox) { tbox = document.createElement('div'); tbox.id = 'rzt'; document.body.append(tbox); }
    TP = TP && TP.st === st ? TP : { st, cur: null, log: [], online: true, wr: [] };
    const draw = () => {
      if (!tbox) return; tbox.innerHTML = '';
      const t = document.createElement('div'); t.className = 'top'; t.style.cssText = 'display:flex;align-items:center;gap:8px;padding:10px 12px;background:#fff;position:sticky;top:0;z-index:2';
      const h = document.createElement('b'); h.style.flex = '1'; h.textContent = '👨‍🏫 کلاس ریاضی — ' + st + (TP.online ? ' 🟢' : ' ⚪ (قطع شد)'); t.append(h, bt('✖', () => { try { sendCtl(st, { k: 'mt', a: 'tbye' }); } catch (e) { /* ignore */ } tbox.remove(); tbox = null; TP = null; }, '#546e7a', 'padding:6px 12px')); tbox.append(t);
      const c = document.createElement('div'); c.className = 'card'; c.style.cssText = 'margin:10px auto;max-width:440px;background:#fff;border-radius:20px;padding:12px;text-align:center';
      if (TP.cur) { const q = TP.cur; c.innerHTML = '<div style="font-size:13px;color:#607d8b">' + (q.ch || '') + ' — ' + (q.g || '') + ' — سؤال ' + FA((q.r || 0) + 1) + ' از ' + FA(q.n || ROUNDS) + '</div>' + (q.img ? '<div style="margin-top:6px">' + q.img + '</div>' : '') + '<div style="font-size:19px;font-weight:bold;margin:8px 0">' + q.text + '</div>' + (q.ans ? '<div style="color:#2e7d32;font-weight:bold;margin-bottom:6px">✅ پاسخ درست: ' + q.ans + '</div>' : '') + (q.o ? '<div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">' + q.o.map((x) => '<span style="background:#e3f2fd;border-radius:12px;padding:6px 12px;font-weight:bold">' + x + '</span>').join('') + '</div>' : ''); } else c.innerHTML = '<div style="padding:20px;font-size:16px">منتظر شروع یک بازی توسط ' + st + ' هستم…</div>';
      tbox.append(c);
      const lg = document.createElement('div'); lg.className = 'card lg'; lg.style.cssText = 'margin:10px auto;max-width:440px;background:#fff;border-radius:20px;padding:8px'; lg.innerHTML = '<b style="display:block;padding:4px 8px">گزارش لحظه‌ای (روی هر مورد بزن تا دربارهٔ آن توضیح بدهی)</b>';
      TP.log.slice(-30).reverse().forEach((l) => { const d = document.createElement('div'); d.textContent = l.t; d.onclick = () => { inp.value = 'دربارهٔ «' + (l.q || '').slice(0, 40) + '»: '; inp.focus(); }; lg.append(d); }); if (!TP.log.length) lg.innerHTML += '<div>هنوز چیزی نیست</div>';
      tbox.append(lg);
      const nb = document.createElement('div'); nb.className = 'card'; nb.style.cssText = 'margin:10px auto;max-width:440px;background:#fff;border-radius:20px;padding:12px';
      const inp = document.createElement('input'); inp.placeholder = 'پیام یا اشکال را برای دانش‌آموز بنویس…'; nb.append(inp);
      const chips = document.createElement('div'); chips.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin:8px 0';
      ['آفرین! ادامه بده 🌟', 'یک بار دیگر با دقت بخوان', 'از راست شروع کن (یکان)', 'شمردن را با انگشت امتحان کن', 'اشکال نداره، با هم حلش می‌کنیم'].forEach((s) => chips.append(bt(s, () => { inp.value = s; }, '#eceff1', 'padding:6px 10px;font-size:13px;box-shadow:none;color:#263238')));
      nb.append(chips);
      const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap';
      row.append(bt('📨 بفرست', () => { const v = inp.value.trim(); if (!v) return; sendCtl(st, { k: 'mt', a: 'note', t: v }); TP.log.push({ t: '👨‍🏫 شما: ' + v, q: '' }); inp.value = ''; draw(); }, '#5e35b1'), bt('📞 صحبت صوتی', () => callPeer(st, false), '#2e7d32'), bt('📹 تصویری', () => callPeer(st, true), '#1e88e5'));
      if (curCall()) row.append(bt('🔴 قطع', () => { try { endCall(); } catch (e) { /* ignore */ } }, '#c62828')); nb.append(row); tbox.append(nb);
    }; TP.draw = draw; draw();
  }
  function onCtl(d, b) {
    const from = d.from, a = String(b.a || '');
    if (a === 'join') { openSheet('🧮 ' + from + ' می‌خواهد ریاضی را با تو کار کند (ستاره‌ها: ' + FA(+b.st || 0) + ')', [{ label: '✅ می‌بینم و راهنمایی می‌کنم', fn: () => { sendCtl(from, { k: 'mt', a: 'acc' }); teacherPanel(from); } }, { label: '❌ الان نه', fn: () => sendCtl(from, { k: 'mt', a: 'no' }) }]); try { pushMsg(from, { id: uid(), me: false, sys: true, t: '🧮 ' + from + ' درخواست کلاس ریاضی داد', ts: Date.now() }); } catch (e) { /* ignore */ } return; }
    if (a === 'acc' && from === Tt.teacher) { Tt.live = true; toast('👨‍🏫 معلم وصل شد'); if (box) { const t = box.querySelector('.top'); if (t && !box.querySelector('.ban')) banner('سلام رزا! من کنارتم 🌈'); } return; }
    if (a === 'no' && from === Tt.teacher) { Tt.live = false; toast('معلم فعلاً نمی‌تواند'); return; }
    if (a === 'note' && from === Tt.teacher) { if (box) banner(String(b.t || '').slice(0, 300)); else toast('👨‍🏫 ' + String(b.t || '').slice(0, 120)); try { pushMsg(from, { id: uid(), me: false, sys: true, t: '👨‍🏫 ' + String(b.t || '').slice(0, 300), ts: Date.now() }); } catch (e) { /* ignore */ } return; }
    if (a === 'tbye' && from === Tt.teacher) { Tt.live = false; toast('معلم کلاس را بست'); return; }
    // از سمت دانش‌آموز به معلم
    if (!TP || TP.st !== from) { if (['q', 'w', 'ok', 'end', 'help'].includes(a)) { /* پنل بسته است */ if (a === 'help') toast('✋ ' + from + ' کمک می‌خواهد'); } return; }
    if (a === 'q') { TP.cur = { n: +b.n || ROUNDS, ans: plain(b.ans).slice(0, 60), ch: String(b.ch || ''), g: String(b.g || ''), r: +b.r || 0, img: clean(String(b.img || '').slice(0, 20000)), text: clean(String(b.text || '').slice(0, 400)), o: Array.isArray(b.o) ? b.o.slice(0, 6).map((x) => plain(x).slice(0, 40)) : null }; }
    else if (a === 'w') TP.log.push({ t: '✘ اشتباه: ' + String(b.pick || '') + ' ← ' + plain(b.text).slice(0, 60), q: plain(b.text) });
    else if (a === 'ok') TP.log.push({ t: '✔ درست' + (b.tries ? ' (بعد از ' + FA(+b.tries) + ' اشتباه)' : ' (بار اول)') + ' — ' + plain((TP.cur && TP.cur.text) || '').slice(0, 50), q: plain((TP.cur && TP.cur.text) || '') });
    else if (a === 'end') TP.log.push({ t: '🏁 پایان «' + String(b.g || '') + '» — ' + '⭐'.repeat(+b.s || 0) + ' — درست بار اول: ' + FA(+b.ok || 0) + (b.wrong && b.wrong.length ? ' — اشکال‌ها: ' + b.wrong.slice(0, 6).join(' | ') : ''), q: String(b.g || '') });
    else if (a === 'help') { TP.log.push({ t: '✋ ' + from + ' کمک خواست!', q: '' }); try { if (navigator.vibrate) navigator.vibrate(200); } catch (e) { /* ignore */ } say('رزا کمک می‌خواهد'); }
    else if (a === 'leave') { TP.online = false; }
    if (TP.draw) TP.draw();
  }
  function close() { if (box) { box.remove(); box = null; } }
  function open() { mount(); home(); }
  return { open, close, CH, onCtl, _t: { tray, opts, Tt, tools } };
})();
