/* kidgames: ۳۸ بازی دو نفرهٔ کودکان (۶ تا ۱۲ سال) — به رجیستری GAMES در ext.js اضافه می‌شود.
   هر بازی: { name, age, d, cat, init(), apply(s, by, mv), render({m,s,box,st,me,say,mv}), auto(s,by) برای تست }.
   by و me برابر 'h' (فرستندهٔ بازی) یا 'g' (گیرنده)؛ s.w در پایان 'h' | 'g' | 'draw' می‌شود.
   قاعده: apply باید نسبت به ترتیب رسیدن حرکت‌های دو بازیکن بی‌تفاوت باشد (یا نوبتی باشد). */
(() => {
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const rnd = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = (a, n) => shuffle(a).slice(0, n);
  const FA = (n) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
  const NQ = () => window.__kidN || 8;
  const oth = (x) => (x === 'h' ? 'g' : 'h');
  const peer = () => (typeof titleOf === 'function' && S.cur ? titleOf(S.cur) : 'حریف');
  const btn = (txt, fn, cls) => { const b = el('button', cls || '', txt); b.type = 'button'; b.onclick = (e) => { e.stopPropagation(); fn(); }; return b; };
  const G = {};
  const CATS = [['math', '🔢 ریاضی'], ['know', '🌍 دانستنی‌ها'], ['lang', '🔤 زبان و کلمه'], ['fast', '⚡ سرعت و حافظه'], ['turn', '🎲 بازی‌های نوبتی']];

  const st = document.createElement('style');
  st.textContent = '.game .kq{font-size:20px;text-align:center;margin:10px 0;line-height:1.7;overflow-wrap:anywhere}.game .kopts{display:grid;grid-template-columns:1fr 1fr;gap:8px}.game .kopts button,.game .kbtn{font:inherit;font-size:17px;padding:10px 6px;border-radius:12px;border:1px solid #8886;background:#ffffff14;color:inherit}' +
    '.game .kbig{width:100%;min-height:120px;font-size:28px;border-radius:18px;border:0;background:#1f9d8b;color:#fff;margin:8px 0}.game .kgrid{display:grid;gap:4px;direction:ltr;margin:8px auto;max-width:300px}.game .kgrid button{aspect-ratio:1;font-size:20px;border-radius:8px;border:1px solid #8886;background:#ffffff14;color:inherit;padding:0}' +
    '.game .klog{font-size:13px;line-height:1.8;max-height:110px;overflow:auto;margin-top:6px;opacity:.9}.game .krow{display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin:6px 0}.game .krow button{font-size:22px;min-width:42px;min-height:42px;border-radius:10px;border:1px solid #8886;background:#ffffff14;color:inherit}' +
    '.game .kin{width:100%;box-sizing:border-box;font:inherit;font-size:20px;text-align:center;padding:10px;border-radius:12px;border:1px solid #8886;background:#0003;color:inherit;margin:6px 0}.game .kdots{display:grid;direction:ltr;margin:8px auto;width:min(300px,100%)}.game .kdots i{display:block}.game .kdots button{padding:0;border:0;border-radius:4px;background:#ffffff24}' +
    '.game .kdots button.on{background:#f4c542}.game .kdots .dot{background:#fff;border-radius:50%;width:10px;height:10px;margin:auto}.game .kdots .bx{display:flex;align-items:center;justify-content:center;font-size:18px}';
  document.head.append(st);

  const bar = (box, t) => { const s = el('small', '', t); box.append(s); return s; };

  /* ====================================================== موتور پرسش‌وپاسخ (دو بازیکن، مستقل) ====================================================== */
  function quiz(id, cat, ico, name, age, d, gen) {
    G[id] = {
      name: ico + ' ' + name, age, d, cat,
      init() { const qs = gen(NQ()).map((q) => { const o = shuffle(q.o); return { p: q.p, o, a: o.indexOf(q.o[0]) }; }); return { qs, a: { h: [], g: [] }, w: null }; },
      apply(s, by, mv) {
        if (s.w) return false; const A = s.a[by], i = +mv.q, c = +mv.c, q = s.qs[i];
        if (!q || i !== A.length || !(c >= 0 && c < q.o.length)) return false; A.push(c);
        const n = s.qs.length; if (s.a.h.length === n && s.a.g.length === n) { const sc = (x) => x.filter((v, k) => v === s.qs[k].a).length; const a = sc(s.a.h), b = sc(s.a.g); s.sc = { h: a, g: b }; s.w = a === b ? 'draw' : a > b ? 'h' : 'g'; }
        return true;
      },
      render({ s, box, st: stt, me, say, mv }) {
        const n = s.qs.length, mine = s.a[me], theirs = s.a[oth(me)];
        if (s.w) { stt.textContent = say() + ' — امتیاز شما ' + FA(s.sc[me]) + ' از ' + FA(n) + '، حریف ' + FA(s.sc[oth(me)]); return; }
        if (mine.length < n) {
          const q = s.qs[mine.length], k = mine.length - 1;
          stt.textContent = 'سؤال ' + FA(mine.length + 1) + ' از ' + FA(n) + (k >= 0 ? (mine[k] === s.qs[k].a ? ' · ✅ قبلی درست بود' : ' · ❌ قبلی نادرست بود') : '');
          box.append(el('div', 'kq', q.p)); const g = el('div', 'kopts'); q.o.forEach((t, j) => g.append(btn(t, () => mv({ q: mine.length, c: j })))); box.append(g);
        } else stt.textContent = '🎉 تمام شد! منتظر ' + peer()+ ' هستیم';
        bar(box, 'پیشرفت حریف: ' + FA(theirs.length) + ' از ' + FA(n));
      },
      auto(s, by) { const i = s.a[by].length; return i >= s.qs.length ? null : { q: i, c: s.qs[i].a }; },
    };
  }
  const nearby = (v, k = 3) => { const set = new Set([v]); let tries = 0; while (set.size < k + 1 && tries++ < 60) { const x = v + (rnd(9) - 4) * (Math.abs(v) > 20 ? 2 : 1); if (x !== v && x >= 0) set.add(x); } let z = 1; while (set.size < k + 1) set.add(v + z++); return [...set]; };
  const numQ = (p, v) => ({ p, o: nearby(v).map(FA) });
  const fromPairs = (pairs, n, fmt, back) => pick(pairs, n).map(([a, b]) => { const pool = pairs.filter((x) => x[1] !== b).map((x) => x[1]); return { p: fmt(a, b), o: [b, ...pick(pool, 3)] }; });

  /* ---------- ریاضی ---------- */
  quiz('k_addsub', 'math', '➕', 'جمع و تفریق', '۶–۸', 'جمع و تفریق عددهای کوچک؛ هر دو همزمان به همان سؤال‌ها جواب می‌دهید.', (n) => Array.from({ length: n }, () => { const a = 1 + rnd(20), b = 1 + rnd(20); return rnd(2) ? numQ(FA(a) + ' + ' + FA(b) + ' = ؟', a + b) : numQ(FA(Math.max(a, b)) + ' − ' + FA(Math.min(a, b)) + ' = ؟', Math.max(a, b) - Math.min(a, b)); }));
  quiz('k_times', 'math', '✖️', 'جدول ضرب', '۸–۱۰', 'جدول ضرب را بهتر از حریفت بلد باش!', (n) => Array.from({ length: n }, () => { const a = 2 + rnd(8), b = 2 + rnd(8); return numQ(FA(a) + ' × ' + FA(b) + ' = ؟', a * b); }));
  quiz('k_mixed', 'math', '🧮', 'ریاضی تند', '۱۰–۱۲', 'عملیات ترکیبی و عددهای بزرگ‌تر.', (n) => Array.from({ length: n }, () => { const t = rnd(3); if (t === 0) { const a = 20 + rnd(80), b = 20 + rnd(80); return numQ(FA(a) + ' + ' + FA(b) + ' = ؟', a + b); } if (t === 1) { const a = 3 + rnd(8), b = 3 + rnd(8), c = 1 + rnd(9); return numQ(FA(a) + ' × ' + FA(b) + ' − ' + FA(c) + ' = ؟', a * b - c); } const b = 2 + rnd(8), q = 2 + rnd(9); return numQ(FA(b * q) + ' ÷ ' + FA(b) + ' = ؟', q); }));
  quiz('k_bigger', 'math', '⚖️', 'کدام بزرگ‌تر؟', '۶–۹', 'بزرگ‌ترین یا کوچک‌ترین عدد را پیدا کن.', (n) => Array.from({ length: n }, () => { const nums = [...new Set(Array.from({ length: 4 }, () => 10 + rnd(990)))]; while (nums.length < 4) nums.push(1000 + nums.length); const big = rnd(2); const c = big ? Math.max(...nums) : Math.min(...nums); return { p: big ? 'کدام عدد بزرگ‌تر است؟' : 'کدام عدد کوچک‌تر است؟', o: [FA(c), ...nums.filter((x) => x !== c).slice(0, 3).map(FA)] }; }));
  quiz('k_count', 'math', '🔢', 'بشمار!', '۶–۷', 'چند تا ایموجی می‌بینی؟', (n) => Array.from({ length: n }, () => { const e = pick(['🍎', '⭐', '🐟', '🎈', '🌸', '🚗', '🐞', '🍪'], 1)[0], k = 2 + rnd(9); return { p: Array(k).fill(e).join(' '), o: nearby(k).map(FA) }; }));
  quiz('k_pattern', 'math', '🧩', 'الگوی بعدی', '۷–۱۰', 'چه چیزی ادامهٔ الگو است؟', (n) => Array.from({ length: n }, () => { if (rnd(2)) { const [a, b, c] = pick(['🔴', '🔵', '🟢', '🟡', '🟣', '🟠'], 3); const pat = rnd(2) ? [a, b, a, b, a, b] : [a, b, c, a, b, c]; const ans = pat[pat.length - 1]; return { p: pat.slice(0, -1).join(' ') + ' ❓', o: [ans, ...[a, b, c].filter((x) => x !== ans).concat(['⚪']).slice(0, 3)] }; } const st0 = 1 + rnd(5), d = 2 + rnd(4), seq = Array.from({ length: 5 }, (_, i) => st0 + d * i); return { p: seq.slice(0, 4).map(FA).join('، ') + '، ❓', o: nearby(seq[4]).map(FA) }; }));

  /* ---------- دانستنی‌ها ---------- */
  const ANIMALS = [['🐶', 'سگ'], ['🐱', 'گربه'], ['🐭', 'موش'], ['🐰', 'خرگوش'], ['🦊', 'روباه'], ['🐻', 'خرس'], ['🐼', 'پاندا'], ['🐯', 'ببر'], ['🦁', 'شیر'], ['🐮', 'گاو'], ['🐷', 'خوک'], ['🐸', 'قورباغه'], ['🐵', 'میمون'], ['🐔', 'مرغ'], ['🐧', 'پنگوئن'], ['🦆', 'اردک'], ['🦉', 'جغد'], ['🐴', 'اسب'], ['🦓', 'گورخر'], ['🐘', 'فیل'], ['🦒', 'زرافه'], ['🐢', 'لاک‌پشت'], ['🐍', 'مار'], ['🐬', 'دلفین'], ['🐙', 'هشت‌پا'], ['🦀', 'خرچنگ'], ['🐝', 'زنبور'], ['🦋', 'پروانه'], ['🐌', 'حلزون'], ['🐪', 'شتر']];
  quiz('k_animals', 'know', '🐾', 'این حیوان کیست؟', '۶–۸', 'اسم حیوان را از روی عکسش پیدا کن.', (n) => fromPairs(ANIMALS, n, (a) => a + '  این چه حیوانی است؟'));
  const SOUNDS = [['سگ', 'عوعو'], ['گربه', 'میو‌میو'], ['گاو', 'ماااا'], ['خروس', 'قوقولی‌قوقو'], ['اردک', 'کوآک‌کوآک'], ['اسب', 'شیهه'], ['گوسفند', 'بع‌بع'], ['شیر', 'غرش'], ['جوجه', 'جیک‌جیک'], ['قورباغه', 'قورقور'], ['زنبور', 'وزوز'], ['الاغ', 'عرعر']];
  quiz('k_sounds', 'know', '🔊', 'صدای حیوانات', '۶–۸', 'هر حیوان چه صدایی دارد؟', (n) => fromPairs(SOUNDS, n, (a) => 'صدای «' + a + '» چیست؟'));
  const COLORS = [['🔴', 'قرمز'], ['🔵', 'آبی'], ['🟢', 'سبز'], ['🟡', 'زرد'], ['🟠', 'نارنجی'], ['🟣', 'بنفش'], ['⚫', 'سیاه'], ['⚪', 'سفید'], ['🟤', 'قهوه‌ای']], SHAPES = [['⭕', 'دایره'], ['🔺', 'مثلث'], ['⬛', 'مربع'], ['⭐', 'ستاره'], ['❤️', 'قلب'], ['🔶', 'لوزی']];
  quiz('k_colors', 'know', '🎨', 'رنگ و شکل', '۶–۷', 'رنگ‌ها و شکل‌ها را بشناس.', (n) => [...fromPairs(COLORS, Math.ceil(n / 2), (a) => a + '  این چه رنگی است؟'), ...fromPairs(SHAPES, Math.floor(n / 2), (a) => a + '  این چه شکلی است؟')].slice(0, n));
  const FRUITS = [['🍎', 'سیب'], ['🍌', 'موز'], ['🍇', 'انگور'], ['🍉', 'هندوانه'], ['🍊', 'پرتقال'], ['🍓', 'توت‌فرنگی'], ['🍒', 'گیلاس'], ['🍑', 'هلو'], ['🍍', 'آناناس'], ['🥝', 'کیوی'], ['🍋', 'لیمو'], ['🍐', 'گلابی'], ['🥕', 'هویج'], ['🍅', 'گوجه‌فرنگی'], ['🥔', 'سیب‌زمینی'], ['🌽', 'ذرت'], ['🥒', 'خیار'], ['🍆', 'بادمجان'], ['🧅', 'پیاز'], ['🥦', 'کلم‌بروکلی']];
  quiz('k_fruits', 'know', '🍎', 'میوه و سبزی', '۶–۸', 'اسم میوه یا سبزی را بگو.', (n) => fromPairs(FRUITS, n, (a) => a + '  این چیست؟'));
  const FLAGS = [['🇮🇷', 'ایران'], ['🇪🇸', 'اسپانیا'], ['🇹🇷', 'ترکیه'], ['🇫🇷', 'فرانسه'], ['🇩🇪', 'آلمان'], ['🇮🇹', 'ایتالیا'], ['🇬🇧', 'انگلیس'], ['🇺🇸', 'آمریکا'], ['🇯🇵', 'ژاپن'], ['🇨🇳', 'چین'], ['🇧🇷', 'برزیل'], ['🇨🇦', 'کانادا'], ['🇷🇺', 'روسیه'], ['🇮🇳', 'هند'], ['🇪🇬', 'مصر'], ['🇦🇿', 'آذربایجان'], ['🇵🇹', 'پرتغال'], ['🇦🇷', 'آرژانتین'], ['🇲🇽', 'مکزیک'], ['🇰🇷', 'کرهٔ جنوبی']];
  quiz('k_flags', 'know', '🏳️', 'پرچم‌ها', '۷–۱۲', 'پرچم مال کدام کشور است؟', (n) => fromPairs(FLAGS, n, (a) => a + '  این پرچم کدام کشور است؟'));
  const CAPS = [['ایران', 'تهران'], ['اسپانیا', 'مادرید'], ['ترکیه', 'آنکارا'], ['فرانسه', 'پاریس'], ['آلمان', 'برلین'], ['ایتالیا', 'رم'], ['انگلیس', 'لندن'], ['ژاپن', 'توکیو'], ['مصر', 'قاهره'], ['روسیه', 'مسکو'], ['چین', 'پکن'], ['کانادا', 'اتاوا'], ['آمریکا', 'واشنگتن'], ['پرتغال', 'لیسبون'], ['آذربایجان', 'باکو'], ['برزیل', 'برازیلیا'], ['یونان', 'آتن']];
  quiz('k_caps', 'know', '🏙️', 'پایتخت‌ها', '۹–۱۲', 'پایتخت هر کشور کجاست؟', (n) => fromPairs(CAPS, n, (a) => 'پایتخت «' + a + '» کدام است؟'));
  const mc = (p, a, b, c, d) => ({ p, o: [a, b, c, d] });
  const SCI = [mc('خورشید چیست؟', 'یک ستاره', 'یک سیاره', 'یک قمر', 'یک ابر'), mc('زمین دور چه چیزی می‌چرخد؟', 'خورشید', 'ماه', 'مریخ', 'ستاره‌ها'), mc('یخ وقتی گرم شود چه می‌شود؟', 'آب', 'سنگ', 'هوا', 'شن'), mc('گیاهان برای ساختن غذا به چه نیاز دارند؟', 'نور خورشید', 'شکلات', 'نمک', 'شن'), mc('چند سیاره در منظومهٔ شمسی هست؟', '۸', '۷', '۹', '۱۰'), mc('آب در چند درجهٔ سانتی‌گراد می‌جوشد؟', '۱۰۰', '۵۰', '۲۰۰', '۰'), mc('کدام جاندار پستاندار است؟', 'دلفین', 'مار', 'عقاب', 'قورباغه'), mc('آهن‌ربا کدام را جذب می‌کند؟', 'آهن', 'چوب', 'پلاستیک', 'شیشه'), mc('ماه از خودش نور دارد؟', 'نه، نور خورشید را بازتاب می‌کند', 'بله، خودش نور می‌دهد', 'فقط شب‌ها', 'فقط در تابستان'), mc('قلب چه کاری می‌کند؟', 'خون را پمپ می‌کند', 'غذا را هضم می‌کند', 'هوا می‌سازد', 'فکر می‌کند'), mc('بزرگ‌ترین حیوان خشکی کدام است؟', 'فیل', 'زرافه', 'شیر', 'خرس'), mc('رنگین‌کمان چند رنگ دارد؟', '۷', '۵', '۱۰', '۳'), mc('ماهی‌ها با چه چیزی نفس می‌کشند؟', 'آبشش', 'ریه', 'بینی', 'پا'), mc('کدام سریع‌تر است؟', 'نور', 'صدا', 'ماشین', 'هواپیما')];
  quiz('k_science', 'know', '🔬', 'علوم ساده', '۸–۱۲', 'چند سؤال علمی.', (n) => pick(SCI, n));
  const BODY = [mc('با چه عضوی می‌بینیم؟', 'چشم', 'گوش', 'بینی', 'دست'), mc('با چه عضوی می‌شنویم؟', 'گوش', 'چشم', 'زبان', 'پا'), mc('با چه عضوی بو می‌کنیم؟', 'بینی', 'گوش', 'چشم', 'دست'), mc('با چه عضوی مزه را می‌فهمیم؟', 'زبان', 'بینی', 'گوش', 'پا'), mc('هوا را به کجای بدن می‌بریم؟', 'ریه', 'معده', 'قلب', 'پا'), mc('غذا در کجا هضم می‌شود؟', 'معده', 'ریه', 'مغز', 'گوش'), mc('چند انگشت در دو دست داریم؟', '۱۰', '۵', '۸', '۲۰'), mc('کدام عضو فکر می‌کند و فرمان می‌دهد؟', 'مغز', 'قلب', 'معده', 'استخوان'), mc('بزرگ‌ترین عضو بدن کدام است؟', 'پوست', 'قلب', 'مغز', 'چشم'), mc('استخوان‌ها چه کاری می‌کنند؟', 'بدن را نگه می‌دارند', 'غذا می‌سازند', 'نور می‌دهند', 'صدا می‌سازند'), mc('برای سالم ماندن دندان‌ها باید…', 'مسواک بزنیم', 'شکلات زیاد بخوریم', 'نوشابه بخوریم', 'هیچ کاری نکنیم'), mc('قبل از غذا باید…', 'دست‌هایمان را بشوییم', 'بدویم', 'بخوابیم', 'تلویزیون ببینیم')];
  quiz('k_body', 'know', '🫀', 'بدن من', '۶–۱۰', 'دربارهٔ بدن انسان.', (n) => pick(BODY, n));
  const SEAS = [mc('اولین ماه سال شمسی کدام است؟', 'فروردین', 'مهر', 'دی', 'شهریور'), mc('ماه بعد از مرداد کدام است؟', 'شهریور', 'مهر', 'تیر', 'آبان'), mc('در کدام فصل برگ‌ها می‌ریزند؟', 'پاییز', 'بهار', 'تابستان', 'زمستان'), mc('هفته چند روز دارد؟', '۷', '۵', '۶', '۱۰'), mc('روز بعد از شنبه کدام است؟', 'یکشنبه', 'جمعه', 'دوشنبه', 'چهارشنبه'), mc('سال چند ماه دارد؟', '۱۲', '۱۰', '۱۱', '۴'), mc('آخرین ماه سال شمسی کدام است؟', 'اسفند', 'بهمن', 'دی', 'مهر'), mc('سال چند فصل دارد؟', '۴', '۳', '۵', '۶'), mc('ماه بعد از دی کدام است؟', 'بهمن', 'آذر', 'اسفند', 'مهر'), mc('روز قبل از جمعه کدام است؟', 'پنجشنبه', 'شنبه', 'یکشنبه', 'چهارشنبه'), mc('کدام فصل از همه گرم‌تر است؟', 'تابستان', 'زمستان', 'بهار', 'پاییز'), mc('نوروز در کدام فصل است؟', 'بهار', 'تابستان', 'پاییز', 'زمستان'), mc('ماه قبل از مهر کدام است؟', 'شهریور', 'آبان', 'مرداد', 'آذر'), mc('کدام ماه سی روزه است؟', 'مهر', 'فروردین', 'تیر', 'شهریور')];
  quiz('k_time', 'know', '📅', 'ماه، فصل و روز', '۶–۱۰', 'تقویم را خوب بلد باش.', (n) => pick(SEAS, n));
  quiz('k_clock', 'know', '🕒', 'ساعت چنده؟', '۶–۹', 'از روی ایموجی ساعت را بخوان.', (n) => Array.from({ length: n }, () => { const h = 1 + rnd(12), half = rnd(2), ch = String.fromCodePoint((half ? 0x1F55C : 0x1F550) + h - 1), t = (x, hf) => FA(x) + ':' + (hf ? '۳۰' : '۰۰'); const others = shuffle([...Array(12).keys()].map((i) => i + 1).filter((x) => x !== h)).slice(0, 3); return { p: ch + '   ساعت چند است؟', o: [t(h, half), ...others.map((x) => t(x, rnd(2)))] }; }));
  const GEN = [mc('بلندترین قلهٔ ایران کدام است؟', 'دماوند', 'علم‌کوه', 'سبلان', 'الوند'), mc('بزرگ‌ترین اقیانوس جهان کدام است؟', 'آرام', 'اطلس', 'هند', 'منجمد شمالی'), mc('چند قاره داریم؟', '۷', '۵', '۶', '۸'), mc('بزرگ‌ترین سیارهٔ منظومهٔ شمسی؟', 'مشتری', 'زحل', 'زمین', 'مریخ'), mc('سریع‌ترین حیوان خشکی؟', 'یوزپلنگ', 'اسب', 'شیر', 'آهو'), mc('کدام کشور شکل چکمه است؟', 'ایتالیا', 'اسپانیا', 'فرانسه', 'یونان'), mc('اولین انسانی که روی ماه راه رفت؟', 'نیل آرمسترانگ', 'یوری گاگارین', 'ایلان ماسک', 'ادیسون'), mc('پرچم ایران چند رنگ دارد؟', '۳', '۲', '۴', '۵'), mc('بزرگ‌ترین دریاچهٔ ایران؟', 'ارومیه', 'زریبار', 'بختگان', 'نمک'), mc('بلندترین حیوان جهان؟', 'زرافه', 'فیل', 'شتر', 'شترمرغ'), mc('ایران در کدام قاره است؟', 'آسیا', 'اروپا', 'آفریقا', 'استرالیا'), mc('در شبانه‌روز چند ساعت است؟', '۲۴', '۱۲', '۴۸', '۳۶'), mc('در یک ساعت چند دقیقه است؟', '۶۰', '۱۰۰', '۳۰', '۱۲۰'), mc('کدام ماه سی و یک روز ندارد؟', 'مهر', 'فروردین', 'تیر', 'شهریور')];
  quiz('k_general', 'know', '🌟', 'اطلاعات عمومی', '۹–۱۲', 'سؤال‌های عمومی برای بچهٔ باهوش!', (n) => pick(GEN, n));

  /* ---------- زبان و کلمه ---------- */
  const OPP = [['بزرگ', 'کوچک'], ['گرم', 'سرد'], ['بالا', 'پایین'], ['روز', 'شب'], ['سریع', 'کند'], ['سنگین', 'سبک'], ['زیاد', 'کم'], ['شاد', 'غمگین'], ['روشن', 'تاریک'], ['تر', 'خشک'], ['پیر', 'جوان'], ['دور', 'نزدیک'], ['باز', 'بسته'], ['پر', 'خالی'], ['بلند', 'کوتاه'], ['تمیز', 'کثیف'], ['خوب', 'بد'], ['درست', 'غلط']];
  quiz('k_opp', 'lang', '↔️', 'متضاد', '۶–۹', 'ضد هر کلمه را پیدا کن.', (n) => fromPairs(OPP, n, (a) => 'متضاد «' + a + '» چیست؟'));
  quiz('k_odd', 'lang', '🧐', 'کدام فرق دارد؟', '۶–۹', 'آنکه با بقیه جور نیست را پیدا کن.', (n) => { const C = { f: ['🍎', '🍌', '🍇', '🍊', '🍓', '🍉'], a: ['🐶', '🐱', '🐰', '🐴', '🐮', '🐸'], v: ['🚗', '🚌', '🚲', '✈️', '🚂', '🚀'], s: ['⚽', '🏀', '🎾', '🏈', '🏐'], w: ['☀️', '🌧️', '❄️', '🌈', '⚡'] }; return Array.from({ length: n }, () => { const [A, B] = pick(Object.keys(C), 2); const odd = pick(C[B], 1)[0]; return { p: 'کدام یکی با بقیه فرق دارد؟', o: [odd, ...pick(C[A], 3)] }; }); });
  const SPELL = [['غذا', 'قذا'], ['خواهر', 'خاهر'], ['خوشحال', 'خوشهال'], ['صندلی', 'سندلی'], ['مسافر', 'مصافر'], ['ضربه', 'زربه'], ['زندگی', 'ذندگی'], ['حیاط', 'هیاط'], ['طوطی', 'توتی'], ['قاشق', 'غاشق'], ['اطلاعات', 'اتلاعات'], ['سفید', 'صفید'], ['معلم', 'محلم'], ['مدرسه', 'مدرصه']];
  quiz('k_spell', 'lang', '✏️', 'املای درست', '۷–۱۲', 'کدام کلمه درست نوشته شده؟', (n) => pick(SPELL, n).map(([a, b]) => ({ p: 'کدام درست نوشته شده است؟', o: [a, b] })));
  const RID = [mc('هرچه بیشتر از آن برداری، بزرگ‌تر می‌شود. چیست؟', 'چاله', 'کوه', 'بادکنک', 'کیک'), mc('چهار پا دارد ولی راه نمی‌رود. چیست؟', 'میز', 'گربه', 'اسب', 'مورچه'), mc('دندان دارد ولی گاز نمی‌گیرد. چیست؟', 'شانه', 'سگ', 'گربه', 'کوسه'), mc('همیشه می‌آید ولی هرگز نمی‌رسد. چیست؟', 'فردا', 'باران', 'قطار', 'تابستان'), mc('هرچه بیشتر خشک می‌کند، خودش خیس‌تر می‌شود. چیست؟', 'حوله', 'آفتاب', 'باد', 'شن'), mc('بدون اینکه دست بزنی می‌شود آن را شکست. چیست؟', 'قول', 'شیشه', 'تخم‌مرغ', 'یخ'), mc('خانه‌ای که در و پنجره ندارد؟', 'تخم‌مرغ', 'غار', 'قایق', 'چادر'), mc('چه چیزی از همه سریع‌تر می‌رود؟', 'فکر', 'ماشین', 'هواپیما', 'چیتا'), mc('شب‌ها می‌آید، سیاه است و ستاره دارد. چیست؟', 'آسمان شب', 'زغال', 'گربه', 'سایه')];
  quiz('k_riddle', 'lang', '❓', 'چیستان', '۷–۱۲', 'معماهای بامزه!', (n) => pick(RID, n));
  const JOBS = [['پزشک', 'گوشی پزشکی'], ['آتش‌نشان', 'شیلنگ آب'], ['معلم', 'گچ و تخته'], ['نانوا', 'تنور'], ['نقاش', 'قلم‌مو'], ['راننده', 'فرمان'], ['خیاط', 'سوزن و نخ'], ['کشاورز', 'بیل'], ['ماهیگیر', 'قلاب'], ['پستچی', 'نامه'], ['آشپز', 'قابلمه']];
  quiz('k_jobs', 'lang', '👷', 'شغل‌ها', '۶–۹', 'هر شغل چه وسیله‌ای دارد؟', (n) => fromPairs(JOBS, n, (a) => 'وسیلهٔ «' + a + '» کدام است؟'));
  const EN = [['apple', 'سیب'], ['cat', 'گربه'], ['dog', 'سگ'], ['book', 'کتاب'], ['water', 'آب'], ['house', 'خانه'], ['car', 'ماشین'], ['sun', 'خورشید'], ['moon', 'ماه'], ['tree', 'درخت'], ['fish', 'ماهی'], ['bird', 'پرنده'], ['red', 'قرمز'], ['blue', 'آبی'], ['milk', 'شیر'], ['bread', 'نان'], ['school', 'مدرسه'], ['friend', 'دوست']];
  quiz('k_en', 'lang', '🇬🇧', 'انگلیسی ساده', '۷–۱۲', 'معنی کلمه‌های انگلیسی.', (n) => fromPairs(EN, n, (a) => 'معنی «' + a + '» چیست؟'));
  const ES = [['casa', 'خانه'], ['perro', 'سگ'], ['gato', 'گربه'], ['agua', 'آب'], ['libro', 'کتاب'], ['sol', 'خورشید'], ['luna', 'ماه'], ['amigo', 'دوست'], ['escuela', 'مدرسه'], ['pan', 'نان'], ['leche', 'شیر'], ['rojo', 'قرمز'], ['azul', 'آبی'], ['gracias', 'ممنون'], ['hola', 'سلام'], ['adiós', 'خداحافظ'], ['manzana', 'سیب']];
  quiz('k_es', 'lang', '🇪🇸', 'اسپانیایی ساده', '۷–۱۲', 'معنی کلمه‌های اسپانیایی.', (n) => fromPairs(ES, n, (a) => 'معنی «' + a + '» چیست؟'));

  /* ====================================================== سرعت و حافظه (مستقل) ====================================================== */
  const LOC = new Map(); // وضعیت محلی هر بازی (تایمر و ...)
  const loc = (m) => { const k = m.id + ':' + m.gm.type; if (!LOC.has(k)) LOC.set(k, {}); return LOC.get(k); };
  const finishTime = (s, key) => { const a = s[key].h, b = s[key].g; if (a == null || b == null) return; s.w = a === b ? 'draw' : a < b ? 'h' : 'g'; };

  G.k_tap = {
    name: '👆 مسابقهٔ تپ‌تپ', age: '۶–۱۲', d: 'هرکس زودتر ۲۰ بار روی دکمه بزند برنده است.', cat: 'fast',
    init: () => ({ goal: 20, t: { h: null, g: null }, w: null }),
    apply(s, by, mv) { const ms = Math.round(+mv.ms); if (s.w || s.t[by] != null || !(ms >= 600 && ms < 120000)) return false; s.t[by] = ms; finishTime(s, 't'); return true; },
    render({ m, s, box, st: stt, me, say, mv }) {
      const L = loc(m), o = oth(me);
      if (s.w) { stt.textContent = say() + ' — زمان شما ' + FA((s.t[me] / 1000).toFixed(2)) + ' ثانیه، حریف ' + FA((s.t[o] / 1000).toFixed(2)); return; }
      if (s.t[me] != null) { stt.textContent = '⏱️ زمان شما: ' + FA((s.t[me] / 1000).toFixed(2)) + ' ثانیه؛ منتظر ' + peer(); return; }
      L.n = L.n || 0; stt.textContent = L.t0 ? 'بزن بزن! ' + FA(L.n) + ' از ' + FA(s.goal) : 'آماده‌ای؟ با اولین لمس شروع می‌شود';
      const b = el('button', 'kbig', L.t0 ? '👆 ' + FA(s.goal - L.n) : '▶️ شروع'); b.type = 'button';
      b.onclick = (e) => { e.stopPropagation(); if (!L.t0) { L.t0 = performance.now(); L.n = 0; } L.n++; if (L.n >= s.goal) { const ms = Math.max(600, performance.now() - L.t0); L.t0 = 0; L.n = 0; mv({ ms }); return; } b.textContent = '👆 ' + FA(s.goal - L.n); stt.textContent = 'بزن بزن! ' + FA(L.n) + ' از ' + FA(s.goal); };
      box.append(b);
    },
    auto: (s, by) => (s.t[by] == null ? { ms: 5000 + (by === 'h' ? 0 : 700) } : null),
  };

  G.k_react = {
    name: '🚦 واکنش سریع', age: '۶–۱۲', d: 'وقتی صفحه سبز شد سریع بزن! زودتر بزنی، تقلب حساب می‌شود.', cat: 'fast',
    init: () => ({ d: [1500 + rnd(2500), 1500 + rnd(2500), 1500 + rnd(2500)], r: { h: [], g: [] }, w: null }),
    apply(s, by, mv) {
      const R = s.r[by], i = +mv.r, ms = Math.round(+mv.ms); if (s.w || i !== R.length || i > 2 || !(ms === -1 || (ms >= 60 && ms <= 9000))) return false; R.push(ms);
      if (s.r.h.length === 3 && s.r.g.length === 3) { const sum = (x) => x.reduce((a, v) => a + (v === -1 ? 2500 : v), 0); s.sc = { h: sum(s.r.h), g: sum(s.r.g) }; s.w = s.sc.h === s.sc.g ? 'draw' : s.sc.h < s.sc.g ? 'h' : 'g'; }
      return true;
    },
    render({ m, s, box, st: stt, me, say, mv }) {
      const L = loc(m), R = s.r[me], o = oth(me), fmt = (v) => (v === -1 ? '❌ زود زدی' : FA((v / 1000).toFixed(2)) + ' ث');
      if (s.w) { stt.textContent = say() + ' — مجموع شما ' + FA((s.sc[me] / 1000).toFixed(2)) + ' ثانیه، حریف ' + FA((s.sc[o] / 1000).toFixed(2)); return; }
      if (R.length >= 3) { stt.textContent = 'منتظر ' + peer(); } else {
        const i = R.length; stt.textContent = 'دور ' + FA(i + 1) + ' از ۳' + (R.length ? ' · قبلی: ' + fmt(R[R.length - 1]) : '');
        const b = el('button', 'kbig', '▶️ آماده‌ام'); b.type = 'button'; b.style.background = '#c0392b';
        b.onclick = (e) => {
          e.stopPropagation(); if (L.run) return; L.run = 1; b.textContent = '⏳ صبر کن…'; b.style.background = '#c0392b'; let green = 0;
          L.to = setTimeout(() => { green = performance.now(); b.textContent = '🟢 بزن!'; b.style.background = '#27ae60'; }, s.d[i]);
          b.onclick = (ev) => { ev.stopPropagation(); clearTimeout(L.to); L.run = 0; const ms = green ? Math.round(performance.now() - green) : -1; mv({ r: i, ms: ms === -1 ? -1 : Math.max(60, ms) }); };
        };
        box.append(b);
      }
      if (R.length) bar(box, 'نتیجه‌های شما: ' + R.map(fmt).join(' · '));
    },
    auto: (s, by) => (s.r[by].length < 3 ? { r: s.r[by].length, ms: 400 + (by === 'h' ? 0 : 100) } : null),
  };

  const SEQE = ['🍎', '🐱', '⭐', '🚗', '🎈', '🌸', '🐟', '🍪'];
  G.k_memseq = {
    name: '🧠 حافظهٔ ایموجی', age: '۶–۱۰', d: 'ترتیب ایموجی‌ها را ببین و دوباره بزن. در ۳ دور، هرکس بیشتر درست بگوید برنده است.', cat: 'fast',
    init: () => ({ q: [3, 4, 5].map((n) => Array.from({ length: n }, () => SEQE[rnd(8)])), a: { h: [], g: [] }, w: null }),
    apply(s, by, mv) {
      const A = s.a[by], i = +mv.r, a = Array.isArray(mv.a) ? mv.a.map(String).slice(0, 8) : null; if (s.w || !a || i !== A.length || i > 2 || a.length !== s.q[i].length) return false; A.push(a);
      if (s.a.h.length === 3 && s.a.g.length === 3) { const sc = (x) => x.reduce((t, a2, k) => t + a2.reduce((u, v, j) => u + (v === s.q[k][j] ? 1 : 0), 0), 0); s.sc = { h: sc(s.a.h), g: sc(s.a.g) }; s.w = s.sc.h === s.sc.g ? 'draw' : s.sc.h > s.sc.g ? 'h' : 'g'; }
      return true;
    },
    render({ m, s, box, st: stt, me, say, mv }) {
      const L = loc(m), A = s.a[me], o = oth(me);
      if (s.w) { stt.textContent = say() + ' — امتیاز شما ' + FA(s.sc[me]) + '، حریف ' + FA(s.sc[o]); return; }
      if (A.length >= 3) { stt.textContent = 'منتظر ' + peer(); return; }
      const i = A.length, seq = s.q[i]; stt.textContent = 'دور ' + FA(i + 1) + ' از ۳';
      if (L.i !== i) { L.i = i; L.show = 0; L.inp = []; }
      if (!L.show) { box.append(el('div', 'kq', 'ترتیب را به خاطر بسپار')); const b = btn('👀 نشانم بده', () => { L.show = 1; const f = () => { L.show = 2; box.replaceWith(XT.gameEl(m)); }; box.querySelector('.kq').textContent = seq.join('  '); setTimeout(f, 800 + seq.length * 700); }, 'kbtn'); box.append(b); return; }
      if (L.show === 1) { box.append(el('div', 'kq', seq.join('  '))); return; }
      box.append(el('div', 'kq', L.inp.join(' ') || '؟'));
      const row = el('div', 'krow'); SEQE.forEach((e) => row.append(btn(e, () => { L.inp.push(e); if (L.inp.length >= seq.length) { const a = L.inp; L.inp = []; L.i = -1; mv({ r: i, a }); } else box.querySelector('.kq').textContent = L.inp.join(' '); }))); box.append(row);
    },
    auto: (s, by) => (s.a[by].length < 3 ? { r: s.a[by].length, a: s.q[s.a[by].length].slice() } : null),
  };

  G.k_mouse = {
    name: '🐭 شکار موش', age: '۶–۱۲', d: 'موش‌ها از سوراخ‌ها بیرون می‌آیند؛ ۱۰ تا را زودتر از حریف بگیر.', cat: 'fast',
    init: () => { const p = []; let last = -1; for (let i = 0; i < 10; i++) { let c; do c = rnd(9); while (c === last); p.push(c); last = c; } return { p, t: { h: null, g: null }, w: null }; },
    apply(s, by, mv) { const ms = Math.round(+mv.ms); if (s.w || s.t[by] != null || !(ms >= 800 && ms < 120000)) return false; s.t[by] = ms; finishTime(s, 't'); return true; },
    render({ m, s, box, st: stt, me, say, mv }) {
      const L = loc(m), o = oth(me);
      if (s.w) { stt.textContent = say() + ' — زمان شما ' + FA((s.t[me] / 1000).toFixed(2)) + ' ثانیه، حریف ' + FA((s.t[o] / 1000).toFixed(2)); return; }
      if (s.t[me] != null) { stt.textContent = '⏱️ زمان شما ' + FA((s.t[me] / 1000).toFixed(2)) + ' ثانیه؛ منتظر ' + peer(); return; }
      L.k = L.k || 0; stt.textContent = L.t0 ? 'موش ' + FA(L.k + 1) + ' از ۱۰' : 'با لمس اولین موش شروع می‌شود';
      const g = el('div', 'kgrid'); g.style.gridTemplateColumns = 'repeat(3,1fr)'; const tgt = s.p[L.k];
      for (let i = 0; i < 9; i++) { const b = el('button', '', i === tgt ? '🐭' : '🕳️'); b.type = 'button'; b.onclick = (e) => { e.stopPropagation(); if (i !== tgt) return; if (!L.t0) L.t0 = performance.now(); L.k++; if (L.k >= 10) { const ms = Math.max(800, performance.now() - L.t0); L.t0 = 0; L.k = 0; mv({ ms }); return; } box.replaceWith(XT.gameEl(m)); }; g.append(b); }
      box.append(g);
    },
    auto: (s, by) => (s.t[by] == null ? { ms: 6000 + (by === 'h' ? 0 : 500) } : null),
  };

  /* ====================================================== بازی‌های نوبتی ====================================================== */
  const turnTxt = (s, me, say, extra) => say() || (s.turn === me ? 'نوبت شماست' + (extra || '') : 'منتظر ' + peer());

  G.k_guess = {
    name: '🎯 حدس عدد', age: '۶–۱۰', d: 'عددی بین ۱ تا ۵۰ پنهان شده؛ به‌نوبت حدس بزنید. هر کس عدد را پیدا کند می‌برد.', cat: 'turn',
    init: () => ({ x: 1 + rnd(50), turn: 'h', log: [], w: null }),
    apply(s, by, mv) { const g = Math.round(+mv.g); if (s.w || s.turn !== by || !(g >= 1 && g <= 50)) return false; s.log.push([by, g]); if (g === s.x) s.w = by; else s.turn = oth(by); return true; },
    render({ s, box, st: stt, me, say, mv }) {
      stt.textContent = turnTxt(s, me, say, ' — عددی بین ۱ تا ۵۰');
      if (!s.w && s.turn === me) { const i = el('input', 'kin'); i.type = 'number'; i.min = 1; i.max = 50; i.inputMode = 'numeric'; i.placeholder = 'عدد…'; i.onclick = (e) => e.stopPropagation(); box.append(i, btn('✅ حدس بزن', () => { const g = +i.value; if (g >= 1 && g <= 50) mv({ g }); else toast('عدد ۱ تا ۵۰'); }, 'kbtn')); }
      if (s.log.length) box.append(el('div', 'klog', s.log.slice().reverse().map(([b, g]) => (b === me ? 'شما' : peer()) + ': ' + FA(g) + (g === s.x ? ' 🎉 درست!' : g < s.x ? ' ⬆️ بیشتر' : ' ⬇️ کمتر')).join('\n'))).style.whiteSpace = 'pre-line';
    },
    auto(s, by) { if (s.turn !== by || s.w) return null; let lo = 1, hi = 50; s.log.forEach(([, g]) => { if (g < s.x) lo = Math.max(lo, g + 1); else if (g > s.x) hi = Math.min(hi, g - 1); }); return { g: Math.floor((lo + hi) / 2) }; },
  };

  const stickRow = (n) => Array(n).fill('🥢').join('');
  G.k_nim = {
    name: '🥢 چوب‌کبریت', age: '۷–۱۲', d: '۱۵ چوب هست. هر نوبت ۱ تا ۳ چوب بردار؛ هرکس آخرین چوب را بردارد برنده است.', cat: 'turn',
    init: () => ({ n: 15, turn: 'h', w: null }),
    apply(s, by, mv) { const k = Math.round(+mv.k); if (s.w || s.turn !== by || !(k >= 1 && k <= 3 && k <= s.n)) return false; s.n -= k; if (s.n === 0) s.w = by; else s.turn = oth(by); return true; },
    render({ s, box, st: stt, me, say, mv }) {
      stt.textContent = turnTxt(s, me, say); box.append(el('div', 'kq', s.n ? stickRow(s.n) + '\n' + FA(s.n) + ' چوب مانده' : '—')).style.whiteSpace = 'pre-line';
      if (!s.w && s.turn === me) { const r = el('div', 'krow'); [1, 2, 3].filter((k) => k <= s.n).forEach((k) => r.append(btn(FA(k) + ' تا', () => mv({ k })))); box.append(r); }
    },
    auto: (s, by) => (s.turn === by && !s.w ? { k: Math.min(s.n, s.n % 4 || 1) } : null),
  };

  G.k_race21 = {
    name: '🏁 رقابت تا ۲۱', age: '۸–۱۲', d: 'به‌نوبت ۱ تا ۳ عدد به مجموع اضافه کنید. هرکس دقیقاً به ۲۱ برسد برنده است.', cat: 'turn',
    init: () => ({ n: 0, turn: 'h', log: [], w: null }),
    apply(s, by, mv) { const k = Math.round(+mv.k); if (s.w || s.turn !== by || !(k >= 1 && k <= 3 && s.n + k <= 21)) return false; s.n += k; s.log.push([by, k]); if (s.n === 21) s.w = by; else s.turn = oth(by); return true; },
    render({ s, box, st: stt, me, say, mv }) {
      stt.textContent = turnTxt(s, me, say); box.append(el('div', 'kq', FA(s.n) + ' / ۲۱'));
      if (!s.w && s.turn === me) { const r = el('div', 'krow'); [1, 2, 3].filter((k) => s.n + k <= 21).forEach((k) => r.append(btn('+' + FA(k), () => mv({ k })))); box.append(r); }
      if (s.log.length) box.append(el('div', 'klog', s.log.slice(-6).map(([b, k]) => (b === me ? 'شما' : peer()) + ' +' + FA(k)).join(' · ')));
    },
    auto: (s, by) => { if (s.turn !== by || s.w) return null; const need = 21 - s.n; return { k: need <= 3 ? need : (need % 4) || 1 }; },
  };

  const manh = (a, b, w) => Math.abs((a % w) - (b % w)) + Math.abs(Math.floor(a / w) - Math.floor(b / w));
  G.k_treasure = {
    name: '💎 گنج‌یاب', age: '۶–۱۰', d: 'گنج در یکی از ۱۶ خانه پنهان است. به‌نوبت یک خانه را باز کنید؛ 🔥 داغ یعنی نزدیک. هرکس گنج را پیدا کند می‌برد.', cat: 'turn',
    init: () => ({ t: rnd(16), o: {}, turn: 'h', w: null }),
    apply(s, by, mv) { const i = Math.round(+mv.i); if (s.w || s.turn !== by || !(i >= 0 && i < 16) || s.o[i] != null) return false; s.o[i] = by; if (i === s.t) s.w = by; else s.turn = oth(by); return true; },
    render({ s, box, st: stt, me, say, mv }) {
      stt.textContent = turnTxt(s, me, say, ' — یک خانه را باز کن'); const g = el('div', 'kgrid'); g.style.gridTemplateColumns = 'repeat(4,1fr)';
      for (let i = 0; i < 16; i++) { const op = s.o[i] != null, d = manh(i, s.t, 4); const b = el('button', '', op ? (i === s.t ? '💎' : d <= 1 ? '🔥' : d <= 2 ? '🌤️' : '❄️') : '❓'); b.type = 'button'; b.disabled = op || !!s.w || s.turn !== me; b.onclick = (e) => { e.stopPropagation(); mv({ i }); }; if (op) b.style.borderColor = s.o[i] === me ? '#1f9d8b' : '#c0392b'; g.append(b); }
      box.append(g);
    },
    auto: (s, by) => { if (s.turn !== by || s.w) return null; const free = [...Array(16).keys()].filter((i) => s.o[i] == null); return { i: free.includes(s.t) ? s.t : free[0] }; },
  };

  G.k_fish = {
    name: '🎣 ماهی‌گیری', age: '۶–۱۰', d: '۶ ماهی زیر آب پنهان‌اند. به‌نوبت یک خانه را باز کن؛ اگر ماهی گرفتی دوباره نوبت توست. بیشترین ماهی برنده است.', cat: 'turn',
    init: () => ({ f: pick([...Array(25).keys()], 6), o: {}, turn: 'h', sc: { h: 0, g: 0 }, w: null }),
    apply(s, by, mv) {
      const i = Math.round(+mv.i); if (s.w || s.turn !== by || !(i >= 0 && i < 25) || s.o[i] != null) return false; s.o[i] = by;
      if (s.f.includes(i)) { s.sc[by]++; if (s.sc.h + s.sc.g === 6) s.w = s.sc.h === s.sc.g ? 'draw' : s.sc.h > s.sc.g ? 'h' : 'g'; } else s.turn = oth(by); return true;
    },
    render({ s, box, st: stt, me, say, mv }) {
      stt.textContent = (say() || turnTxt(s, me, say)) + ' — ماهی‌های شما ' + FA(s.sc[me]) + '، حریف ' + FA(s.sc[oth(me)]); const g = el('div', 'kgrid'); g.style.gridTemplateColumns = 'repeat(5,1fr)';
      for (let i = 0; i < 25; i++) { const op = s.o[i] != null; const b = el('button', '', op ? (s.f.includes(i) ? '🐟' : '💧') : '🌊'); b.type = 'button'; b.disabled = op || !!s.w || s.turn !== me; b.onclick = (e) => { e.stopPropagation(); mv({ i }); }; if (op) b.style.borderColor = s.o[i] === me ? '#1f9d8b' : '#c0392b'; g.append(b); }
      box.append(g);
    },
    auto: (s, by) => { if (s.turn !== by || s.w) return null; const free = [...Array(25).keys()].filter((i) => s.o[i] == null); const fish = free.filter((i) => s.f.includes(i)); return { i: (fish[0] != null ? fish[0] : free[0]) }; },
  };

  G.k_war = {
    name: '🃏 جنگ کارت‌ها', age: '۶–۱۰', d: 'هر دور هر کس یک کارت رو می‌کند؛ کارت بزرگ‌تر دور را می‌برد. بعد از ۱۰ دور، بیشترین برد برنده است.', cat: 'turn',
    init: () => { const deck = shuffle([...Array(13).keys()].flatMap((i) => [i + 1, i + 1])); return { d: { h: deck.slice(0, 10), g: deck.slice(10, 20) }, r: { h: 0, g: 0 }, w: null }; },
    apply(s, by) {
      if (s.w || s.r[by] >= 10) return false; s.r[by]++;
      if (s.r.h === 10 && s.r.g === 10) { let a = 0, b = 0; for (let i = 0; i < 10; i++) { if (s.d.h[i] > s.d.g[i]) a++; else if (s.d.h[i] < s.d.g[i]) b++; } s.sc = { h: a, g: b }; s.w = a === b ? 'draw' : a > b ? 'h' : 'g'; } return true;
    },
    render({ s, box, st: stt, me, say, mv }) {
      const o = oth(me), done = Math.min(s.r[me], s.r[o]), rows = [];
      for (let i = 0; i < done; i++) { const a = s.d[me][i], b = s.d[o][i]; rows.push(FA(i + 1) + ') ' + FA(a) + ' ⚔️ ' + FA(b) + (a > b ? ' ✅' : a < b ? ' ❌' : ' 🤝')); }
      if (s.w) stt.textContent = say() + ' — بردهای شما ' + FA(s.sc[me]) + '، حریف ' + FA(s.sc[o]); else stt.textContent = 'دور ' + FA(Math.min(10, s.r[me] + 1)) + ' از ۱۰' + (s.r[me] > s.r[o] ? ' · منتظر حریف' : '');
      if (!s.w && s.r[me] < 10) box.append(btn('🃏 کارتم را رو کن', () => mv({}), 'kbig'));
      if (s.r[me] > done) box.append(el('div', 'kq', '🂠 کارت شما: ' + FA(s.d[me][s.r[me] - 1]) + ' — منتظر کارت حریف'));
      if (rows.length) box.append(el('div', 'klog', rows.reverse().join('\n'))).style.whiteSpace = 'pre-line';
    },
    auto: (s, by) => (s.w || s.r[by] >= 10 ? null : {}),
  };

  const SL_UP = { 3: 11, 6: 17, 9: 18, 15: 26, 20: 29 }, SL_DN = { 14: 4, 19: 8, 22: 11, 27: 1, 28: 12 };
  G.k_snakes = {
    name: '🐍 مار و پله', age: '۶–۱۰', d: 'تاس بریز و جلو برو؛ از پله‌ها بالا برو و از مارها حذر کن. اول به خانهٔ ۳۰ برس!', cat: 'turn',
    init: () => ({ p: { h: 0, g: 0 }, turn: 'h', last: null, w: null }),
    apply(s, by, mv) {
      const r = Math.round(+mv.r); if (s.w || s.turn !== by || !(r >= 1 && r <= 6)) return false; let p = s.p[by] + r; let note = '';
      if (p > 30) p = s.p[by]; else { if (SL_UP[p]) { p = SL_UP[p]; note = '🪜'; } else if (SL_DN[p]) { p = SL_DN[p]; note = '🐍'; } }
      s.p[by] = p; s.last = { b: by, r, note }; if (p === 30) s.w = by; else s.turn = oth(by); return true;
    },
    render({ s, box, st: stt, me, say, mv }) {
      stt.textContent = (turnTxt(s, me, say)) + (s.last ? ' — تاس ' + (s.last.b === me ? 'شما' : peer()) + ': ' + FA(s.last.r) + (s.last.note ? ' ' + s.last.note : '') : '');
      const g = el('div', 'kgrid'); g.style.gridTemplateColumns = 'repeat(6,1fr)';
      for (let row = 4; row >= 0; row--) for (let c = 0; c < 6; c++) { const col = row % 2 === 0 ? c : 5 - c, n = row * 6 + col + 1; const t = []; if (s.p.h === n) t.push(me === 'h' ? '🔵' : '🔴'); if (s.p.g === n) t.push(me === 'g' ? '🔵' : '🔴'); const b = el('button', '', t.join('') || (SL_UP[n] ? '🪜' : SL_DN[n] ? '🐍' : FA(n))); b.type = 'button'; b.disabled = true; b.style.fontSize = '13px'; b.style.opacity = '1'; if (n === 30) b.textContent = t.join('') || '🏆'; g.append(b); }
      box.append(g, el('small', '', '🔵 شما · 🔴 ' + peer() + ' · خانهٔ شما: ' + FA(s.p[me])));
      if (!s.w && s.turn === me) box.append(btn('🎲 تاس بریز', () => mv({ r: 1 + rnd(6) }), 'kbig'));
    },
    auto: (s, by) => (s.turn === by && !s.w ? { r: 1 + rnd(6) } : null),
  };

  const CC = ['🔴', '🟢', '🔵', '🟡', '🟣'];
  G.k_code = {
    name: '🔐 رمز رنگی', age: '۸–۱۲', d: 'رمزی از ۳ رنگ پنهان است. به‌نوبت حدس بزنید؛ ✅ یعنی رنگ درست در جای درست، 🟡 یعنی رنگ درست ولی جای اشتباه.', cat: 'turn',
    init: () => ({ c: [rnd(5), rnd(5), rnd(5)], rows: [], turn: 'h', w: null }),
    apply(s, by, mv) {
      const g = Array.isArray(mv.g) ? mv.g.map((x) => Math.round(+x)) : null; if (s.w || s.turn !== by || !g || g.length !== 3 || g.some((x) => !(x >= 0 && x < 5))) return false;
      let ex = 0; const rc = [], gc = []; g.forEach((x, i) => { if (x === s.c[i]) ex++; else { rc.push(s.c[i]); gc.push(x); } }); let co = 0; gc.forEach((x) => { const k = rc.indexOf(x); if (k >= 0) { co++; rc.splice(k, 1); } });
      s.rows.push({ b: by, g, ex, co }); if (ex === 3) s.w = by; else if (s.rows.length >= 12) s.w = 'draw'; else s.turn = oth(by); return true;
    },
    render({ m, s, box, st: stt, me, say, mv }) {
      const L = loc(m); stt.textContent = turnTxt(s, me, say, ' — ۳ رنگ انتخاب کن') + (s.w === 'draw' ? ' · رمز: ' + s.c.map((i) => CC[i]).join('') : '');
      if (s.rows.length) box.append(el('div', 'klog', s.rows.slice().reverse().map((r) => (r.b === me ? 'شما' : peer()) + ': ' + r.g.map((i) => CC[i]).join('') + '  ' + '✅'.repeat(r.ex) + '🟡'.repeat(r.co)).join('\n'))).style.whiteSpace = 'pre-line';
      if (!s.w && s.turn === me) { L.g = L.g || []; box.append(el('div', 'kq', (L.g.map((i) => CC[i]).join(' ') || '؟ ؟ ؟'))); const r = el('div', 'krow'); CC.forEach((e, i) => r.append(btn(e, () => { L.g.push(i); if (L.g.length >= 3) { const g = L.g; L.g = []; mv({ g }); } else { box.querySelector('.kq').textContent = L.g.map((x) => CC[x]).join(' '); } }))); box.append(r, btn('↩️ پاک', () => { L.g = []; box.querySelector('.kq').textContent = '؟ ؟ ؟'; }, 'kbtn')); }
    },
    auto: (s, by) => (s.turn === by && !s.w ? { g: s.c.slice() } : null),
  };

  const HWORDS = ['سیب', 'گربه', 'ماشین', 'کتاب', 'مدرسه', 'خورشید', 'درخت', 'ماهی', 'پروانه', 'دوچرخه', 'هواپیما', 'شکلات', 'بادکنک', 'کلاغ', 'لیمو', 'موشک', 'عروسک', 'ستاره', 'دریا', 'کوه'];
  const KEYS = 'ابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی'.split('');
  G.k_hang = {
    name: '🔤 حدس کلمه', age: '۷–۱۲', d: 'کلمه‌ای پنهان است. به‌نوبت یک حرف حدس بزنید؛ هرکس آخرین حرف را کامل کند می‌برد. ۷ اشتباه = هر دو می‌بازید!', cat: 'turn',
    init: () => ({ w0: HWORDS[rnd(HWORDS.length)], g: [], bad: 0, turn: 'h', w: null }),
    apply(s, by, mv) {
      const ch = String(mv.l || ''); if (s.w || s.turn !== by || !KEYS.includes(ch) || s.g.includes(ch)) return false; s.g.push(ch);
      if (s.w0.includes(ch)) { if ([...s.w0].every((c) => s.g.includes(c))) s.w = by; } else { s.bad++; if (s.bad >= 7) s.w = 'draw'; else s.turn = oth(by); } return true;
    },
    render({ s, box, st: stt, me, say, mv }) {
      stt.textContent = turnTxt(s, me, say) + ' — اشتباه‌ها: ' + FA(s.bad) + ' از ۷' + (s.bad >= 7 ? ' · کلمه: ' + s.w0 : '');
      const show = [...s.w0].map((c) => (s.g.includes(c) || s.w ? c : '＿')).join(' '); box.append(el('div', 'kq', show));
      const r = el('div', 'krow'); KEYS.forEach((k) => { const b = btn(k, () => mv({ l: k })); b.disabled = s.g.includes(k) || !!s.w || s.turn !== me; b.style.minWidth = '34px'; b.style.minHeight = '36px'; b.style.fontSize = '17px'; if (s.g.includes(k)) b.style.opacity = s.w0.includes(k) ? '.9' : '.3'; r.append(b); }); box.append(r);
    },
    auto: (s, by) => { if (s.turn !== by || s.w) return null; const need = [...s.w0].find((c) => !s.g.includes(c)); return { l: need }; },
  };

  /* دورهم (نقطه‌چین ۳×۳): خطوط افقی ۴×۳ = 12 و عمودی ۳×۴ = 12 */
  const dbBoxes = (s) => { const own = {}; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { if (s.h[r][c] && s.h[r + 1][c] && s.v[r][c] && s.v[r][c + 1]) own[r * 3 + c] = 1; } return own; };
  G.k_dots = {
    name: '🟦 نقطه‌چین', age: '۷–۱۲', d: 'به‌نوبت یک خط بین دو نقطه بکش. هرکس خانه‌ای را ببندد، آن خانه مال اوست و دوباره بازی می‌کند.', cat: 'turn',
    init: () => ({ h: Array.from({ length: 4 }, () => [0, 0, 0]), v: Array.from({ length: 3 }, () => [0, 0, 0, 0]), own: {}, turn: 'h', sc: { h: 0, g: 0 }, w: null }),
    apply(s, by, mv) {
      const t = mv.t, r = Math.round(+mv.r), c = Math.round(+mv.c); if (s.w || s.turn !== by) return false;
      const L = t === 'h' ? s.h : t === 'v' ? s.v : null; if (!L || !L[r] || L[r][c] !== 0) return false; L[r][c] = 1;
      let got = 0; const full = dbBoxes(s); Object.keys(full).forEach((k) => { if (s.own[k] == null) { s.own[k] = by; s.sc[by]++; got++; } });
      if (s.sc.h + s.sc.g === 9) s.w = s.sc.h === s.sc.g ? 'draw' : s.sc.h > s.sc.g ? 'h' : 'g'; else if (!got) s.turn = oth(by); return true;
    },
    render({ s, box, st: stt, me, say, mv }) {
      stt.textContent = (turnTxt(s, me, say)) + ' — خانه‌های شما ' + FA(s.sc[me]) + '، حریف ' + FA(s.sc[oth(me)]);
      const g = el('div', 'kdots'); g.style.gridTemplateColumns = 'repeat(7,' + (7 * 0 + 1) + 'fr)'; g.style.gridTemplateColumns = '10px 1fr 10px 1fr 10px 1fr 10px'; g.style.gridTemplateRows = '10px 36px 10px 36px 10px 36px 10px';
      for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
        if (y % 2 === 0 && x % 2 === 0) g.append(el('i', 'dot'));
        else if (y % 2 === 0) { const r = y / 2, c = (x - 1) / 2, b = el('button', s.h[r][c] ? 'on' : ''); b.type = 'button'; b.disabled = !!s.h[r][c] || !!s.w || s.turn !== me; b.onclick = (e) => { e.stopPropagation(); mv({ t: 'h', r, c }); }; g.append(b); }
        else if (x % 2 === 0) { const r = (y - 1) / 2, c = x / 2, b = el('button', s.v[r][c] ? 'on' : ''); b.type = 'button'; b.disabled = !!s.v[r][c] || !!s.w || s.turn !== me; b.onclick = (e) => { e.stopPropagation(); mv({ t: 'v', r, c }); }; g.append(b); }
        else { const k = ((y - 1) / 2) * 3 + (x - 1) / 2, o = s.own[k]; g.append(el('i', 'bx', o == null ? '' : o === me ? '🔵' : '🔴')); }
      }
      box.append(g);
    },
    auto: (s, by) => {
      if (s.turn !== by || s.w) return null;
      for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) if (!s.h[r][c]) return { t: 'h', r, c };
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) if (!s.v[r][c]) return { t: 'v', r, c };
      return null;
    },
  };

  window.KIDG = { games: G, cats: CATS, N: NQ };
})();
