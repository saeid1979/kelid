/* افکت‌های تماس تصویری: فیلتر، پس‌زمینه، صورت، بارش — همه روی خود گوشی اجرا می‌شود */
'use strict';
const FX = (() => {
  let MAXS = 640, ema = 40, nfr = 0, skip = 0;
  const loaded = {};
  const loadScript = (src) => loaded[src] || (loaded[src] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { delete loaded[src]; rej(new Error('load ' + src)); }; document.head.append(s); }));
  const models = {};
  async function getSeg() {
    if (models.seg) return models.seg;
    await loadScript('/fx/selfie_segmentation.js');
    const m = new SelfieSegmentation({ locateFile: (f) => '/fx/' + f }); m.setOptions({ modelSelection: 1 });
    m.onResults((r) => { st.seg = r.segmentationMask; });
    await m.initialize(); return (models.seg = m);
  }
  async function getFace() {
    if (models.face) return models.face;
    await loadScript('/fx/face_mesh.js');
    const m = new FaceMesh({ locateFile: (f) => '/fx/' + f });
    m.setOptions({ maxNumFaces: 1, refineLandmarks: false, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
    m.onResults((r) => { st.lm = (r.multiFaceLandmarks && r.multiFaceLandmarks[0]) || null; });
    await m.initialize(); return (models.face = m);
  }

  const st = { cur: 'none', run: false, raw: null, out: null, stream: null, pcs: () => [], prev: null, seg: null, lm: null, W: 0, H: 0, t0: performance.now(), gen: 0 };
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  let mlc, mlx, vid, src, sctx, out, octx, tmp, tctx, small, smctx, mask, mctx, trail;
  const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const stars = Array.from({ length: 90 }, () => [rnd(), rnd(), rnd() * 1.6 + 0.4, rnd() * 6]);
  const flies = Array.from({ length: 26 }, () => [rnd(), rnd(), rnd() * 2 + 1, rnd() * 6]);
  const towers = Array.from({ length: 12 }, (_, i) => [i / 12, 0.18 + rnd() * 0.42, 1 / 12 + 0.004, rnd()]);
  const cols = Array.from({ length: 28 }, () => [rnd(), rnd() * 2, 0.4 + rnd() * 0.9]);
  const parts = {};

  /* ---------- فیلترها ---------- */
  const lum = (d, i) => (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11);
  function edges(img, W, H, thr) {
    const d = img.data, g = new Uint8Array(W * H), e = new Uint8Array(W * H);
    for (let i = 0, p = 0; p < g.length; i += 4, p++) g[p] = lum(d, i);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const p = y * W + x, gx = -g[p - W - 1] - 2 * g[p - 1] - g[p + W - 1] + g[p - W + 1] + 2 * g[p + 1] + g[p + W + 1];
      const gy = -g[p - W - 1] - 2 * g[p - W] - g[p - W + 1] + g[p + W - 1] + 2 * g[p + W] + g[p + W + 1];
      const m = Math.abs(gx) + Math.abs(gy); e[p] = m > thr ? Math.min(255, m) : 0;
    }
    return e;
  }
  const FILTERS = {
    cartoon(t, W, H) {
      octx.filter = 'saturate(1.6) contrast(1.15)'; octx.drawImage(src, 0, 0); octx.filter = 'none';
      const img = octx.getImageData(0, 0, W, H), d = img.data, e = edges(img, W, H, 150);
      for (let i = 0, p = 0; p < e.length; i += 4, p++) {
        if (e[p]) { d[i] = d[i + 1] = d[i + 2] = 15; continue; }
        d[i] = Math.round(d[i] / 48) * 48; d[i + 1] = Math.round(d[i + 1] / 48) * 48; d[i + 2] = Math.round(d[i + 2] / 48) * 48;
      }
      octx.putImageData(img, 0, 0);
    },
    neon(t, W, H) {
      const img = sctx.getImageData(0, 0, W, H), e = edges(img, W, H, 90), o = octx.createImageData(W, H), d = o.data;
      const h = (t * 60) % 360, c = hsl(h, 1, 0.6), c2 = hsl((h + 140) % 360, 1, 0.6);
      for (let i = 0, p = 0, y = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4, p++) { const v = e[p] / 255; const k = x / W; d[i] = (c[0] * (1 - k) + c2[0] * k) * v; d[i + 1] = (c[1] * (1 - k) + c2[1] * k) * v; d[i + 2] = (c[2] * (1 - k) + c2[2] * k) * v; d[i + 3] = 255; }
      tctx.putImageData(o, 0, 0); octx.fillStyle = '#05010d'; octx.fillRect(0, 0, W, H);
      octx.globalCompositeOperation = 'lighter'; octx.filter = 'blur(6px)'; octx.drawImage(tmp, 0, 0); octx.filter = 'blur(2px)'; octx.drawImage(tmp, 0, 0); octx.filter = 'none'; octx.drawImage(tmp, 0, 0); octx.globalCompositeOperation = 'source-over';
    },
    pixel(t, W, H) { const w = 44, h = Math.round((44 * H) / W); smctx.drawImage(src, 0, 0, w, h); octx.imageSmoothingEnabled = false; octx.drawImage(small, 0, 0, w, h, 0, 0, W, H); octx.imageSmoothingEnabled = true; },
    thermal(t, W, H) {
      const img = sctx.getImageData(0, 0, W, H), d = img.data, lut = THERM;
      for (let i = 0; i < d.length; i += 4) { const v = lum(d, i) | 0; d[i] = lut[v * 3]; d[i + 1] = lut[v * 3 + 1]; d[i + 2] = lut[v * 3 + 2]; }
      octx.putImageData(img, 0, 0);
    },
    vintage(t, W, H) {
      octx.filter = 'sepia(.85) contrast(1.15) brightness(.92)'; octx.drawImage(src, 0, 0); octx.filter = 'none';
      const g = octx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.85); g.addColorStop(0, '#0000'); g.addColorStop(1, '#000b'); octx.fillStyle = g; octx.fillRect(0, 0, W, H);
      octx.fillStyle = '#ffffff22'; for (let i = 0; i < 6; i++) octx.fillRect(Math.random() * W, 0, 1, H); octx.fillStyle = '#ffffff10'; octx.fillRect(0, (t * 90) % H, W, 2);
    },
    psy(t, W, H) { octx.filter = `hue-rotate(${(t * 80) % 360}deg) saturate(2.6) contrast(1.15)`; octx.drawImage(src, 0, 0); octx.filter = 'none'; },
    negative(t, W, H) { octx.filter = 'invert(1) hue-rotate(180deg) saturate(1.4)'; octx.drawImage(src, 0, 0); octx.filter = 'none'; },
    ghost(t, W, H) { if (!trail) { trail = cv(W, H); } const c = trail.getContext('2d'); c.globalAlpha = 0.22; c.drawImage(src, 0, 0); c.globalAlpha = 1; octx.filter = 'saturate(1.3)'; octx.drawImage(trail, 0, 0); octx.filter = 'none'; },
    wave(t, W, H) { const s = 6; for (let y = 0; y < H; y += s) octx.drawImage(src, 0, y, W, s, Math.sin(y / 22 + t * 3.5) * 16, y, W, s); },
    mirror(t, W, H) { octx.drawImage(src, 0, 0); octx.save(); octx.translate(W, 0); octx.scale(-1, 1); octx.drawImage(src, 0, 0, W / 2, H, 0, 0, W / 2, H); octx.restore(); },
    kaleido(t, W, H) {
      const w = W / 2, h = H / 2;
      for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { octx.save(); octx.translate(sx < 0 ? W : 0, sy < 0 ? H : 0); octx.scale(sx, sy); octx.drawImage(src, W / 4, H / 4, W / 2, H / 2, 0, 0, w, h); octx.restore(); }
    },
  };
  const THERM = (() => { const L = new Uint8Array(768), st = [[0, [0, 0, 60]], [0.25, [90, 0, 160]], [0.5, [220, 30, 60]], [0.75, [255, 170, 0]], [1, [255, 255, 200]]]; for (let v = 0; v < 256; v++) { const x = v / 255; let a = st[0], b = st[1]; for (let k = 1; k < st.length; k++) if (x <= st[k][0]) { a = st[k - 1]; b = st[k]; break; } const f = (x - a[0]) / (b[0] - a[0] || 1); for (let c = 0; c < 3; c++) L[v * 3 + c] = a[1][c] + (b[1][c] - a[1][c]) * f; } return L; })();
  function hsl(h, s, l) { const a = s * Math.min(l, 1 - l), f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); }; return [f(0), f(8), f(4)]; }

  /* ---------- پس‌زمینه‌ها ---------- */
  const lin = (W, H, stops, vert = true) => { const g = octx.createLinearGradient(0, 0, vert ? 0 : W, vert ? H : 0); stops.forEach(([o, c]) => g.addColorStop(o, c)); octx.fillStyle = g; octx.fillRect(0, 0, W, H); };
  const BG = {
    blur(t, W, H) { octx.filter = 'blur(14px) brightness(.95)'; octx.drawImage(src, -20, -20, W + 40, H + 40); octx.filter = 'none'; },
    space(t, W, H) {
      lin(W, H, [[0, '#050818'], [0.6, '#1b0f3d'], [1, '#3a1458']]);
      octx.fillStyle = '#fff'; for (const [x, y, r, p] of stars) { octx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 2 + p); octx.beginPath(); octx.arc(x * W, y * H, r, 0, 7); octx.fill(); } octx.globalAlpha = 1;
      const px = W * 0.78, py = H * 0.28, pr = H * 0.13, g = octx.createRadialGradient(px - pr * 0.3, py - pr * 0.3, pr * 0.1, px, py, pr); g.addColorStop(0, '#ffd08a'); g.addColorStop(1, '#c4551d');
      octx.fillStyle = g; octx.beginPath(); octx.arc(px, py, pr, 0, 7); octx.fill(); octx.strokeStyle = '#ffd9a8aa'; octx.lineWidth = 4; octx.beginPath(); octx.ellipse(px, py, pr * 1.7, pr * 0.4, -0.35, 0, 7); octx.stroke();
      const k = (t * 0.3) % 3; if (k < 1) { octx.strokeStyle = '#fff'; octx.lineWidth = 2; octx.beginPath(); octx.moveTo(W * (0.1 + k * 0.5), H * (0.05 + k * 0.3)); octx.lineTo(W * (0.1 + k * 0.5) - 40, H * (0.05 + k * 0.3) - 22); octx.stroke(); }
    },
    beach(t, W, H) {
      lin(W, H * 0.62, [[0, '#ff7b54'], [0.5, '#ffb26b'], [1, '#ffe29a']]);
      octx.fillStyle = '#fff6c9'; octx.beginPath(); octx.arc(W * 0.7, H * 0.5, H * 0.1, 0, 7); octx.fill();
      const g = octx.createLinearGradient(0, H * 0.6, 0, H); g.addColorStop(0, '#1fa3c9'); g.addColorStop(1, '#0b5f86'); octx.fillStyle = g; octx.fillRect(0, H * 0.6, W, H * 0.4);
      octx.strokeStyle = '#ffffff90'; octx.lineWidth = 2; for (let r = 0; r < 6; r++) { octx.beginPath(); for (let x = 0; x <= W; x += 10) { const y = H * (0.64 + r * 0.06) + Math.sin(x / 40 + t * 2 + r) * 4; x ? octx.lineTo(x, y) : octx.moveTo(x, y); } octx.stroke(); }
      octx.fillStyle = '#f2d38b'; octx.beginPath(); octx.ellipse(W * 0.5, H * 1.02, W * 0.8, H * 0.12, 0, 0, 7); octx.fill();
    },
    forest(t, W, H) {
      lin(W, H, [[0, '#06241f'], [0.6, '#0f4a3a'], [1, '#17653f']]);
      octx.fillStyle = '#04150f'; for (let i = -1; i < 9; i++) { const x = (i + 0.5) * W / 8, h = H * (0.45 + 0.12 * ((i * 7) % 3)); octx.beginPath(); octx.moveTo(x - W * 0.09, H); octx.lineTo(x, H - h); octx.lineTo(x + W * 0.09, H); octx.fill(); }
      for (const [x, y, r, p] of flies) { const px = (x + Math.sin(t * 0.5 + p) * 0.05) * W, py = (y + Math.cos(t * 0.4 + p) * 0.05) * H, a = 0.5 + 0.5 * Math.sin(t * 3 + p); const g = octx.createRadialGradient(px, py, 0, px, py, r * 7); g.addColorStop(0, `rgba(255,240,120,${a})`); g.addColorStop(1, 'rgba(255,240,120,0)'); octx.fillStyle = g; octx.fillRect(px - r * 7, py - r * 7, r * 14, r * 14); }
    },
    cyber(t, W, H) {
      lin(W, H, [[0, '#14002e'], [0.55, '#8a0a85'], [1, '#ff3d8b']]);
      for (const [x, h, w, s] of towers) { const bh = H * h; octx.fillStyle = s > 0.5 ? '#0a0320' : '#150538'; octx.fillRect(x * W, H * 0.7 - bh, w * W, bh + H * 0.3); octx.fillStyle = s > 0.5 ? '#00f0ff' : '#ffe14d'; for (let wy = H * 0.7 - bh + 6; wy < H * 0.68; wy += 12) for (let wx = x * W + 3; wx < (x + w) * W - 4; wx += 9) if (((wx * 7 + wy * 13) | 0) % 5 < 2) octx.fillRect(wx, wy, 4, 5); }
      octx.fillStyle = '#12002a'; octx.fillRect(0, H * 0.7, W, H * 0.3); octx.strokeStyle = '#ff2fd0'; octx.lineWidth = 1.5;
      for (let i = -8; i <= 8; i++) { octx.beginPath(); octx.moveTo(W / 2 + i * 12, H * 0.7); octx.lineTo(W / 2 + i * W * 0.14, H); octx.stroke(); } for (let k = 0; k < 7; k++) { const y = H * 0.7 + ((k + (t * 0.8) % 1) / 7) ** 2 * H * 0.3; octx.beginPath(); octx.moveTo(0, y); octx.lineTo(W, y); octx.stroke(); }
    },
    hearts(t, W, H) {
      lin(W, H, [[0, '#ff9ac8'], [1, '#ff4f8b']]); octx.textAlign = 'center'; octx.textBaseline = 'middle';
      for (let i = 0; i < 18; i++) { const s = 18 + (i % 5) * 9, x = ((i * 0.137 + Math.sin(t + i) * 0.03) % 1) * W, y = H - (((t * (0.05 + (i % 4) * 0.02) + i * 0.31) % 1.2) - 0.1) * H; octx.font = s + 'px serif'; octx.fillText(i % 3 ? '💖' : '💕', x, y); }
    },
    matrix(t, W, H) {
      octx.fillStyle = '#000'; octx.fillRect(0, 0, W, H); octx.font = '16px monospace'; octx.textAlign = 'center';
      const ch = 'アイウエオカキクケコ0123456789ABCDEF'; cols.forEach(([x, o, sp], i) => { const cx = (i + 0.5) * W / cols.length, hd = (((t * sp + o) % 1.5) - 0.2) * H; for (let k = 0; k < 14; k++) { octx.fillStyle = k ? `rgba(0,255,90,${1 - k / 14})` : '#d9ffe6'; octx.fillText(ch[(i * 7 + k * 3 + ((t * 8) | 0)) % ch.length], cx, hd - k * 17); } });
    },
    clouds(t, W, H) {
      lin(W, H, [[0, '#4aa8ff'], [1, '#bfe6ff']]);
      octx.lineWidth = 7; ['#ff4d4d', '#ffb13d', '#ffe83d', '#4dd96a', '#4da6ff', '#a24dff'].forEach((c, i) => { octx.strokeStyle = c + 'aa'; octx.beginPath(); octx.arc(W * 0.5, H * 1.05, H * (0.75 - i * 0.03), Math.PI * 1.08, Math.PI * 1.92); octx.stroke(); });
      octx.fillStyle = '#fff'; for (let i = 0; i < 4; i++) { const x = (((t * 0.02 + i * 0.3) % 1.4) - 0.2) * W, y = H * (0.15 + i * 0.12); octx.beginPath(); octx.ellipse(x, y, 60, 22, 0, 0, 7); octx.ellipse(x + 35, y - 12, 40, 22, 0, 0, 7); octx.ellipse(x - 35, y - 6, 36, 18, 0, 0, 7); octx.fill(); }
    },
  };

  /* ---------- بارش ---------- */
  function rain(key, items, n, spd, size) {
    const P = parts[key] || (parts[key] = Array.from({ length: n }, (_, i) => ({ x: rnd(), y: rnd(), s: 0.6 + rnd() * 0.9, e: items[i % items.length], r: rnd() * 6 })));
    return (t, W, H) => {
      octx.drawImage(src, 0, 0); octx.textAlign = 'center'; octx.textBaseline = 'middle';
      for (const p of P) { p.y += spd * p.s * 0.012; if (p.y > 1.05) { p.y = -0.05; p.x = rnd(); } octx.save(); octx.translate((p.x + Math.sin(t + p.r) * 0.02) * W, p.y * H); octx.rotate(Math.sin(t * 2 + p.r) * 0.5); octx.font = size * p.s + 'px serif'; octx.fillText(p.e, 0, 0); octx.restore(); }
    };
  }
  const RAINS = { confetti: rain('conf', ['🎊', '🎉', '✨', '🟥', '🟦', '🟨', '🟩', '🟪'], 34, 1.4, 22), loveRain: rain('love', ['❤️', '💖', '💕', '💗'], 24, 1, 28), snow: rain('snow', ['❄️', '❄', '✨'], 36, 0.8, 22), stars: rain('star', ['⭐', '🌟', '✨', '💫'], 26, 1.1, 26), money: rain('money', ['💸', '💵', '🤑', '💰'], 20, 1.6, 30) };

  /* ---------- صورت ---------- */
  const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }), dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  function geom(L, W, H) {
    const P = (i) => ({ x: L[i].x * W, y: L[i].y * H }), le = mid(P(33), P(133)), re = mid(P(263), P(362)), top = P(10), chin = P(152), up = { x: top.x - chin.x, y: top.y - chin.y }, hh = Math.hypot(up.x, up.y) || 1;
    return { P, le, re, eyeD: dist(le, re), ang: Math.atan2(re.y - le.y, re.x - le.x), top, chin, nose: P(1), mouth: mid(P(13), P(14)), open: dist(P(13), P(14)), w: dist(P(234), P(454)), h: hh, u: { x: up.x / hh, y: up.y / hh }, c: mid(top, chin), eyes: mid(le, re) };
  }
  function at(p, ang, fn) { octx.save(); octx.translate(p.x, p.y); octx.rotate(ang); fn(); octx.restore(); }
  function emoji(ch, p, size, ang) { at(p, ang, () => { octx.font = size + 'px serif'; octx.textAlign = 'center'; octx.textBaseline = 'middle'; octx.fillText(ch, 0, 0); }); }
  function bulge(cx, cy, r, k) {
    const s = Math.ceil(r * 2); if (s < 4) return;
    if (!mask || mask.width < s) { mask = cv(s, s); mctx = mask.getContext('2d'); }
    mctx.globalCompositeOperation = 'source-over'; mctx.clearRect(0, 0, mask.width, mask.height);
    const sr = r / k; mctx.drawImage(src, cx - sr, cy - sr, sr * 2, sr * 2, 0, 0, s, s);
    mctx.globalCompositeOperation = 'destination-in'; const g = mctx.createRadialGradient(s / 2, s / 2, s * 0.4, s / 2, s / 2, s / 2); g.addColorStop(0, '#000f'); g.addColorStop(1, '#0000'); mctx.fillStyle = g; mctx.fillRect(0, 0, s, s);
    octx.drawImage(mask, 0, 0, s, s, cx - r, cy - r, s, s);
  }
  function warp(cx, cy, rx, ry, sx, sy) {
    const sw = Math.ceil(rx * 2), sh = Math.ceil(ry * 2); if (sw < 4 || sh < 4) return; const S = Math.max(sw, sh);
    if (!mask || mask.width < S) { mask = cv(S, S); mctx = mask.getContext('2d'); }
    mctx.globalCompositeOperation = 'source-over'; mctx.clearRect(0, 0, mask.width, mask.height);
    mctx.drawImage(src, cx - rx / sx, cy - ry / sy, (2 * rx) / sx, (2 * ry) / sy, 0, 0, sw, sh);
    mctx.globalCompositeOperation = 'destination-in'; mctx.save(); mctx.translate(sw / 2, sh / 2); mctx.scale(sw / 2, sh / 2);
    const g = mctx.createRadialGradient(0, 0, 0.45, 0, 0, 1); g.addColorStop(0, '#000f'); g.addColorStop(1, '#0000'); mctx.fillStyle = g; mctx.fillRect(-1, -1, 2, 2); mctx.restore();
    octx.drawImage(mask, 0, 0, sw, sh, cx - rx, cy - ry, sw, sh);
  }
  const tri = (a, b, c, col) => { octx.fillStyle = col; octx.beginPath(); octx.moveTo(a[0], a[1]); octx.lineTo(b[0], b[1]); octx.lineTo(c[0], c[1]); octx.fill(); };
  const FACE = {
    dog(g, t) {
      at(g.top, g.ang, () => { for (const s of [-1, 1]) { octx.save(); octx.translate(s * g.w * 0.42, g.w * 0.08); octx.rotate(s * 0.45); octx.fillStyle = '#7a4a21'; octx.beginPath(); octx.ellipse(0, 0, g.w * 0.15, g.w * 0.3, 0, 0, 7); octx.fill(); octx.fillStyle = '#e8a1a1'; octx.beginPath(); octx.ellipse(0, g.w * 0.02, g.w * 0.07, g.w * 0.19, 0, 0, 7); octx.fill(); octx.restore(); } });
      at(g.nose, g.ang, () => { octx.fillStyle = '#111'; octx.beginPath(); octx.ellipse(0, 0, g.w * 0.1, g.w * 0.07, 0, 0, 7); octx.fill(); octx.fillStyle = '#fff8'; octx.beginPath(); octx.ellipse(-g.w * 0.03, -g.w * 0.02, g.w * 0.03, g.w * 0.015, 0, 0, 7); octx.fill(); });
      if (g.open > g.h * 0.05) at(g.mouth, g.ang, () => { octx.fillStyle = '#ff6b8a'; octx.beginPath(); octx.ellipse(0, g.open * 0.7 + 6, g.w * 0.09, Math.min(g.w * 0.17, g.open * 1.2), 0, 0, 7); octx.fill(); });
    },
    cat(g, t) {
      at(g.top, g.ang, () => { for (const s of [-1, 1]) { const x = s * g.w * 0.38; tri([x - s * g.w * 0.14, g.w * 0.12], [x + s * g.w * 0.1, g.w * 0.1], [x, -g.w * 0.3], '#f0a050'); tri([x - s * g.w * 0.07, g.w * 0.06], [x + s * g.w * 0.05, g.w * 0.06], [x, -g.w * 0.17], '#ffb6c9'); } });
      at(g.nose, g.ang, () => { tri([-g.w * 0.05, -g.w * 0.02], [g.w * 0.05, -g.w * 0.02], [0, g.w * 0.04], '#ff6f93'); octx.strokeStyle = '#fff'; octx.lineWidth = 2.5; octx.shadowColor = '#0006'; octx.shadowBlur = 3; for (const s of [-1, 1]) for (const k of [-1, 0, 1]) { octx.beginPath(); octx.moveTo(s * g.w * 0.12, k * 5); octx.lineTo(s * g.w * 0.5, k * g.w * 0.1 - 3); octx.stroke(); } });
    },
    clown(g, t) {
      const cols = ['#ff3b3b', '#ff9f1c', '#ffd60a', '#2ecc71', '#2d9cff', '#a855f7', '#ff4fa3'];
      at(g.top, g.ang, () => { for (let i = 0; i < 7; i++) { const a = Math.PI * (1.05 + i * 0.15); octx.fillStyle = cols[i]; octx.beginPath(); octx.arc(Math.cos(a) * g.w * 0.55, Math.sin(a) * g.w * 0.3 + g.w * 0.05, g.w * 0.2, 0, 7); octx.fill(); } });
      octx.fillStyle = '#ff4fa355'; for (const e of [g.le, g.re]) { octx.beginPath(); octx.arc(e.x, e.y + g.eyeD * 0.7, g.eyeD * 0.3, 0, 7); octx.fill(); }
      at(g.nose, g.ang, () => { octx.fillStyle = '#ff2b2b'; octx.beginPath(); octx.arc(0, 0, g.w * 0.13, 0, 7); octx.fill(); octx.fillStyle = '#fff8'; octx.beginPath(); octx.arc(-g.w * 0.04, -g.w * 0.04, g.w * 0.035, 0, 7); octx.fill(); });
    },
    devil(g, t) {
      at(g.top, g.ang, () => { for (const s of [-1, 1]) { const x = s * g.w * 0.3; tri([x - g.w * 0.08, g.w * 0.1], [x + g.w * 0.08, g.w * 0.1], [x + s * g.w * 0.1, -g.w * 0.28], '#d4121f'); } });
      at(g.chin, g.ang, () => tri([-g.w * 0.06, -g.w * 0.05], [g.w * 0.06, -g.w * 0.05], [0, g.w * 0.12], '#220000'));
      octx.fillStyle = '#ff000033'; octx.beginPath(); OVAL.forEach((i, k) => { const p = g.P(i); k ? octx.lineTo(p.x, p.y) : octx.moveTo(p.x, p.y); }); octx.fill();
    },
    angel(g, t) {
      const p = { x: g.top.x + g.u.x * g.w * 0.28, y: g.top.y + g.u.y * g.w * 0.28 + Math.sin(t * 3) * 3 };
      at(p, g.ang, () => { octx.shadowColor = '#fff3a0'; octx.shadowBlur = 22; octx.strokeStyle = '#ffd84a'; octx.lineWidth = g.w * 0.05; octx.beginPath(); octx.ellipse(0, 0, g.w * 0.3, g.w * 0.07, 0, 0, 7); octx.stroke(); });
      for (const s of [-1, 1]) at(g.chin, g.ang, () => { octx.fillStyle = '#ffffffcc'; octx.save(); octx.translate(s * g.w * 0.85, g.w * 0.1); octx.rotate(-s * (0.5 + Math.sin(t * 5) * 0.12)); octx.beginPath(); octx.ellipse(0, 0, g.w * 0.45, g.w * 0.16, 0, 0, 7); octx.fill(); octx.restore(); });
    },
    glasses(g) { emoji('🕶️', g.eyes, g.eyeD * 2.1, g.ang); },
    crown(g) { emoji('👑', { x: g.top.x + g.u.x * g.w * 0.12, y: g.top.y + g.u.y * g.w * 0.12 }, g.w * 1.0, g.ang); },
    love(g, t) { const k = 1 + Math.sin(t * 7) * 0.15; for (const e of [g.le, g.re]) emoji('❤️', e, g.eyeD * 0.7 * k, g.ang); for (let i = 0; i < 4; i++) { const ph = (t * 0.6 + i * 0.25) % 1; emoji('💖', { x: g.top.x + Math.sin(i * 2.1 + t) * g.w * 0.5, y: g.top.y - ph * g.h * 0.9 }, 22 * (1 - ph * 0.5), 0); } },
    alien(g, t) {
      octx.fillStyle = '#6dff4acc'; octx.beginPath(); OVAL.forEach((i, k) => { const p = g.P(i); k ? octx.lineTo(p.x, p.y) : octx.moveTo(p.x, p.y); }); octx.fill();
      for (const e of [g.le, g.re]) at(e, g.ang, () => { octx.fillStyle = '#050505'; octx.beginPath(); octx.ellipse(0, 0, g.eyeD * 0.3, g.eyeD * 0.42, e === g.le ? 0.5 : -0.5, 0, 7); octx.fill(); octx.fillStyle = '#fff9'; octx.beginPath(); octx.arc(-g.eyeD * 0.07, -g.eyeD * 0.12, g.eyeD * 0.06, 0, 7); octx.fill(); });
      at(g.top, g.ang, () => { octx.strokeStyle = '#6dff4a'; octx.lineWidth = 4; for (const s of [-1, 1]) { octx.beginPath(); octx.moveTo(s * g.w * 0.15, 0); octx.quadraticCurveTo(s * g.w * 0.3, -g.w * 0.25, s * g.w * 0.28, -g.w * 0.4 + Math.sin(t * 4) * 5); octx.stroke(); octx.fillStyle = '#ff4fa3'; octx.beginPath(); octx.arc(s * g.w * 0.28, -g.w * 0.4 + Math.sin(t * 4) * 5, g.w * 0.05, 0, 7); octx.fill(); } });
    },
    gentle(g) {
      emoji('🎩', { x: g.top.x + g.u.x * g.w * 0.22, y: g.top.y + g.u.y * g.w * 0.22 }, g.w * 1.05, g.ang);
      at({ x: g.nose.x + (g.mouth.x - g.nose.x) * 0.45, y: g.nose.y + (g.mouth.y - g.nose.y) * 0.45 }, g.ang, () => { octx.fillStyle = '#1a1208'; for (const s of [-1, 1]) { octx.save(); octx.scale(s, 1); octx.beginPath(); octx.moveTo(0, 0); octx.bezierCurveTo(g.w * 0.1, -g.w * 0.07, g.w * 0.3, -g.w * 0.03, g.w * 0.34, g.w * 0.07); octx.bezierCurveTo(g.w * 0.22, g.w * 0.02, g.w * 0.1, g.w * 0.05, 0, g.w * 0.04); octx.fill(); octx.restore(); } });
    },
    bigEyes(g) { for (const e of [g.le, g.re]) bulge(e.x, e.y, g.eyeD * 0.6, 2.4); },
    bigHead(g) { bulge(g.c.x, g.c.y, g.h * 0.85, 1.55); },
    bigMouth(g) { bulge(g.mouth.x, g.mouth.y, g.w * 0.42, 2.2); },
    bigNose(g) { bulge(g.nose.x, g.nose.y, g.w * 0.34, 2.4); },
    fish(g) { bulge(g.c.x, g.c.y, g.h * 0.8, 2.1); },
    popEyes(g) { for (const e of [g.le, g.re]) { bulge(e.x, e.y, g.eyeD * 0.62, 3.2); octx.strokeStyle = '#fff'; octx.lineWidth = 3; octx.beginPath(); octx.arc(e.x, e.y, g.eyeD * 0.5, 0, 7); octx.stroke(); } },
    pig(g, t) {
      at(g.top, g.ang, () => { for (const s of [-1, 1]) { octx.save(); octx.translate(s * g.w * 0.4, g.w * 0.02); octx.rotate(s * 0.7); octx.fillStyle = '#ff9fb5'; octx.beginPath(); octx.ellipse(0, 0, g.w * 0.13, g.w * 0.2, 0, 0, 7); octx.fill(); octx.restore(); } });
      at(g.nose, g.ang, () => { octx.fillStyle = '#ffb3c1'; octx.beginPath(); octx.ellipse(0, g.w * 0.02, g.w * 0.2, g.w * 0.14, 0, 0, 7); octx.fill(); octx.fillStyle = '#b5546e'; for (const s of [-1, 1]) { octx.beginPath(); octx.ellipse(s * g.w * 0.06, g.w * 0.02, g.w * 0.03, g.w * 0.05, 0, 0, 7); octx.fill(); } });
    },
    monkey(g) {
      at(g.top, g.ang, () => { for (const s of [-1, 1]) { octx.fillStyle = '#8b5a2b'; octx.beginPath(); octx.arc(s * g.w * 0.56, g.w * 0.28, g.w * 0.17, 0, 7); octx.fill(); octx.fillStyle = '#f3c9a0'; octx.beginPath(); octx.arc(s * g.w * 0.56, g.w * 0.28, g.w * 0.1, 0, 7); octx.fill(); } });
      at(mid(g.nose, g.mouth), g.ang, () => { octx.fillStyle = '#f3c9a0aa'; octx.beginPath(); octx.ellipse(0, 0, g.w * 0.3, g.w * 0.2, 0, 0, 7); octx.fill(); });
    },
    rabbit(g, t) {
      at(g.top, g.ang, () => { for (const s of [-1, 1]) { octx.save(); octx.translate(s * g.w * 0.2, -g.w * 0.3); octx.rotate(s * (0.12 + Math.sin(t * 2) * 0.03)); octx.fillStyle = '#fff'; octx.beginPath(); octx.ellipse(0, 0, g.w * 0.11, g.w * 0.4, 0, 0, 7); octx.fill(); octx.fillStyle = '#ffb6c9'; octx.beginPath(); octx.ellipse(0, g.w * 0.03, g.w * 0.055, g.w * 0.3, 0, 0, 7); octx.fill(); octx.restore(); } });
      at(g.nose, g.ang, () => { octx.fillStyle = '#ff8fab'; octx.beginPath(); octx.arc(0, 0, g.w * 0.045, 0, 7); octx.fill(); });
      at(g.mouth, g.ang, () => { octx.fillStyle = '#fff'; octx.strokeStyle = '#999'; octx.lineWidth = 1.5; for (const s of [-1, 1]) { octx.beginPath(); octx.roundRect(s * g.w * 0.025 - g.w * 0.022, -g.w * 0.02, g.w * 0.044, g.w * 0.1, 4); octx.fill(); octx.stroke(); } });
    },
    bear(g) {
      at(g.top, g.ang, () => { for (const s of [-1, 1]) { octx.fillStyle = '#6b3f1d'; octx.beginPath(); octx.arc(s * g.w * 0.45, g.w * 0.12, g.w * 0.16, 0, 7); octx.fill(); octx.fillStyle = '#d9a46c'; octx.beginPath(); octx.arc(s * g.w * 0.45, g.w * 0.12, g.w * 0.09, 0, 7); octx.fill(); } });
      at(mid(g.nose, g.mouth), g.ang, () => { octx.fillStyle = '#d9a46ccc'; octx.beginPath(); octx.ellipse(0, 0, g.w * 0.22, g.w * 0.17, 0, 0, 7); octx.fill(); });
      at(g.nose, g.ang, () => { octx.fillStyle = '#1a0f08'; octx.beginPath(); octx.ellipse(0, 0, g.w * 0.08, g.w * 0.055, 0, 0, 7); octx.fill(); });
    },
    unicorn(g, t) {
      at(g.top, g.ang, () => { tri([-g.w * 0.08, g.w * 0.06], [g.w * 0.08, g.w * 0.06], [0, -g.w * 0.5], '#ffe36b'); octx.strokeStyle = '#e0a800'; octx.lineWidth = 3; for (let k = 0; k < 4; k++) { const y = g.w * 0.02 - k * g.w * 0.1, hw = g.w * 0.075 * (1 - (k + 0.5) / 5.2); octx.beginPath(); octx.moveTo(-hw, y); octx.lineTo(hw, y - g.w * 0.03); octx.stroke(); } });
      for (let i = 0; i < 3; i++) { const ph = (t * 0.7 + i / 3) % 1; emoji('✨', { x: g.top.x + Math.sin(i * 2 + t * 2) * g.w * 0.4, y: g.top.y - ph * g.h * 0.7 }, 26 * (1 - ph * 0.6), 0); }
      octx.fillStyle = '#ff7ac655'; for (const e of [g.le, g.re]) { octx.beginPath(); octx.arc(e.x, e.y + g.eyeD * 0.75, g.eyeD * 0.3, 0, 7); octx.fill(); }
    },
    pirate(g) {
      at(g.top, g.ang, () => { octx.fillStyle = '#d62828'; octx.beginPath(); octx.roundRect(-g.w * 0.52, g.w * 0.04, g.w * 1.04, g.w * 0.16, 8); octx.fill(); octx.fillStyle = '#fff'; for (let i = -3; i <= 3; i++) { octx.beginPath(); octx.arc(i * g.w * 0.14, g.w * 0.12, g.w * 0.02, 0, 7); octx.fill(); } });
      at(g.re, g.ang, () => { octx.strokeStyle = '#111'; octx.lineWidth = 4; octx.beginPath(); octx.moveTo(-g.w * 0.62, -g.eyeD * 0.9); octx.lineTo(g.eyeD * 0.45, -g.eyeD * 0.1); octx.moveTo(g.eyeD * 0.1, g.eyeD * 0.1); octx.lineTo(g.w * 0.4, -g.eyeD * 0.7); octx.stroke(); octx.fillStyle = '#0b0b0b'; octx.beginPath(); octx.ellipse(0, 0, g.eyeD * 0.5, g.eyeD * 0.42, 0, 0, 7); octx.fill(); });
      emoji('🦜', { x: g.top.x + g.u.x * g.w * 0.0 + g.w * 0.62, y: g.top.y + g.w * 0.45 + Math.sin(performance.now() / 300) * 4 }, g.w * 0.4, 0);
    },
    santa(g, t) {
      at(g.top, g.ang, () => { tri([-g.w * 0.5, g.w * 0.14], [g.w * 0.5, g.w * 0.14], [g.w * 0.3, -g.w * 0.5 + Math.sin(t * 3) * 4], '#e62929'); octx.fillStyle = '#fff'; octx.beginPath(); octx.ellipse(0, g.w * 0.12, g.w * 0.56, g.w * 0.1, 0, 0, 7); octx.fill(); octx.beginPath(); octx.arc(g.w * 0.3, -g.w * 0.5 + Math.sin(t * 3) * 4, g.w * 0.09, 0, 7); octx.fill(); });
      at(g.chin, g.ang, () => { octx.fillStyle = '#fffffff2'; octx.beginPath(); octx.ellipse(0, -g.w * 0.14, g.w * 0.46, g.w * 0.3, 0, 0, 7); octx.fill(); });
      at(mid(g.nose, g.mouth), g.ang, () => { octx.fillStyle = '#fff'; for (const s of [-1, 1]) { octx.beginPath(); octx.ellipse(s * g.w * 0.13, 0, g.w * 0.15, g.w * 0.06, s * -0.2, 0, 7); octx.fill(); } });
    },
    cowboy(g) {
      at(g.top, g.ang, () => { octx.fillStyle = '#8b5a2b'; octx.beginPath(); octx.ellipse(0, g.w * 0.1, g.w * 0.78, g.w * 0.12, 0, 0, 7); octx.fill(); octx.fillStyle = '#a86a35'; octx.beginPath(); octx.ellipse(0, -g.w * 0.08, g.w * 0.38, g.w * 0.26, 0, Math.PI, 0); octx.fill(); octx.fillRect(-g.w * 0.38, -g.w * 0.08, g.w * 0.76, g.w * 0.14); octx.fillStyle = '#3b2412'; octx.fillRect(-g.w * 0.38, g.w * 0.0, g.w * 0.76, g.w * 0.05); });
      emoji('🌵', { x: g.nose.x - g.w * 0.75, y: g.nose.y + g.w * 0.2 }, g.w * 0.4, 0);
    },
    nerd(g) {
      octx.strokeStyle = '#111'; octx.lineWidth = 4.5; for (const e of [g.le, g.re]) { octx.beginPath(); octx.arc(e.x, e.y, g.eyeD * 0.46, 0, 7); octx.stroke(); octx.fillStyle = '#ffffff22'; octx.fill(); }
      at(g.eyes, g.ang, () => { octx.beginPath(); octx.moveTo(-g.eyeD * 0.04, 0); octx.lineTo(g.eyeD * 0.04, 0); octx.stroke(); octx.fillStyle = '#f5f5dc'; octx.fillRect(-g.eyeD * 0.07, -g.eyeD * 0.08, g.eyeD * 0.14, g.eyeD * 0.16); });
      emoji('🦷', { x: g.mouth.x, y: g.mouth.y + g.open * 0.2 }, g.w * 0.16, g.ang);
    },
    cry(g, t) {
      for (const e of [g.le, g.re]) for (let i = 0; i < 3; i++) { const ph = (t * 0.9 + i / 3) % 1; at(e, g.ang, () => { octx.globalAlpha = 1 - ph; octx.fillStyle = '#4aa8ff'; octx.beginPath(); octx.ellipse((i - 1) * g.eyeD * 0.07, g.eyeD * 0.3 + ph * g.h * 0.9, g.w * 0.025, g.w * 0.045, 0, 0, 7); octx.fill(); octx.globalAlpha = 1; }); }
      for (const e of [g.le, g.re]) bulge(e.x, e.y, g.eyeD * 0.45, 1.5);
    },
    rainbowMouth(g, t) {
      if (g.open < g.h * 0.05) return;
      at(g.mouth, g.ang, () => { const cols = ['#ff3b3b', '#ff9f1c', '#ffd60a', '#2ecc71', '#2d9cff', '#a855f7'], bw = g.w * 0.045; for (let i = 0; i < 6; i++) { octx.strokeStyle = cols[i]; octx.lineWidth = bw + 1; octx.beginPath(); for (let y = 0; y <= g.h * 1.5; y += 8) { const x = (i - 2.5) * bw + Math.sin(y / (g.w * 0.25) - t * 8) * g.w * 0.05 * (y / (g.h * 1.5)); y ? octx.lineTo(x, g.open * 0.5 + y) : octx.moveTo(x, g.open * 0.5); } octx.stroke(); } });
    },
    fireBreath(g, t) {
      octx.save(); octx.globalCompositeOperation = 'lighter'; for (const e of [g.le, g.re]) { const gr = octx.createRadialGradient(e.x, e.y, 0, e.x, e.y, g.eyeD * 0.45); gr.addColorStop(0, '#ff3b1fcc'); gr.addColorStop(1, '#ff3b1f00'); octx.fillStyle = gr; octx.beginPath(); octx.arc(e.x, e.y, g.eyeD * 0.45, 0, 7); octx.fill(); } octx.restore();
      if (g.open < g.h * 0.04) return;
      for (let i = 0; i < 10; i++) { const ph = (t * 1.6 + i / 10) % 1; emoji('🔥', { x: g.mouth.x - g.u.x * ph * g.h * 1.1 + Math.sin(i * 5 + t * 6) * g.w * 0.12 * ph, y: g.mouth.y - g.u.y * ph * g.h * 1.1 }, g.w * (0.18 + ph * 0.3), Math.sin(i + t * 4) * 0.4); }
    },
    kiss(g, t) {
      for (let i = 0; i < 5; i++) { const ph = (t * 0.7 + i / 5) % 1; octx.globalAlpha = 1 - ph * 0.7; emoji(i % 2 ? '💋' : '💗', { x: g.mouth.x - g.u.x * ph * g.h * 1.2 + Math.sin(i * 2 + t * 3) * g.w * 0.25, y: g.mouth.y - g.u.y * ph * g.h * 1.2 }, g.w * (0.16 + ph * 0.12), Math.sin(i + t) * 0.5); octx.globalAlpha = 1; }
      if (g.open < g.h * 0.04) emoji('💋', g.mouth, g.w * 0.32, g.ang);
    },
    tongue(g, t) { if (g.open > g.h * 0.03) emoji('👅', { x: g.mouth.x - g.u.x * (g.open * 0.7 + g.w * 0.12), y: g.mouth.y - g.u.y * (g.open * 0.7 + g.w * 0.12) }, g.w * 0.5 + Math.sin(t * 9) * 3, g.ang); },
    sweat(g, t) {
      for (let i = 0; i < 4; i++) { const ph = (t * 0.8 + i / 4) % 1; octx.globalAlpha = 1 - ph; emoji('💦', { x: g.top.x + (i % 2 ? 1 : -1) * g.w * (0.35 + 0.08 * i) - g.u.x * ph * g.h * 0.5, y: g.top.y + g.h * 0.1 - g.u.y * ph * g.h * 0.5 }, g.w * 0.22, 0); octx.globalAlpha = 1; }
      emoji('😰', { x: g.top.x + g.w * 0.75, y: g.top.y + g.w * 0.1 }, g.w * 0.3, 0);
    },
    party(g, t) {
      at(g.top, g.ang, () => { tri([-g.w * 0.22, g.w * 0.12], [g.w * 0.22, g.w * 0.12], [0, -g.w * 0.55], '#ff4fa3'); octx.strokeStyle = '#ffd60a'; octx.lineWidth = 5; for (let k = 0; k < 3; k++) { octx.beginPath(); octx.moveTo(-g.w * (0.18 - k * 0.05), g.w * (0.06 - k * 0.2)); octx.lineTo(g.w * (0.18 - k * 0.05), g.w * (0.06 - k * 0.2) - g.w * 0.05); octx.stroke(); } octx.fillStyle = '#ffd60a'; octx.beginPath(); octx.arc(0, -g.w * 0.55, g.w * 0.06, 0, 7); octx.fill(); });
      const em = ['🎊', '🎉', '🎈', '✨']; for (let i = 0; i < 6; i++) { const a = t * 1.4 + i * 1.05; emoji(em[i % 4], { x: g.c.x + Math.cos(a) * g.w * 0.85, y: g.c.y + Math.sin(a) * g.h * 0.65 }, g.w * 0.22, a); }
    },
    robot(g, t) {
      octx.fillStyle = '#8fa3b540'; octx.beginPath(); OVAL.forEach((i, k) => { const p = g.P(i); k ? octx.lineTo(p.x, p.y) : octx.moveTo(p.x, p.y); }); octx.fill();
      at(g.eyes, g.ang, () => { octx.fillStyle = '#1d2b3a'; octx.strokeStyle = '#9fb3c8'; octx.lineWidth = 3; octx.beginPath(); octx.roundRect(-g.eyeD * 1.15, -g.eyeD * 0.38, g.eyeD * 2.3, g.eyeD * 0.76, 10); octx.fill(); octx.stroke(); octx.fillStyle = '#35f0ff'; octx.shadowColor = '#35f0ff'; octx.shadowBlur = 14; for (const s of [-1, 1]) { octx.beginPath(); octx.arc(s * g.eyeD * 0.5, 0, g.eyeD * 0.17, 0, 7); octx.fill(); } octx.fillStyle = '#35f0ff55'; octx.fillRect(-g.eyeD * 1.1 + ((t * 0.8) % 1) * g.eyeD * 2.2, -g.eyeD * 0.36, 3, g.eyeD * 0.72); });
      at(g.top, g.ang, () => { octx.strokeStyle = '#9fb3c8'; octx.lineWidth = 4; octx.beginPath(); octx.moveTo(0, g.w * 0.05); octx.lineTo(0, -g.w * 0.3); octx.stroke(); octx.fillStyle = Math.sin(t * 6) > 0 ? '#ff3b3b' : '#6b1212'; octx.beginPath(); octx.arc(0, -g.w * 0.33, g.w * 0.05, 0, 7); octx.fill(); });
    },
    zombie(g, t) {
      octx.fillStyle = '#7fbf6a66'; octx.beginPath(); OVAL.forEach((i, k) => { const p = g.P(i); k ? octx.lineTo(p.x, p.y) : octx.moveTo(p.x, p.y); }); octx.fill();
      for (const e of [g.le, g.re]) { octx.fillStyle = '#12200d'; octx.beginPath(); octx.arc(e.x, e.y, g.eyeD * 0.3, 0, 7); octx.fill(); octx.fillStyle = '#ff3b3b'; octx.beginPath(); octx.arc(e.x + Math.sin(t * 3) * 2, e.y, g.eyeD * 0.07, 0, 7); octx.fill(); }
      at(g.top, g.ang, () => { octx.strokeStyle = '#2a3b22'; octx.lineWidth = 3; octx.beginPath(); octx.moveTo(-g.w * 0.2, g.w * 0.22); octx.lineTo(g.w * 0.2, g.w * 0.2); octx.stroke(); for (let k = -2; k <= 2; k++) { octx.beginPath(); octx.moveTo(k * g.w * 0.07, g.w * 0.17); octx.lineTo(k * g.w * 0.07, g.w * 0.26); octx.stroke(); } });
    },
    vampire(g) {
      octx.fillStyle = '#ffffff30'; octx.beginPath(); OVAL.forEach((i, k) => { const p = g.P(i); k ? octx.lineTo(p.x, p.y) : octx.moveTo(p.x, p.y); }); octx.fill();
      at(g.mouth, g.ang, () => { for (const s of [-1, 1]) tri([s * g.w * 0.08 - g.w * 0.02, -g.w * 0.01], [s * g.w * 0.08 + g.w * 0.02, -g.w * 0.01], [s * g.w * 0.08, g.w * 0.1], '#fff'); octx.fillStyle = '#c1121f'; octx.beginPath(); octx.ellipse(g.w * 0.08, g.w * 0.13, g.w * 0.012, g.w * 0.025, 0, 0, 7); octx.fill(); });
      at(g.top, g.ang, () => { octx.fillStyle = '#111'; octx.beginPath(); octx.moveTo(-g.w * 0.5, g.w * 0.2); octx.quadraticCurveTo(0, -g.w * 0.25, g.w * 0.5, g.w * 0.2); octx.quadraticCurveTo(0, g.w * 0.0, -g.w * 0.5, g.w * 0.2); octx.fill(); });
    },
    flowers(g, t) {
      const em = ['🌸', '🌼', '🌺', '🌷', '🌻']; at(g.top, g.ang, () => { octx.textAlign = 'center'; octx.textBaseline = 'middle'; octx.font = g.w * 0.22 + 'px serif'; for (let i = 0; i < 9; i++) { const a = Math.PI * (1.05 + i * 0.112); octx.fillText(em[i % 5], Math.cos(a) * g.w * 0.58, Math.sin(a) * g.w * 0.3 + g.w * 0.12 + Math.sin(t * 3 + i) * 1.5); } });
      for (let i = 0; i < 3; i++) { const ph = (t * 0.5 + i / 3) % 1; emoji('🦋', { x: g.top.x + Math.sin(i * 3 + t * 2) * g.w * 0.8, y: g.top.y - ph * g.h * 0.6 }, g.w * 0.2, Math.sin(t * 8) * 0.3); }
    },
    tiger(g) {
      octx.fillStyle = '#ff9f1c50'; octx.beginPath(); OVAL.forEach((i, k) => { const p = g.P(i); k ? octx.lineTo(p.x, p.y) : octx.moveTo(p.x, p.y); }); octx.fill();
      at(g.top, g.ang, () => { for (const s of [-1, 1]) { octx.fillStyle = '#ff9f1c'; octx.beginPath(); octx.arc(s * g.w * 0.43, g.w * 0.1, g.w * 0.15, 0, 7); octx.fill(); octx.fillStyle = '#fff3d6'; octx.beginPath(); octx.arc(s * g.w * 0.43, g.w * 0.1, g.w * 0.08, 0, 7); octx.fill(); } octx.strokeStyle = '#111'; octx.lineWidth = 4; for (const x of [-0.12, 0, 0.12]) { octx.beginPath(); octx.moveTo(x * g.w, g.w * 0.22); octx.lineTo(x * g.w * 0.8, g.w * 0.34); octx.stroke(); } });
      at(g.c, g.ang, () => { octx.strokeStyle = '#111'; octx.lineWidth = 4.5; for (const s of [-1, 1]) for (let k = -1; k <= 1; k++) { octx.beginPath(); octx.moveTo(s * g.w * 0.5, k * g.w * 0.13); octx.lineTo(s * g.w * 0.28, k * g.w * 0.13 + g.w * 0.03); octx.stroke(); } });
      at(g.nose, g.ang, () => tri([-g.w * 0.06, -g.w * 0.02], [g.w * 0.06, -g.w * 0.02], [0, g.w * 0.05], '#ff6f93'));
    },
    wide(g) { warp(g.c.x, g.c.y, g.w * 0.95, g.h * 0.85, 1.55, 1); },
    tall(g) { warp(g.c.x, g.c.y, g.w * 0.85, g.h * 1.0, 1, 1.55); },
    skinny(g) { warp(g.c.x, g.c.y, g.w * 0.95, g.h * 0.85, 0.62, 1); },
    tinyHead(g) { warp(g.c.x, g.c.y, g.h * 0.95, g.h * 0.95, 0.55, 0.55); },
    jelly(g, t) { warp(g.c.x, g.c.y, g.h * 0.9, g.h * 0.9, 1 + Math.sin(t * 5) * 0.4, 1 - Math.sin(t * 5) * 0.32); },
    tinyEyes(g) { for (const e of [g.le, g.re]) warp(e.x, e.y, g.eyeD * 0.6, g.eyeD * 0.6, 0.4, 0.4); },
    bigForehead(g) { const p = { x: g.top.x - g.u.x * g.h * 0.12, y: g.top.y - g.u.y * g.h * 0.12 }; warp(p.x, p.y, g.w * 0.62, g.h * 0.4, 1.7, 1.7); },
    laugh(g, t) { bulge(g.mouth.x, g.mouth.y, g.w * 0.45, 1.9 + Math.sin(t * 11) * 0.8); emoji('😂', { x: g.top.x + g.w * 0.8, y: g.top.y + g.h * 0.2 + Math.sin(t * 11) * 6 }, g.w * 0.32, Math.sin(t * 11) * 0.3); },
    googly(g, t) { [g.le, g.re].forEach((e, i) => at(e, g.ang, () => { const r = g.eyeD * 0.44; octx.fillStyle = '#fff'; octx.strokeStyle = '#111'; octx.lineWidth = 3.5; octx.beginPath(); octx.arc(0, 0, r, 0, 7); octx.fill(); octx.stroke(); octx.fillStyle = '#111'; octx.beginPath(); octx.arc(Math.sin(t * 6 + i * 2) * r * 0.4, Math.cos(t * 5 + i) * r * 0.35, r * 0.42, 0, 7); octx.fill(); })); },
    cyclops(g) { const p = g.eyes; at(p, g.ang, () => { const r = g.eyeD * 0.62; octx.fillStyle = '#fff'; octx.strokeStyle = '#111'; octx.lineWidth = 4; octx.beginPath(); octx.arc(0, 0, r, 0, 7); octx.fill(); octx.stroke(); octx.fillStyle = '#2d7dd2'; octx.beginPath(); octx.arc(0, 0, r * 0.5, 0, 7); octx.fill(); octx.fillStyle = '#000'; octx.beginPath(); octx.arc(0, 0, r * 0.25, 0, 7); octx.fill(); octx.fillStyle = '#fff'; octx.beginPath(); octx.arc(-r * 0.15, -r * 0.15, r * 0.1, 0, 7); octx.fill(); }); },
  };

  /* ---------- فهرست برای رابط ---------- */
  const LIST = {
    filter: [['cartoon', '🎨', 'کارتونی'], ['neon', '💡', 'نئون'], ['pixel', '👾', 'پیکسلی'], ['thermal', '🌡️', 'حرارتی'], ['vintage', '📽️', 'فیلم قدیمی'], ['psy', '🌈', 'روانگردان'], ['negative', '🌀', 'منفی'], ['ghost', '👻', 'روح'], ['wave', '🌊', 'موج آب'], ['mirror', '🪞', 'قرینه'], ['kaleido', '🔮', 'کالیدوسکوپ']],
    bg: [['blur', '🫧', 'تاری پس‌زمینه'], ['space', '🪐', 'فضا'], ['beach', '🏖️', 'ساحل غروب'], ['forest', '🧚', 'جنگل جادویی'], ['cyber', '🌃', 'شهر نئونی'], ['hearts', '💗', 'قلب‌ها'], ['matrix', '💻', 'ماتریکس'], ['clouds', '🌤️', 'ابر و رنگین‌کمان']],
    face: [['dog', '🐶', 'سگ'], ['cat', '🐱', 'گربه'], ['clown', '🤡', 'دلقک'], ['devil', '😈', 'شیطان'], ['angel', '😇', 'فرشته'], ['glasses', '😎', 'عینک'], ['crown', '👑', 'تاج'], ['love', '😍', 'عاشق'], ['alien', '👽', 'بیگانه'], ['gentle', '🎩', 'آقای سبیلو'], ['bigEyes', '👀', 'چشم درشت'], ['popEyes', '🤪', 'چشم‌های بیرون‌زده'], ['bigHead', '🎈', 'کله‌گنده'], ['bigMouth', '👄', 'دهن گنده'], ['bigNose', '👃', 'دماغ گنده'], ['fish', '🐟', 'چشم ماهی'], ['pig', '🐷', 'خوک'], ['monkey', '🐵', 'میمون'], ['rabbit', '🐰', 'خرگوش دندون‌گنده'], ['bear', '🐻', 'خرس'], ['tiger', '🐯', 'ببر'], ['unicorn', '🦄', 'تک‌شاخ'], ['pirate', '🏴‍☠️', 'دزد دریایی'], ['santa', '🎅', 'بابانوئل'], ['cowboy', '🤠', 'کابوی'], ['nerd', '🤓', 'اُمُل'], ['cry', '😭', 'گریه'], ['rainbowMouth', '🌈', 'رنگین‌کمان از دهن'], ['fireBreath', '🐉', 'آتش از دهن'], ['kiss', '😘', 'بوسه'], ['tongue', '😛', 'زبون‌درازی'], ['sweat', '😅', 'عرق‌ریزان'], ['party', '🥳', 'جشن'], ['robot', '🤖', 'ربات'], ['zombie', '🧟', 'زامبی'], ['vampire', '🧛', 'خون‌آشام'], ['flowers', '🌸', 'تاج گل'], ['googly', '👀', 'چشم‌های بامزه'], ['cyclops', '👁️', 'یک‌چشم'], ['laugh', '😂', 'خنده‌دار'], ['wide', '↔️', 'پهن‌شده'], ['tall', '↕️', 'کشیده'], ['skinny', '🥒', 'لاغر'], ['tinyHead', '🔬', 'کله‌ریز'], ['jelly', '🍮', 'ژله‌ای'], ['tinyEyes', '🐜', 'چشم‌ریز'], ['bigForehead', '🧠', 'پیشونی‌گنده']],
    rain: [['confetti', '🎉', 'کاغذ رنگی'], ['loveRain', '💖', 'بارش قلب'], ['snow', '❄️', 'برف'], ['stars', '🌟', 'ستاره'], ['money', '💸', 'بارش پول']],
  };
  const kind = (id) => (FILTERS[id] ? 'filter' : BG[id] ? 'bg' : FACE[id] ? 'face' : RAINS[id] ? 'rain' : null);

  /* ---------- حلقه پردازش ---------- */
  function toML(W, H, m) { const sc = m / Math.max(W, H), w = Math.round(W * sc), h = Math.round(H * sc); if (mlc.width !== w || mlc.height !== h) { mlc.width = w; mlc.height = h; } mlx.drawImage(src, 0, 0, w, h); }
  async function frame(gen) {
    if (gen !== st.gen || !st.run) return;
    const t0 = performance.now();
    try {
      if (vid.readyState >= 2 && vid.videoWidth) {
        const sc = Math.min(1, MAXS / Math.max(vid.videoWidth, vid.videoHeight)), W = Math.round(vid.videoWidth * sc), H = Math.round(vid.videoHeight * sc);
        if (W !== st.W || H !== st.H) { st.W = W; st.H = H; src.width = out.width = tmp.width = W; src.height = out.height = tmp.height = H; trail = null; }
        sctx.drawImage(vid, 0, 0, W, H); const id = st.cur, k = kind(id), t = (t0 - st.t0) / 1000;
        octx.clearRect(0, 0, W, H);
        if (k === 'face') { const m = await getFace(); if (gen !== st.gen) return; toML(W, H, 224); await m.send({ image: mlc }); octx.drawImage(src, 0, 0); if (st.lm) FACE[id](geom(st.lm, W, H), t); }
        else if (k === 'bg') { if (id === 'blur' || true) { const m = await getSeg(); if (gen !== st.gen) return; if (!st.seg || (skip++ & 1) === 0) { toML(W, H, 256); await m.send({ image: mlc }); } } BG[id](t, W, H); if (st.seg) { tctx.globalCompositeOperation = 'source-over'; tctx.clearRect(0, 0, W, H); tctx.drawImage(src, 0, 0); tctx.globalCompositeOperation = 'destination-in'; tctx.filter = 'blur(2px)'; tctx.drawImage(st.seg, 0, 0, W, H); tctx.filter = 'none'; tctx.globalCompositeOperation = 'source-over'; octx.drawImage(tmp, 0, 0); } else octx.drawImage(src, 0, 0); }
        else if (k === 'filter') FILTERS[id](t, W, H);
        else if (k === 'rain') RAINS[id](t, W, H);
        else octx.drawImage(src, 0, 0);
      }
    } catch (e) { console.warn('fx', e); }
    if (gen !== st.gen) return;
    const dt = performance.now() - t0; ema = ema * 0.9 + dt * 0.1;
    if (++nfr % 25 === 0) { if (ema > 85 && MAXS > 240) { MAXS = MAXS > 560 ? 480 : MAXS > 420 ? 360 : 240; st.W = 0; ema = 50; } }
    setTimeout(() => frame(gen), Math.max(0, (ema > 70 ? 66 : 42) - dt));
  }
  function ensure() {
    if (vid) return;
    vid = document.createElement('video'); vid.muted = true; vid.playsInline = true; vid.autoplay = true;
    src = cv(2, 2); sctx = src.getContext('2d', { willReadFrequently: true }); out = cv(2, 2); octx = out.getContext('2d', { willReadFrequently: true }); tmp = cv(2, 2); tctx = tmp.getContext('2d', { willReadFrequently: true });
    small = cv(64, 64); smctx = small.getContext('2d'); mlc = cv(2, 2); mlx = mlc.getContext('2d');
  }
  function swapTrack(newT, oldT) {
    const s = st.stream; if (!s) return;
    if (oldT) s.removeTrack(oldT); s.addTrack(newT);
    for (const pc of st.pcs()) pc.getSenders().forEach((x) => { if (x.track && x.track.kind === 'video') x.replaceTrack(newT); });
    if (st.preview) { st.preview.srcObject = s; st.preview.play().catch(() => {}); }
  }
  const api = {
    LIST, get cur() { return st.cur; },
    /** ctx = { stream, pcs: () => RTCPeerConnection[], preview: HTMLVideoElement } */
    async apply(id, ctx) {
      ensure(); const was = st.cur; if (ctx) { st.stream = ctx.stream; st.pcs = ctx.pcs; st.preview = ctx.preview; }
      if (!st.stream) return;
      if (id === 'none') {
        if (st.out) { st.raw.enabled = st.out.enabled; st.gen++; st.run = false; st.cur = 'none'; swapTrack(st.raw, st.out); st.out.stop(); st.out = null; st.raw = null; vid.srcObject = null; st.lm = null; st.seg = null; }
        st.cur = 'none'; return;
      }
      const k = kind(id); const need = k === 'face' ? getFace : k === 'bg' ? getSeg : null;
      if (need) await need();
      st.cur = id; st.lm = null; st.seg = null;
      if (!st.out) {
        const raw = st.stream.getVideoTracks()[0]; if (!raw) return;
        st.raw = raw; vid.srcObject = new MediaStream([raw]); await vid.play().catch(() => {});
        if (!vid.videoWidth) await new Promise((r) => { vid.onloadedmetadata = r; setTimeout(r, 1500); });
        st.W = 0; const sc = Math.min(1, MAXS / Math.max(vid.videoWidth || 640, vid.videoHeight || 480)); out.width = Math.round((vid.videoWidth || 640) * sc); out.height = Math.round((vid.videoHeight || 480) * sc);
        st.out = out.captureStream(30).getVideoTracks()[0]; st.out.enabled = raw.enabled; swapTrack(st.out, raw);
        st.run = true; st.gen++; frame(st.gen);
      }
    },
    /* استیکر: برش آدم از عکس (روی خود گوشی) + حاشیهٔ سفید */
    async cutout(img, size = 512) {
      if (!models.segG) {
        await loadScript('/fx/selfie_segmentation.js');
        const m = new SelfieSegmentation({ locateFile: (f) => '/fx/' + f }); m.setOptions({ modelSelection: 0 });
        m.onResults((r) => { models.segGres = r.segmentationMask; });
        await m.initialize(); models.segG = m;
      }
      const sc = Math.min(1, size / Math.max(img.width, img.height)), w = Math.max(8, Math.round(img.width * sc)), h = Math.max(8, Math.round(img.height * sc));
      const base = cv(w, h); base.getContext('2d').drawImage(img, 0, 0, w, h);
      models.segGres = null; await models.segG.send({ image: base });
      if (!models.segGres) throw new Error('seg');
      const mk = cv(w, h), mx = mk.getContext('2d'); mx.drawImage(models.segGres, 0, 0, w, h);
      const id = mx.getImageData(0, 0, w, h), d = id.data; let cnt = 0;
      for (let i = 0; i < d.length; i += 4) { const a = Math.max(0, Math.min(255, (d[i + 3] - 90) * 3)); d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = a; if (a > 128) cnt++; }
      if (cnt < w * h * 0.02) throw new Error('noperson');
      mx.putImageData(id, 0, 0);
      const soft = cv(w, h), sx = soft.getContext('2d'); sx.filter = 'blur(1.2px)'; sx.drawImage(mk, 0, 0);
      const subj = cv(w, h), ux = subj.getContext('2d'); ux.drawImage(soft, 0, 0); ux.globalCompositeOperation = 'source-in'; ux.drawImage(base, 0, 0);
      const r = Math.max(4, Math.round(Math.max(w, h) / 64)), pad = r + 4, W = w + pad * 2, H = h + pad * 2;
      const out = cv(W, H), ox = out.getContext('2d');
      const sil = cv(W, H), lx = sil.getContext('2d'); lx.drawImage(soft, pad, pad); lx.globalCompositeOperation = 'source-in'; lx.fillStyle = '#fff'; lx.fillRect(0, 0, W, H);
      ox.shadowColor = 'rgba(0,0,0,.35)'; ox.shadowBlur = 5;
      for (let a = 0; a < 24; a++) { const t = (a / 24) * Math.PI * 2; ox.drawImage(sil, Math.cos(t) * r, Math.sin(t) * r); }
      ox.shadowColor = 'transparent'; ox.drawImage(sil, 0, 0); ox.drawImage(subj, pad, pad);
      // برش به مرز محتوا
      const od = ox.getImageData(0, 0, W, H).data; let x0 = W, y0 = H, x1 = 0, y1 = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (od[(y * W + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const cw = x1 - x0 + 1, ch = y1 - y0 + 1, fin = cv(cw, ch); fin.getContext('2d').drawImage(out, x0, y0, cw, ch, 0, 0, cw, ch);
      return fin;
    },
    stop() { if (st.cur !== 'none') return api.apply('none'); },
  };
  return api;
})();
window.FX = FX;
