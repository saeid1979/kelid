/* XT21: قهرمان سه‌بعدی صفحهٔ ورود — بابا نوئل و دوستانش روی کارت ورود دست تکان می‌دهند (از همان مدل‌های XT20). */
(() => {
  const T = window.THREE; if (!T || typeof XT20 === 'undefined') return;
  const auth = document.getElementById('auth'), form = document.getElementById('authForm'); if (!auth || !form) return;
  let st = null;
  const glOK = () => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } };
  function stop() { if (!st) return; cancelAnimationFrame(st.raf); try { st.R.dispose(); if (st.R.forceContextLoss) st.R.forceContextLoss(); } catch (e) { /* ignore */ } st.cv.remove(); st = null; }
  function start() {
    if (st || auth.hidden || !glOK()) return;
    const cv = document.createElement('canvas'); cv.id = 'authHero'; form.insertBefore(cv, form.firstChild);
    const R = new T.WebGLRenderer({ canvas: cv, alpha: true, antialias: true }); R.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); R.outputColorSpace = T.SRGBColorSpace; R.toneMapping = T.ACESFilmicToneMapping; R.setClearColor(0, 0);
    const sc = new T.Scene(); sc.add(new T.HemisphereLight(0xffffff, 0x8892a6, 1.3)); const d = new T.DirectionalLight(0xfff2de, 2.6); d.position.set(3, 6, 6); sc.add(d); const r = new T.DirectionalLight(0x9fc4ff, 1.5); r.position.set(-5, 3, -3); sc.add(r);
    const cam = new T.PerspectiveCamera(30, 2, 0.1, 100); const cast = [['bear', -2.7, 0.8], ['santa', 0, 1.15], ['cat', 2.7, 0.85]].map(([id, x, s], i) => { const ch = XT20._t.make(id); ch.root.position.set(x, 0, i === 1 ? 0.4 : 0); ch.root.scale.setScalar(s); sc.add(ch.root); ch.phase = i * 1.3; return ch; });
    const modes = ['wave', 'dance', 'love']; st = { R, cv, raf: 0 };
    const fit = () => { const w = cv.clientWidth || 340, h = cv.clientHeight || 190; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); const t = Math.tan((30 * Math.PI) / 360); const dist = Math.max(5.7 / 2 / t, (8 / 2) / t / cam.aspect) * 1.02; cam.position.set(0, 2.3, dist); cam.lookAt(0, 2.05, 0); };
    fit(); const t0 = performance.now();
    const loop = () => { if (!st) return; if (auth.hidden) return stop(); st.raf = requestAnimationFrame(loop); const t = (performance.now() - t0) / 1000; cast.forEach((ch, i) => { const m = modes[Math.floor((t / 4 + i) % 3)]; XT20._t.animate(ch, t + ch.phase, m === 'love' && i === 1 ? 'wave' : m); ch.root.position.y += 0; }); R.render(sc, cam); };
    window.addEventListener('resize', fit); loop();
  }
  new MutationObserver(() => { if (auth.hidden) stop(); else setTimeout(start, 50); }).observe(auth, { attributes: true, attributeFilter: ['hidden'] });
  start();
})();
