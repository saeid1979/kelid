/* ext3: منشی بعد از تماس بی‌پاسخ، خلاصه‌ساز تماس، حافظهٔ گفتگو، ضد اسکرین‌شات */
const XT3 = (() => {
  const hhmm = (ts) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const apiAI = async (prompt) => String((await api('/api/ai', { messages: [{ role: 'user', content: prompt }] })).reply || '').trim();

  /* ---------- ۱) منشی: تماس بی‌پاسخ ← پیام صوتی ---------- */
  async function afterMissed(peer, video) {
    if (!findC(peer) || call) return;
    const ok = await ask('پاسخ نداد', { msg: titleOf(peer) + ' تماس را برنداشت. یک پیام صوتی برایش بگذاری؟ (می‌تواند آن را به متن هم تبدیل کند)', ok: '🎙️ پیام صوتی' });
    if (!ok) return;
    await openChat(peer); document.body.classList.add('inroom');
    await startRec(); toast('صحبت کن؛ بعد دکمهٔ ارسال را بزن');
  }

  /* ---------- ۲) خلاصه‌ساز تماس ---------- */
  let CS = null;
  const SEG = 25000;
  function csStartRec(c) {
    const tracks = c.stream ? c.stream.getAudioTracks() : []; if (!tracks.length) return;
    const stream = new MediaStream([tracks[0].clone()]);
    const mt = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
    CS.stream = stream; CS.mt = mt; CS.active = false; const cs0 = CS;
    window.aiGate(2 * 3600e3, 'خلاصه‌ساز تماس، صدای تو را قطعه‌قطعه برای تبدیل به متن و سپس متن را برای خلاصه‌سازی به هوش مصنوعی می‌فرستد.').then((ok) => {
      if (CS !== cs0) return; if (!ok) { try { stream.getTracks().forEach((t) => t.stop()); } catch {} CS = null; return toast('خلاصه‌ساز تماس لغو شد'); }
      CS.active = true; csSeg(); toast('📝 خلاصه‌ساز تماس روشن شد');
    });
  }
  function csSeg() {
    if (!CS || !CS.active) return;
    let mr; try { mr = new MediaRecorder(CS.stream, CS.mt ? { mimeType: CS.mt } : {}); } catch { return; }
    const ch = [], t0 = Date.now(); CS.mr = mr;
    mr.ondataavailable = (e) => e.data && e.data.size && ch.push(e.data);
    mr.onstop = () => {
      const cs = CS; if (!cs) return;
      if (ch.length) { const type = (cs.mt || 'audio/webm').split(';')[0]; cs.pending++;
        XT.sttBlob(new Blob(ch, { type })).then((tx) => { if (tx) cs.lines.push({ t: t0, who: 'me', text: tx }); }).catch((e) => { cs.err = e.message; }).finally(() => { cs.pending--; }); }
      if (cs.active) csSeg();
    };
    mr.start(); clearTimeout(CS.tm); CS.tm = setTimeout(() => { try { mr.state === 'recording' && mr.stop(); } catch {} }, SEG);
  }
  async function csRequest() {
    if (!call || !call.t0) return toast('بعد از برقراری تماس می‌توانی روشن کنی');
    if (isGroup(call.peer)) return toast('فقط در تماس دو نفره');
    if (CS) return toast('خلاصه‌ساز همین حالا روشن است');
    CS = { id: call.id, peer: call.peer, init: true, lines: [], pending: 0, peerLines: null };
    await sendCtl(call.peer, { k: 'cs', a: 'req', id: call.id }); toast('منتظر موافقت ' + titleOf(call.peer) + '…');
  }
  async function csOnCtl(d, b) {
    const from = d.from, a = String(b.a || '');
    if (a === 'req') {
      if (!call || call.peer !== from || call.id !== b.id || CS) return sendCtl(from, { k: 'cs', a: 'rej', id: b.id });
      const ok = await ask('خلاصه‌ساز تماس', { msg: titleOf(from) + ' می‌خواهد از این تماس خلاصه بنویسد. صدای هر نفر فقط روی گوشی خودش به متن تبدیل می‌شود (با سرویس هوش مصنوعی گوگل) و در پایان فقط یک خلاصهٔ متنی در چت می‌ماند. موافقی؟', ok: 'موافقم' });
      if (!ok || !call || call.id !== b.id) return sendCtl(from, { k: 'cs', a: 'rej', id: b.id });
      CS = { id: b.id, peer: from, init: false, lines: [], pending: 0 }; csStartRec(call); sendCtl(from, { k: 'cs', a: 'acc', id: b.id });
    } else if (a === 'acc') {
      if (CS && CS.init && CS.id === b.id && call) csStartRec(call);
    } else if (a === 'rej') {
      if (CS && CS.init && !CS.active) { CS = null; toast('موافقت نشد'); }
    } else if (a === 'tr') {
      if (CS && CS.init && CS.id === b.id) CS.peerLines = Array.isArray(b.lines) ? b.lines.slice(0, 200).map((l) => ({ t: +l.t || 0, who: 'peer', text: String(l.text || '').slice(0, 2000) })) : [];
    }
  }
  async function onCallEnd(c) {
    const cs = CS; if (!cs || cs.id !== c.id) return; CS = null;
    cs.active = false; clearTimeout(cs.tm); try { cs.mr && cs.mr.state === 'recording' && cs.mr.stop(); } catch {}
    CS_fin(cs, c);
  }
  async function CS_fin(cs, c) {
    for (let i = 0; i < 90 && cs.pending > 0; i++) await new Promise((r) => setTimeout(r, 500));
    try { cs.stream && cs.stream.getTracks().forEach((t) => t.stop()); } catch {}
    const mine = cs.lines.sort((x, y) => x.t - y.t);
    if (!cs.init) { await sendCtl(cs.peer, { k: 'cs', a: 'tr', id: cs.id, lines: mine.map((l) => ({ t: l.t, text: l.text })) }); return; }
    cs.waiting = true; CS = cs;
    for (let i = 0; i < 100 && cs.peerLines === null; i++) await new Promise((r) => setTimeout(r, 500));
    CS = null;
    const all = [...mine, ...(cs.peerLines || [])].sort((x, y) => x.t - y.t);
    if (!all.length) return toast('گفتاری برای خلاصه پیدا نشد' + (cs.err ? ' (' + cs.err + ')' : ''));
    const me = S.me, pe = titleOf(cs.peer);
    const txt = all.map((l) => (l.who === 'me' ? me : pe) + ': ' + l.text).join('\n').slice(0, 16000);
    toast('در حال نوشتن خلاصهٔ تماس…');
    try {
      const sum = await apiAI('این متن پیاده‌شدهٔ یک تماس تلفنی بین دو نفر است (ممکن است ناقص باشد). یک خلاصهٔ کوتاه و مفید به فارسی بنویس: موضوعات اصلی، تصمیم‌ها، و کارهایی که باید انجام شود (اگر بود). چیزی از خودت اضافه نکن.\n\n' + txt);
      await sendMessage(cs.peer, { t: '📝 خلاصهٔ تماس (هوش مصنوعی)\n' + sum });
    } catch (e) { toast('خلاصه‌سازی ناموفق بود: ' + (e.message || '')); }
  }

  /* ---------- ۳) حافظهٔ گفتگو ---------- */
  async function memoryAsk(key) {
    if (!(await kvGet('memOk'))) {
      if (!(await ask('حافظهٔ گفتگو', { msg: 'برای پاسخ، متن‌های اخیر همین گفتگو به سرویس هوش مصنوعی فرستاده می‌شود و از حالت کامل‌خصوصی خارج می‌شود. ادامه می‌دهی؟', ok: 'موافقم' }))) return;
      await kvSet('memOk', true);
    }
    const q = await ask('از تاریخچهٔ این گفتگو بپرس', { input: true, placeholder: 'مثلاً: آدرس را کی فرستاد؟', ok: 'بپرس' }); if (!q) return;
    const arr = await loadChat(key); const lines = []; let n = 0;
    for (let i = arr.length - 1; i >= 0 && n < 22000; i--) {
      const m = arr[i]; const t = (m.t || m.tr || (m.f && m.f.name ? '[فایل] ' + m.f.name : '') || '').toString(); if (!t || m.sys) continue;
      const l = '[' + new Date(m.ts).toLocaleString('fa-IR', { dateStyle: 'short', timeStyle: 'short' }) + '] ' + (m.me ? 'من' : m.from || titleOf(key)) + ': ' + t.slice(0, 400); lines.unshift(l); n += l.length;
    }
    if (!lines.length) return toast('پیامی در این گفتگو نیست');
    toast('در حال جستجو در تاریخچه…');
    try {
      const r = await apiAI('تاریخچهٔ یک گفتگوی چت در زیر آمده است. فقط بر اساس همین تاریخچه به پرسش پاسخ بده و در صورت امکان زمان پیام را بگو. اگر پاسخ در تاریخچه نبود، صریح بگو پیدا نشد و حدس نزن.\n\nپرسش: ' + q + '\n\nتاریخچه:\n' + lines.join('\n'));
      await ask('🧠 ' + q.slice(0, 60), { msg: r, ok: 'باشه' });
    } catch (e) { toast('خطا: ' + (e.message || '')); }
  }

  /* ---------- ۴) ضد اسکرین‌شات (فقط در اپ اندروید) ---------- */
  let lastSec = null;
  setInterval(() => {
    try {
      if (!window.AndroidApp || !AndroidApp.setSecure) return;
      const c = S.cur && findC(S.cur), v = !!(c && c.secure && !document.body.classList.contains('pip') === true) && document.body.classList.contains('inroom');
      if (v !== lastSec) { lastSec = v; AndroidApp.setSecure(v); }
    } catch {}
  }, 400);
  async function toggleSecure(key) {
    const c = findC(key); if (!c) return;
    if (!(window.AndroidApp && AndroidApp.setSecure)) return toast('این قابلیت فقط در اپ اندروید (نسخهٔ ۳.۰ به بالا) کار می‌کند');
    c.secure = !c.secure; await saveContacts(); toast(c.secure ? '🛡️ اسکرین‌شات و ضبط صفحه در این گفتگو مسدود شد' : 'مسدودی اسکرین‌شات برداشته شد');
  }

  function roomItems(key) {
    const c = findC(key); if (!c || isBot(key)) return [];
    return [
      { label: '🧠 از تاریخچهٔ این گفتگو بپرس', fn: () => memoryAsk(key) },
      { label: c.secure ? '🛡️ برداشتن مسدودی اسکرین‌شات' : '🛡️ جلوگیری از اسکرین‌شات در این گفتگو', fn: () => toggleSecure(key) },
      ...(window.XT3M ? XT3M.roomItems(key) : []),
    ];
  }
  function onCtl(d, b) { if (b.k === 'cs') return csOnCtl(d, b); if (b.k === 'mu' && window.XT3M) return XT3M.onCtl(d, b); }
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('#cSum')) csRequest(); });
  return { dbg: () => CS, afterMissed, onCallEnd, onCtl, roomItems, memoryAsk };
})();
window.XT3 = XT3;
