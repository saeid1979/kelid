/* stories: قصه‌های صوتی آرام‌بخش کودکان (۶ تا ۹ سال) — خوانش با صدای دستگاه (speechSynthesis)، بدون هزینه */
const XTS = (() => {
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const FA = (n) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
  const ST = [
    { ico: '🐢', t: 'لاک‌پشتِ کوچولو و ستاره‌ها', p: [
      'در کنارِ یک دریاچهٔ آرام، لاک‌پشتِ کوچولویی زندگی می‌کرد به اسم لاکو. لاکو همیشه آهسته راه می‌رفت و بقیه می‌گفتند: «کاش کمی تندتر بودی!»',
      'یک شب که ماه پشتِ ابرها خوابیده بود، لاکو سرش را از لاکش بیرون آورد و به آسمان نگاه کرد. هزاران ستاره چشمک می‌زدند، انگار برایش دست تکان می‌دادند.',
      'لاکو با خودش گفت: «اگر تند می‌رفتم، هیچ‌وقت وقت نمی‌کردم ستاره‌ها را این‌طور تماشا کنم.» و لبخند زد.',
      'ستاره‌ای کوچک و طلایی از آسمان پایین آمد و آهسته گفت: «لاکو، تو بهترین تماشاگرِ شب هستی. آهسته بودن یعنی دیدنِ چیزهایی که بقیه از کنارشان می‌دوند.»',
      'لاکو نفسی عمیق کشید. هوا بوی شب‌بو می‌داد و آب دریاچه مثل آینه بود. او سرش را روی علف‌های نرم گذاشت و ستاره‌ها را یکی‌یکی شمرد: یک، دو، سه… و آرام آرام چشم‌هایش بسته شد.',
      'از آن شب به بعد، لاکو دیگر ناراحت نبود. او می‌دانست که هر کس راهِ خودش را دارد، و راهِ او پر از ستاره بود. شب‌ات پر از آرامش، لاکوی کوچولو. خوابِ خوب ببین.'] },
    { ico: '🐰', t: 'خرگوشی که خوابش نمی‌برد', p: [
      'خرگوش کوچولویی به اسم پنبه در یک لانهٔ گرم زیر درختِ بلوط زندگی می‌کرد. یک شب هرچه می‌خواست بخوابد، خوابش نمی‌برد.',
      'پنبه پیشِ مامانِ خرگوش رفت و گفت: «مامان، خوابم نمی‌آید.» مامان لبخند زد و گفت: «بیا با هم نفس‌های بزرگ بکشیم. مثل اینکه یک بادکنکِ بزرگ در شکمت داری. آرام باد کن… و آرام خالی کن.»',
      'پنبه نفس کشید. یک بار… دو بار… سه بار. انگار بادکنکی نرم در شکمش بالا و پایین می‌رفت.',
      'مامان گفت: «حالا تصور کن روی یک ابرِ سفید و نرم دراز کشیده‌ای. ابر تو را آهسته تاب می‌دهد. از این طرف به آن طرف… آرام… آرام.»',
      'پنبه ابر را حس کرد؛ نرم و گرم، مثل پتوی مامان. پلک‌هایش سنگین شد. صدای جیرجیرک‌ها مثل لالایی بود.',
      'کم‌کم پنبه به خواب رفت و در خواب، روی ابرها از میان ستاره‌ها گذشت. شب‌به‌خیر پنبه‌ی کوچولو.'] },
    { ico: '🐻', t: 'خرسِ مهربان و عسلِ شیرین', p: [
      'در جنگلی پر از درختِ بلند، خرسی بزرگ و مهربان به اسم خرسو زندگی می‌کرد. خرسو عاشقِ عسل بود، اما عاشقِ دوستانش هم بود.',
      'یک روز خرسو یک کوزهٔ بزرگ عسل پیدا کرد. او خیلی خوشحال شد. اما وقتی خواست بخورد، دید که سنجاب کوچولو گرسنه است و خرگوش هم غمگین.',
      'خرسو فکر کرد و گفت: «عسل وقتی خوشمزه‌تر است که با دوستان بخوریمش.» او همه را دعوت کرد.',
      'همه دور هم روی علف‌های نرم نشستند. آفتابِ ملایمِ عصر روی برگ‌ها می‌تابید و پروانه‌ها بالای سرشان می‌رقصیدند.',
      'سنجاب خندید، خرگوش خندید و خرسو از همه بلندتر خندید. هر لقمه عسل با خنده شیرین‌تر می‌شد.',
      'وقتی خورشید غروب کرد، همه با شکم‌های پر و دل‌های گرم به خانه برگشتند. خرسو فهمید که بزرگ‌ترین شیرینی دنیا، با هم بودن است. شب‌ات شیرین.'] },
    { ico: '🦉', t: 'جغدِ دانا و شبِ آرام', p: [
      'بالای یک درخت کهنسال، جغدی پیر و مهربان زندگی می‌کرد. بچه‌های جنگل شب‌ها پیشش می‌رفتند تا از او چیز یاد بگیرند.',
      'آن شب جوجه‌گنجشکی پرسید: «جغد دانا، چرا شب این‌قدر ساکت است؟» جغد گفت: «چون شب می‌خواهد همه استراحت کنند. حتی باد هم آهسته‌تر می‌وزد.»',
      'جغد از او خواست چشم‌هایش را ببندد و فقط گوش کند. «صدای برگ‌ها را می‌شنوی؟ شُرشُرِ دور و آهستهٔ آب چطور؟»',
      'جوجه‌گنجشک گوش داد. صدای برگ‌ها مثل نجوا بود و آب مثل لالایی می‌خواند.',
      'جغد گفت: «وقتی دلت شلوغ شد، فقط گوش بده. دنیا همیشه یک لالایی برایت دارد.»',
      'جوجه‌گنجشک زیر بالِ گرمِ جغد خوابش برد و جغد تا صبح مراقبش بود. شب‌به‌خیر، کوچولوی خوب.'] },
    { ico: '🐠', t: 'ماهیِ رنگین‌کمانی', p: [
      'در اعماقِ دریای آبی، ماهی کوچکی بود به اسم رنگی که فلس‌هایش مثل رنگین‌کمان می‌درخشید. اما رنگی خجالتی بود و می‌ترسید با بقیه حرف بزند.',
      'یک روز ماهیِ کوچکی که راهش را گم کرده بود گریه می‌کرد. رنگی دلش سوخت. با اینکه خجالت می‌کشید، جلو رفت و گفت: «سلام، می‌توانم کمکت کنم؟»',
      'ماهی کوچک خوشحال شد. رنگی با فلس‌های درخشانش مثل یک چراغ جلوی او می‌رفت و راه را روشن می‌کرد.',
      'آنها از میان جنگلِ جلبک‌ها، از کنارِ صدف‌های خوابیده و از زیرِ نورِ مهتاب گذشتند. آب مثل یک پتوی نرم آنها را بغل کرده بود.',
      'وقتی ماهی کوچک به خانه‌اش رسید، همه از رنگی تشکر کردند. رنگی فهمید که خجالت او را کوچک نمی‌کند؛ مهربانی او را بزرگ می‌کند.',
      'آن شب رنگی در میان جلبک‌های نرم خوابید و دریا برایش لالایی خواند. شب‌ات پر از رنگ.'] },
    { ico: '☁️', t: 'ابرِ کوچولو که باران نداشت', p: [
      'ابرِ کوچولو در آسمان می‌گشت و غمگین بود. بقیهٔ ابرها باران داشتند، اما او فقط کمی پنبه‌ای سفید بود.',
      'پایین، در یک باغِ خشک، یک گلِ کوچک سرش را پایین انداخته بود. ابر نزدیک رفت و گفت: «ببخش، من باران ندارم.»',
      'گل لبخند زد: «اشکالی ندارد. سایهٔ تو خنک است و من از آن خوشحالم.» ابر تعجب کرد. او نمی‌دانست که سایه‌اش برای گل چه‌قدر خوب است.',
      'ابر آهسته بالای گل ایستاد. نسیمی خنک وزید و گل سرش را بالا آورد.',
      'کمی بعد، ابرِ بزرگ و پر از بارانی رسید و باران ملایمی بارید. حالا گل هم سایه داشت، هم آب.',
      'ابرِ کوچولو فهمید که هر کس برای چیزی خوب است. او آرام در آسمان شناور شد و شب فرارسید. شب‌به‌خیر، ابرِ مهربان.'] },
    { ico: '🌳', t: 'درخت کوچکِ شجاع', p: [
      'در کنار یک رود، درخت بیدِ کوچکی روییده بود. او می‌ترسید که باد بیاید و شاخه‌هایش را بشکند.',
      'درخت کهنسالی که آن نزدیکی بود به او گفت: «ببین، من هم از باد می‌ترسیدم. اما یاد گرفتم که با باد برقصم، نه اینکه با او بجنگم.»',
      'وقتی نسیمی آمد، درخت کوچولو تکانی خورد و شاخه‌هایش مثل موهای نرم در هوا رقصیدند. کمی ترس برداشت و کمی شاد شد.',
      'پرندگان آمدند و روی شاخه‌هایش آواز خواندند. رود هم برایش آهنگ می‌زد.',
      'سال‌ها گذشت و بید کوچولو بزرگ و محکم شد. او حالا به درختان کوچک می‌گفت: «نترسید، با باد برقصید.»',
      'در آن غروبِ طلایی، همه‌چیز آرام بود و شاخه‌ها آهسته تکان می‌خوردند. شب‌ات آرام، بیدِ مهربان.'] },
    { ico: '🦋', t: 'پروانه و گلِ خوابیده', p: [
      'پروانهٔ کوچولویی به اسم بالی هر روز در باغ می‌چرخید. او عاشقِ گل‌ها بود، اما یک گلِ سرخ همیشه خواب بود.',
      'بالی پرسید: «گلِ سرخ، چرا بیدار نمی‌شوی؟» گل با صدایی ملایم گفت: «من در انتظارِ آفتابم. وقتی آفتاب بیاید، گلبرگ‌هایم باز می‌شوند.»',
      'بالی کنار گل نشست و منتظر ماند. آهسته آهسته آسمان صورتی و بعد طلایی شد.',
      'اولین پرتو آفتاب رسید و گل سرخ، گلبرگ به گلبرگ، باز شد. بوی خوشی در باغ پیچید.',
      'بالی فهمید که بعضی چیزهای زیبا فقط با صبر پیدا می‌شوند. او روی گل نشست و هر دو آفتاب را تماشا کردند.',
      'وقتی شب شد، بالی زیر یک برگ بزرگ خوابید و گل هم سرش را خم کرد. شب‌به‌خیر، دوستانِ باغ.'] },
    { ico: '🚀', t: 'سفر به ماهِ نرم', p: [
      'دخترکی به اسم مهتاب با موشکِ کاغذی‌اش به آسمان رفت. موشک مثل یک پر، سبک و آرام بالا رفت.',
      'او از کنارِ ابرها گذشت و صدایشان را شنید که زیر لب لالایی می‌خواندند. ستاره‌ها مثل چراغ‌های کوچک راه را نشان می‌دادند.',
      'مهتاب به ماه رسید. ماه از جنسِ پنبه و شیر بود و وقتی رویش پا می‌گذاشتی، مثل یک بالشِ بزرگ فرو می‌رفت.',
      'خرگوشِ ماه با یک فنجان شیرِ گرم به او خوش‌آمد گفت. مهتاب جرعه‌جرعه نوشید و گرما در تنش پخش شد.',
      'او روی ماهِ نرم دراز کشید، به زمینِ آبی و کوچک نگاه کرد و لبخند زد. همه چیز آرام بود.',
      'پلک‌هایش سنگین شد و ماه او را مثل یک گهواره تکان داد. در خواب، مهتاب به خانه برگشت. شب‌ات پر از ستاره، مهتاب جان.'] },
    { ico: '🐘', t: 'فیلِ کوچولو و بارانِ تابستان', p: [
      'فیل کوچولویی به اسم فیلو در دشتی پهناور زندگی می‌کرد. آن روز هوا خیلی گرم بود و همه خسته بودند.',
      'ناگهان ابری آمد و قطره‌های بزرگِ باران بارید. فیلو خرطومش را بالا برد و آب را مثل یک فواره به اطراف پاشید.',
      'دوستانش، زرافه و گورخر و میمون، هم آمدند. همه زیر باران بازی کردند و خندیدند.',
      'بعد از باران، رنگین‌کمانی بزرگ در آسمان پیدا شد. همه ساکت شدند و تماشایش کردند.',
      'هوا خنک و خاک بوی خوبی گرفته بود. فیلو با شکم پر از خنده کنار مادرش خوابید.',
      'مادرش با خرطوم نرمش او را نوازش کرد و آهسته گفت: «شب‌به‌خیر، عزیزِ دلم.»'] },
    { ico: '🏡', t: 'خانهٔ کوچکِ میانِ جنگل', p: [
      'در دلِ یک جنگل سبز، خانهٔ چوبیِ کوچکی بود با پنجره‌هایی گرد. در آن خانه، پیرزنی مهربان و گربه‌اش زندگی می‌کردند.',
      'هر شب پیرزن یک چای گرم می‌ریخت و کنارِ پنجره می‌نشست. گربه روی پایش می‌خوابید و خُرخُر می‌کرد.',
      'بیرون، برف آرام می‌بارید. دانه‌های برف مثل پَرهای سفید روی بام می‌نشستند.',
      'در بخاری، آتش آهسته می‌سوخت و صدای چِرچِر چوب مثل آهنگی ملایم بود.',
      'پیرزن برای گربه قصه‌ای می‌گفت دربارهٔ جنگل و بهار که می‌آید. گربه چشم‌هایش را بست.',
      'کمی بعد هر دو خوابشان برد؛ گرم و آسوده در خانهٔ کوچکِ میانِ جنگل. شب‌به‌خیر.'] },
  ];

  let ov = null, cur = 0, idx = 0, playing = false, tmr = 0, sleepAt = 0, amb = null, rate = 0.8, ambOn = true, gen = 0;
  const NA = () => (window.AndroidApp && AndroidApp.ttsReady ? AndroidApp : null);
  const nst = () => { try { return NA() ? NA().ttsReady() : null; } catch (e) { return null; } };
  window.__ttsDone = (id, ok) => { if (id === 's' + gen && playing) { if (ok) { idx++; const my = gen; setTimeout(() => { if (my === gen && playing) speakPara(); }, 900); } else { playing = false; ambStop(); paint('خواندن با خطا مواجه شد.'); } } };
  let au = null, auOk = true, robotOn = false, rec = {}, mr = null, recIdx = -1;
  const idb = () => new Promise((ok, no) => { const r = indexedDB.open('storyrec', 2); r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('r')) d.createObjectStore('r'); if (!d.objectStoreNames.contains('u')) d.createObjectStore('u', { keyPath: 'id' }); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const dbOp = async (mode, f, st = 'r') => { const d = await idb(); return new Promise((ok, no) => { const t = d.transaction(st, mode), q = f(t.objectStore(st)); t.oncomplete = () => ok(q && q.result); t.onerror = () => no(t.error); }); };
  const loadRecs = async () => { rec = {}; const c = cur; for (let i = 0; i < ST[c].p.length; i++) { try { const b = await dbOp('readonly', (o) => o.get('s' + c + '_' + i)); if (b && c === cur) rec[i] = URL.createObjectURL(b); } catch (e) { /* ignore */ } } paint(); };
  async function recToggle(i) {
    if (mr) { mr.stop(); return; }
    pause(); let st;
    try { st = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { return paint('اجازهٔ میکروفن داده نشد.'); }
    const ch = []; const c = cur; mr = new MediaRecorder(st); recIdx = i;
    mr.ondataavailable = (e) => { if (e.data && e.data.size) ch.push(e.data); };
    mr.onstop = async () => { st.getTracks().forEach((t) => t.stop()); const b = new Blob(ch, { type: mr.mimeType || 'audio/webm' }); mr = null; recIdx = -1; if (b.size > 1500) { try { await dbOp('readwrite', (o) => o.put(b, 's' + c + '_' + i)); if (rec[i]) URL.revokeObjectURL(rec[i]); rec[i] = URL.createObjectURL(b); } catch (e) { /* ignore */ } } paint(); };
    mr.start(); paint();
  }
  async function recDel(i) { try { await dbOp('readwrite', (o) => o.delete('s' + cur + '_' + i)); } catch (e) { /* ignore */ } delete rec[i]; paint(); }
  const auRate = () => (rate <= 0.7 ? 0.88 : rate < 0.9 ? 1 : 1.15);
  const syn = () => window.speechSynthesis;
  const voice = () => { try { const v = syn().getVoices(); return v.find((x) => /^fa/i.test(x.lang)) || v.find((x) => /persian|farsi|فارسی/i.test(x.name)) || null; } catch (e) { return null; } };

  function ambStart() {
    if (!ambOn || amb) return; try {
      const A = window.AudioContext || window.webkitAudioContext, c = new A(), g = c.createGain(); g.gain.value = 0; g.connect(c.destination); g.gain.linearRampToValueAtTime(0.05, c.currentTime + 3);
      const oscs = [174.6, 220, 261.6, 329.6].map((f, i) => { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 0.08 + i * 0.03; lg.gain.value = 0.35; l.connect(lg); lg.connect(g.gain); const og = c.createGain(); og.gain.value = 0.25; o.connect(og); og.connect(g); o.start(); l.start(); return [o, l]; });
      amb = { c, g, oscs };
    } catch (e) { amb = null; }
  }
  function ambStop() { if (!amb) return; const a = amb; amb = null; try { a.g.gain.linearRampToValueAtTime(0, a.c.currentTime + 1); setTimeout(() => { try { a.oscs.flat().forEach((o) => o.stop()); a.c.close(); } catch (e) { /* ignore */ } }, 1200); } catch (e) { /* ignore */ } }

  function stop() { gen++; playing = false; try { if (au) au.pause(); } catch (e) { /* ignore */ } try { if (NA()) NA().ttsStop(); else syn().cancel(); } catch (e) { /* ignore */ } ambStop(); clearInterval(tmr); }
  function speakPara() {
    const my = ++gen; if (!playing) return; const s = ST[cur]; if (idx >= s.p.length) { playing = false; ambStop(); paint(); return; }
    paint();
    if (rec[idx]) {
      if (!au) au = new Audio();
      au.onended = () => { if (my !== gen || !playing) return; idx++; setTimeout(() => { if (my === gen && playing) speakPara(); }, 1000); };
      au.onerror = () => { if (my !== gen) return; idx++; speakPara(); };
      au.src = rec[idx]; au.playbackRate = 1; const pr0 = au.play(); if (pr0 && pr0.catch) pr0.catch(() => { if (my === gen) { playing = false; ambStop(); paint('پخش شروع نشد.'); } });
      return;
    }
    if (!robotOn) { const any = Object.keys(rec).length; if (!any) { playing = false; ambStop(); paint('این قصه هنوز با صدای خودت ضبط نشده. کنار هر پاراگراف دکمهٔ 🎙️ را بزن و بخوان، یا «صدای رباتی» را روشن کن.'); return; } setTimeout(() => { if (my === gen && playing) { idx++; speakPara(); } }, 1500 + ST[cur].p[idx].length * 45); return; }
    if (auOk) {
      if (!au) au = new Audio();
      au.onended = () => { if (my !== gen || !playing) return; idx++; setTimeout(() => { if (my === gen && playing) speakPara(); }, 800); };
      au.onerror = () => { if (my !== gen) return; auOk = false; speakPara(); };
      au.src = '/stories/s' + cur + '_' + idx + '.mp3'; au.playbackRate = auRate(); try { au.preservesPitch = true; } catch (e) { /* ignore */ }
      const pr = au.play(); if (pr && pr.catch) pr.catch(() => { if (my === gen && playing) { auOk = false; speakPara(); } });
      return;
    }
    const na = NA();
    if (na) { const st0 = nst(); if (st0 === 'wait') { setTimeout(() => { if (my === gen && playing) speakPara(); }, 700); return; } if (st0 !== 'ok') { playing = false; ambStop(); paint(st0 === 'nolang' ? 'صدای فارسی روی گوشی نصب نیست. دکمهٔ «نصب صدای فارسی» را بزن.' : 'موتور خواندن متن در این گوشی فعال نیست.'); return; } if (!na.ttsSpeak(s.p[idx], rate, 's' + my)) { playing = false; ambStop(); paint('خواندن شروع نشد.'); } return; }
    try {
      syn().cancel(); const u = new SpeechSynthesisUtterance(s.p[idx]); const v = voice(); if (v) u.voice = v; u.lang = v ? v.lang : 'fa-IR'; u.rate = rate; u.pitch = 0.95; u.volume = 1;
      u.onend = () => { if (my !== gen || !playing) return; idx++; setTimeout(() => { if (my === gen && playing) speakPara(); }, 900); };
      u.onerror = () => { if (my !== gen) return; playing = false; ambStop(); paint('نتوانستم با صدای دستگاه بخوانم؛ متن را می‌توانی خودت بخوانی.'); };
      syn().speak(u);
    } catch (e) { playing = false; paint('خواندنِ صوتی در این دستگاه ممکن نیست.'); }
  }
  function play() { if (!robotOn) { playing = true; if (idx >= ST[cur].p.length) idx = 0; ambStart(); return speakPara(); } if (auOk) { playing = true; if (idx >= ST[cur].p.length) idx = 0; ambStart(); return speakPara(); } if (NA()) { nst(); playing = true; if (idx >= ST[cur].p.length) idx = 0; ambStart(); return speakPara(); } if (!syn()) return paint('خواندنِ صوتی در این دستگاه پشتیبانی نمی‌شود.'); playing = true; if (idx >= ST[cur].p.length) idx = 0; ambStart(); speakPara(); }
  function pause() { gen++; playing = false; try { if (au) au.pause(); } catch (e) { /* ignore */ } try { if (NA()) NA().ttsStop(); else syn().cancel(); } catch (e) { /* ignore */ } ambStop(); paint(); }
  function go(d) { const was = playing; gen++; try { if (au) au.pause(); } catch (e) { /* ignore */ } try { if (NA()) NA().ttsStop(); else syn().cancel(); } catch (e) { /* ignore */ } idx = Math.max(0, Math.min(ST[cur].p.length - 1, idx + d)); if (was) { playing = true; speakPara(); } else paint(); }
  function setSleep(min) { sleepAt = min ? Date.now() + min * 60000 : 0; clearInterval(tmr); if (min) tmr = setInterval(() => { if (Date.now() >= sleepAt) { stop(); sleepAt = 0; paint('🌙 تایمر خواب تمام شد. شب‌به‌خیر!'); } else if (ov) { const t = ov.querySelector('.stsl'); if (t) t.textContent = '🌙 خاموشی تا ' + FA(Math.ceil((sleepAt - Date.now()) / 60000)) + ' دقیقهٔ دیگر'; } }, 5000); paint(); }

  function shell() {
    if (!ov) { ov = el('div'); ov.id = 'stv'; ov.style.cssText = 'position:fixed;inset:0;z-index:30;overflow-y:auto;color:#fff;background:linear-gradient(170deg,#0d1b2a,#1b2a49 55%,#3a2d5c);padding:14px 14px 40px;font-size:16px'; document.body.append(ov); }
    ov.hidden = false; return ov;
  }
  function head(title) { const h = el('div'); h.style.cssText = 'display:flex;align-items:center;gap:10px;margin-bottom:10px'; const b = el('button', '', '✕'); b.type = 'button'; b.style.cssText = 'font-size:20px;background:#ffffff1f;color:#fff;border:0;border-radius:12px;padding:6px 14px'; b.onclick = close; const t = el('b', '', title); t.style.cssText = 'font-size:19px;flex:1'; h.append(t, b); return h; }
  const hid = () => { try { return JSON.parse(localStorage.getItem('storyHide') || '[]'); } catch (e) { return []; } };
  const setHid = (a) => { try { localStorage.setItem('storyHide', JSON.stringify(a)); } catch (e) { /* ignore */ } };
  const withDel = (o, b, fn) => { const w = el('div'); w.style.cssText = 'display:flex;gap:6px;align-items:stretch;margin:7px 0'; b.style.margin = '0'; b.style.flex = '1'; const d = el('button', '', '🗑️'); d.type = 'button'; d.setAttribute('aria-label', 'حذف'); d.style.cssText = 'font-size:20px;border:1px solid #ffffff22;border-radius:16px;background:#7a2e2e;color:#fff;padding:0 14px'; d.onclick = fn; w.append(b, d); o.append(w); };
  async function list() {
    stop(); await loadU(); const o = shell(); o.replaceChildren(head('🌙 قصه‌های صوتی کودکان (۶ تا ۹ سال)'));
    const n = el('div', '', 'قصه‌های آرام و کوتاه برای قبل از خواب. بهترین صدا برای بچه‌ها صدای مادر و پدر است: داخل هر قصه کنار هر پاراگراف دکمهٔ 🎙️ را بزن و با صدای خودت بخوان؛ بعد با ▶️ پخش می‌شود. موسیقی ملایم و تایمر خواب هم هست.'); n.style.cssText = 'opacity:.8;font-size:14px;line-height:1.8;margin-bottom:10px'; o.append(n);
    const HID = hid(); ST.forEach((s, i) => { if (HID.includes(i)) return; const b = el('button'); b.type = 'button'; b.style.cssText = 'display:flex;gap:12px;align-items:center;width:100%;text-align:right;font:inherit;color:#fff;background:#ffffff14;border:1px solid #ffffff22;border-radius:16px;padding:14px;margin:7px 0'; const ic = el('span', '', s.ico); ic.style.fontSize = '30px'; const tx = el('span', '', s.t); tx.style.flex = '1'; const mn = el('small', '', '≈ ' + FA(Math.max(2, Math.round(s.p.join(' ').split(/\s+/).length / 110))) + ' دقیقه'); mn.style.opacity = '.7'; b.append(ic, tx, mn); b.onclick = () => open(i); withDel(o, b, async () => { if (!window.confirm('«' + s.t + '» از فهرست حذف شود؟ (بعداً می‌توانی برگردانی)')) return; setHid([...hid(), i]); for (let k = 0; k < s.p.length; k++) { try { await dbOp('readwrite', (st) => st.delete('s' + i + '_' + k)); } catch (e) { /* ignore */ } } list(); }); });
    const h2 = el('div', '', '📚 قصه‌های من'); h2.style.cssText = 'font-size:17px;font-weight:bold;margin:18px 0 6px'; o.append(h2);
    ulist.forEach((u) => { const b = el('button'); b.type = 'button'; b.style.cssText = 'display:flex;gap:12px;align-items:center;width:100%;text-align:right;font:inherit;color:#fff;background:#ffffff14;border:1px solid #ffffff22;border-radius:16px;padding:14px;margin:7px 0'; const ic = el('span', '', u.ico); ic.style.fontSize = '30px'; const tx = el('span', '', u.title); tx.style.flex = '1'; const k = el('small', '', u.kind === 'video' ? '🎬 ویدیو' : u.kind === 'audio' ? (u.text ? '🎧 صوت + متن' : '🎧 صوتی') : '📝 متن'); k.style.opacity = '.7'; b.append(ic, tx, k); b.onclick = () => openUser(u.id); withDel(o, b, async () => { if (!window.confirm('«' + u.title + '» حذف شود؟')) return; try { await dbOp('readwrite', (st) => st.delete(u.id), 'u'); } catch (e) { /* ignore */ } list(); }); });
    if (HID.length) o.append(btn0('♻️ برگرداندن قصه‌های حذف‌شده (' + FA(HID.length) + ')', () => { setHid([]); list(); }));
    o.append(btn0('➕ افزودن قصهٔ خودم (صوتی، صوتی+متن یا ویدیو)', addForm, '#7c5cff')); o.dataset.m = 'l';
  }
  /* ---------- قصه‌های خودت (صوتی / صوتی+متن / ویدیو) ---------- */
  let ulist = [], uurl = null;
  const loadU = async () => { try { ulist = (await dbOp('readonly', (o) => o.getAll(), 'u')) || []; } catch (e) { ulist = []; } ulist.sort((a, b) => b.ts - a.ts); };
  const btn0 = (x, f, bg) => { const b = el('button', '', x); b.type = 'button'; b.style.cssText = 'font:inherit;color:#fff;border:0;border-radius:14px;padding:10px 18px;margin:6px 4px;background:' + (bg || '#ffffff24'); b.onclick = f; return b; };
  function addForm() {
    stop(); const o = shell(); o.dataset.m = 'a'; o.replaceChildren(head('➕ افزودن قصه'));
    const inp = (ph) => { const i = el('input'); i.placeholder = ph; i.style.cssText = 'width:100%;box-sizing:border-box;font:inherit;font-size:17px;padding:12px;margin:6px 0;border-radius:12px;border:1px solid #ffffff44;background:#0004;color:#fff'; return i; };
    const lab = (t) => { const d = el('div', '', t); d.style.cssText = 'font-size:14px;opacity:.85;margin-top:10px'; return d; };
    const ti = inp('نام قصه'), ic = inp('یک ایموجی (مثلاً 🐻)'); ic.value = '📖'; ic.style.width = '80px';
    const f1 = el('input'); f1.type = 'file'; f1.accept = 'audio/*,video/*'; f1.style.cssText = 'width:100%;margin:6px 0;color:#fff';
    const f2 = el('input'); f2.type = 'file'; f2.accept = '.txt,text/plain'; f2.style.cssText = 'width:100%;margin:6px 0;color:#fff';
    const ta = el('textarea'); ta.placeholder = 'یا متن قصه را اینجا بچسبان (اختیاری)'; ta.rows = 5; ta.style.cssText = 'width:100%;box-sizing:border-box;font:inherit;font-size:16px;padding:12px;border-radius:12px;border:1px solid #ffffff44;background:#0004;color:#fff';
    const msg = el('div'); msg.style.cssText = 'margin-top:8px;font-size:14px;color:#ffd27a';
    o.append(lab('نام قصه'), ti, lab('آیکون'), ic, lab('فایل صوتی یا ویدیوی قصه (اختیاری اگر فقط متن می‌خواهی)'), f1, lab('فایل متنی قصه (txt) — اختیاری'), f2, ta, msg);
    o.append(btn0('💾 ذخیره', async () => {
      const t = ti.value.trim(); if (!t) return (msg.textContent = 'اسم قصه را بنویس.');
      const m = f1.files[0]; let text = ta.value.trim(); if (f2.files[0]) { try { text = (await f2.files[0].text()).trim(); } catch (e) { /* ignore */ } }
      if (!m && !text) return (msg.textContent = 'یک فایل صوتی/ویدیویی یا متن بده.');
      if (m && m.size > 400 * 1048576) return (msg.textContent = 'فایل بیشتر از ۴۰۰ مگابایت است.');
      const kind = m ? (m.type.startsWith('video') ? 'video' : 'audio') : 'text';
      try { await dbOp('readwrite', (st) => st.put({ id: 'u' + Date.now(), title: t.slice(0, 80), ico: (ic.value.trim() || '📖').slice(0, 4), kind, blob: m || null, mime: m ? m.type : '', text: text.slice(0, 40000), ts: Date.now() }), 'u'); } catch (e) { return (msg.textContent = 'ذخیره نشد (جای گوشی کم است؟).'); }
      list();
    }, '#7c5cff'), btn0('انصراف', () => list()));
  }
  async function openUser(id) {
    stop(); const u = ulist.find((x) => x.id === id); if (!u) return; const o = shell(); o.dataset.m = 'u'; o.replaceChildren(head(u.ico + ' ' + u.title));
    if (uurl) { URL.revokeObjectURL(uurl); uurl = null; }
    if (u.blob) { uurl = URL.createObjectURL(u.blob); const m = el(u.kind === 'video' ? 'video' : 'audio'); m.src = uurl; m.controls = true; m.setAttribute('playsinline', ''); m.style.cssText = 'width:100%;border-radius:14px;margin:10px 0;background:#000'; if (u.kind === 'video') m.style.maxHeight = '55vh'; o.append(m); }
    if (u.text) { const t = el('div', '', u.text); t.style.cssText = 'white-space:pre-wrap;font-size:19px;line-height:2.1;padding:6px 4px'; o.append(t); }
    o.append(btn0('📤 ارسال برای دیگران', () => shareUser(u), '#2f6f5e'), btn0('👥 پخش همزمان با یک نفر', () => XT15.fromStory(u), '#2f6f9e'), btn0('📚 قصه‌های دیگر', () => { if (uurl) { URL.revokeObjectURL(uurl); uurl = null; } list(); }), btn0('🗑️ حذف این قصه', async () => { if (!window.confirm('این قصه حذف شود؟')) return; try { await dbOp('readwrite', (st) => st.delete(id), 'u'); } catch (e) { /* ignore */ } list(); }, '#7a2e2e'));
  }
  /* ---------- اشتراک قصه با بقیه ---------- */
  const cleanSty = (x) => { if (!x || typeof x !== 'object') return null; const t = String(x.title || '').trim().slice(0, 80); if (!t) return null; return { title: t, ico: String(x.ico || '📖').slice(0, 4), kind: ['audio', 'video', 'text'].includes(x.kind) ? x.kind : 'audio', text: String(x.text || '').slice(0, 8000) }; };
  const inFields = (body, m) => { const y = cleanSty(body.sty); if (y) m.sty = y; };
  const outFields = (body, full, m) => { const y = cleanSty(body.sty); if (y) { m.sty = y; full.sty = y; } };
  async function saveFromMsg(m, title) {
    const y = m.sty || { title, ico: '📖', kind: 'audio', text: '' }; let blob = null, mime = '';
    if (m.f) { try { blob = await loadFile(m); mime = m.f.mime || blob.type || ''; } catch (e) { return toast('فایل در دسترس نیست'); } }
    const kind = m.f ? ((m.f.kind === 'video' || /^video/.test(mime)) ? 'video' : 'audio') : 'text';
    try { await dbOp('readwrite', (st) => st.put({ id: 'r' + m.id, title: y.title, ico: y.ico, kind, blob, mime, text: y.text || '', ts: Date.now() }), 'u'); toast('✅ به قصه‌های تو اضافه شد'); } catch (e) { toast('ذخیره نشد (جای گوشی کم است؟)'); }
  }
  function btn(m) {
    if (!m.sty) return null; const b = el('button', '', '🌙 افزودن «' + m.sty.title + '» به قصه‌های من'); b.type = 'button'; b.className = 'dlbtn'; b.style.cssText = 'display:block;margin:6px 0 2px;font:inherit;font-size:14px;border-radius:12px;border:1px solid #8886;padding:6px 12px;background:#7c5cff;color:#fff'; b.onclick = (e) => { e.stopPropagation(); saveFromMsg(m); }; return b;
  }
  function menuItems(m, items) {
    if (m.sty || !m.f || !['audio', 'voice', 'video'].includes(m.f.kind)) return;
    items.push({ label: '🌙 افزودن به قصه‌های من', fn: async () => { const t = await ask('نام قصه', { input: true, ok: 'افزودن' }); if (t && String(t).trim()) saveFromMsg(m, String(t).trim().slice(0, 80)); } });
  }
  async function addBlob(title, ico, kind, blob, mime) { await dbOp('readwrite', (st) => st.put({ id: 'c' + Date.now(), title, ico, kind, blob, mime, text: '', ts: Date.now() }), 'u'); }
  async function shareUser(u) {
    const list = S.contacts.filter((c) => !isBot(c.name) && !c.left && (!c.channel || c.admin === S.me)).sort((a, b) => b.ts - a.ts).slice(0, 40);
    if (!list.length) return toast('گفتگویی برای ارسال نیست');
    if (u.blob && u.blob.size > 38 * 1048576) return toast('حداکثر حجم ارسال ۴۰ مگابایت است؛ این قصه بزرگ‌تر است');
    XT3M.pick('📤 ارسال قصه به…', list, async (keys) => {
      const sty = { title: u.title, ico: u.ico, kind: u.kind, text: u.text || '' };
      for (const k of keys) {
        if (u.blob) { const ext = (u.mime.split('/')[1] || 'bin').split(';')[0].replace('mpeg', 'mp3'); await sendFile(new File([u.blob], u.title.replace(/[^\p{L}\p{N} _-]/gu, '') + '.' + ext, { type: u.mime }), { key: k, sty }); } else await sendMessage(k, { t: '🌙 ' + u.title + '\n\n' + (u.text || '').slice(0, 2000), sty }, {});
      }
      toast('قصه فرستاده شد');
    });
  }
  function paint(note) {
    if (!ov || ov.dataset.m !== 'p') return; const s = ST[cur], o = ov; o.replaceChildren(head(s.ico + ' ' + s.t));
    const box = el('div'); box.style.cssText = 'font-size:19px;line-height:2.1;padding:6px 2px'; s.p.forEach((t, i) => { const p = el('p', '', t); p.style.cssText = 'margin:8px 0;padding:8px 10px;border-radius:12px;transition:background .4s;' + (i === idx ? 'background:#ffffff26' : 'opacity:.65'); p.onclick = () => { const was = playing; gen++; try { if (au) au.pause(); } catch (e) { /* ignore */ } try { if (NA()) NA().ttsStop(); else syn().cancel(); } catch (e) { /* ignore */ } idx = i; if (was) { playing = true; speakPara(); } else paint(); }; box.append(p); const rw = el('div'); rw.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;font-size:14px;margin:-2px 6px 6px'; const sb = (x, f) => { const b = el('button', '', x); b.type = 'button'; b.style.cssText = 'font:inherit;border:1px solid #ffffff33;border-radius:14px;padding:3px 10px;color:#fff;background:#ffffff14'; b.onclick = (e) => { e.stopPropagation(); f(); }; return b; }; if (recIdx === i) { const r = sb('⏹ توقف ضبط', () => recToggle(i)); r.style.background = '#c0392b'; rw.append(r); } else { rw.append(sb(rec[i] ? '🎙️ ضبط دوباره' : '🎙️ ضبط با صدای من', () => recToggle(i))); if (rec[i]) rw.append(sb('🗑️', () => recDel(i)), el('span', '', '✅')); } box.append(rw); }); o.append(box);
    const ctl = el('div'); ctl.style.cssText = 'display:flex;gap:10px;justify-content:center;margin:12px 0'; const mk = (x, f, big) => { const b = el('button', '', x); b.type = 'button'; b.style.cssText = 'font-size:' + (big ? 30 : 22) + 'px;min-width:' + (big ? 74 : 54) + 'px;min-height:54px;border-radius:30px;border:0;background:' + (big ? '#7c5cff' : '#ffffff22') + ';color:#fff'; b.onclick = f; return b; };
    ctl.append(mk('⏮', () => go(-1)), mk(playing ? '⏸' : '▶️', () => (playing ? pause() : play()), true), mk('⏭', () => go(1))); o.append(ctl);
    const opt = el('div'); opt.style.cssText = 'display:flex;gap:8px;justify-content:center;flex-wrap:wrap;font-size:14px'; const chip = (x, on, f) => { const b = el('button', '', x); b.type = 'button'; b.style.cssText = 'font:inherit;border-radius:20px;border:1px solid #ffffff33;padding:6px 12px;color:#fff;background:' + (on ? '#7c5cff' : '#ffffff14'); b.onclick = f; return b; };
    opt.append(chip(robotOn ? '🤖 صدای رباتی روشن' : '🤖 صدای رباتی خاموش', robotOn, () => { robotOn = !robotOn; paint(); }), chip('🐌 خیلی آهسته', rate <= 0.7, () => { rate = 0.7; paint(); }), chip('🙂 آهسته', rate > 0.7 && rate < 0.9, () => { rate = 0.8; paint(); }), chip('🚶 عادی', rate >= 0.9, () => { rate = 1; paint(); }), chip(ambOn ? '🎵 موسیقی روشن' : '🔇 موسیقی خاموش', ambOn, () => { ambOn = !ambOn; if (!ambOn) ambStop(); else if (playing) ambStart(); paint(); })); o.append(opt);
    const sl = el('div'); sl.style.cssText = 'display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:10px;font-size:14px'; [0, 10, 20, 30].forEach((m) => sl.append(chip(m ? '🌙 ' + FA(m) + ' دقیقه' : 'بدون تایمر', (m === 0 && !sleepAt) || (m && sleepAt && Math.abs((sleepAt - Date.now()) / 60000 - m) < 0.5), () => setSleep(m)))); o.append(sl);
    const st2 = el('div', 'stsl', sleepAt ? '🌙 تایمر خواب فعال است' : ''); st2.style.cssText = 'text-align:center;margin-top:8px;font-size:13px;opacity:.8'; o.append(st2);
    const nx = el('button', '', '📚 قصه‌های دیگر'); nx.type = 'button'; nx.style.cssText = 'display:block;margin:14px auto 0;font:inherit;color:#fff;background:#ffffff1f;border:0;border-radius:14px;padding:10px 20px'; nx.onclick = () => { ov.dataset.m = 'l'; list(); ov.dataset.m = 'l'; }; o.append(nx);
    const nat = auOk ? null : nst(); if (nat === 'nolang' || nat === 'none') { const ib = el('button', '', '🔊 نصب صدای فارسی'); ib.type = 'button'; ib.style.cssText = 'display:block;margin:12px auto 0;font:inherit;color:#fff;background:#7c5cff;border:0;border-radius:14px;padding:10px 20px'; ib.onclick = () => AndroidApp.ttsInstall(); o.append(ib); }
    const warn = (auOk || NA() ? '' : !voice()) ? 'ℹ️ اگر صدا نیامد: در تنظیمات گوشی ← «تبدیل متن به گفتار» ← Google ← «نصب دادهٔ صوتی» زبان فارسی را اضافه کن. تا آن موقع می‌توانی متن را بخوانی.' : ''; const msg = note || warn; if (msg) { const w = el('div', '', msg); w.style.cssText = 'margin-top:12px;font-size:13px;line-height:1.8;opacity:.85;text-align:center'; o.append(w); }
  }
  function open(i) { stop(); cur = i; idx = 0; rec = {}; loadRecs(); shell().dataset.m = 'p'; paint(); try { syn().getVoices(); } catch (e) { /* ignore */ } }
  function menu() { shell().dataset.m = 'l'; list(); ov.dataset.m = 'l'; }
  function close() { stop(); sleepAt = 0; if (ov) ov.hidden = true; }
  const isOpen = () => !!ov && !ov.hidden;
  if (NA()) nst(); else if (window.speechSynthesis) try { speechSynthesis.getVoices(); } catch (e) { /* ignore */ }
  return { addBlob, btn, menuItems, inFields, outFields, menu, close, isOpen, stories: ST, _t: { open, play, pause, shareUser, saveFromMsg } };
})();
window.XTS = XTS;
