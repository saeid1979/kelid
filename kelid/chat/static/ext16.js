/* XT16: درس‌های پایهٔ دوم ابتدایی — توضیح کوتاه + تمرین تعاملی + ستاره. محتوا اصل و بازنویسی‌شده است (نه کپی کتاب)؛ سرفصل‌ها از فهرست رسمی کتاب. */
const XT16 = (() => {
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const FA = (n) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const shuf = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const L = (s) => '<span dir="ltr" style="unicode-bidi:isolate">' + s + '</span>';
  const N = (n) => FA(n);

  // ---------- عدد به حروف ----------
  const O1 = ['صفر', 'یک', 'دو', 'سه', 'چهار', 'پنج', 'شش', 'هفت', 'هشت', 'نه'], T1 = ['ده', 'یازده', 'دوازده', 'سیزده', 'چهارده', 'پانزده', 'شانزده', 'هفده', 'هجده', 'نوزده'];
  const T2 = ['', '', 'بیست', 'سی', 'چهل', 'پنجاه', 'شصت', 'هفتاد', 'هشتاد', 'نود'], H1 = ['', 'صد', 'دویست', 'سیصد', 'چهارصد', 'پانصد', 'ششصد', 'هفتصد', 'هشتصد', 'نهصد'];
  function words(n) {
    if (n === 0) return 'صفر'; const p = [], h = Math.floor(n / 100), r = n % 100;
    if (h) p.push(H1[h]); if (r >= 10 && r < 20) p.push(T1[r - 10]); else { if (r >= 20) p.push(T2[Math.floor(r / 10)]); if (r % 10) p.push(O1[r % 10]); }
    return p.join(' و ');
  }

  // ---------- تصویرها ----------
  const svg = (w, h, inner) => '<svg viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" style="max-width:100%;height:auto" xmlns="http://www.w3.org/2000/svg">' + inner + '</svg>';
  function blocks(h, t, o) {
    let x = 4, s = '';
    for (let i = 0; i < h; i++) { s += '<rect x="' + x + '" y="4" width="46" height="46" rx="4" fill="#ffb74d" stroke="#e65100"/><text x="' + (x + 23) + '" y="33" font-size="16" text-anchor="middle" fill="#6d3000">۱۰۰</text>'; x += 52; }
    for (let i = 0; i < t; i++) { s += '<rect x="' + x + '" y="4" width="12" height="46" rx="3" fill="#64b5f6" stroke="#1565c0"/>'; x += 17; }
    if (t) x += 8;
    for (let i = 0; i < o; i++) { s += '<rect x="' + x + '" y="38" width="12" height="12" rx="2" fill="#81c784" stroke="#2e7d32"/>'; x += 16; }
    return svg(Math.max(60, x + 4), 56, s);
  }
  const SH = {
    circle: (c) => '<circle cx="40" cy="40" r="32" fill="' + c + '" stroke="#333" stroke-width="2"/>',
    square: (c) => '<rect x="10" y="10" width="60" height="60" fill="' + c + '" stroke="#333" stroke-width="2"/>',
    rect: (c) => '<rect x="4" y="20" width="72" height="40" fill="' + c + '" stroke="#333" stroke-width="2"/>',
    tri: (c) => '<polygon points="40,8 74,70 6,70" fill="' + c + '" stroke="#333" stroke-width="2"/>',
    rtri: (c) => '<polygon points="12,10 12,70 72,70" fill="' + c + '" stroke="#333" stroke-width="2"/>',
    para: (c) => '<polygon points="22,18 76,18 58,62 4,62" fill="' + c + '" stroke="#333" stroke-width="2"/>',
    pent: (c) => '<polygon points="40,6 74,31 61,70 19,70 6,31" fill="' + c + '" stroke="#333" stroke-width="2"/>',
    hex: (c) => '<polygon points="22,8 58,8 76,40 58,72 22,72 4,40" fill="' + c + '" stroke="#333" stroke-width="2"/>',
  };
  const shape = (k, c) => svg(80, 80, SH[k](c || '#ffd54f'));
  function ruler(cm) {
    const W = 330, u = 20; let s = '<rect x="10" y="14" width="' + (cm * u) + '" height="22" rx="4" fill="#ef5350" stroke="#7f0000"/><rect x="0" y="48" width="' + (W - 10) + '" height="34" fill="#fff8e1" stroke="#8d6e63"/>';
    for (let i = 0; i <= 15; i++) { const x = 10 + i * u; s += '<line x1="' + x + '" y1="48" x2="' + x + '" y2="' + (i % 5 === 0 ? 70 : 64) + '" stroke="#5d4037"/><text x="' + x + '" y="80" font-size="9" text-anchor="middle" fill="#5d4037">' + N(i) + '</text>'; if (i < 15) for (let j = 1; j < 10; j++) s += '<line x1="' + (x + j * u / 10) + '" y1="48" x2="' + (x + j * u / 10) + '" y2="' + (j === 5 ? 58 : 54) + '" stroke="#8d6e63" stroke-width=".6"/>'; }
    return svg(W, 90, s);
  }
  function pie(parts, shaded) {
    const cx = 45, cy = 45, r = 40; let s = '';
    for (let i = 0; i < parts; i++) {
      const a0 = (i / parts) * 2 * Math.PI - Math.PI / 2, a1 = ((i + 1) / parts) * 2 * Math.PI - Math.PI / 2, x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0), x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
      s += parts === 1 ? '' : '<path d="M' + cx + ' ' + cy + ' L' + x0.toFixed(1) + ' ' + y0.toFixed(1) + ' A' + r + ' ' + r + ' 0 ' + (1 / parts > 0.5 ? 1 : 0) + ' 1 ' + x1.toFixed(1) + ' ' + y1.toFixed(1) + ' Z" fill="' + (i < shaded ? '#ff8a65' : '#fff3e0') + '" stroke="#5d4037" stroke-width="2"/>';
    }
    return svg(90, 90, s);
  }
  function bars(names, vals, emojiMode) {
    const W = 60 + names.length * 62, H = 150; let s = '<line x1="30" y1="130" x2="' + (W - 6) + '" y2="130" stroke="#555"/>';
    for (let g = 0; g <= 9; g += 3) s += '<line x1="30" y1="' + (130 - g * 12) + '" x2="' + (W - 6) + '" y2="' + (130 - g * 12) + '" stroke="#ddd"/><text x="24" y="' + (134 - g * 12) + '" font-size="10" text-anchor="end" fill="#666">' + N(g) + '</text>';
    names.forEach((nm, i) => { const x = 44 + i * 62, h = vals[i] * 12; s += '<rect x="' + x + '" y="' + (130 - h) + '" width="38" height="' + h + '" rx="4" fill="' + ['#42a5f5', '#ffa726', '#66bb6a', '#ab47bc', '#ef5350'][i % 5] + '"/><text x="' + (x + 19) + '" y="146" font-size="15" text-anchor="middle">' + nm + '</text>'; });
    return svg(W, H, s);
  }
  function emojiRows(e, n) { let s = ''; for (let i = 0; i < n; i++) { s += e + (i % 10 === 9 ? '<br>' : ''); } return '<div style="font-size:26px;line-height:1.35;text-align:center;direction:ltr">' + s + '</div>'; }

  // ---------- ساخت سؤال ----------
  function mk(q, ans, wrongs, why, vis) {
    const seen = new Set([String(ans)]), opts = [String(ans)];
    for (const w of wrongs) { const v = String(w); if (!seen.has(v)) { seen.add(v); opts.push(v); } if (opts.length >= 4) break; }
    return { q, vis: vis || '', opts: shuf(opts), a: String(ans), why: why || '' };
  }
  const near = (n, d, lo, hi) => [n + 1, n - 1, n + d, n - d, n + 2, n - 2].filter((x) => x >= lo && x <= hi);

  // ---------- فصل‌ها ----------
  const CH = [
    {
      id: 'c1', ico: '🔢', title: 'عدد و رقم', color: '#42a5f5', intro: [
        { h: 'ده‌تایی و یکی', t: 'هر ۱۰ تا یکی را یک «ده‌تایی» می‌گیریم. عدد ۴۷ یعنی ۴ ده‌تایی و ۷ یکی.', vis: blocks(0, 4, 7) },
        { h: 'شمردن چندتا چندتا', t: 'می‌شود دوتا دوتا (۲، ۴، ۶، ۸…)، پنج‌تا پنج‌تا (۵، ۱۰، ۱۵…) یا ده‌تا ده‌تا (۱۰، ۲۰، ۳۰…) شمرد. اول ببین هر بار چقدر زیاد می‌شود.' },
      ],
      gen() {
        const k = rnd(0, 3);
        if (k === 0) { const n = rnd(6, 38), e = pick(['🍎', '⭐', '🐟', '🎈']); return mk('چند تا ' + e + ' می‌بینی؟ (هر ردیف ده‌تاست)', N(n), near(n, 10, 3, 40).map(N), 'ردیف‌های ده‌تایی را بشمار و یکی‌ها را اضافه کن.', emojiRows(e, n)); }
        if (k === 1) { const t = rnd(1, 9), o = rnd(0, 9), n = t * 10 + o; return mk('این بلوک‌ها چه عددی را نشان می‌دهند؟', N(n), [o * 10 + t, n + 10, n - 10, n + 1].map(N), N(t) + ' ده‌تایی و ' + N(o) + ' یکی می‌شود ' + N(n) + '.', blocks(0, t, o)); }
        if (k === 2) { const st = pick([2, 5, 10]), s0 = rnd(1, 4) * (st === 10 ? 10 : st === 5 ? 5 : 2), arr = [0, 1, 2, 3].map((i) => s0 + i * st), n = s0 + 4 * st; return mk('عدد بعدی چیست؟  ' + L(arr.map(N).join(' ، ') + ' ، ؟'), N(n), [n + st, n - st, n + 1, n - 1].map(N), 'هر بار ' + N(st) + ' تا زیاد شده است.'); }
        const n = rnd(11, 98), af = Math.random() < 0.5; return mk('عدد ' + (af ? 'بعد از ' : 'قبل از ') + N(n) + ' کدام است؟', N(af ? n + 1 : n - 1), [n, af ? n + 2 : n - 2, af ? n + 10 : n - 10].map(N), af ? 'بعدی یکی بیشتر است.' : 'قبلی یکی کمتر است.');
      },
    },
    {
      id: 'c2', ico: '➕', title: 'جمع و تفریق دو رقمی', color: '#66bb6a', intro: [
        { h: 'اول ده‌تایی‌ها', t: '۳۰ + ۴۰ یعنی ۳ ده‌تایی و ۴ ده‌تایی؛ جمعاً ۷ ده‌تایی، یعنی ۷۰.', vis: blocks(0, 3, 0) + '<br>' + blocks(0, 4, 0) },
        { h: 'یکی‌ها و ده‌تایی‌ها جدا', t: '۳۴ + ۲۳: یکی‌ها ۴ + ۳ = ۷ و ده‌تایی‌ها ۳ + ۲ = ۵. جواب ۵۷ است. اگر یکی‌ها از ۹ بیشتر شد، یک ده‌تایی می‌سازیم و به ده‌تایی‌ها می‌دهیم.' },
      ],
      gen() {
        const k = rnd(0, 4);
        if (k === 0) { const a = rnd(1, 5) * 10, b = rnd(1, 4) * 10, s = Math.random() < 0.5; return s ? mk('حاصل را پیدا کن:  ' + L(N(a) + ' + ' + N(b)), N(a + b), [a + b + 10, a + b - 10, a + b + 1].map(N), 'ده‌تایی‌ها را جمع کن.') : mk('حاصل را پیدا کن:  ' + L(N(a + b) + ' − ' + N(b)), N(a), [a + 10, a - 10, a + b].map(N), 'ده‌تایی‌ها را کم کن.'); }
        const A = (t1, o1, t2, o2) => [t1 * 10 + o1, t2 * 10 + o2];
        if (k === 1) { const o1 = rnd(0, 8), o2 = rnd(0, 9 - o1), [a1, b1] = A(rnd(1, 6), o1, rnd(1, 3), o2); return mk('حاصل را پیدا کن:  ' + L(N(a1) + ' + ' + N(b1)), N(a1 + b1), [a1 + b1 + 10, a1 + b1 - 10, a1 + b1 + 1, a1 + b1 - 1].map(N), 'یکی‌ها را جدا و ده‌تایی‌ها را جدا جمع کن.'); }
        if (k === 2) { const o1 = rnd(1, 9), o2 = rnd(10 - o1, 9), [a, b] = A(rnd(1, 6), o1, rnd(1, 2), o2); return mk('حاصل را پیدا کن:  ' + L(N(a) + ' + ' + N(b)), N(a + b), [a + b + 10, a + b - 10, a + b + 1, a + b - 1].map(N), 'یکی‌ها از ۹ بیشتر شد؛ یک ده‌تایی بساز.'); }
        if (k === 3) { const o1 = rnd(0, 9), o2 = rnd(0, o1), [a, b] = A(rnd(3, 9), o1, rnd(1, 2), o2); return mk('حاصل را پیدا کن:  ' + L(N(a) + ' − ' + N(b)), N(a - b), [a - b + 10, a - b - 10, a - b + 1, a - b - 1].map(N), 'یکی‌ها را از یکی‌ها و ده‌تایی‌ها را از ده‌تایی‌ها کم کن.'); }
        const o1 = rnd(0, 8), o2 = rnd(o1 + 1, 9), [a, b] = A(rnd(4, 9), o1, rnd(1, 2), o2); return mk('حاصل را پیدا کن:  ' + L(N(a) + ' − ' + N(b)), N(a - b), [a - b + 10, a - b - 10, a - b + 1, a - b - 1].map(N), 'یکی‌ها کم است؛ یک ده‌تایی باز کن و ده یکی بگیر.');
      },
    },
    {
      id: 'c3', ico: '🔷', title: 'اشکال هندسی', color: '#ab47bc', intro: [
        { h: 'ضلع و گوشه', t: 'ضلع، خط‌های دور شکل است و گوشه، جایی است که دو ضلع به هم می‌رسند. مثلث ۳ ضلع و ۳ گوشه دارد، مربع و مستطیل ۴ ضلع و ۴ گوشه.', vis: shape('tri', '#ce93d8') + shape('square', '#ffd54f') + shape('rect', '#80deea') },
        { h: 'تقارن', t: 'اگر بتوانی شکل را از وسط تا کنی و دو نیمه کاملاً روی هم بیفتند، شکل «تقارن» دارد. دایره و مربع تقارن دارند.' },
      ],
      gen() {
        const k = rnd(0, 2), names = { circle: 'دایره', square: 'مربع', rect: 'مستطیل', tri: 'مثلث', pent: 'پنج‌ضلعی', hex: 'شش‌ضلعی' }, sides = { circle: 0, square: 4, rect: 4, tri: 3, pent: 5, hex: 6 };
        if (k === 0) { const key = pick(Object.keys(names)); return mk('این شکل چه نام دارد؟', names[key], Object.values(names).filter((x) => x !== names[key]).sort(() => Math.random() - 0.5), 'به تعداد ضلع‌ها دقت کن.', shape(key, pick(['#ffd54f', '#a5d6a7', '#90caf9', '#f48fb1']))); }
        if (k === 1) { const key = pick(['square', 'tri', 'pent', 'hex']); return mk('این شکل چند ضلع دارد؟', N(sides[key]), [3, 4, 5, 6, 7].filter((x) => x !== sides[key]).map(N), 'ضلع‌ها را یکی‌یکی بشمار.', shape(key)); }
        const good = pick(['square', 'circle', 'rect', 'tri']), bad = pick(['rtri', 'para']); const opts = shuf([good, bad]);
        return { q: 'کدام شکل را می‌شود از وسط تا کرد تا دو نیمهٔ کاملاً برابر شود؟ (تقارن)', vis: '', optsHtml: opts.map((o) => shape(o, '#b39ddb')), opts: opts.map((o, i) => String(i)), a: String(opts.indexOf(good)), why: 'شکلی که دو نیمهٔ هم‌اندازه دارد متقارن است.' };
      },
    },
    {
      id: 'c4', ico: '💯', title: 'عددهای سه رقمی', color: '#ffa726', intro: [
        { h: 'صدتایی، ده‌تایی، یکی', t: 'ده تا ده‌تایی می‌شود یک صدتایی. عدد ۳۴۲ یعنی ۳ صدتایی، ۴ ده‌تایی و ۲ یکی.', vis: blocks(3, 4, 2) },
        { h: 'ارزش رقم', t: 'جای هر رقم ارزشش را می‌گوید. در ۴۵۳، رقم ۵ در جای ده‌تایی است و ارزشش ۵۰ است.' },
      ],
      gen() {
        const k = rnd(0, 2);
        if (k === 0) { const h = rnd(1, 9), t = rnd(0, 9), o = rnd(0, 9), n = h * 100 + t * 10 + o; return mk('این بلوک‌ها چه عددی هستند؟', N(n), [t * 100 + h * 10 + o, n + 10, n - 10, n + 100].map(N), N(h) + ' صدتایی، ' + N(t) + ' ده‌تایی و ' + N(o) + ' یکی.', blocks(h, t, o)); }
        if (k === 1) { const n = rnd(101, 989); return mk('عدد ' + L(N(n)) + ' به حروف کدام است؟', words(n), [words(n + 10), words(n - 10), words(n + 100 > 999 ? n - 100 : n + 100), words(Number(String(n).split('').reverse().join('')))], 'اول صدگان، بعد دهگان، بعد یکان را بخوان.'); }
        const ds = shuf([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 3); if (ds[0] === 0) { ds[0] = ds[2]; ds[2] = 0; } const n = ds[0] * 100 + ds[1] * 10 + ds[2], pos = pick([0, 1, 2].filter((i) => ds[i] > 0)), d = ds[pos], val = d * [100, 10, 1][pos];
        return mk('در عدد ' + L(N(n)) + ' ارزش رقم ' + N(d) + ' چند است؟', N(val), [d, d * 10, d * 100, d * 1].map(N), 'ببین رقم در جای صدگان، دهگان یا یکان است.');
      },
    },
    {
      id: 'c5', ico: '📏', title: 'اندازه‌گیری', color: '#ef5350', intro: [
        { h: 'سانتی‌متر', t: 'برای اندازه‌گیری طول، خط‌کش را از صفر شروع کن. فاصلهٔ دو عدد کنار هم روی خط‌کش، یک سانتی‌متر است.', vis: ruler(7) },
        { h: 'میلی‌متر', t: 'خط‌های ریز خط‌کش میلی‌متر هستند. هر ۱ سانتی‌متر ۱۰ میلی‌متر است. چیزهای خیلی کوچک را با میلی‌متر اندازه می‌گیریم.' },
      ],
      gen() {
        const k = rnd(0, 2);
        if (k === 0) { const c = rnd(2, 14); return mk('طول این نوار چند سانتی‌متر است؟', N(c), near(c, 3, 1, 15).map(N), 'از صفر شروع کن و تا انتهای نوار بشمار.', ruler(c)); }
        if (k === 1) { const c = rnd(1, 9), toMm = Math.random() < 0.6; return toMm ? mk(N(c) + ' سانتی‌متر چند میلی‌متر است؟', N(c * 10), [c, c * 100, c * 10 + 10, c * 10 - 5].map(N), 'هر سانتی‌متر ۱۰ میلی‌متر است.') : mk(N(c * 10) + ' میلی‌متر چند سانتی‌متر است؟', N(c), [c * 10, c + 1, c - 1 < 1 ? c + 2 : c - 1].map(N), 'هر ۱۰ میلی‌متر یک سانتی‌متر است.'); }
        const it = pick([['طول مداد', 'سانتی‌متر'], ['طول برگهٔ دفتر', 'سانتی‌متر'], ['ضخامت یک سکه', 'میلی‌متر'], ['طول یک مورچه', 'میلی‌متر'], ['طول خودکار', 'سانتی‌متر']]);
        return mk(it[0] + ' را با کدام واحد بهتر اندازه می‌گیریم؟', it[1], [it[1] === 'سانتی‌متر' ? 'میلی‌متر' : 'سانتی‌متر'], 'چیز بزرگ‌تر: سانتی‌متر؛ چیز خیلی کوچک: میلی‌متر.');
      },
    },
    {
      id: 'c6', ico: '🧮', title: 'جمع و تفریق سه رقمی', color: '#26a69a', intro: [
        { h: 'مقایسه', t: 'برای مقایسه، اول صدگان را ببین؛ هر کدام بزرگ‌تر بود، آن عدد بزرگ‌تر است. اگر مساوی بودند، سراغ دهگان برو.' },
        { h: 'جمع و تفریق ستونی', t: 'مثل دو رقمی: یکان با یکان، دهگان با دهگان و صدگان با صدگان. اگر ستونی پر شد (بیشتر از ۹)، یکی به ستون بعدی بده.' },
      ],
      gen() {
        const k = rnd(0, 2);
        if (k === 0) { let a = rnd(101, 989), b = rnd(101, 989); if (Math.random() < 0.3) b = a - (a % 100) + rnd(0, 99); const c = a > b ? '>' : a < b ? '<' : '='; return mk('کدام علامت درست است؟  ' + L(N(a) + ' ؟ ' + N(b)), c, ['>', '<', '='], 'از صدگان شروع کن.'); }
        if (k === 1) { const a = rnd(120, 640), b = rnd(110, 330); return mk('حاصل را پیدا کن:  ' + L(N(a) + ' + ' + N(b)), N(a + b), [a + b + 10, a + b - 10, a + b + 100, a + b - 1].map(N), 'یکان، دهگان و صدگان را جدا جمع کن.'); }
        const a = rnd(350, 990), b = rnd(110, 340); return mk('حاصل را پیدا کن:  ' + L(N(a) + ' − ' + N(b)), N(a - b), [a - b + 10, a - b - 10, a - b + 100, a - b + 1].map(N), 'از ستون یکان شروع کن.');
      },
    },
    {
      id: 'c7', ico: '🍕', title: 'کسر و احتمال', color: '#ff7043', intro: [
        { h: 'کسر', t: 'وقتی چیزی را به قسمت‌های مساوی تقسیم می‌کنیم، هر قسمت یک کسر است. اگر پیتزا ۴ تکهٔ مساوی باشد و یک تکه را برداریم، یعنی «یک چهارم».', vis: pie(4, 1) + pie(2, 1) },
        { h: 'احتمال', t: 'بعضی اتفاق‌ها «حتماً» می‌افتند، بعضی «ممکن» هستند و بعضی «غیرممکن». از کیسه‌ای که فقط توپ قرمز دارد، حتماً توپ قرمز درمی‌آید.' },
      ],
      gen() {
        const k = rnd(0, 2);
        if (k < 2) {
          const parts = pick([2, 3, 4]), sh = parts === 4 ? pick([1, 3]) : rnd(1, parts - 1), name = { '1/2': 'یک دوم', '1/3': 'یک سوم', '2/3': 'دو سوم', '1/4': 'یک چهارم', '3/4': 'سه چهارم' }[sh + '/' + parts], all = ['یک دوم', 'یک سوم', 'دو سوم', 'یک چهارم', 'سه چهارم'];
          return mk('چه کسری از این شکل رنگی است؟', name, all.filter((x) => x !== name).sort(() => Math.random() - 0.5), 'شکل به ' + N(parts) + ' قسمت مساوی تقسیم شده و ' + N(sh) + ' قسمت رنگی است.', pie(parts, sh));
        }
        const c = pick(['قرمز', 'آبی', 'سبز']), others = ['قرمز', 'آبی', 'سبز'].filter((x) => x !== c), t = pick([0, 1, 2]), emoji = { قرمز: '🔴', آبی: '🔵', سبز: '🟢' };
        let bag, ask, ans, why;
        if (t === 0) { bag = emoji[c].repeat(rnd(4, 7)); ask = c; ans = 'حتماً'; why = 'همهٔ توپ‌ها همین رنگ‌اند.'; }
        else if (t === 1) { bag = emoji[c].repeat(rnd(3, 5)) + emoji[others[0]].repeat(rnd(2, 4)); ask = c; ans = 'ممکن است'; why = 'در کیسه هم این رنگ هست و هم رنگ دیگر.'; }
        else { bag = emoji[c].repeat(rnd(4, 7)); ask = others[0]; ans = 'غیرممکن'; why = 'توپی با این رنگ در کیسه نیست.'; }
        return mk('از کیسه (چشم‌بسته) یک توپ درمی‌آوریم. درآمدن توپ ' + ask + ' چگونه است؟', ans, ['حتماً', 'ممکن است', 'غیرممکن'], why, '<div style="font-size:30px;text-align:center;letter-spacing:2px">' + bag + '</div>');
      },
    },
    {
      id: 'c8', ico: '📊', title: 'آمار و نمودار', color: '#5c6bc0', intro: [
        { h: 'نمودار ستونی', t: 'ستون بلندتر یعنی تعداد بیشتر. عدد کنار نمودار به ما می‌گوید هر ستون چند تا است.', vis: bars(['🍎', '🍌', '🍇'], [5, 3, 7]) },
        { h: 'سرشماری', t: 'برای جمع کردن اطلاعات، می‌شماریم و با خط‌خطی یا جدول ثبت می‌کنیم؛ بعد نمودار می‌کشیم و از روی آن جواب سؤال‌ها را پیدا می‌کنیم.' },
      ],
      gen() {
        const em = shuf(['🍎', '🍌', '🍇', '🍓', '🍊']).slice(0, 4), v = shuf([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 4), k = rnd(0, 2), mx = v.indexOf(Math.max(...v)), mn = v.indexOf(Math.min(...v)), i = rnd(0, 3), vis = bars(em, v);
        if (k === 0) return mk('بچه‌ها کدام میوه را بیشتر دوست دارند؟', em[mx], em.filter((_, j) => j !== mx), 'بلندترین ستون را پیدا کن.', vis);
        if (k === 1) return mk('تعداد ' + em[i] + ' چند تا است؟', N(v[i]), near(v[i], 3, 1, 9).map(N), 'ارتفاع ستون را با عددهای کنار نمودار مقایسه کن.', vis);
        const j = (mx + 1) % 4; return mk('تعداد ' + em[mx] + ' از ' + em[j] + ' چند تا بیشتر است؟', N(v[mx] - v[j]), [v[mx] - v[j] + 1, v[mx] - v[j] - 1, v[mx] + v[j], v[mx]].map(N), 'دو عدد را از هم کم کن.', vis);
      },
    },
  ];


  // ---------- علوم تجربی ----------
  const mcq = (q, ans, pool, why, vis) => mk(q, ans, shuf(pool.filter((x) => x !== ans)).slice(0, 3), why, vis);
  const goodBad = (good, bad, qGood, qBad, wGood, wBad) => () => {
    if (Math.random() < 0.6) { const a = pick(good); return mk(qGood, a, shuf(bad).slice(0, 3), wGood); }
    const a = pick(bad); return mk(qBad, a, shuf(good).slice(0, 3), wBad);
  };
  const SC = [
    {
      id: 's1', ico: '👀', title: 'زنگ علوم؛ پنج حس', color: '#26a69a', intro: [
        { h: 'دانشمند کوچک', t: 'دانشمندها با دقت نگاه می‌کنند، گوش می‌دهند، می‌بویند، لمس می‌کنند و گاهی مزه می‌کنند. به این کار «مشاهده» می‌گوییم. (چیزهایی را که نمی‌دانی هرگز مزه نکن!)' },
        { h: 'پنج حس', t: 'چشم می‌بیند، گوش می‌شنود، بینی می‌بوید، زبان مزه را می‌فهمد و پوست لمس می‌کند.' },
      ],
      gen() {
        const P = [['دیدن رنگ‌های پروانه', 'چشم'], ['شنیدن صدای پرنده', 'گوش'], ['بوییدن گل', 'بینی'], ['فهمیدن مزهٔ شیرینی', 'زبان'], ['حس کردن نرمی پتو', 'پوست'], ['خواندن کتاب', 'چشم'], ['شنیدن صدای زنگ مدرسه', 'گوش'], ['فهمیدن بوی نان تازه', 'بینی'], ['فهمیدن ترش بودن لیمو', 'زبان'], ['حس کردن گرمی چای', 'پوست']], p = pick(P);
        return mcq('با کدام عضو بدن «' + p[0] + '» را انجام می‌دهیم؟', p[1], ['چشم', 'گوش', 'بینی', 'زبان', 'پوست'], 'هر کدام از حس‌ها کار مخصوص خودش را دارد.');
      },
    },
    {
      id: 's2', ico: '🌬️', title: 'آب و هوای سالم', color: '#29b6f6', intro: [
        { h: 'به آب و هوا نیاز داریم', t: 'برای نفس کشیدن به هوا و برای نوشیدن و شستن به آب نیاز داریم. آب و هوای پاک برای همهٔ جانداران لازم است.' },
        { h: 'چطور آب و هوا را سالم نگه داریم؟', t: 'درخت بکاریم، زباله را در سطل بیندازیم، آب را آلوده نکنیم و آب را هدر ندهیم.' },
      ],
      gen: (() => {
        const g = goodBad(['درخت کاشتن', 'انداختن زباله در سطل', 'بستن شیر آب بعد از استفاده', 'تمیز نگه‌داشتن کنار رودخانه', 'کمک به پاک کردن پارک'], ['ریختن زباله در رودخانه', 'سوزاندن زباله', 'باز گذاشتن شیر آب', 'ریختن روغن در جوی آب', 'شکستن شاخهٔ درخت'], 'کدام کار به سالم ماندن آب و هوا کمک می‌کند؟', 'کدام کار آب یا هوا را آلوده می‌کند؟ (کار بد)', 'این کار از طبیعت مراقبت می‌کند.', 'این کار به طبیعت آسیب می‌زند.');
        return () => Math.random() < 0.25 ? pick([mcq('برای نفس کشیدن به چه چیزی نیاز داریم؟', 'هوا', ['هوا', 'سنگ', 'شن', 'چوب']), mcq('ماهی‌ها در کجا زندگی می‌کنند؟', 'در آب', ['در آب', 'روی ابر', 'در آتش', 'روی کوه'])]) : g();
      })(),
    },
    {
      id: 's3', ico: '🌱', title: 'جاندار و بی‌جان', color: '#66bb6a', intro: [
        { h: 'جاندارها', t: 'جانداران غذا می‌خورند، نفس می‌کشند، رشد می‌کنند و بچه‌دار می‌شوند. گیاهان هم جاندارند.' },
        { h: 'بی‌جان‌ها', t: 'سنگ، مداد و توپ رشد نمی‌کنند و نفس نمی‌کشند؛ پس بی‌جان هستند.' },
      ],
      gen: (() => {
        const live = ['گربه', 'درخت', 'ماهی', 'گل', 'پرنده', 'اسب', 'مورچه', 'سیب‌زمینی در حال جوانه زدن'].slice(0, 7), dead = ['سنگ', 'مداد', 'توپ', 'کتاب', 'کفش', 'ماشین', 'صندلی'];
        return goodBad(live, dead, 'کدام یک جاندار است؟', 'کدام یک بی‌جان است؟', 'جاندار رشد می‌کند و نفس می‌کشد.', 'بی‌جان رشد نمی‌کند و نفس نمی‌کشد.');
      })(),
    },
    {
      id: 's4', ico: '🌻', title: 'سرگذشت دانه', color: '#9ccc65', intro: [
        { h: 'از دانه تا درخت', t: 'دانه در خاک آب می‌گیرد، جوانه می‌زند، نهال می‌شود و بعد درخت می‌شود. درخت دوباره گل و میوه و دانه می‌دهد.' },
        { h: 'بخش‌های گیاه', t: 'ریشه آب را از خاک می‌گیرد، ساقه گیاه را سرپا نگه می‌دارد، برگ‌ها از نور خورشید برای ساختن غذا کمک می‌گیرند و گل بعداً میوه و دانه می‌سازد.' },
      ],
      gen() {
        const k = rnd(0, 2);
        if (k === 0) return mk('گیاه برای رشد به چه چیزهایی نیاز دارد؟', 'آب، نور خورشید و خاک', ['فقط تاریکی و سرما', 'نوشابه و شیرینی', 'هیچ چیز'], 'گیاه آب می‌خواهد، نور می‌خواهد و در خاک ریشه می‌دواند.');
        if (k === 1) { const P = [['ریشه', 'آب را از خاک می‌گیرد'], ['ساقه', 'گیاه را سرپا نگه می‌دارد'], ['برگ', 'از نور خورشید برای ساختن غذا کمک می‌گیرد'], ['گل', 'بعداً میوه و دانه می‌سازد']], p = pick(P), rev = Math.random() < 0.5; return rev ? mcq('کدام بخش گیاه ' + p[1] + '؟', p[0], P.map((x) => x[0]), 'کار هر بخش گیاه فرق دارد.') : mcq('کار «' + p[0] + '» چیست؟', p[1], P.map((x) => x[1]), 'کار هر بخش گیاه فرق دارد.'); }
        const st = ['دانه', 'جوانه', 'نهال', 'درخت'], i = rnd(0, 2); return mk('در سرگذشت گیاه، بعد از «' + st[i] + '» چه می‌شود؟', st[i + 1], st.filter((x) => x !== st[i + 1]), 'ترتیب: دانه، جوانه، نهال، درخت.');
      },
    },
    {
      id: 's5', ico: '🐦', title: 'جانوران و لانه‌ها', color: '#ffa726', intro: [
        { h: 'خانهٔ جانوران', t: 'هر جانور جای مخصوصی برای زندگی دارد: پرنده لانه دارد، زنبور عسل کندو، اسب اصطبل و ماهی در آب زندگی می‌کند.' },
        { h: 'بچه‌ها و پوشش بدن', t: 'بچهٔ مرغ جوجه است و بچهٔ گوسفند بره. بدن پرنده را پر می‌پوشاند، بدن ماهی را فلس و بدن گوسفند را پشم.' },
      ],
      gen() {
        const k = rnd(0, 2), H = [['زنبور عسل', 'کندو'], ['پرنده', 'لانه'], ['اسب', 'اصطبل'], ['مرغ', 'مرغدانی'], ['ماهی', 'آب']], B = [['گاو', 'گوساله'], ['گوسفند', 'بره'], ['مرغ', 'جوجه'], ['بز', 'بزغاله']], C = [['پرنده', 'پر'], ['ماهی', 'فلس'], ['گوسفند', 'پشم'], ['لاک‌پشت', 'لاک']];
        if (k === 0) { const p = pick(H); return mcq(p[0] + ' در کجا زندگی می‌کند؟', p[1], H.map((x) => x[1]), 'هر جانور جای مخصوص خودش را دارد.'); }
        if (k === 1) { const p = pick(B); return mcq('بچهٔ ' + p[0] + ' چه نام دارد؟', p[1], B.map((x) => x[1]), 'بچهٔ هر جانور اسم خودش را دارد.'); }
        const p = pick(C); return mcq('بدن ' + p[0] + ' را چه چیزی می‌پوشاند؟', p[1], C.map((x) => x[1]), 'پوشش بدن جانوران فرق می‌کند.');
      },
    },
    {
      id: 's6', ico: '🧒', title: 'من رشد کرده‌ام', color: '#ec407a', intro: [
        { h: 'رشد کردن', t: 'آدم‌ها از نوزادی شروع می‌کنند، کودک می‌شوند، بزرگ می‌شوند و بعد سالمند. در این مدت قد و وزن ما بیشتر می‌شود.' },
        { h: 'برای رشد سالم', t: 'غذای مفید، خواب کافی، بازی و ورزش و مسواک زدن به بدن کمک می‌کنند. دندان‌های شیری می‌افتند و جایشان دندان دائمی درمی‌آید.' },
      ],
      gen: (() => {
        const g = goodBad(['خوردن میوه و سبزی', 'خواب کافی در شب', 'بازی و ورزش هر روز', 'مسواک زدن', 'خوردن صبحانه'], ['خوردن زیاد شیرینی و چیپس', 'تا دیروقت بیدار ماندن', 'ساعت‌ها نشستن پای تلویزیون', 'نخوردن صبحانه و غذای اصلی', 'خوردن نوشابه به‌جای آب'], 'کدام کار به رشد سالم بدن کمک می‌کند؟', 'کدام کار برای رشد سالم خوب نیست؟', 'این کار به بدن کمک می‌کند.', 'این کار برای بدن مفید نیست.');
        const st = ['نوزاد', 'کودک', 'بزرگسال', 'سالمند'];
        return () => { const r = rnd(0, 3); if (r === 0) { const i = rnd(0, 2); return mk('در رشد انسان، بعد از «' + st[i] + '» کدام مرحله می‌آید؟', st[i + 1], st.filter((x) => x !== st[i + 1]), 'ترتیب: نوزاد، کودک، بزرگسال، سالمند.'); } if (r === 1) return mk('بعد از افتادن دندان شیری، چه دندانی درمی‌آید؟', 'دندان دائمی', ['هیچ دندانی', 'دوباره دندان شیری'], 'دندان دائمی جای دندان شیری را می‌گیرد.'); return g(); };
      })(),
    },
    {
      id: 's7', ico: '🧱', title: 'مواد و صرفه‌جویی', color: '#8d6e63', intro: [
        { h: 'ماده‌ها برای ساختن', t: 'برای هر چیز، ماده‌ای مناسب انتخاب می‌کنیم: پنجره را از شیشه می‌سازیم چون شفاف است، قابلمه را از فلز، لباس را از پارچه و میز را از چوب.' },
        { h: 'اگر تمام شود…', t: 'آب، برق و کاغذ بی‌پایان نیستند. با صرفه‌جویی و استفادهٔ دوباره از چیزها (بازیافت) می‌توانیم آن‌ها را نگه داریم.' },
      ],
      gen: (() => {
        const M = [['پنجره', 'شیشه'], ['قابلمه', 'فلز'], ['لباس', 'پارچه'], ['میز و صندلی', 'چوب'], ['بطری سبک و نشکن', 'پلاستیک']], g = goodBad(['بستن شیر آب هنگام مسواک زدن', 'خاموش کردن چراغ اتاق خالی', 'استفادهٔ دوباره از کاغذ پشت‌سفید', 'جدا کردن زبالهٔ قابل بازیافت'], ['روشن گذاشتن چراغ اتاق خالی', 'باز گذاشتن شیر آب', 'دور انداختن کاغذ پشت‌سفید', 'خراب کردن وسایل سالم'], 'کدام کار به صرفه‌جویی کمک می‌کند؟', 'کدام کار هدر دادن است؟', 'این کار منابع را نگه می‌دارد.', 'این کار باعث هدر رفتن می‌شود.');
        return () => { if (Math.random() < 0.5) { const p = pick(M); return mcq('برای ساختن «' + p[0] + '» کدام ماده مناسب‌تر است؟', p[1], M.map((x) => x[1]), 'ماده را بر اساس کاربردش انتخاب می‌کنیم.'); } return g(); };
      })(),
    },
  ];

  // ---------- فارسی و نگارش ----------
  const ABC = 'ا ب پ ت ث ج چ ح خ د ذ ر ز ژ س ش ص ض ط ظ ع غ ف ق ک گ ل م ن و ه ی'.split(' ');
  const WRD = ['کتاب', 'درخت', 'مدرسه', 'ماهی', 'سیب', 'نان', 'باران', 'خورشید', 'دفتر', 'ستاره', 'گل', 'پرنده'];
  const TXT = [
    { t: 'علی هر روز صبح زود از خواب بیدار می‌شود. او دست و صورتش را می‌شوید و صبحانه می‌خورد. بعد کیفش را برمی‌دارد و با دوستش به مدرسه می‌رود.', q: [['علی چه موقع بیدار می‌شود؟', 'صبح زود', ['شب', 'ظهر', 'عصر']], ['علی با چه کسی به مدرسه می‌رود؟', 'با دوستش', ['با معلم', 'تنها', 'با پدربزرگ']]] },
    { t: 'در باغ ما یک درخت سیب است. بهار که می‌شود، شکوفه‌های سفید می‌دهد. تابستان سیب‌های سرخ از شاخه‌ها آویزان می‌شوند.', q: [['شکوفه‌های درخت چه رنگی‌اند؟', 'سفید', ['سرخ', 'زرد', 'سبز']], ['سیب‌ها در چه فصلی سرخ شده‌اند؟', 'تابستان', ['زمستان', 'بهار', 'شب']]] },
    { t: 'مریم یک گربهٔ سیاه دارد. اسم گربه «پشمو» است. پشمو هر شب کنار پنجره می‌خوابد.', q: [['گربهٔ مریم چه رنگی است؟', 'سیاه', ['سفید', 'نارنجی', 'خاکستری']], ['پشمو کجا می‌خوابد؟', 'کنار پنجره', ['روی درخت', 'توی حیاط', 'زیر میز']]] },
    { t: 'وقتی باران می‌بارد، پدر چترش را باز می‌کند. من چکمه‌های زردم را می‌پوشم و توی حیاط راه می‌روم.', q: [['چه کسی چتر را باز می‌کند؟', 'پدر', ['مادر', 'برادر', 'معلم']], ['چکمه‌ها چه رنگی‌اند؟', 'زرد', ['قرمز', 'آبی', 'سبز']]] },
    { t: 'زنبورها در کندو زندگی می‌کنند. آن‌ها از گل‌ها شهد جمع می‌کنند و عسل می‌سازند.', q: [['زنبورها کجا زندگی می‌کنند؟', 'در کندو', ['در لانه', 'در آب', 'در طویله']], ['زنبورها چه چیزی می‌سازند؟', 'عسل', ['شیر', 'نان', 'شکر']]] },
  ];
  const FAC = [
    {
      id: 'f1', ico: '🥁', title: 'بخش‌های کلمه (هجا)', color: '#ec407a', intro: [{ h: 'کلمه را تکه‌تکه کن', t: 'هر کلمه را می‌شود با دست زدن به بخش‌های کوچک تقسیم کرد. «کتاب» دو بخش دارد: کِ - تاب. «مدرسه» سه بخش دارد: مَد - ر - سه.' }],
      gen() { const P = [['گل', 1], ['نان', 1], ['کتاب', 2], ['دفتر', 2], ['مداد', 2], ['درخت', 2], ['ماشین', 2], ['خانه', 2], ['باران', 2], ['مدرسه', 3], ['آفتاب', 3], ['پروانه', 3], ['کبوتر', 3], ['دوچرخه', 3], ['مهربانی', 4]], p = pick(P); return mk('کلمهٔ «' + p[0] + '» چند بخش دارد؟ (با دست بزن!)', N(p[1]), [1, 2, 3, 4].filter((x) => x !== p[1]).map(N), 'کلمه را آهسته بگو و هر بخش را با یک دست‌زدن بشمار.'); },
    },
    {
      id: 'f2', ico: '🔤', title: 'حرف اول و آخر', color: '#ab47bc', intro: [{ h: 'اول و آخر', t: 'هر کلمه حرف‌هایی دارد. حرف اولش را از راست و حرف آخرش را از چپ پیدا کن. مثلاً در «کتاب» حرف اول «ک» و حرف آخر «ب» است.' }],
      gen() { const w = pick(WRD), first = Math.random() < 0.5, ans = first ? w[0] : w[w.length - 1]; return mk('حرف ' + (first ? 'اول' : 'آخر') + ' کلمهٔ «' + w + '» کدام است؟', ans, shuf(ABC.filter((x) => x !== ans)).slice(0, 3), first ? 'کلمه را از سمت راست بخوان.' : 'آخرین حرف سمت چپ کلمه است.'); },
    },
    {
      id: 'f3', ico: '↔️', title: 'متضاد', color: '#42a5f5', intro: [{ h: 'عکس همدیگر', t: 'دو کلمه‌ای که معنایشان عکس هم است «متضاد» هستند؛ مثل بزرگ و کوچک، گرم و سرد، روز و شب.' }],
      gen() { const P = [['بزرگ', 'کوچک'], ['گرم', 'سرد'], ['بالا', 'پایین'], ['روز', 'شب'], ['زیاد', 'کم'], ['تند', 'کند'], ['سبک', 'سنگین'], ['پر', 'خالی'], ['باز', 'بسته'], ['روشن', 'خاموش'], ['شاد', 'غمگین'], ['بلند', 'کوتاه'], ['سیر', 'گرسنه'], ['دور', 'نزدیک'], ['تمیز', 'کثیف']], p = pick(P), r = Math.random() < 0.5, a = r ? p[1] : p[0], q = r ? p[0] : p[1]; return mcq('متضاد «' + q + '» کدام است؟', a, P.flat().filter((x) => x !== q), 'معنای عکس را پیدا کن.'); },
    },
    {
      id: 'f4', ico: '👥', title: 'مفرد و جمع', color: '#26a69a', intro: [{ h: 'یکی یا چندتا', t: 'کلمه‌ای که یک چیز را نشان دهد «مفرد» است (کتاب) و کلمه‌ای که چند چیز را نشان دهد «جمع» است (کتاب‌ها). برای جمع بستن، معمولاً «ها» را به آخر کلمه می‌چسبانیم.' }],
      gen() { const pl = ['کتاب‌ها', 'گل‌ها', 'بچه‌ها', 'مدادها', 'ستاره‌ها', 'پرنده‌ها', 'درخت‌ها'], sg = ['ماه', 'خورشید', 'دفتر', 'نان', 'باغ', 'ابر', 'میز']; if (Math.random() < 0.5) return mk('کدام کلمه جمع است؟', pick(pl), shuf(sg).slice(0, 3), 'جمع، چند چیز را نشان می‌دهد و «ها» دارد.'); return mk('کدام کلمه مفرد است؟ (یک چیز)', pick(sg), shuf(pl).slice(0, 3), 'مفرد یعنی فقط یکی.'); },
    },
    {
      id: 'f5', ico: '✍️', title: 'املای درست', color: '#ff7043', intro: [{ h: 'حرف‌های هم‌صدا', t: 'بعضی حرف‌ها صدای یکسان دارند ولی شکلشان فرق می‌کند، مثل «س، ص، ث» یا «ت، ط» و «غ، ق». برای نوشتن درست، شکل کلمه را در ذهنت نگه دار و زیاد بخوان و بنویس.' }],
      gen() { const P = [['صبح', 'سبح'], ['سبز', 'صبز'], ['طوطی', 'توتی'], ['قاشق', 'غاشق'], ['غذا', 'قذا'], ['ظرف', 'زرف'], ['آسمان', 'آصمان'], ['صندلی', 'سندلی'], ['قلم', 'غلم'], ['غروب', 'قروب'], ['ساعت', 'صاعت'], ['باغ', 'باق']], p = pick(P); return mk('کدام کلمه درست نوشته شده است؟', p[0], [p[1]], 'همین کلمه را چند بار بنویس تا شکلش یادت بماند.'); },
    },
    {
      id: 'f6', ico: '🧩', title: 'کدام فرق دارد؟', color: '#78909c', intro: [{ h: 'هم‌گروه‌ها', t: 'کلمه‌هایی که یک ویژگی مشترک دارند هم‌گروه هستند: سیب و موز و انگور میوه‌اند. اگر کلمه‌ای به گروه نمی‌خورد، همان فرق دارد.' }],
      gen() { const G = { 'میوه': ['سیب', 'موز', 'انگور', 'پرتقال', 'هلو'], 'حیوان': ['گربه', 'اسب', 'گوسفند', 'خرگوش', 'شیر'], 'وسیلهٔ مدرسه': ['مداد', 'دفتر', 'کیف', 'پاک‌کن', 'خط‌کش'], 'رنگ': ['قرمز', 'آبی', 'سبز', 'زرد', 'نارنجی'], 'لباس': ['کت', 'کفش', 'کلاه', 'شلوار', 'پیراهن'], 'وسیلهٔ نقلیه': ['ماشین', 'اتوبوس', 'قطار', 'هواپیما', 'دوچرخه'] }, ks = shuf(Object.keys(G)), a = ks[0], b = ks[1], odd = pick(G[b]), same = shuf(G[a]).slice(0, 3); const opts = shuf([odd, ...same]); return mk('کدام کلمه با بقیه فرق دارد؟', odd, same, 'سه تای دیگر «' + a + '» هستند.'); },
    },
    {
      id: 'f7', ico: '📚', title: 'درک مطلب', color: '#5c6bc0', intro: [{ h: 'با دقت بخوان', t: 'اول متن را آرام و با دقت بخوان. بعد به سؤال نگاه کن و جواب را در متن پیدا کن؛ لازم نیست حدس بزنی.' }],
      gen() { const t = pick(TXT), q = pick(t.q); return mk(q[0], q[1], q[2], 'جواب را در متن پیدا کن.', '<div style="background:#fffde7;border-radius:12px;padding:12px;line-height:2;text-align:right;font-size:17px">' + t.t + '</div>'); },
    },
  ];
  const BOOKS = { math: CH, sci: SC, fa: FAC };

  const SUBJ = [
    { id: 'math', ico: '🔢', title: 'ریاضی', color: '#42a5f5', ok: true },
    { id: 'fa', ico: '📖', title: 'فارسی و نگارش', color: '#ec407a', ok: true },
    { id: 'sci', ico: '🔬', title: 'علوم تجربی', color: '#66bb6a', ok: true },
    { id: 'hed', ico: '🌙', title: 'هدیه‌های آسمان', color: '#7e57c2', ok: false },
    { id: 'qur', ico: '📗', title: 'قرآن', color: '#26a69a', ok: false },
  ];

  // ---------- پیشرفت ----------
  const PK = () => 'xt16p_' + (typeof S !== 'undefined' && S.me ? (S.me.name || S.me) : 'x');
  const load = () => { try { return JSON.parse(localStorage.getItem(PK()) || '{}'); } catch (e) { return {}; } };
  const save = (p) => { try { localStorage.setItem(PK(), JSON.stringify(p)); } catch (e) { /* ignore */ } };
  const starsStr = (n) => '⭐'.repeat(n) + '☆'.repeat(3 - n);

  // ---------- رابط ----------
  let box = null, body = null, view = 'home', cur = null;
  const css = 'font:inherit;border:0;border-radius:14px;padding:12px 14px;color:#fff;font-size:16px;';
  function btn(txt, fn, bg, extra) { const b = el('button', '', txt); b.type = 'button'; b.style.cssText = css + 'background:' + (bg || '#7c5cff') + ';' + (extra || ''); b.onclick = fn; return b; }
  function mount() {
    if (box) return;
    box = el('div'); box.id = 'lsn'; box.style.cssText = 'position:fixed;inset:0;z-index:31;background:#f6f1ff;color:#222;display:flex;flex-direction:column;font-size:16px;direction:rtl';
    const hd = el('div'); hd.style.cssText = 'display:flex;align-items:center;gap:8px;padding:8px 10px;background:#4527a0;color:#fff;flex:none';
    const bk = btn('➜', () => back(), 'rgba(255,255,255,.18)', 'padding:6px 12px;font-size:20px'); bk.setAttribute('aria-label', 'بازگشت');
    const t = el('b', '', '📚 درس‌های دوم ابتدایی'); t.id = 'lsnT'; t.style.cssText = 'flex:1;font-size:17px';
    const x = btn('✕', () => close(), 'rgba(255,255,255,.18)', 'padding:6px 12px;font-size:18px'); hd.append(bk, t, x);
    body = el('div'); body.style.cssText = 'flex:1;min-height:0;overflow:auto;padding:12px;-webkit-overflow-scrolling:touch';
    box.append(hd, body); document.body.append(box);
  }
  const setTitle = (s) => { const t = box.querySelector('#lsnT'); if (t) t.textContent = s; };
  function card(bg) { const c = el('div'); c.style.cssText = 'background:' + (bg || '#fff') + ';border-radius:16px;padding:14px;margin:0 0 12px;box-shadow:0 2px 8px rgba(0,0,0,.08)'; return c; }

  function home() {
    view = 'home'; setTitle('📚 درس‌های دوم ابتدایی'); body.textContent = '';
    const p = load(), tot = Object.values(p).reduce((a, b) => a + b, 0), c = card('#ede7f6');
    c.innerHTML = '<b>سلام! امروز کدام درس را بخوانیم؟</b><div style="margin-top:6px;font-size:14px;color:#555">ستاره‌های تو تا حالا: ⭐ ' + FA(tot) + '</div><div style="margin-top:6px;font-size:13px;color:#777">این بخش کمک‌درسی است و جای کتاب مدرسه را نمی‌گیرد.</div>'; body.append(c);
    SUBJ.forEach((s) => { const b = btn(s.ico + '  ' + s.title + (s.ok ? '' : '  (به‌زودی)'), () => { if (!s.ok) return toast('این درس به‌زودی اضافه می‌شود'); subject(s); }, s.ok ? s.color : '#b0a8c4', 'display:block;width:100%;margin:0 0 10px;font-size:19px;text-align:right;padding:16px'); body.append(b); });
  }
  function subject(s) {
    view = 'subj'; cur = { s }; setTitle(s.ico + ' ' + s.title); body.textContent = ''; const p = load();
    (BOOKS[s.id] || CH).forEach((ch, i) => { const b = btn('', () => lesson(ch, i), '#fff', 'display:flex;align-items:center;gap:10px;width:100%;margin:0 0 10px;color:#222;text-align:right;box-shadow:0 2px 8px rgba(0,0,0,.1);border-right:8px solid ' + ch.color); b.innerHTML = '<span style="font-size:28px">' + ch.ico + '</span><span style="flex:1"><b>فصل ' + FA(i + 1) + ': ' + ch.title + '</b></span><span style="font-size:15px;direction:ltr">' + starsStr(p[ch.id] || 0) + '</span>'; body.append(b); });
  }
  function lesson(ch, i) {
    view = 'lesson'; cur = { s: cur && cur.s, ch, i }; setTitle(ch.ico + ' ' + ch.title); body.textContent = '';
    ch.intro.forEach((it) => { const c = card(); const h = el('b', '', it.h); h.style.cssText = 'display:block;font-size:18px;color:#4527a0;margin-bottom:6px'; const t = el('div', '', it.t); t.style.cssText = 'line-height:1.9'; c.append(h, t); if (it.vis) { const v = el('div'); v.style.cssText = 'margin-top:8px;text-align:center;overflow-x:auto'; v.innerHTML = it.vis; c.append(v); } body.append(c); });
    body.append(btn('✏️ بزن بریم تمرین (۵ سؤال)', () => quiz(ch), ch.color, 'display:block;width:100%;font-size:19px;padding:16px'));
  }
  function quiz(ch) {
    view = 'quiz'; let n = 0, ok = 0, used = new Set(); setTitle(ch.ico + ' تمرین: ' + ch.title);
    const nextQ = () => {
      if (n >= 5) return result(ch, ok); body.textContent = ''; let q, tries = 0; do { q = ch.gen(); tries++; } while (used.has(q.q + q.a) && tries < 12); used.add(q.q + q.a); n++;
      const pg = el('div', '', 'سؤال ' + FA(n) + ' از ' + FA(5) + '   ✅ ' + FA(ok)); pg.style.cssText = 'font-size:14px;color:#666;margin-bottom:8px'; body.append(pg);
      const c = card(); const qq = el('div'); qq.innerHTML = q.q; qq.style.cssText = 'font-size:19px;line-height:1.8;margin-bottom:8px'; c.append(qq); if (q.vis) { const v = el('div'); v.style.cssText = 'text-align:center;margin:6px 0;overflow-x:auto'; v.innerHTML = q.vis; c.append(v); } body.append(c);
      const fb = el('div'); fb.style.cssText = 'min-height:56px;margin:8px 0;font-size:17px;line-height:1.7'; let done = false;
      const grid = el('div'); grid.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:10px'; const bs = [];
      q.opts.forEach((o, ix) => {
        const b = btn('', () => {
          if (done) return; done = true; const right = o === q.a; if (right) ok++;
          b.style.background = right ? '#2e7d32' : '#c62828'; if (!right) bs.forEach((x, j) => { if (q.opts[j] === q.a) x.style.background = '#2e7d32'; });
          fb.innerHTML = right ? '🎉 <b>آفرین! درست بود.</b>' : '🤔 <b>این بار نشد.</b> ' + (q.why || ''); fb.style.color = right ? '#2e7d32' : '#b71c1c';
          body.append(btn(n >= 5 ? '🏁 دیدن نتیجه' : '➡️ سؤال بعدی', nextQ, '#7c5cff', 'display:block;width:100%;margin-top:6px'));
          fb.scrollIntoView({ block: 'nearest' });
        }, '#5e4bb5', 'font-size:22px;padding:16px 8px;min-height:64px;direction:ltr;unicode-bidi:isolate');
        if (q.optsHtml) { b.innerHTML = q.optsHtml[ix]; b.style.background = '#fff'; b.style.padding = '6px'; b.style.border = '3px solid #b39ddb'; } else b.innerHTML = o;
        if (!q.optsHtml && /[\u0600-\u06FF]/.test(o) && !/\d|[۰-۹]/.test(o)) b.style.direction = 'rtl';
        bs.push(b); grid.append(b);
      });
      body.append(grid, fb);
    };
    nextQ();
  }
  function result(ch, ok) {
    view = 'result'; body.textContent = ''; const st = ok >= 5 ? 3 : ok >= 4 ? 2 : ok >= 3 ? 1 : 0, p = load();
    if (st > (p[ch.id] || 0)) { p[ch.id] = st; save(p); }
    const c = card('#fff8e1'); c.style.textAlign = 'center';
    c.innerHTML = '<div style="font-size:56px">' + (st === 3 ? '🏆' : st ? '🌟' : '💪') + '</div><div style="font-size:26px;margin:6px 0">' + starsStr(st) + '</div><b style="font-size:19px">' + FA(ok) + ' از ۵ درست</b><div style="margin-top:8px;line-height:1.8;color:#555">' + (st === 3 ? 'عالی بود! همهٔ جواب‌ها درست بود.' : st ? 'خیلی خوب! یک بار دیگر تمرین کنی ستارهٔ بیشتری می‌گیری.' : 'اشکالی ندارد! یک بار دیگر درس را بخوان و دوباره امتحان کن.') + '</div>'; body.append(c);
    body.append(btn('🔁 تمرین دوباره', () => quiz(ch), ch.color, 'display:block;width:100%;margin-bottom:10px'), btn('📖 خواندن دوبارهٔ درس', () => lesson(ch, cur.i), '#7c5cff', 'display:block;width:100%;margin-bottom:10px'), btn('📋 فهرست فصل‌ها', () => subject(cur.s || SUBJ[0]), '#78909c', 'display:block;width:100%'));
  }
  function back() {
    if (!box) return;
    if (view === 'home') return close();
    if (view === 'subj') return home();
    if (view === 'lesson') return subject(cur.s || SUBJ[0]);
    if (view === 'quiz' || view === 'result') return lesson(cur.ch, cur.i);
  }
  function open() { mount(); box.hidden = false; home(); }
  function close() { if (box) { box.remove(); box = null; body = null; } }
  return { open, close, back, isOpen: () => !!box, _t: { CH, SC, FAC, BOOKS, words, mk, load } };
})();
window.XT16 = XT16;
