/* XT22: ۱) استیکر سه‌بعدی زندهٔ چت  ۲) آواتار سه‌بعدی لب‌زن در تماس صوتی  ۳) تغییر صدا در تماس (افکت‌های کارتونی/سینمایی)
   همه بدون فایل بیرونی؛ از مدل‌های XT20 (three.js) و WebAudio استفاده می‌شود. */
const XT22 = (() => {
  const T = window.THREE, X = () => window.XT20;
  const TOK = /^⟦3D:([a-z]+):([a-z]+)⟧$/;
  const ACTS = { wave: '👋 سلام', dance: '💃 رقص', laugh: '😂 خنده', love: '❤️ دوستت دارم', party: '🎉 جشن' };
  const glOK = () => { try { const c = document.createElement('canvas'); return !!(T && (c.getContext('webgl2') || c.getContext('webgl'))); } catch (e) { return false; } };
  const gc = () => (typeof call !== 'undefined' ? call : null);
  const NM = () => (X() ? X().NAMES : {});
  const css = document.createElement('style');
  css.textContent = '.live3d{display:block;width:150px;height:150px;touch-action:manipulation}.live3dF{font-size:15px;padding:6px 10px}'
    + '#avCv{position:absolute;left:0;right:0;top:4%;height:58%;width:100%;z-index:0;pointer-events:none}'
    + '#call.avon #callAvatar{display:none}#call.avon #callInfo{position:absolute;left:0;right:0;bottom:calc(150px + env(safe-area-inset-bottom));z-index:2}'
    + '#call.mini #avCv,#call.avon.video #avCv{display:none}#cVox.on,#cAv.on{outline:2px solid #ffd54f}';
  document.head.append(css);

  /* ============ ۱) استیکر زندهٔ چت ============ */
  let R = null, sc = null, cam = null; const chars = {}, items = new Set(); let raf = 0, lastF = 0, io = null;
  function boot() {
    if (R) return true; if (gc() && gc().video) return false; if (!glOK() || !X() || !X()._t.lights) return false;
    try {
      R = new T.WebGLRenderer({ alpha: true, antialias: XTQ.aa() }); R.setSize(240, 240, false); R.setPixelRatio(1); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
      R.outputColorSpace = T.SRGBColorSpace; R.toneMapping = T.ACESFilmicToneMapping; R.setClearColor(0x000000, 0);
      sc = new T.Scene(); X()._t.lights(sc); cam = new T.PerspectiveCamera(28, 1, 0.1, 100);
      const gr = new T.Mesh(new T.CircleGeometry(2.2, 40), new T.ShadowMaterial({ opacity: 0.28 })); gr.rotation.x = -Math.PI / 2; gr.receiveShadow = true; sc.add(gr);
      R.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); R = null; Object.keys(chars).forEach((k) => delete chars[k]); });
      return true;
    } catch (e) { R = null; return false; }
  }
  const isTok = (t) => { const m = TOK.exec(String(t || '').trim()); return !!(m && X() && X()._t.BUILD[m[1]]); };
  function charOf(id) { if (!chars[id]) { try { chars[id] = X()._t.make(id); } catch (e) { return null; } } return chars[id]; }
  function drawOne(it, t) {
    const ch = charOf(it.id); if (!ch || !R) return;
    sc.add(ch.root); X()._t.animate(ch, t, it.act);
    const h = ch.size.y + 0.2, d = Math.max(h, ch.size.x * 1.1) / 2 / Math.tan((28 * Math.PI) / 360) * 1.12; cam.position.set(0, h * 0.55, d); cam.lookAt(0, h * 0.47, 0);
    R.render(sc, cam); it.cx.clearRect(0, 0, 240, 240); it.cx.drawImage(R.domElement, 0, 0, 240, 240); sc.remove(ch.root);
    if (!it.play) { it.cx.fillStyle = 'rgba(0,0,0,.45)'; it.cx.beginPath(); it.cx.arc(206, 206, 24, 0, 6.3); it.cx.fill(); it.cx.fillStyle = '#fff'; it.cx.beginPath(); it.cx.moveTo(198, 194); it.cx.lineTo(198, 218); it.cx.lineTo(218, 206); it.cx.fill(); }
  }
  function loop(n) {
    raf = 0; let any = false;
    for (const it of items) { if (!it.cv.isConnected) { items.delete(it); continue; } if (it.play && n > it.stopAt) { it.play = false; if (R) drawOne(it, 0.4); } if (it.vis && it.play) any = true; }
    if (!any) return; if (document.hidden) { raf = setTimeout(() => { raf = 0; kick(); }, 500); return; }
    if (n - lastF >= 40) { lastF = n; for (const it of items) if (it.vis && it.play && boot()) drawOne(it, (n - it.t0) / 1000); }
    raf = requestAnimationFrame(loop);
  }
  function kick() { if (!raf) raf = requestAnimationFrame(loop); }
  function live(text) {
    const m = TOK.exec(String(text || '').trim()); if (!m || !X() || !X()._t.BUILD[m[1]]) return null;
    const id = m[1], act = ACTS[m[2]] ? m[2] : 'wave';
    if (!boot()) { const s = document.createElement('span'); s.className = 'live3dF'; s.textContent = '🎅 ' + (NM()[id] || ''); return s; }
    const cv = document.createElement('canvas'); cv.width = cv.height = 240; cv.className = 'live3d'; const it = { cv, cx: cv.getContext('2d'), id, act, t0: performance.now() - Math.random() * 2000, vis: false };
    items.add(it); cv.dataset.live = id + ':' + act;
    if (!io && window.IntersectionObserver) io = new IntersectionObserver((es) => { es.forEach((e) => { const x = [...items].find((i) => i.cv === e.target); if (x) { x.vis = e.isIntersecting; if (x.vis) kick(); } }); }, { threshold: 0.05 });
    if (io) io.observe(cv); else it.vis = true;
    cv.onclick = () => { it.t0 = performance.now(); it.play = true; it.stopAt = it.t0 + 4500; if (window.XT18sfx && window.XT18sfx.tap) window.XT18sfx.tap(); kick(); };
    cv.title = 'برای دیدن حرکت بزن'; drawOne(it, 0.4); return cv;
  }
  let chatPick = null; const thumbs = {};
  function openChat() {
    if (chatPick) { chatPick.remove(); chatPick = null; return; }
    if (!X()) return toast('در دسترس نیست'); if (!glOK()) return toast('این گوشی سه‌بعدی (WebGL) ندارد');
    try { X().initStamps(); } catch (e) { /* ignore */ }
    const SN = X()._t.SNAP; let act = 'wave';
    const p = document.createElement('div'); chatPick = p; p.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:70;background:#0d121cf5;color:#fff;border-radius:18px 18px 0 0;padding:10px 10px calc(14px + env(safe-area-inset-bottom));box-shadow:0 -8px 30px #0008;direction:rtl';
    const hd = document.createElement('div'); hd.style.cssText = 'display:flex;align-items:center;gap:8px;margin-bottom:8px';
    const tt = document.createElement('b'); tt.textContent = '🎅 استیکر سه‌بعدی زنده — در چت حرکت می‌کند'; tt.style.flex = '1'; const x = document.createElement('button'); x.textContent = '✕'; x.style.cssText = 'font:inherit;background:none;border:0;color:#fff;font-size:20px'; x.onclick = () => { p.remove(); chatPick = null; }; hd.append(tt, x);
    const ar = document.createElement('div'); ar.style.cssText = 'display:flex;gap:6px;overflow-x:auto;padding-bottom:8px';
    const paint = () => [...ar.children].forEach((b) => { b.style.background = b.dataset.a === act ? '#14b8a6' : '#ffffff14'; });
    Object.entries(ACTS).forEach(([k, l]) => { const b = document.createElement('button'); b.textContent = l; b.dataset.a = k; b.style.cssText = 'flex:none;font:inherit;border:1px solid #ffffff33;border-radius:14px;padding:6px 12px;color:#fff'; b.onclick = () => { act = k; paint(); }; ar.append(b); }); paint();
    const gr = document.createElement('div'); gr.style.cssText = 'display:flex;gap:8px;overflow-x:auto;padding-bottom:4px';
    X().IDS.forEach((id) => {
      const b = document.createElement('button'); b.style.cssText = 'flex:none;width:84px;border:1px solid #ffffff22;border-radius:14px;background:#ffffff10;color:#fff;padding:4px;display:flex;flex-direction:column;align-items:center;gap:2px;font:inherit;font-size:12px';
      if (SN[id]) { if (!thumbs[id]) thumbs[id] = SN[id].toDataURL('image/png'); const im = document.createElement('img'); im.src = thumbs[id]; im.style.cssText = 'width:72px;height:72px'; b.append(im); }
      const l = document.createElement('span'); l.textContent = NM()[id] || id; b.append(l);
      b.onclick = () => { p.remove(); chatPick = null; if (!S.cur) return; sendMessage(S.cur, { t: '⟦3D:' + id + ':' + act + '⟧' }); };
      gr.append(b);
    });
    p.append(hd, ar, gr); document.body.append(p);
  }

  /* ============ ۲) آواتار لب‌زن در تماس صوتی ============ */
  const av = { on: false, cv: null, R: null, sc: null, cam: null, me: null, peer: null, meId: null, peerId: null, raf: 0, t0: 0, ctx: null, anP: null, anM: null, lvP: 0, lvM: 0, srcP: null, srcM: null, rvS: null, raw: null };
  const hash = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
  const myAv = () => { let v = null; try { v = localStorage.getItem('avChar'); } catch (e) { /* ignore */ } return v && X() && X()._t.BUILD[v] ? v : 'bear'; };
  const peerAv = (c) => { const v = (window.__peerAv || {})[c.peer]; if (v && X()._t.BUILD[v]) return v; return X().IDS[hash(c.peer) % X().IDS.length]; };
  const MOUTH = { eleph: null, tree: null, gift: null, heart: null, star: null };
  function addMouth(ch) {
    if (ch.mouth !== undefined) return; ch.mouth = null; if (ch.obj || !ch.head || MOUTH[ch.id] === null) return;
    const hb = ch.head.children[0]; let y = -0.42, z = 0.74, sx = 0.2;
    const dk = new T.MeshBasicMaterial({ color: 0x2a0710, depthTest: false }), tg = new T.MeshBasicMaterial({ color: 0xff6f8a, depthTest: false });
    if (ch.id === 'santa' || ch.id === 'snow') { const bx = new T.Box3().setFromObject(ch.head); const hp = new T.Vector3(); ch.head.getWorldPosition(hp); y = bx.min.y - hp.y + (bx.max.y - bx.min.y) * 0.27; z = (bx.max.z - hp.z) * 0.9; sx = 0.17; }
    else if (hb && hb.scale) { z = hb.scale.z * 0.7; }
    const g = new T.Group(); g.position.set(0, y, z); g.renderOrder = 20;
    const m = new T.Mesh(new T.SphereGeometry(1, 20, 14), dk); m.renderOrder = 20; m.scale.set(sx, 0.02, 0.05); g.add(m);
    const tn = new T.Mesh(new T.SphereGeometry(1, 14, 10), tg); tn.renderOrder = 21; tn.position.set(0, -0.35, 0.02); tn.scale.set(0.5, 0.3, 0.3); m.add(tn);
    ch.head.add(g); ch.mouth = m; ch.mouthSx = sx;
  }
  function rst(ch) {
    if (!ch) return; if (ch._hy === undefined) { ch._hy = ch.head ? ch.head.position.y : 0; ch._bs = ch.body ? ch.body.scale.clone() : null; }
    if (ch.head && !ch.obj) { ch.head.position.y = ch._hy; ch.head.rotation.x = 0; } ch.root.position.y = 0; if (ch.obj && ch.body && ch._bs) ch.body.scale.copy(ch._bs);
  }
  function lipSync(ch, open, t) {
    if (!ch) return; const o = Math.min(1, open);
    if (ch.mouth) { ch.mouth.scale.y = 0.02 + o * ch.mouthSx * 0.95; ch.mouth.scale.x = ch.mouthSx * (1 - o * 0.18); }
    if (ch.head && !ch.obj) { ch.head.rotation.x += -o * 0.1; ch.head.position.y = ch._hy + o * 0.03; }
    ch.root.position.y += o * 0.07; if (ch.obj && ch.body) ch.body.scale.multiplyScalar(1 + o * 0.12);
    if (ch.id === 'penguin' || ch.id === 'duck') ch.root.rotation.z = Math.sin(t * 14) * o * 0.05;
  }
  function level(an, buf) { if (!an) return 0; an.getByteTimeDomainData(buf); let s = 0; for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; s += v * v; } return Math.min(1, Math.sqrt(s / buf.length) * 5); }
  function placeChars() {
    const vh = 2 * Math.tan((30 * Math.PI) / 360) * 14.5, half = (vh * av.cam.aspect) / 2;
    const fit = (ch, hgt) => hgt / ch.size.y;
    const ps = Math.min(fit(av.peer, vh * 0.78), (half * 1.5) / av.peer.size.x); av.peer.root.scale.setScalar(ps); av.peer.px = 0; av.peer.s = ps;
    const ms = Math.min(fit(av.me, vh * 0.34), (half * 0.62) / av.me.size.x); av.me.root.scale.setScalar(ms); av.me.px = half - (av.me.size.x * ms) / 2 - 1.2; av.me.s = ms;
    av.vh = vh;
  }
  function setMine(id) {
    try { localStorage.setItem('avChar', id); } catch (e) { /* ignore */ }
    if (av.on && av.me) { av.sc.remove(av.me.root); av.me = X()._t.make(id); av.meId = id; av.sc.add(av.me.root); addMouth(av.me); placeChars(); }
    const c = gc(); if (c) { c.avOn = true; if (c.t0) sendCtl(c.peer, { k: 'av', c: id }); }
  }
  function avStart(c) {
    if (av.on || !glOK() || !X() || !X()._t.lights) return; const host = document.getElementById('call'); if (!host) return;
    try {
      const cv = document.createElement('canvas'); cv.id = 'avCv'; host.insertBefore(cv, host.children[2] || null);
      const R2 = new T.WebGLRenderer({ canvas: cv, alpha: true, antialias: XTQ.aa() }); R2.setPixelRatio(XTQ.dpr(1.5)); R2.shadowMap.enabled = XTQ.shadows(); R2.shadowMap.type = T.PCFSoftShadowMap; R2.outputColorSpace = T.SRGBColorSpace; R2.toneMapping = T.ACESFilmicToneMapping; R2.setClearColor(0x000000, 0);
      const sc2 = new T.Scene(); XTQ.reg(R2, sc2, null, { max: 1.5 }); X()._t.lights(sc2); const cam2 = new T.PerspectiveCamera(30, 1, 0.1, 100); cam2.position.set(0, 3.6, 14.5); cam2.lookAt(0, 3.4, 0);
      const gr = new T.Mesh(new T.PlaneGeometry(60, 60), new T.ShadowMaterial({ opacity: 0.3 })); gr.rotation.x = -Math.PI / 2; gr.receiveShadow = true; sc2.add(gr);
      Object.assign(av, { on: true, cv, R: R2, sc: sc2, cam: cam2, peerId: peerAv(c), meId: myAv(), t0: performance.now(), lvP: 0, lvM: 0 });
      av.peer = X()._t.make(av.peerId); av.me = X()._t.make(av.meId); sc2.add(av.peer.root, av.me.root); addMouth(av.peer); addMouth(av.me);
      av.peer.base = -0.2; av.me.base = 0.3; av.rz = () => { const w = cv.clientWidth || innerWidth, h = cv.clientHeight || innerHeight * 0.58; R2.setSize(w, h, false); cam2.aspect = w / h; cam2.updateProjectionMatrix(); placeChars(); }; av.rz(); window.addEventListener('resize', av.rz);
      host.classList.add('avon'); document.getElementById('cAv') && document.getElementById('cAv').classList.add('on'); avLoop();
    } catch (e) { console.warn('av', e); avStop(); }
  }
  function avAudio(c) {
    try {
      if (!av.ctx) av.ctx = new (window.AudioContext || window.webkitAudioContext)(); if (av.ctx.state === 'suspended') av.ctx.resume().catch(() => {});
      const rv = document.getElementById('remoteV'), rs = rv && rv.srcObject;
      if (rs && rs !== av.rvS && rs.getAudioTracks().length) { av.rvS = rs; if (av.srcP) try { av.srcP.disconnect(); } catch (e) { /* ignore */ } av.srcP = av.ctx.createMediaStreamSource(rs); av.anP = av.ctx.createAnalyser(); av.anP.fftSize = 512; av.srcP.connect(av.anP); av.bufP = new Uint8Array(av.anP.fftSize); }
      const raw = c.stream && c.stream.getAudioTracks()[0];
      if (raw && raw !== av.raw) { av.raw = raw; if (av.srcM) try { av.srcM.disconnect(); } catch (e) { /* ignore */ } av.srcM = av.ctx.createMediaStreamSource(new MediaStream([raw])); av.anM = av.ctx.createAnalyser(); av.anM.fftSize = 512; av.srcM.connect(av.anM); av.bufM = new Uint8Array(av.anM.fftSize); }
    } catch (e) { /* ignore */ }
  }
  function avLoop() {
    if (!av.on) return; av.raf = requestAnimationFrame(avLoop); if (document.hidden) return; if (XTQ.tier() === 0 && (av.sk = !av.sk)) return; const c = gc(); if (!c) return; const t = (performance.now() - av.t0) / 1000;
    avAudio(c); av.lvP = av.lvP * 0.55 + level(av.anP, av.bufP) * 0.45; av.lvM = av.lvM * 0.55 + level(av.anM, av.bufM) * 0.45;
    const pv = Math.min(1, av.lvP * 1.4), mv = c.stream && c.stream.getAudioTracks()[0] && c.stream.getAudioTracks()[0].enabled ? Math.min(1, av.lvM * 1.4) : 0;
    const A = X()._t.animate;
    rst(av.peer); rst(av.me); A(av.peer, t, 'idle'); lipSync(av.peer, pv, t); av.peer.root.position.x = av.peer.px; av.peer.root.position.z = 0;
    A(av.me, t + 1.3, 'idle'); lipSync(av.me, mv, t); av.me.root.position.x = av.me.px; av.me.root.position.z = 2;
    XTQ.frame(performance.now()); av.R.render(av.sc, av.cam);
  }
  function avStop() {
    if (av.raf) cancelAnimationFrame(av.raf); av.raf = 0; window.removeEventListener('resize', av.rz || (() => {}));
    try { if (av.R) { av.R.dispose(); av.R.forceContextLoss && av.R.forceContextLoss(); } } catch (e) { /* ignore */ }
    if (av.cv) av.cv.remove(); try { if (av.ctx) av.ctx.close(); } catch (e) { /* ignore */ }
    const h = document.getElementById('call'); if (h) h.classList.remove('avon'); const b = document.getElementById('cAv'); if (b) b.classList.remove('on');
    Object.assign(av, { on: false, cv: null, R: null, sc: null, cam: null, me: null, peer: null, ctx: null, anP: null, anM: null, srcP: null, srcM: null, rvS: null, raw: null });
  }
  function openAvPicker() {
    const c = gc(); if (!c) return toast('فقط داخل تماس'); if (!glOK()) return toast('این گوشی سه‌بعدی (WebGL) ندارد');
    const old = document.getElementById('avPick'); if (old) { old.remove(); return; }
    const p = document.createElement('div'); p.id = 'avPick'; p.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:70;background:#0d121cf5;color:#fff;border-radius:18px 18px 0 0;padding:10px 10px calc(14px + env(safe-area-inset-bottom));direction:rtl';
    const hd = document.createElement('div'); hd.style.cssText = 'display:flex;gap:8px;margin-bottom:8px'; const tt = document.createElement('b'); tt.style.flex = '1'; tt.textContent = '🧸 آواتار سه‌بعدی تماس — با انتخاب شخصیت روشن می‌شود'; const x = document.createElement('button'); x.textContent = '✕'; x.style.cssText = 'font:inherit;background:none;border:0;color:#fff;font-size:20px'; x.onclick = () => p.remove(); hd.append(tt, x);
    if (c.avOn) { const off = document.createElement('button'); off.textContent = '⏹ خاموش کردن آواتار'; off.style.cssText = 'font:inherit;border:1px solid #ffffff33;border-radius:14px;padding:8px 12px;color:#fff;background:#b3261e;margin-bottom:8px'; off.onclick = () => { c.avOn = false; p.remove(); toast('آواتار خاموش شد'); }; p.append(hd, off); } else p.append(hd);
    const gr = document.createElement('div'); gr.style.cssText = 'display:flex;gap:8px;overflow-x:auto;padding-bottom:4px';
    try { X().initStamps(); } catch (e) { /* ignore */ } const SN = X()._t.SNAP;
    X().IDS.forEach((id) => { const b = document.createElement('button'); b.style.cssText = 'flex:none;width:84px;border:1px solid #ffffff22;border-radius:14px;background:' + (id === myAv() ? '#14b8a655' : '#ffffff10') + ';color:#fff;padding:4px;display:flex;flex-direction:column;align-items:center;gap:2px;font:inherit;font-size:12px'; if (SN[id]) { if (!thumbs[id]) thumbs[id] = SN[id].toDataURL('image/png'); const im = document.createElement('img'); im.src = thumbs[id]; im.style.cssText = 'width:72px;height:72px'; b.append(im); } const l = document.createElement('span'); l.textContent = NM()[id] || id; b.append(l); b.onclick = () => { setMine(id); p.remove(); toast('شخصیت تو: ' + (NM()[id] || id)); }; gr.append(b); });
    p.append(gr); document.body.append(p);
  }

  /* ============ ۳) تغییر صدا ============ */
  const VOX = [
    ['normal', '🎙️ صدای خودم', null, ''],
    ['chip', '🐿️ سنجاب بامزه', { r: 1.65 }, 'کارتونی'],
    ['kid', '👶 بچه‌گانه', { r: 1.35 }, 'کارتونی'],
    ['silly', '🤪 کارتونی شیطون', { r: 1.5, rm: 0.3, rf: 18 }, 'کارتونی'],
    ['old', '🧓 پیرمرد', { r: 0.82 }, 'کارتونی'],
    ['santa', '🎅 بابا نوئل خوش‌خنده', { r: 0.74, ec: 0.12, dr: 0.1 }, 'کارتونی'],
    ['narr', '🎬 گوینده تریلر سینما', { r: 0.8, ec: 0.25 }, 'سینمایی'],
    ['hero', '🦸 قهرمان فیلم', { r: 0.85, dr: 0.3, ec: 0.2 }, 'سینمایی'],
    ['monster', '👹 هیولا', { r: 0.55, dr: 0.5 }, 'سینمایی'],
    ['robot', '🤖 ربات', { r: 1, rm: 1, rf: 55, dr: 0.15 }, 'سینمایی'],
    ['alien', '👽 موجود فضایی', { r: 1.2, rm: 0.5, rf: 28 }, 'سینمایی'],
    ['cave', '🏔️ توی غار', { r: 0.9, ec: 0.65 }, 'سینمایی'],
  ];
  const WK = 'class P extends AudioWorkletProcessor{constructor(opt){super();this.W=Math.round(sampleRate*0.07);this.N=this.W*4;this.b=new Float32Array(this.N);this.w=0;this.ph=0;this.p=Object.assign({r:1,rm:0,rf:60,dr:0,ec:0},opt&&opt.processorOptions);this.eb=new Float32Array(Math.round(sampleRate*0.28));this.ei=0;this.rp=0;this.port.onmessage=e=>Object.assign(this.p,{r:1,rm:0,rf:60,dr:0,ec:0},e.data)}'
    + 'rd(d){let x=this.w-d;if(x<0)x+=this.N;const i=Math.floor(x),f=x-i,b=this.b,N=this.N;return b[i%N]+(b[(i+1)%N]-b[i%N])*f}'
    + 'process(ins,outs){const i=ins[0]&&ins[0][0],o=outs[0][0];if(!o)return true;if(!i){o.fill(0);return true}const p=this.p,W=this.W,N=this.N,TP=6.283185307;'
    + 'for(let k=0;k<o.length;k++){this.b[this.w]=i[k];this.ph+=(1-p.r)/W;this.ph-=Math.floor(this.ph);const q=(this.ph+0.5)%1;'
    + 'let s=this.rd(this.ph*W+1)*(0.5-0.5*Math.cos(TP*this.ph))+this.rd(q*W+1)*(0.5-0.5*Math.cos(TP*q));this.w=(this.w+1)%N;'
    + 'if(p.rm>0){this.rp+=TP*p.rf/sampleRate;if(this.rp>TP)this.rp-=TP;s=s*(1-p.rm)+s*Math.sin(this.rp)*p.rm*1.4}'
    + 'if(p.dr>0){const g=1+p.dr*6;s=Math.tanh(s*g)/Math.tanh(g)*1.0}'
    + 'if(p.ec>0){const e=this.eb[this.ei];s+=e*p.ec;this.eb[this.ei]=s*0.6;this.ei=(this.ei+1)%this.eb.length}'
    + 'if(p.r!==1)s*=1.3;o[k]=s>1?1:s<-1?-1:s}return true}}registerProcessor("vfx",P);';
  const vox = { id: 'normal', ctx: null, node: null, dest: null, pc: null, raw: null, callId: null, busy: false };
  let wurl = null;
  function voxTeardown() { try { if (vox.ctx) vox.ctx.close(); } catch (e) { /* ignore */ } Object.assign(vox, { ctx: null, node: null, dest: null, pc: null, raw: null }); }
  async function voxApply() {
    const c = gc(); if (!c || !c.pc || !c.stream || vox.busy) return; vox.busy = true;
    try {
      const raw = c.stream.getAudioTracks()[0]; if (!raw) return; const snd = c.pc.getSenders().find((s) => s.track && s.track.kind === 'audio'); if (!snd) return;
      const pr = VOX.find((v) => v[0] === vox.id);
      if (!pr || !pr[2]) { if (snd.track !== raw) await snd.replaceTrack(raw); voxTeardown(); vox.pc = c.pc; return; }
      if (!vox.ctx || vox.pc !== c.pc || vox.raw !== raw) {
        voxTeardown(); const ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 48000 }); await ctx.resume().catch(() => {});
        if (!wurl) wurl = URL.createObjectURL(new Blob([WK], { type: 'application/javascript' })); await ctx.audioWorklet.addModule(wurl);
        const node = new AudioWorkletNode(ctx, 'vfx', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], processorOptions: pr[2] }), src = ctx.createMediaStreamSource(new MediaStream([raw])), dest = ctx.createMediaStreamDestination();
        src.connect(node); node.connect(dest); Object.assign(vox, { ctx, node, dest, pc: c.pc, raw });
        await snd.replaceTrack(dest.stream.getAudioTracks()[0]);
      }
      vox.node.port.postMessage(pr[2]);
    } catch (e) { console.warn('vox', e); vox.id = 'normal'; try { const c2 = gc(); const s2 = c2 && c2.pc.getSenders().find((s) => s.track && s.track.kind === 'audio'); if (s2 && c2.stream) s2.replaceTrack(c2.stream.getAudioTracks()[0]); } catch (e2) { /* ignore */ } voxTeardown(); toast('تغییر صدا روی این گوشی کار نکرد'); }
    finally { vox.busy = false; const b = document.getElementById('cVox'); if (b) b.classList.toggle('on', vox.id !== 'normal'); }
  }
  function openVox() {
    const c = gc(); if (!c) return toast('فقط داخل تماس'); const old = document.getElementById('voxPick'); if (old) { old.remove(); return; }
    if (!(window.AudioWorkletNode && (window.AudioContext || window.webkitAudioContext))) return toast('این مرورگر تغییر صدا را پشتیبانی نمی‌کند');
    const p = document.createElement('div'); p.id = 'voxPick'; p.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:70;background:#0d121cf5;color:#fff;border-radius:18px 18px 0 0;padding:10px 10px calc(14px + env(safe-area-inset-bottom));direction:rtl;max-height:70vh;overflow:auto';
    const hd = document.createElement('div'); hd.style.cssText = 'display:flex;gap:8px;margin-bottom:6px'; const tt = document.createElement('b'); tt.style.flex = '1'; tt.textContent = '🎭 تغییر صدا در تماس'; const x = document.createElement('button'); x.textContent = '✕'; x.style.cssText = 'font:inherit;background:none;border:0;color:#fff;font-size:20px'; x.onclick = () => p.remove(); hd.append(tt, x); p.append(hd);
    const nt = document.createElement('div'); nt.style.cssText = 'font-size:12px;opacity:.75;margin-bottom:8px;line-height:1.6'; nt.textContent = 'این‌ها حالت‌های صدای کارتونی و سینمایی هستند، نه صدای دقیق یک بازیگر یا شخصیت مشخص. طرف مقابل صدای تغییرداده‌شده را می‌شنود.'; p.append(nt);
    let cat = null, row = null;
    VOX.forEach(([id, label, , g]) => {
      if (g !== cat) { cat = g; if (g) { const h = document.createElement('div'); h.textContent = g; h.style.cssText = 'font-size:12px;opacity:.7;margin:8px 2px 4px'; p.append(h); } row = document.createElement('div'); row.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px'; p.append(row); }
      const b = document.createElement('button'); b.textContent = label; b.style.cssText = 'font:inherit;border:1px solid #ffffff33;border-radius:14px;padding:9px 12px;color:#fff;background:' + (vox.id === id ? '#14b8a6' : '#ffffff14');
      b.onclick = async () => { vox.id = id; p.remove(); await voxApply(); toast(id === 'normal' ? 'صدای خودت' : 'صدا: ' + label.replace(/^\S+\s/, '')); }; row.append(b);
    });
    document.body.append(p);
  }

  /* ============ کنترل مشترک ============ */
  function onCtl(d, b) {
    const c = gc(); if (!c || c.peer !== d.from) return; const id = String(b.c || ''); if (!X() || !X()._t.BUILD[id]) return;
    (window.__peerAv = window.__peerAv || {})[d.from] = id;
    if (c.avOn && !c.avAck) { c.avAck = 1; try { sendCtl(c.peer, { k: 'av', c: myAv() }); } catch (e) { /* ignore */ } }
    if (av.on && av.peer) { av.sc.remove(av.peer.root); av.peer = X()._t.make(id); av.peerId = id; av.sc.add(av.peer.root); addMouth(av.peer); av.peer.base = -0.2; placeChars(); }
  }
  setInterval(() => {
    const c = gc();
    if (c && c.video && R) { try { R.dispose(); R.forceContextLoss && R.forceContextLoss(); } catch (e) { /* ignore */ } R = null; Object.keys(chars).forEach((k) => delete chars[k]); }
    if (!c) { if (av.on) avStop(); if (vox.ctx) voxTeardown(); vox.id = 'normal'; vox.callId = null; const b = document.getElementById('cVox'); if (b) b.classList.remove('on'); return; }
    if (vox.callId !== c.id) { vox.callId = c.id; vox.id = 'normal'; voxTeardown(); }
    if (vox.id !== 'normal' && c.pc && (vox.pc !== c.pc)) voxApply();
    const want = !!(c.t0 && c.pc && !c.video && !c.group && c.avOn);
    const host = document.getElementById('call'); if (host) host.classList.toggle('video', !!c.video);
    if (want && !av.on) avStart(c); else if (!want && av.on) avStop();
  }, 700);
  const hook = () => { const a = document.getElementById('cVox'); if (a && !a._v) { a._v = 1; a.onclick = openVox; } const b = document.getElementById('cAv'); if (b && !b._v) { b._v = 1; b.onclick = openAvPicker; } };
  if (document.readyState !== 'loading') hook(); else document.addEventListener('DOMContentLoaded', hook);
  return { isTok, live, openChat, openVox, openAvPicker, onCtl, VOX, _t: { av, vox, addMouth, lipSync, placeChars, avStart, avStop, voxApply, boot, WK } };
})();
window.XT22 = XT22;
