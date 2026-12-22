/* ext4: پایداری و کیفیت تماس — سنجش زندهٔ شبکه، کاهش خودکار کیفیت، «فقط صدا»، تقویت صدای طرف مقابل */
const XT4 = (() => {
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  let sig = null, banner = null, boost = { i: 0, ctx: null, src: null, gain: null };
  const GAINS = [1, 1.6, 2.4, 3.5];

  function ui() {
    if (sig) return;
    const c = document.getElementById('call'); if (!c) return;
    sig = el('div', 'callSig'); sig.id = 'callSig'; sig.hidden = true; banner = el('div', 'callBan'); banner.id = 'callBan'; banner.hidden = true; c.append(sig, banner);
  }
  const say = (txt, cls) => { ui(); if (!sig) return; sig.hidden = !txt; sig.textContent = txt || ''; sig.className = 'callSig ' + (cls || ''); };
  const ban = (txt) => { ui(); if (!banner) return; banner.hidden = !txt; banner.textContent = txt || ''; };

  async function tuneAudio(pc, lvl) {
    const br = { good: 0, mid: 32000, bad: 20000 }[lvl];
    for (const s of pc.getSenders()) {
      if (!s.track || s.track.kind !== 'audio') continue;
      try { const p = s.getParameters(); if (!p.encodings || !p.encodings.length) p.encodings = [{}]; p.encodings[0].maxBitrate = br || QUAL().abr; await s.setParameters(p); } catch {}
    }
    const jb = { good: 0, mid: 150, bad: 350 }[lvl];
    for (const r of pc.getReceivers()) { if (r.track && r.track.kind === 'audio' && 'jitterBufferTarget' in r) { try { r.jitterBufferTarget = jb || null; } catch {} } }
  }
  const autoPauseOn = () => { try { return localStorage.getItem('vauto') === '1'; } catch { return false; } };
  const vpause = (on) => { try { if (call) sendSignal(call.peer, { k: 'vpause', id: call.id, on: !!on }).catch(() => {}); } catch {} };
  function peerVideo(on) { const c = document.getElementById('call'); if (c) c.classList.toggle('novid', !!on); }
  async function limitVideo(pc, mode) {
    for (const s of pc.getSenders()) {
      if (!s.track || s.track.kind !== 'video') continue;
      try {
        const p = s.getParameters(); if (!p.encodings || !p.encodings.length) p.encodings = [{}]; const e = p.encodings[0];
        if (mode === 'mid') { e.maxBitrate = 350000; e.maxFramerate = 15; e.scaleResolutionDownBy = 2; }
        else if (mode === 'ok') { delete e.scaleResolutionDownBy; }
        await s.setParameters(p);
      } catch {}
    }
  }
  function videoTrack() { return call && call.stream && call.stream.getVideoTracks()[0]; }
  function setVideo(on) {
    const t = videoTrack(); if (!t) return; t.enabled = on; const b = document.getElementById('cCam'); if (b) b.className = on ? '' : 'off';
  }

  /* هر ۲ ثانیه از startStats صدا زده می‌شود */
  function onStats(info) {
    const c = call; if (!c || !c.t0 || !info) return; const n = c.nq || (c.nq = { bad: 0, mid: 0, good: 0, lvl: 'good', lim: false, auto: false });
    const loss = info.lossRatio || 0, rtt = info.rtt || 0;
    const lvl = loss > 0.12 || rtt > 0.9 ? 'bad' : loss > 0.04 || rtt > 0.45 ? 'mid' : 'good';
    if (lvl === 'bad') { n.bad++; n.mid++; n.good = 0; } else if (lvl === 'mid') { n.mid++; n.bad = 0; n.good = 0; } else { n.good++; n.bad = 0; n.mid = 0; }
    /* پیش‌بینی افت: اگر RTT یا اتلاف در چند نمونهٔ اخیر روند صعودی دارد، پیش از خراب‌شدن کیفیت را کم کن */
    (n.h || (n.h = [])).push({ loss, rtt }); if (n.h.length > 4) n.h.shift();
    if (n.h.length === 4 && lvl === 'good' && !n.lim) {
      const a0 = n.h[0], a3 = n.h[3];
      if ((a3.rtt > 0.2 && a3.rtt > a0.rtt * 1.5) || (a3.loss > 0.02 && a3.loss > a0.loss + 0.02)) { n.lim = true; n.preA = true; limitVideo(c.pc, 'mid'); tuneAudio(c.pc, 'mid'); say('🟡 افت پیش‌بینی شد؛ کیفیت از قبل کم شد', 'mid'); }
    }
    const shown = n.bad >= 1 ? 'bad' : n.mid >= 2 ? 'mid' : n.good >= 1 ? 'good' : n.lvl;
    if (shown !== n.lvl || sig === null || sig.hidden) { n.lvl = shown; tuneAudio(c.pc, shown); say(shown === 'good' ? '🟢 اتصال خوب' : shown === 'mid' ? '🟡 اتصال متوسط' : '🔴 اتصال ضعیف', shown); }
    if (c.video && !c.manualOff) {
      if (n.mid >= 2 && !n.lim) { n.lim = true; limitVideo(c.pc, 'mid'); }
      if (autoPauseOn() && n.bad >= 6 && !n.auto && videoTrack() && videoTrack().enabled) { n.auto = true; setVideo(false); vpause(true); ban('📶 شبکه ضعیف است؛ ویدیو موقتاً متوقف شد تا صدا قطع نشود'); }
      if (n.good >= 4) {
        if (n.preA) { n.preA = false; tuneAudio(c.pc, 'good'); }
        if (n.lim) { n.lim = false; limitVideo(c.pc, 'ok'); tuneSenders(c.pc); }
        if (n.auto) { n.auto = false; setVideo(true); vpause(false); ban(''); toast('شبکه بهتر شد؛ ویدیو دوباره روشن شد'); }
      }
    }
    if (c.reconn && c.pc && c.pc.connectionState === 'connected') c.reconn = 0;
  }

  function audioOnly() {
    if (!call || !call.video) return toast('این گزینه برای تماس تصویری است');
    call.manualOff = !call.manualOff; const n = call.nq; if (n) { n.auto = false; }
    setVideo(!call.manualOff); vpause(call.manualOff); ban(call.manualOff ? '🎧 حالت فقط صدا؛ برای برگشت دوباره همین دکمه را بزن' : '');
    const b = document.getElementById('cAudio'); if (b) b.className = call.manualOff ? 'off' : '';
  }
  function cycleBoost() {
    if (!call) return; const rv = document.getElementById('remoteV'); if (!rv || !rv.srcObject) return toast('هنوز صدایی نیست');
    boost.i = (boost.i + 1) % GAINS.length; const g = GAINS[boost.i];
    try {
      if (g === 1) { if (boost.src) { try { boost.src.disconnect(); boost.gain.disconnect(); } catch {} } rv.muted = false; boost.src = null; toast('صدای طرف مقابل: عادی'); }
      else {
        if (!boost.ctx || boost.ctx.state === 'closed') boost.ctx = new (window.AudioContext || window.webkitAudioContext)();
        if (!boost.src) { boost.src = boost.ctx.createMediaStreamSource(rv.srcObject); boost.gain = boost.ctx.createGain(); const cmp = boost.ctx.createDynamicsCompressor(); boost.src.connect(boost.gain); boost.gain.connect(cmp); cmp.connect(boost.ctx.destination); }
        boost.gain.gain.value = g; rv.muted = true; boost.ctx.resume(); toast('🔊 تقویت صدا: ' + g + '×');
      }
      const b = document.getElementById('cBoost'); if (b) b.className = g > 1 ? 'off' : '';
    } catch { boost.i = 0; toast('تقویت صدا در این دستگاه ممکن نشد'); }
  }
  /* قطع کامل: حرف‌های من ضبط می‌شود و بعد از وصل‌شدن (یا پایان تماس) به‌صورت پیام صوتی برای طرف مقابل می‌رود */
  let out = null;
  function outStart(c) {
    if (out || !window.MediaRecorder) return; const t = c.stream && c.stream.getAudioTracks()[0]; if (!t) return;
    const mt = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((m) => MediaRecorder.isTypeSupported(m)) || '';
    try { const st = new MediaStream([t.clone()]); const mr = new MediaRecorder(st, mt ? { mimeType: mt } : {}); out = { mr, st, chunks: [], t0: Date.now(), peer: c.peer, mt: mr.mimeType || mt }; mr.ondataavailable = (e) => e.data && e.data.size && out && out.chunks.push(e.data); mr.start(1000); } catch { out = null; }
  }
  function outStop(send) {
    const o = out; if (!o) return; out = null;
    o.mr.onstop = () => { o.st.getTracks().forEach((t) => t.stop()); const dur = Math.round((Date.now() - o.t0) / 1000); if (!send || dur < 3 || !o.chunks.length) return;
      const type = (o.mt || 'audio/webm').split(';')[0]; try { sendFile(new File([new Blob(o.chunks, { type })], 'voice-' + Date.now() + (type.includes('mp4') ? '.m4a' : '.webm'), { type }), { kind: 'voice', dur, key: o.peer }); toast('🎙️ حرف‌هایت هنگام قطع اینترنت ضبط شد و به‌صورت پیام صوتی فرستاده شد'); } catch {} };
    try { o.mr.stop(); } catch { o.st.getTracks().forEach((t) => t.stop()); }
  }
  setInterval(() => {
    const c = call; if (!c || !c.t0 || !c.pc) { if (out) outStop(false); return; }
    const down = navigator.onLine === false || (c.pc.connectionState && c.pc.connectionState !== 'connected');
    if (down) { c.downAt = c.downAt || Date.now(); if (Date.now() - c.downAt > 4000) outStart(c); } else { c.downAt = 0; if (out) outStop(true); }
  }, 1000);
  function reset(c0) {
    if (out) outStop(true); try { peerVideo(false); } catch {} boost.i = 0; try { boost.src && boost.src.disconnect(); boost.ctx && boost.ctx.close(); } catch {} boost = { i: 0, ctx: null, src: null, gain: null }; say(''); ban(''); const rv = document.getElementById('remoteV'); if (rv) rv.muted = false; ['cAudio', 'cBoost'].forEach((i) => { const b = document.getElementById(i); if (b) b.className = ''; }); }
  document.addEventListener('click', (e) => { const t = e.target.closest && e.target.closest('button'); if (!t) return; if (t.id === 'cAudio') audioOnly(); else if (t.id === 'cBoost') cycleBoost(); });
  /* مسیر صدا (گوشی/بلندگو): اندروید */
  let spkLast = '';
  setInterval(() => {
    const A = window.AndroidApp; const c = call;
    const b = document.getElementById('cSpk'); if (b) b.hidden = !(A && A.setRoute) || !c;
    if (!A || !A.setRoute) return;
    if (c && c.spk === undefined) c.spk = !!c.video;
    const on = !!c, spk = !!(c && c.spk), prox = !!(c && !c.video && !c.spk);
    const k = on + '|' + spk + '|' + prox; if (k === spkLast) return; spkLast = k;
    try { A.setRoute(on, spk, prox); } catch {}
    if (b) { b.textContent = spk ? '🔊' : '📞'; b.title = spk ? 'بلندگو (برای گوشی لمس کن)' : 'گوشی (برای بلندگو لمس کن)'; }
  }, 700);
  document.addEventListener('click', (e) => { const t = e.target.closest && e.target.closest('#cSpk'); if (!t || !call) return; call.spk = !call.spk; toast(call.spk ? '🔊 بلندگو' : '📞 گوشی (کنار گوش)'); });
  return { onStats, reset, peerVideo, _dbg: () => call && call.nq };
})();
window.XT4 = XT4;
