/* XT12: استودیوی نقاشی دو نفره — دو تختهٔ افقی (من / او)، ابزار و برچسب‌های آماده، همگام زنده، با گفتگوی صوتی */
const XT12 = (() => {
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const W = 1000, H = 600, MAXOPS = 400;
  const COLORS = ['#111111', '#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#8e24aa', '#6d4c41', '#ec407a', '#ffffff'];
  const BGS = { white: 'سفید', day: '🌤️ روز', night: '🌙 شب', sea: '🌊 دریا', sunset: '🌅 غروب' };
  const EMO = {
    '🌿 طبیعت': ['🌳', '🌲', '🌴', '🌵', '🌷', '🌻', '🌼', '🌹', '🍄', '🍀', '🌾', '🪨', '⛰️', '🌋', '🏝️', '🍎', '🍓'],
    '🏠 ساختمان': ['🏠', '🏡', '🏫', '🏰', '⛺', '🏢', '🕌', '🛖', '⛪', '🗼', '🎡', '🎪', '⛲', '🌉', '🚪', '🪟'],
    '🧒 آدم‌ها': ['🧒', '👧', '👦', '👨', '👩', '👴', '👵', '🧑‍🚀', '🦸', '🧙', '🧚', '🧜', '👸', '🤴', '🥷', '👮', '🧑‍🍳', '🤖', '👽', '👹', '🧞'],
    '🐾 حیوانات': ['🐶', '🐱', '🐰', '🐻', '🦁', '🐯', '🐘', '🦒', '🐴', '🐮', '🐑', '🐔', '🐧', '🦉', '🐦', '🦋', '🐝', '🐞', '🐢', '🐠', '🐬', '🦈', '🐙', '🦀', '🐉', '🦄'],
    '☀️ آسمان': ['☀️', '🌙', '⭐', '🌟', '☁️', '⛅', '🌈', '⚡', '❄️', '☔', '🌧️', '💨', '🪐', '🌍', '☄️', '🎈'],
    '🚗 وسیله': ['🚗', '🚌', '🚲', '🚂', '✈️', '🚁', '🚀', '⛵', '🚢', '🛸', '🚜', '🚒', '🚓', '🛴'],
    '🎁 چیزها': ['⚽', '🏀', '🎁', '🎂', '🍦', '🧸', '🎨', '📚', '🔑', '💎', '👑', '🏆', '🎸', '❤️', '🔥', '💧'],
  };
  const CUSTOM = { tre: '🌳 درخت', hse: '🏠 خانه', sun: '☀️ خورشید', moo: '🌙 ماه', cld: '☁️ ابر', rbw: '🌈 رنگین‌کمان', riv: '🏞️ رودخانه', brg: '🌉 پل', mtn: '⛰️ کوه', flw: '🌸 گل', per: '🧍 آدم', car: '🚗 ماشین', bot: '⛵ قایق', grs: '🌱 چمن', fen: '🚧 حصار' };
  const EMOSET = new Set(Object.values(EMO).flat());
  let P = null;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, +v || 0));

  /* ---------- نقاشی ---------- */
  const bgDraw = (cx, k) => {
    const g = (stops, y0 = 0, y1 = H) => { const gr = cx.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); cx.fillStyle = gr; };
    if (k === 'day') { g([[0, '#7ec8ff'], [1, '#d6f0ff']], 0, 420); cx.fillRect(0, 0, W, H); cx.fillStyle = '#6cc04a'; cx.fillRect(0, 420, W, H - 420); }
    else if (k === 'night') { g([[0, '#0b1636'], [1, '#2b3a6b']], 0, 420); cx.fillRect(0, 0, W, H); cx.fillStyle = '#fff'; for (let i = 0; i < 40; i++) cx.fillRect((i * 173) % W, (i * 97) % 400, 3, 3); cx.fillStyle = '#1e3b2a'; cx.fillRect(0, 420, W, H - 420); }
    else if (k === 'sea') { g([[0, '#9be0ff'], [0.45, '#e6f7ff'], [0.46, '#2f8fd8'], [1, '#12508c']]); cx.fillRect(0, 0, W, H); }
    else if (k === 'sunset') { g([[0, '#5b3a8c'], [0.5, '#ff8a5c'], [0.75, '#ffd27a']], 0, 440); cx.fillRect(0, 0, W, H); cx.fillStyle = '#3d5a3a'; cx.fillRect(0, 440, W, H - 440); }
    else { cx.fillStyle = '#fff'; cx.fillRect(0, 0, W, H); }
  };
  const C = {
    tre: (cx, z) => { cx.fillStyle = '#7b4a24'; cx.fillRect(-z * 0.08, 0, z * 0.16, z * 0.5); cx.fillStyle = '#2e9e3f'; [[0, -z * 0.15, 0.4], [-z * 0.25, 0.05 * z, 0.3], [z * 0.25, 0.05 * z, 0.3], [0, -z * 0.4, 0.28]].forEach(([x, y, r]) => { cx.beginPath(); cx.arc(x, y, r * z, 0, 7); cx.fill(); }); },
    hse: (cx, z) => { cx.fillStyle = '#f2d7a0'; cx.fillRect(-z * 0.4, -z * 0.1, z * 0.8, z * 0.5); cx.fillStyle = '#c0392b'; cx.beginPath(); cx.moveTo(-z * 0.5, -z * 0.1); cx.lineTo(0, -z * 0.5); cx.lineTo(z * 0.5, -z * 0.1); cx.fill(); cx.fillStyle = '#7b4a24'; cx.fillRect(-z * 0.08, z * 0.15, z * 0.16, z * 0.25); cx.fillStyle = '#8fd3ff'; cx.fillRect(-z * 0.32, 0, z * 0.14, z * 0.14); cx.fillRect(z * 0.18, 0, z * 0.14, z * 0.14); },
    sun: (cx, z) => { cx.strokeStyle = '#ffb300'; cx.lineWidth = z * 0.05; for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; cx.beginPath(); cx.moveTo(Math.cos(a) * z * 0.34, Math.sin(a) * z * 0.34); cx.lineTo(Math.cos(a) * z * 0.5, Math.sin(a) * z * 0.5); cx.stroke(); } cx.fillStyle = '#ffd43b'; cx.beginPath(); cx.arc(0, 0, z * 0.28, 0, 7); cx.fill(); },
    moo: (cx, z) => { cx.fillStyle = '#fff3b0'; cx.beginPath(); cx.arc(0, 0, z * 0.35, 0, 7); cx.fill(); cx.globalCompositeOperation = 'destination-out'; cx.beginPath(); cx.arc(z * 0.18, -z * 0.06, z * 0.3, 0, 7); cx.fill(); cx.globalCompositeOperation = 'source-over'; },
    cld: (cx, z) => { cx.fillStyle = '#fff'; cx.strokeStyle = '#cfd8dc'; cx.lineWidth = 2; [[-0.25, 0.05, 0.2], [0, -0.08, 0.27], [0.27, 0.05, 0.2], [0, 0.08, 0.22]].forEach(([x, y, r]) => { cx.beginPath(); cx.arc(x * z, y * z, r * z, 0, 7); cx.fill(); }); },
    rbw: (cx, z) => { ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#3949ab', '#8e24aa'].forEach((c, i) => { cx.strokeStyle = c; cx.lineWidth = z * 0.07; cx.beginPath(); cx.arc(0, z * 0.25, z * (0.5 - i * 0.06), Math.PI, 0); cx.stroke(); }); },
    riv: (cx, z) => { cx.fillStyle = '#3d9be9'; cx.beginPath(); cx.moveTo(-z * 1.5, 0); cx.bezierCurveTo(-z, -z * 0.35, -z * 0.5, z * 0.35, 0, 0); cx.bezierCurveTo(z * 0.5, -z * 0.35, z, z * 0.35, z * 1.5, 0); cx.lineTo(z * 1.5, z * 0.4); cx.bezierCurveTo(z, z * 0.75, z * 0.5, 0.05 * z, 0, z * 0.4); cx.bezierCurveTo(-z * 0.5, z * 0.75, -z, z * 0.05, -z * 1.5, z * 0.4); cx.fill(); cx.strokeStyle = '#bfe5ff'; cx.lineWidth = z * 0.03; cx.beginPath(); cx.moveTo(-z * 0.9, z * 0.15); cx.quadraticCurveTo(-z * 0.7, 0, -z * 0.5, z * 0.15); cx.moveTo(z * 0.3, z * 0.2); cx.quadraticCurveTo(z * 0.5, 0.05 * z, z * 0.7, z * 0.2); cx.stroke(); },
    brg: (cx, z) => { cx.fillStyle = '#a0522d'; cx.beginPath(); cx.moveTo(-z * 0.7, 0); cx.quadraticCurveTo(0, -z * 0.5, z * 0.7, 0); cx.lineTo(z * 0.7, z * 0.1); cx.quadraticCurveTo(0, -z * 0.35, -z * 0.7, z * 0.1); cx.fill(); cx.strokeStyle = '#6d3a1a'; cx.lineWidth = z * 0.03; for (let i = -3; i <= 3; i++) { const x = (i * z) / 5; const y = -z * 0.27 * (1 - (x / (z * 0.7)) ** 2); cx.beginPath(); cx.moveTo(x, y + z * 0.05); cx.lineTo(x, y + z * 0.18 + 0 * y); cx.stroke(); } cx.fillStyle = '#8d6e63'; cx.fillRect(-z * 0.7, z * 0.1, z * 0.12, z * 0.3); cx.fillRect(z * 0.58, z * 0.1, z * 0.12, z * 0.3); },
    mtn: (cx, z) => { cx.fillStyle = '#78909c'; cx.beginPath(); cx.moveTo(-z * 0.6, z * 0.35); cx.lineTo(0, -z * 0.45); cx.lineTo(z * 0.6, z * 0.35); cx.fill(); cx.fillStyle = '#fff'; cx.beginPath(); cx.moveTo(-z * 0.17, -z * 0.15); cx.lineTo(0, -z * 0.45); cx.lineTo(z * 0.17, -z * 0.15); cx.lineTo(z * 0.05, -z * 0.2); cx.lineTo(-z * 0.04, -z * 0.12); cx.fill(); },
    flw: (cx, z) => { cx.strokeStyle = '#2e7d32'; cx.lineWidth = z * 0.06; cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(0, z * 0.45); cx.stroke(); cx.fillStyle = '#ec407a'; for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; cx.beginPath(); cx.arc(Math.cos(a) * z * 0.17, Math.sin(a) * z * 0.17, z * 0.13, 0, 7); cx.fill(); } cx.fillStyle = '#fdd835'; cx.beginPath(); cx.arc(0, 0, z * 0.1, 0, 7); cx.fill(); },
    per: (cx, z) => { cx.strokeStyle = '#333'; cx.lineWidth = z * 0.05; cx.fillStyle = '#ffcc99'; cx.beginPath(); cx.arc(0, -z * 0.35, z * 0.12, 0, 7); cx.fill(); cx.stroke(); cx.fillStyle = '#1e88e5'; cx.fillRect(-z * 0.1, -z * 0.22, z * 0.2, z * 0.3); cx.beginPath(); cx.moveTo(-z * 0.1, -z * 0.18); cx.lineTo(-z * 0.25, 0); cx.moveTo(z * 0.1, -z * 0.18); cx.lineTo(z * 0.25, 0); cx.moveTo(-z * 0.05, z * 0.08); cx.lineTo(-z * 0.12, z * 0.35); cx.moveTo(z * 0.05, z * 0.08); cx.lineTo(z * 0.12, z * 0.35); cx.stroke(); },
    car: (cx, z) => { cx.fillStyle = '#e53935'; cx.fillRect(-z * 0.4, -z * 0.05, z * 0.8, z * 0.22); cx.fillRect(-z * 0.22, -z * 0.25, z * 0.44, z * 0.2); cx.fillStyle = '#bfe5ff'; cx.fillRect(-z * 0.18, -z * 0.22, z * 0.15, z * 0.14); cx.fillRect(z * 0.03, -z * 0.22, z * 0.15, z * 0.14); cx.fillStyle = '#222'; [-0.25, 0.25].forEach((x) => { cx.beginPath(); cx.arc(x * z, z * 0.17, z * 0.1, 0, 7); cx.fill(); }); },
    bot: (cx, z) => { cx.fillStyle = '#8d6e63'; cx.beginPath(); cx.moveTo(-z * 0.45, 0); cx.lineTo(z * 0.45, 0); cx.lineTo(z * 0.3, z * 0.18); cx.lineTo(-z * 0.3, z * 0.18); cx.fill(); cx.strokeStyle = '#5d4037'; cx.lineWidth = z * 0.03; cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(0, -z * 0.5); cx.stroke(); cx.fillStyle = '#fff'; cx.beginPath(); cx.moveTo(z * 0.03, -z * 0.5); cx.lineTo(z * 0.3, -z * 0.05); cx.lineTo(z * 0.03, -z * 0.05); cx.fill(); },
    grs: (cx, z) => { cx.strokeStyle = '#3aa335'; cx.lineWidth = z * 0.04; for (let i = -4; i <= 4; i++) { cx.beginPath(); cx.moveTo(i * z * 0.1, z * 0.15); cx.quadraticCurveTo(i * z * 0.1 + z * 0.04, -z * 0.05, i * z * 0.1 + z * 0.08 * Math.sign(i || 1), -z * 0.2 - (i % 2) * z * 0.05); cx.stroke(); } },
    fen: (cx, z) => { cx.fillStyle = '#c8a165'; for (let i = -4; i <= 4; i++) cx.fillRect(i * z * 0.12 - z * 0.03, -z * 0.15, z * 0.06, z * 0.3); cx.fillRect(-z * 0.55, -z * 0.08, z * 1.1, z * 0.04); cx.fillRect(-z * 0.55, z * 0.05, z * 1.1, z * 0.04); },
  };
  const opDraw = (cx, o) => {
    if (o.t === 's') { if (!o.p.length) return; cx.strokeStyle = o.c; cx.lineWidth = o.w; cx.lineCap = 'round'; cx.lineJoin = 'round'; cx.beginPath(); cx.moveTo(o.p[0][0], o.p[0][1]); if (o.p.length === 1) cx.lineTo(o.p[0][0] + 0.1, o.p[0][1]); for (let i = 1; i < o.p.length; i++) cx.lineTo(o.p[i][0], o.p[i][1]); cx.stroke(); return; }
    cx.save(); cx.translate(o.x, o.y);
    if (C[o.id]) C[o.id](cx, o.z); else { cx.font = Math.round(o.z) + 'px "Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(o.id, 0, 0); }
    cx.restore();
  };
  const render = (b, ghost) => { const cx = b.cx; cx.clearRect(0, 0, W, H); bgDraw(cx, b.bg); b.ops.forEach((o) => opDraw(cx, o)); if (ghost) { cx.globalAlpha = 0.55; opDraw(cx, ghost); cx.globalAlpha = 1; } };

  /* ---------- پاک‌سازی ورودی از حریف ---------- */
  const okId = (id) => (CUSTOM[id] ? id : (typeof id === 'string' && EMOSET.has(id) ? id : null));
  const cleanOp = (o) => {
    if (!o || typeof o !== 'object') return null;
    if (o.t === 's') { const p = (Array.isArray(o.p) ? o.p : []).slice(0, 600).map((q) => [clamp(q[0], 0, W), clamp(q[1], 0, H)]); return { t: 's', c: /^#[0-9a-f]{6}$/i.test(o.c) ? o.c : '#111111', w: clamp(o.w, 1, 60), p }; }
    if (o.t === 'm') { const id = okId(o.id); if (!id) return null; return { t: 'm', id, x: clamp(o.x, 0, W), y: clamp(o.y, 0, H), z: clamp(o.z, 30, 400) }; }
    return null;
  };

  /* ---------- شبکه ---------- */
  const send = (a, extra) => { if (P) sendCtl(P.peer, { k: 'pt', a, ...(extra || {}) }); };
  function addOp(b, o, local) { b.ops.push(o); if (b.ops.length > MAXOPS) b.ops.shift(); render(b); if (local) send('op', { o }); }

  /* ---------- رابط ---------- */
  function mount() {
    if (P.box) return;
    const box = el('div'); box.id = 'pnt'; box.style.cssText = 'position:fixed;inset:0;z-index:31;overflow-y:auto;background:#1b2330;color:#fff;display:flex;flex-direction:column;font-size:15px';
    const hd = el('div'); hd.style.cssText = 'display:flex;align-items:center;gap:8px;padding:8px 10px;background:#111826';
    const ttl = el('b', '', '🎨 نقاشی با ' + titleOf(P.peer)); ttl.style.cssText = 'flex:1;font-size:16px';
    const mkh = (t, f) => { const b = el('button', '', t); b.type = 'button'; b.style.cssText = 'font:inherit;font-size:20px;border:0;border-radius:12px;padding:6px 12px;background:#ffffff1f;color:#fff'; b.onclick = f; return b; };
    P.mic = mkh('🎤', () => voiceToggle()); P.mic.id = 'pntMic';
    hd.append(ttl, P.mic, mkh('📤', shareImg), mkh('✕', () => end(true)));
    const lab = (t) => { const d = el('div', '', t); d.style.cssText = 'font-size:12px;opacity:.8;padding:3px 10px;'; return d; };
    const mkc = () => { const c = el('canvas'); c.width = W; c.height = H; c.style.cssText = 'width:100%;display:block;background:#fff;touch-action:none;border-top:2px solid #0006;border-bottom:2px solid #0006'; return c; };
    P.mine = { ops: [], bg: 'day', cv: mkc() }; P.theirs = { ops: [], bg: 'day', cv: mkc() };
    P.mine.cx = P.mine.cv.getContext('2d'); P.theirs.cx = P.theirs.cv.getContext('2d');
    P.lab2 = lab('🎨 تختهٔ ' + titleOf(P.peer) + ' (فقط تماشا)');
    box.append(hd, lab('✏️ تختهٔ من'), P.mine.cv, P.lab2, P.theirs.cv, tools());
    document.body.append(box); P.box = box; render(P.mine); render(P.theirs); bind(P.mine.cv);
  }
  function tools() {
    const t = el('div'); t.style.cssText = 'position:sticky;bottom:0;max-height:38vh;overflow-y:auto;margin-top:auto;padding:8px 8px 18px;background:#111826;box-shadow:0 -4px 12px #0008;display:flex;flex-direction:column;gap:8px';
    const row = () => { const r = el('div'); r.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;align-items:center'; return r; };
    const chip = (x, on, f) => { const b = el('button', '', x); b.type = 'button'; b.style.cssText = 'font:inherit;font-size:14px;border-radius:14px;border:1px solid #ffffff33;padding:6px 10px;color:#fff;background:' + (on ? '#7c5cff' : '#ffffff14'); b.onclick = f; return b; };
    const r1 = row(), r2 = row(), r3 = row(), r4 = row(), r5 = row();
    const refresh = () => { r1.replaceChildren(); r2.replaceChildren(); r3.replaceChildren(); r4.replaceChildren(); r5.replaceChildren();
      [['pen', '✏️ قلم'], ['er', '🧽 پاک‌کن'], ['stamp', '🧩 برچسب']].forEach(([k, l]) => r1.append(chip(l, P.tool === k, () => { P.tool = k; refresh(); })));
      r1.append(chip('↩️ برگردان', false, undo), chip('🗑️ پاک‌کردن همه', false, clear));
      COLORS.forEach((c) => { const b = el('button'); b.type = 'button'; b.style.cssText = 'width:30px;height:30px;border-radius:50%;border:3px solid ' + (P.col === c && P.tool === 'pen' ? '#fff' : '#ffffff44') + ';background:' + c; b.onclick = () => { P.col = c; P.tool = 'pen'; refresh(); }; r2.append(b); });
      if (P.tool !== 'stamp') [4, 9, 18, 32].forEach((w) => r3.append(chip('●'.repeat(1) + ' ' + w, P.wd === w, () => { P.wd = w; refresh(); })));
      else { [['کوچک', 70], ['متوسط', 120], ['بزرگ', 200], ['خیلی بزرگ', 320]].forEach(([l, z]) => r3.append(chip(l, P.z === z, () => { P.z = z; refresh(); }))); }
      r3.append(...Object.entries(BGS).map(([k, l]) => chip(l, P.mine && P.mine.bg === k, () => { P.mine.bg = k; render(P.mine); send('bg', { b: k }); refresh(); })));
      if (P.tool === 'stamp') {
        r4.append(...Object.keys(EMO).map((k) => chip(k, P.tab === k, () => { P.tab = k; refresh(); })), chip('🎨 نقاشی‌شده', P.tab === 'c', () => { P.tab = 'c'; refresh(); }));
        if (P.tab === 'c') Object.entries(CUSTOM).forEach(([id, l]) => r5.append(chip(l, P.stamp === id, () => { P.stamp = id; refresh(); })));
        else (EMO[P.tab] || []).forEach((e) => { const b = chip(e, P.stamp === e, () => { P.stamp = e; refresh(); }); b.style.fontSize = '24px'; r5.append(b); });
      }
    };
    P.refresh = refresh; refresh(); t.append(r1, r2, r3, r4, r5); return t;
  }
  function bind(cv) {
    let cur = null, ghost = null, lastSend = 0, sent = 0, sid = 0;
    const pt = (e) => { const r = cv.getBoundingClientRect(); return [Math.round(((e.clientX - r.left) / r.width) * W), Math.round(((e.clientY - r.top) / r.height) * H)]; };
    const flush = (done) => { if (!cur) return; const pts = cur.p.slice(sent); if (pts.length || done) { send('st', { id: sid, c: cur.c, w: cur.w, p: pts.slice(0, 200), d: done ? 1 : 0 }); sent = cur.p.length; } lastSend = Date.now(); };
    cv.addEventListener('pointerdown', (e) => {
      e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
      const q = pt(e);
      if (P.tool === 'stamp') { ghost = { t: 'm', id: P.stamp, x: q[0], y: q[1], z: P.z }; render(P.mine, ghost); return; }
      cur = { t: 's', c: P.tool === 'er' ? '#ffffff' : P.col, w: P.tool === 'er' ? 34 : P.wd, p: [q] }; sid = Date.now() % 1e9; sent = 0; P.mine.ops.push(cur); render(P.mine); flush(false);
    });
    cv.addEventListener('pointermove', (e) => {
      const q = pt(e);
      if (ghost) { ghost.x = q[0]; ghost.y = q[1]; render(P.mine, ghost); return; }
      if (!cur) return; const l = cur.p[cur.p.length - 1]; if (Math.abs(q[0] - l[0]) + Math.abs(q[1] - l[1]) < 4) return; if (cur.p.length < 600) cur.p.push(q); render(P.mine); if (Date.now() - lastSend > 120) flush(false);
    });
    const up = () => {
      if (ghost) { const o = { ...ghost }; ghost = null; addOp(P.mine, o, true); return; }
      if (!cur) return; flush(true); cur = null; if (P.mine.ops.length > MAXOPS) P.mine.ops.shift(); render(P.mine);
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  }
  function undo() { if (!P || !P.mine.ops.length) return; P.mine.ops.pop(); render(P.mine); send('und'); }
  function clear() { if (!P || !window.confirm('تختهٔ تو پاک شود؟')) return; P.mine.ops = []; render(P.mine); send('clr'); }
  async function shareImg() { try { const out = el('canvas'); out.width = W; out.height = H * 2; const x = out.getContext('2d'); x.drawImage(P.mine.cv, 0, 0); x.drawImage(P.theirs.cv, 0, H); const b = await new Promise((r) => out.toBlob(r, 'image/png')); await sendFile(new File([b], 'painting-' + Date.now() + '.png', { type: 'image/png' }), { key: P.peer }); toast('📤 تصویر در چت فرستاده شد'); } catch (e) { toast('ارسال تصویر ناموفق بود'); } }

  /* ---------- گفتگوی صوتی ---------- */
  async function icecfg() { let ice = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }; try { ice = await api('/api/ice'); } catch (e) { /* ignore */ } return ice; }
  function vStop(notify) { if (!P) return; if (P.pc) { try { P.pc.close(); } catch (e) { /* ignore */ } P.pc = null; } if (P.stream) { P.stream.getTracks().forEach((t) => t.stop()); P.stream = null; } if (P.au) { P.au.srcObject = null; P.au.remove(); P.au = null; } P.voice = false; P.pend = []; if (P.mic) { P.mic.textContent = '🎤'; P.mic.style.background = '#ffffff1f'; } if (notify) send('ve'); }
  async function vSetup() {
    const ice = await icecfg(); const pc = new RTCPeerConnection({ ...ice, ...(typeof icePol === 'function' ? icePol() : {}) }); P.pc = pc; P.pend = [];
    P.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    P.stream.getTracks().forEach((t) => pc.addTrack(t, P.stream));
    pc.onicecandidate = (e) => { if (e.candidate) send('ic', { c: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate }); };
    pc.ontrack = (e) => { if (!P.au) { P.au = new Audio(); P.au.autoplay = true; document.body.append(P.au); } P.au.srcObject = e.streams[0]; const pr = P.au.play(); if (pr && pr.catch) pr.catch(() => toast('برای شنیدن صدا یک بار روی صفحه بزن')); };
    pc.onconnectionstatechange = () => { if (!P || !P.pc) return; const s = pc.connectionState; if (s === 'connected') { P.mic.textContent = '🎙️'; P.mic.style.background = '#2e9e5f'; toast('🎙️ صدا وصل شد'); } else if (s === 'failed') { toast('اتصال صدا برقرار نشد'); vStop(false); } };
    return pc;
  }
  async function voiceToggle() {
    if (!P) return; if (P.voice) { vStop(true); return toast('صدا قطع شد'); }
    if (!navigator.mediaDevices || !window.RTCPeerConnection) return toast('صدا در این دستگاه پشتیبانی نمی‌شود');
    P.voice = true; P.mic.textContent = '⏳';
    try { const pc = await vSetup(); const off = await pc.createOffer(); await pc.setLocalDescription(off); send('sd', { t: 'offer', sdp: off.sdp }); toast('در انتظار پاسخ ' + titleOf(P.peer)); } catch (e) { vStop(false); toast('اجازهٔ میکروفن داده نشد'); }
  }
  async function onOffer(sdp) {
    if (!P) return; if (P.pc && P.host) return; // تداخل: میزبان برنده است
    if (P.pc) vStop(false);
    P.voice = true; P.mic.textContent = '⏳';
    try { const pc = await vSetup(); await pc.setRemoteDescription({ type: 'offer', sdp }); const an = await pc.createAnswer(); await pc.setLocalDescription(an); send('sd', { t: 'answer', sdp: an.sdp }); await flushIce(); } catch (e) { vStop(true); toast('نتوانستم صدا را وصل کنم (اجازهٔ میکروفن؟)'); }
  }
  async function flushIce() { if (!P || !P.pc || !P.pc.remoteDescription) return; const q = P.pend || []; P.pend = []; for (const c of q) { try { await P.pc.addIceCandidate(c); } catch (e) { /* ignore */ } } }

  /* ---------- جلسه ---------- */
  function end(notify) { const p = P; if (!p) return; if (notify) send('end'); vStop(false); P = null; if (p.box) p.box.remove(); toast('نقاشی بسته شد'); }
  const fresh = (peer, host, joined) => ({ peer, host, joined, tool: 'pen', col: COLORS[0], wd: 9, stamp: '🌳', z: 120, tab: '🌿 طبیعت', pend: [] });
  function invite(key) {
    if (isGroup(key) || isBot(key)) return toast('نقاشی دو نفره فقط در گفتگوی دو نفره است');
    if (P) return toast('نقاشی باز است');
    P = fresh(key, true, false); send('inv'); toast('دعوت فرستاده شد؛ منتظر پیوستن ' + titleOf(key)); mount();
  }
  async function sendAll() {
    if (!P) return; send('bg', { b: P.mine.bg });
    for (const o of P.mine.ops.slice(-60)) { if (!P) return; if (o.t === 's') send('op', { o: { ...o, p: o.p.filter((_, i) => i % Math.max(1, Math.ceil(o.p.length / 150)) === 0) } }); else send('op', { o }); await new Promise((r) => setTimeout(r, 60)); }
  }
  function onCtl(d, b) {
    const from = d.from, a = String(b.a || '');
    if (a === 'inv') {
      if (P && P.peer === from) { P.joined = true; send('acc'); return; }
      if (P || (typeof call !== 'undefined' && call)) return sendCtl(from, { k: 'pt', a: 'busy' });
      pushMsg(from, { id: uid(), me: false, sys: true, t: '🎨 ' + titleOf(from) + ' تو را به نقاشی دو نفره دعوت کرد', ts: Date.now() });
      if (document.visibilityState !== 'visible') notify(titleOf(from), { body: '🎨 دعوت به نقاشی', tag: 'pt' });
      openSheet('🎨 ' + titleOf(from) + ' تو را به نقاشی دعوت کرد', [
        { label: '✅ بپیوند', fn: () => { if (P) return; P = fresh(from, false, true); sendCtl(from, { k: 'pt', a: 'acc' }); mount(); sendAll(); } },
        { label: '❌ رد', fn: () => sendCtl(from, { k: 'pt', a: 'rej' }) },
      ]);
      return;
    }
    if (!P || P.peer !== from) return;
    if (a === 'acc') { P.joined = true; toast(titleOf(from) + ' پیوست'); sendAll(); }
    else if (a === 'rej' || a === 'busy') { toast(a === 'rej' ? 'دعوت رد شد' : titleOf(from) + ' مشغول است'); end(false); }
    else if (a === 'end') { toast(titleOf(from) + ' نقاشی را بست'); end(false); }
    else if (a === 'bg') { if (BGS[b.b]) { P.theirs.bg = b.b; render(P.theirs); } }
    else if (a === 'op') { const o = cleanOp(b.o); if (o) addOp(P.theirs, o, false); }
    else if (a === 'st') {
      const k = 'r' + b.id; const T = P.theirs; let o = T.ops.find((x) => x._k === k);
      const c = cleanOp({ t: 's', c: b.c, w: b.w, p: b.p });
      if (!c) return; if (!o) { c._k = k; T.ops.push(c); if (T.ops.length > MAXOPS) T.ops.shift(); } else if (o.p.length < 900) o.p.push(...c.p);
      render(T);
    }
    else if (a === 'und') { P.theirs.ops.pop(); render(P.theirs); }
    else if (a === 'clr') { P.theirs.ops = []; render(P.theirs); }
    else if (a === 'sd') { if (b.t === 'offer') onOffer(String(b.sdp || '').slice(0, 20000)); else if (b.t === 'answer' && P.pc) { P.pc.setRemoteDescription({ type: 'answer', sdp: String(b.sdp || '').slice(0, 20000) }).then(flushIce).catch(() => {}); } }
    else if (a === 'ic') { const c = b.c; if (c && typeof c === 'object') { if (P.pc && P.pc.remoteDescription) P.pc.addIceCandidate(c).catch(() => {}); else P.pend.push(c); } }
    else if (a === 've') { vStop(false); toast('صدا قطع شد'); }
  }
  return { invite, onCtl, end, isOpen: () => !!P, close: () => end(true), _t: { P: () => P, CUSTOM, EMO } };
})();
window.XT12 = XT12;
