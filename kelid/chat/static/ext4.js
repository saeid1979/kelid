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
    const shown = n.bad >= 1 ? 'bad' : n.mid >= 2 ? 'mid' : n.good >= 1 ? 'good' : n.lvl;
    if (shown !== n.lvl || sig === null || sig.hidden) { n.lvl = shown; say(shown === 'good' ? '🟢 اتصال خوب' : shown === 'mid' ? '🟡 اتصال متوسط' : '🔴 اتصال ضعیف', shown); }
    if (c.video && !c.manualOff) {
      if (n.mid >= 2 && !n.lim) { n.lim = true; limitVideo(c.pc, 'mid'); }
      if (n.bad >= 2 && !n.auto && videoTrack() && videoTrack().enabled) { n.auto = true; setVideo(false); ban('📶 شبکه ضعیف است؛ ویدیو موقتاً متوقف شد تا صدا قطع نشود'); }
      if (n.good >= 4) {
        if (n.lim) { n.lim = false; limitVideo(c.pc, 'ok'); tuneSenders(c.pc); }
        if (n.auto) { n.auto = false; setVideo(true); ban(''); toast('شبکه بهتر شد؛ ویدیو دوباره روشن شد'); }
      }
    }
    if (c.reconn && c.pc && c.pc.connectionState === 'connected') c.reconn = 0;
  }

  function audioOnly() {
    if (!call || !call.video) return toast('این گزینه برای تماس تصویری است');
    call.manualOff = !call.manualOff; const n = call.nq; if (n) { n.auto = false; }
    setVideo(!call.manualOff); ban(call.manualOff ? '🎧 حالت فقط صدا؛ برای برگشت دوباره همین دکمه را بزن' : '');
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
  function reset() { boost.i = 0; try { boost.src && boost.src.disconnect(); boost.ctx && boost.ctx.close(); } catch {} boost = { i: 0, ctx: null, src: null, gain: null }; say(''); ban(''); const rv = document.getElementById('remoteV'); if (rv) rv.muted = false; ['cAudio', 'cBoost'].forEach((i) => { const b = document.getElementById(i); if (b) b.className = ''; }); }
  document.addEventListener('click', (e) => { const t = e.target.closest && e.target.closest('button'); if (!t) return; if (t.id === 'cAudio') audioOnly(); else if (t.id === 'cBoost') cycleBoost(); });
  return { onStats, reset, _dbg: () => call && call.nq };
})();
window.XT4 = XT4;
