/* XTQ: مدیر کیفیت و روانی سه‌بعدی — بر اساس قدرت گوشی کیفیت را انتخاب می‌کند و اگر کند بود خودکار سبک‌تر می‌کند */
const XTQ = (() => {
  let tier = -1; try { tier = parseInt(localStorage.getItem('qTier'), 10); } catch (e) { /* ignore */ }
  if (!(tier >= 0 && tier <= 2)) { const c = navigator.hardwareConcurrency || 4, m = navigator.deviceMemory || 4; tier = c <= 4 || m <= 3 ? 0 : c <= 6 || m <= 4 ? 1 : 2; }
  const regs = new Set(); let acc = 0, cnt = 0, last = 0, cool = 0;
  const cls = () => { const h = document.documentElement; h.classList.toggle('lowfx', tier === 0); h.classList.toggle('midfx', tier === 1); };
  cls();
  const dpr = (max) => Math.min(window.devicePixelRatio || 1, [1, 1.25, 2][tier], max || 2);
  const sm = (n) => [512, 1024, Math.min(n, 2048)][tier];
  function shrink(r) {
    try {
      const R = r.R; if (!R.domElement.isConnected && !r.keep) { regs.delete(r); return; }
      if (r.resize) r.resize(tier); else { const s = R.getSize(new (window.THREE.Vector2)()); R.setPixelRatio(dpr(r.max)); R.setSize(s.x, s.y, false); }
      if (tier === 0 && R.shadowMap.enabled) { R.shadowMap.enabled = false; r.sc.traverse((o) => { if (o.isLight && o.castShadow) { o.castShadow = false; } if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.needsUpdate = true; }); } }); }
    } catch (e) { /* ignore */ }
  }
  function set(t, save) { tier = Math.max(0, Math.min(2, t)); cls(); if (save !== false) { try { localStorage.setItem('qTier', String(tier)); } catch (e) { /* ignore */ } } regs.forEach(shrink); }
  function frame(now) {
    if (now - last < 1) return; if (last && now - last < 250) { acc += now - last; cnt++; } last = now;
    if (cnt >= 50) { const avg = acc / cnt; acc = 0; cnt = 0; if (cool > 0) cool--; else if (avg > 30 && tier > 0) { set(tier - 1); cool = 3; } }
  }
  return { tier: () => tier, dpr, sm, aa: () => tier >= 1, shadows: () => tier >= 1, set, frame, reg: (R, sc, resize, o) => { regs.add({ R, sc, resize, ...(o || {}) }); } };
})();
window.XTQ = XTQ;
