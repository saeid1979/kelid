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
    '🎁 چیزها': ['⚽', '🏀', '🎁', '🎂', '🍦', '🧸', '🎨', '📚', '🧹', '🔨', '⛏️', '🪓', '🔑', '💎', '👑', '🏆', '🎸', '❤️', '🔥', '💧'],
  };
  const G = {
    '🏠 خانه‌ها': ['hse', 'hs2', 'hs3', 'hs4', 'cst', 'tnt', 'dor', 'wel', 'wnd', 'fen', 'brk'],
    '🌳 درخت و گل': ['tre', 'pin', 'plm', 'fru', 'bar', 'bsh', 'flw', 'tul', 'sfl', 'cac', 'mus', 'grs'],
    '👨‍👩‍👧 خانواده': ['per', 'dad', 'mom', 'bby', 'gil', 'gpa', 'gma', 'bab'],
    '🧰 ابزار': ['stk', 'brm', 'dst', 'shv', 'bkt', 'lad', 'axe', 'hmr', 'wtr', 'rck', 'lmp', 'ben', 'sgn', 'fir'],
    '🎠 بازی': ['bal', 'kit', 'swg'],
    '🌉 منظره': ['sun', 'moo', 'cld', 'rbw', 'riv', 'brg', 'bwd', 'mtn', 'hil', 'lak', 'pth', 'car', 'bot'],
  };
  const CUSTOM = {}; Object.values(G).flat().forEach((id) => { CUSTOM[id] = 1; });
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
  const mk = (cx, z) => ({
    r: (c, x, y, w, h) => { cx.fillStyle = c; cx.fillRect(x * z, y * z, w * z, h * z); },
    o: (c, x, y, r) => { cx.fillStyle = c; cx.beginPath(); cx.arc(x * z, y * z, r * z, 0, 7); cx.fill(); },
    e: (c, x, y, a, b) => { cx.fillStyle = c; cx.beginPath(); cx.ellipse(x * z, y * z, a * z, b * z, 0, 0, 7); cx.fill(); },
    p: (c, ...q) => { cx.fillStyle = c; cx.beginPath(); q.forEach(([x, y], i) => (i ? cx.lineTo(x * z, y * z) : cx.moveTo(x * z, y * z))); cx.closePath(); cx.fill(); },
    l: (c, w, ...q) => { cx.strokeStyle = c; cx.lineWidth = w * z; cx.lineCap = 'round'; cx.lineJoin = 'round'; cx.beginPath(); q.forEach(([x, y], i) => (i ? cx.lineTo(x * z, y * z) : cx.moveTo(x * z, y * z))); cx.stroke(); },
  });
  const pers = (o) => (cx, z) => {
    const k = mk(cx, z), s = o.s || 1; cx.translate(0, 0.4 * z); cx.scale(s, s); cx.translate(0, -0.4 * z);
    const sk = o.skin || '#ffcc99', top = o.top, bot = o.bot || '#37474f', hair = o.hair || '#4e342e';
    if (o.dress) { k.l(sk, 0.05, [-0.05, 0.14], [-0.05, 0.38]); k.l(sk, 0.05, [0.05, 0.14], [0.05, 0.38]); }
    else { k.l(bot, 0.08, [-0.045, 0.06], [-0.05, 0.37]); k.l(bot, 0.08, [0.045, 0.06], [0.05, 0.37]); }
    k.e('#333', -0.06, 0.395, 0.06, 0.025); k.e('#333', 0.06, 0.395, 0.06, 0.025);
    if (o.hair2) k.e(hair, 0, -0.24, 0.13, 0.17);
    if (o.dress) k.p(top, [-0.08, -0.19], [0.08, -0.19], [0.17, 0.15], [-0.17, 0.15]); else k.r(top, -0.11, -0.19, 0.22, 0.28);
    k.l(top, 0.055, [-0.1, -0.16], [-0.2, 0.04]); k.l(top, 0.055, [0.1, -0.16], [0.2, 0.04]);
    k.o(sk, -0.2, 0.06, 0.03); k.o(sk, 0.2, 0.06, 0.03);
    k.o(sk, 0, -0.3, o.big ? 0.13 : 0.1);
    if (o.beard) k.e(o.beard, 0, -0.245, 0.075, 0.055);
    if (!o.bald) k.e(hair, 0, -0.355, 0.105, 0.055);
    k.o('#222', -0.035, -0.31, 0.012); k.o('#222', 0.035, -0.31, 0.012); k.l('#b0413e', 0.012, [-0.025, -0.27], [0.025, -0.27]);
    if (o.glass) { cx.strokeStyle = '#222'; cx.lineWidth = 0.01 * z; [-0.035, 0.035].forEach((x) => { cx.beginPath(); cx.arc(x * z, -0.31 * z, 0.028 * z, 0, 7); cx.stroke(); }); }
  };
  Object.assign(C, {
    hs2: (cx, z) => { const k = mk(cx, z); k.r('#795548', 0.12, -0.45, 0.09, 0.2); k.r('#a0693a', -0.4, -0.05, 0.8, 0.45); k.l('#7b4a24', 0.012, [-0.4, 0.07], [0.4, 0.07]); k.l('#7b4a24', 0.012, [-0.4, 0.19], [0.4, 0.19]); k.l('#7b4a24', 0.012, [-0.4, 0.31], [0.4, 0.31]); k.p('#5d4037', [-0.5, -0.05], [0, -0.42], [0.5, -0.05]); k.r('#3e2723', -0.07, 0.17, 0.14, 0.23); k.r('#ffe082', 0.16, 0.05, 0.17, 0.14); k.r('#ffe082', -0.33, 0.05, 0.17, 0.14); },
    hs3: (cx, z) => { const k = mk(cx, z); k.r('#ffe0b2', -0.3, -0.3, 0.6, 0.72); k.p('#8e24aa', [-0.4, -0.3], [0, -0.52], [0.4, -0.3]); [[-0.22, -0.2], [0.08, -0.2], [-0.22, 0.02], [0.08, 0.02]].forEach(([x, y]) => { k.r('#8fd3ff', x, y, 0.14, 0.14); k.r('#6a1b9a', x - 0.01, y + 0.14, 0.16, 0.02); }); k.r('#5d4037', -0.06, 0.24, 0.12, 0.18); },
    hs4: (cx, z) => { const k = mk(cx, z); k.r('#90a4ae', -0.25, -0.45, 0.5, 0.88); for (let i = 0; i < 3; i++) for (let j = 0; j < 6; j++) k.r((i + j) % 3 === 0 ? '#ffe082' : '#bbdefb', -0.2 + i * 0.14, -0.4 + j * 0.12, 0.09, 0.08); k.r('#546e7a', -0.07, 0.3, 0.14, 0.13); },
    cst: (cx, z) => { const k = mk(cx, z); k.r('#b0bec5', -0.4, -0.1, 0.8, 0.5); for (let i = 0; i < 5; i++) k.r('#b0bec5', -0.4 + i * 0.2, -0.17, 0.1, 0.08); [-0.45, 0.25].forEach((x) => { k.r('#90a4ae', x, -0.3, 0.2, 0.72); k.p('#c62828', [x - 0.03, -0.3], [x + 0.1, -0.52], [x + 0.23, -0.3]); k.r('#37474f', x + 0.07, -0.18, 0.06, 0.1); }); k.r('#4e342e', -0.09, 0.16, 0.18, 0.24); k.o('#4e342e', 0, 0.16, 0.09); k.l('#555', 0.01, [0.0, -0.52], [0.0, -0.6]); },
    tnt: (cx, z) => { const k = mk(cx, z); k.p('#ff7043', [-0.45, 0.35], [0, -0.35], [0.45, 0.35]); k.p('#bf360c', [0, -0.12], [-0.13, 0.35], [0.13, 0.35]); k.l('#6d4c41', 0.02, [0, -0.35], [0, -0.45]); },
    dor: (cx, z) => { const k = mk(cx, z); k.r('#5d4037', -0.2, -0.4, 0.4, 0.8); k.r('#8d6e63', -0.17, -0.37, 0.34, 0.77); k.r('#6d4c41', -0.12, -0.3, 0.24, 0.28); k.o('#ffd54f', 0.1, 0.1, 0.03); },
    wel: (cx, z) => { const k = mk(cx, z); k.r('#9e9e9e', -0.25, 0.0, 0.5, 0.35); for (let i = 0; i < 3; i++) k.l('#757575', 0.01, [-0.25, 0.1 + i * 0.09], [0.25, 0.1 + i * 0.09]); k.l('#6d4c41', 0.04, [-0.22, 0], [-0.22, -0.25]); k.l('#6d4c41', 0.04, [0.22, 0], [0.22, -0.25]); k.p('#c0392b', [-0.35, -0.2], [0, -0.42], [0.35, -0.2]); k.l('#555', 0.015, [0, -0.2], [0, -0.05]); k.r('#8d6e63', -0.04, -0.05, 0.08, 0.07); },
    wnd: (cx, z) => { const k = mk(cx, z); k.p('#d7ccc8', [-0.12, 0.42], [0.12, 0.42], [0.07, -0.1], [-0.07, -0.1]); k.p('#c0392b', [-0.09, -0.1], [0, -0.2], [0.09, -0.1]); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + 0.4; k.l('#8d6e63', 0.05, [0, -0.1], [Math.cos(a) * 0.38, -0.1 + Math.sin(a) * 0.38]); } k.o('#5d4037', 0, -0.1, 0.04); },
    brk: (cx, z) => { const k = mk(cx, z); k.r('#c0643b', -0.4, -0.2, 0.8, 0.4); for (let j = 1; j < 4; j++) k.l('#e8d5c4', 0.015, [-0.4, -0.2 + j * 0.1], [0.4, -0.2 + j * 0.1]); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) k.l('#e8d5c4', 0.015, [-0.4 + i * 0.2 + (j % 2) * 0.1, -0.2 + j * 0.1], [-0.4 + i * 0.2 + (j % 2) * 0.1, -0.1 + j * 0.1]); },
    pin: (cx, z) => { const k = mk(cx, z); k.r('#6d4c41', -0.05, 0.25, 0.1, 0.2); k.p('#1b7f3a', [-0.35, 0.28], [0, 0], [0.35, 0.28]); k.p('#22993f', [-0.28, 0.1], [0, -0.2], [0.28, 0.1]); k.p('#2cb34b', [-0.2, -0.08], [0, -0.44], [0.2, -0.08]); },
    plm: (cx, z) => { const k = mk(cx, z); k.l('#a1887f', 0.07, [0, 0.45], [0.03, 0.1], [0.08, -0.2]); [[-0.3, -0.3, -0.38, -0.08], [0.3, -0.3, 0.42, -0.08], [-0.15, -0.42, -0.25, -0.38], [0.2, -0.42, 0.3, -0.4], [0.08, -0.45, 0.08, -0.5]].forEach(([x, y, x2, y2]) => k.l('#2e9e3f', 0.06, [0.08, -0.2], [x, y], [x2, y2])); k.o('#6d4c41', 0.05, -0.17, 0.035); k.o('#6d4c41', 0.12, -0.17, 0.035); },
    fru: (cx, z) => { C.tre(cx, z); const k = mk(cx, z); [[-0.15, -0.2], [0.2, -0.1], [-0.3, 0.07], [0.05, -0.45], [0.28, 0.1]].forEach(([x, y]) => k.o('#e53935', x, y, 0.04)); },
    bar: (cx, z) => { const k = mk(cx, z); k.l('#6d4c41', 0.07, [0, 0.45], [0, -0.1]); k.l('#6d4c41', 0.04, [0, 0.1], [-0.2, -0.1], [-0.3, -0.3]); k.l('#6d4c41', 0.04, [0, 0.0], [0.22, -0.15], [0.3, -0.35]); k.l('#6d4c41', 0.035, [0, -0.1], [-0.05, -0.35]); k.l('#6d4c41', 0.03, [-0.2, -0.1], [-0.35, -0.05]); k.l('#6d4c41', 0.03, [0.22, -0.15], [0.38, -0.12]); },
    bsh: (cx, z) => { const k = mk(cx, z); k.o('#2e7d32', -0.2, 0.15, 0.2); k.o('#388e3c', 0.2, 0.15, 0.2); k.o('#43a047', 0, 0.05, 0.25); [[-0.1, 0.0], [0.15, 0.1], [-0.25, 0.2], [0.05, 0.22]].forEach(([x, y]) => k.o('#e53935', x, y, 0.035)); },
    tul: (cx, z) => { const k = mk(cx, z); k.l('#2e7d32', 0.05, [0, 0.45], [0, 0.0]); k.p('#43a047', [0, 0.4], [-0.18, 0.15], [-0.04, 0.3]); k.e('#e53935', 0, -0.1, 0.12, 0.17); k.p('#e53935', [-0.12, -0.2], [-0.06, -0.33], [0, -0.2], [0.06, -0.33], [0.12, -0.2], [0.1, -0.05], [-0.1, -0.05]); },
    sfl: (cx, z) => { const k = mk(cx, z); k.l('#2e7d32', 0.06, [0, 0.45], [0, 0.0]); k.p('#43a047', [0, 0.35], [0.2, 0.15], [0.06, 0.3]); for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; k.e('#fdd835', Math.cos(a) * 0.19, -0.1 + Math.sin(a) * 0.19, 0.08, 0.04); } cx.save(); cx.restore(); k.o('#5d4037', 0, -0.1, 0.12); },
    cac: (cx, z) => { const k = mk(cx, z); k.r('#3d9a4a', -0.07, -0.35, 0.14, 0.7); k.o('#3d9a4a', 0, -0.35, 0.07); k.r('#3d9a4a', -0.25, -0.08, 0.2, 0.07); k.r('#3d9a4a', -0.25, -0.25, 0.07, 0.24); k.r('#3d9a4a', 0.05, 0.05, 0.2, 0.07); k.r('#3d9a4a', 0.18, -0.12, 0.07, 0.24); k.p('#b5651d', [-0.15, 0.3], [0.15, 0.3], [0.11, 0.45], [-0.11, 0.45]); },
    mus: (cx, z) => { const k = mk(cx, z); k.r('#fff3e0', -0.07, 0.0, 0.14, 0.3); k.e('#e53935', 0, 0.0, 0.3, 0.22); k.o('#fff', -0.12, -0.05, 0.04); k.o('#fff', 0.1, -0.1, 0.045); k.o('#fff', 0.0, 0.05, 0.03); },
    dad: pers({ top: '#1e88e5', beard: '#5d4037', hair: '#3e2723', s: 1.05 }),
    mom: pers({ dress: true, top: '#ec407a', hair: '#3e2723', hair2: 1 }),
    bby: pers({ top: '#43a047', bot: '#1565c0', hair: '#6d4c41', s: 0.7 }),
    gil: pers({ dress: true, top: '#ab47bc', hair: '#f9a825', hair2: 1, s: 0.7 }),
    gpa: pers({ top: '#8d6e63', bot: '#455a64', hair: '#cfd8dc', beard: '#e0e0e0', glass: 1, s: 0.95 }),
    gma: pers({ dress: true, top: '#7e57c2', hair: '#cfd8dc', hair2: 1, glass: 1, s: 0.95 }),
    bab: pers({ top: '#ffd54f', bot: '#ffd54f', s: 0.5, big: 1, bald: 1 }),
    stk: (cx, z) => { const k = mk(cx, z); k.l('#8d6e63', 0.05, [-0.4, 0.35], [0.4, -0.35]); k.l('#8d6e63', 0.03, [0.0, 0.0], [0.15, 0.12]); k.l('#8d6e63', 0.03, [0.15, -0.15], [0.28, -0.12]); },
    brm: (cx, z) => { const k = mk(cx, z); k.l('#a1887f', 0.04, [0.3, -0.45], [-0.1, 0.15]); k.p('#d4a017', [-0.12, 0.1], [0.0, 0.2], [-0.2, 0.45], [-0.42, 0.36]); k.l('#5d4037', 0.04, [-0.15, 0.2], [-0.04, 0.1]); [0, 1, 2, 3].forEach((i) => k.l('#a67c00', 0.01, [-0.08 - i * 0.07, 0.17 + i * 0.05], [-0.22 - i * 0.05, 0.38 + i * 0.0])); },
    dst: (cx, z) => { const k = mk(cx, z); k.p('#42a5f5', [-0.4, 0.3], [0.25, 0.1], [0.38, 0.3]); k.p('#1e88e5', [-0.4, 0.3], [-0.4, 0.22], [0.25, 0.05], [0.25, 0.1]); k.l('#37474f', 0.04, [0.3, 0.15], [0.45, -0.3]); },
    shv: (cx, z) => { const k = mk(cx, z); k.l('#8d6e63', 0.05, [0.22, -0.45], [-0.05, 0.1]); k.l('#8d6e63', 0.05, [0.12, -0.45], [0.3, -0.4]); k.p('#90a4ae', [-0.15, 0.08], [0.05, 0.12], [0.1, 0.26], [-0.05, 0.43], [-0.22, 0.28]); },
    bkt: (cx, z) => { const k = mk(cx, z); k.l('#78909c', 0.02, [-0.25, -0.1], [0, -0.3], [0.25, -0.1]); k.p('#ef6c00', [-0.25, -0.1], [0.25, -0.1], [0.18, 0.3], [-0.18, 0.3]); k.r('#bf360c', -0.27, -0.13, 0.54, 0.06); k.r('#ffb74d', -0.2, 0.0, 0.4, 0.04); },
    lad: (cx, z) => { const k = mk(cx, z); k.l('#a1887f', 0.05, [-0.15, 0.45], [-0.15, -0.45]); k.l('#a1887f', 0.05, [0.15, 0.45], [0.15, -0.45]); for (let i = 0; i < 7; i++) k.l('#a1887f', 0.04, [-0.15, -0.38 + i * 0.125], [0.15, -0.38 + i * 0.125]); },
    axe: (cx, z) => { const k = mk(cx, z); k.l('#8d6e63', 0.06, [-0.05, 0.45], [0.05, -0.35]); k.p('#90a4ae', [0.05, -0.4], [0.32, -0.32], [0.32, -0.02], [0.05, -0.12]); },
    hmr: (cx, z) => { const k = mk(cx, z); k.l('#8d6e63', 0.06, [0, 0.45], [0, -0.15]); k.r('#546e7a', -0.25, -0.3, 0.5, 0.18); k.r('#78909c', -0.25, -0.3, 0.5, 0.05); },
    wtr: (cx, z) => { const k = mk(cx, z); k.l('#26a69a', 0.07, [0.2, 0.1], [0.42, -0.12]); k.p('#26a69a', [-0.25, -0.1], [0.2, -0.1], [0.2, 0.3], [-0.25, 0.3]); k.l('#00897b', 0.04, [-0.25, -0.05], [-0.38, 0.1], [-0.25, 0.25]); k.r('#00897b', -0.25, -0.1, 0.45, 0.05); k.e('#80cbc4', 0.43, -0.14, 0.05, 0.03); },
    rck: (cx, z) => { const k = mk(cx, z); k.e('#78909c', 0, 0.1, 0.4, 0.28); k.e('#90a4ae', -0.1, 0.0, 0.2, 0.12); k.e('#607d8b', 0.15, 0.2, 0.15, 0.08); },
    lmp: (cx, z) => { const k = mk(cx, z); k.l('#455a64', 0.05, [0, 0.45], [0, -0.3]); k.o('rgba(255,245,157,.45)', 0, -0.27, 0.2); k.p('#455a64', [-0.15, -0.3], [0.15, -0.3], [0.1, -0.42], [-0.1, -0.42]); k.o('#fff59d', 0, -0.23, 0.07); k.r('#455a64', -0.1, 0.4, 0.2, 0.05); },
    ben: (cx, z) => { const k = mk(cx, z); k.r('#a1887f', -0.4, -0.2, 0.8, 0.12); k.r('#8d6e63', -0.4, 0.02, 0.8, 0.1); k.l('#455a64', 0.04, [-0.33, 0.12], [-0.33, 0.35]); k.l('#455a64', 0.04, [0.33, 0.12], [0.33, 0.35]); k.l('#455a64', 0.04, [-0.37, -0.2], [-0.37, 0.02]); k.l('#455a64', 0.04, [0.37, -0.2], [0.37, 0.02]); },
    sgn: (cx, z) => { const k = mk(cx, z); k.l('#6d4c41', 0.05, [0, 0.45], [0, -0.2]); k.r('#ffcc80', -0.3, -0.42, 0.6, 0.25); k.l('#e65100', 0.02, [-0.25, -0.3], [0.2, -0.3]); k.p('#e65100', [0.2, -0.36], [0.28, -0.3], [0.2, -0.24]); },
    fir: (cx, z) => { const k = mk(cx, z); k.l('#6d4c41', 0.07, [-0.3, 0.38], [0.3, 0.25]); k.l('#5d4037', 0.07, [0.3, 0.38], [-0.3, 0.25]); k.p('#ff7043', [-0.18, 0.28], [-0.08, -0.05], [0, -0.35], [0.1, -0.05], [0.18, 0.28]); k.p('#ffd54f', [-0.09, 0.28], [0, 0.0], [0.09, 0.28]); },
    bal: (cx, z) => { const k = mk(cx, z); k.o('#fff', 0, 0, 0.3); cx.strokeStyle = '#222'; cx.lineWidth = 0.02 * z; cx.beginPath(); cx.arc(0, 0, 0.3 * z, 0, 7); cx.stroke(); k.p('#222', [0, -0.1], [0.095, -0.03], [0.06, 0.08], [-0.06, 0.08], [-0.095, -0.03]); k.l('#222', 0.015, [0, -0.1], [0, -0.28]); k.l('#222', 0.015, [0.095, -0.03], [0.26, -0.08]); k.l('#222', 0.015, [-0.095, -0.03], [-0.26, -0.08]); k.l('#222', 0.015, [0.06, 0.08], [0.15, 0.25]); k.l('#222', 0.015, [-0.06, 0.08], [-0.15, 0.25]); },
    kit: (cx, z) => { const k = mk(cx, z); k.l('#fdd835', 0.02, [0, 0.2], [0.1, 0.32], [-0.05, 0.42], [0.08, 0.52]); k.p('#e53935', [0, -0.4], [0.22, -0.1], [0, 0.2], [-0.22, -0.1]); k.p('#fb8c00', [0, -0.4], [0.22, -0.1], [0, -0.1]); k.l('#fff', 0.012, [0, -0.4], [0, 0.2]); k.l('#fff', 0.012, [-0.22, -0.1], [0.22, -0.1]); },
    swg: (cx, z) => { const k = mk(cx, z); k.l('#6d4c41', 0.05, [-0.35, 0.45], [-0.2, -0.4], [0.2, -0.4], [0.35, 0.45]); k.l('#555', 0.015, [-0.1, -0.4], [-0.1, 0.2]); k.l('#555', 0.015, [0.1, -0.4], [0.1, 0.2]); k.r('#e53935', -0.15, 0.2, 0.3, 0.05); },
    bwd: (cx, z) => { const k = mk(cx, z); k.r('#a1887f', -0.5, 0.0, 1.0, 0.1); for (let i = 0; i < 9; i++) k.l('#6d4c41', 0.01, [-0.5 + i * 0.125, 0.0], [-0.5 + i * 0.125, 0.1]); k.l('#6d4c41', 0.035, [-0.45, 0.0], [-0.45, -0.22]); k.l('#6d4c41', 0.035, [0.45, 0.0], [0.45, -0.22]); k.l('#6d4c41', 0.03, [-0.45, -0.2], [0.45, -0.2]); k.l('#6d4c41', 0.03, [-0.45, -0.1], [0.45, -0.1]); k.l('#6d4c41', 0.04, [-0.4, 0.1], [-0.4, 0.3]); k.l('#6d4c41', 0.04, [0.4, 0.1], [0.4, 0.3]); },
    hil: (cx, z) => { cx.fillStyle = '#5fb94a'; cx.beginPath(); cx.arc(0, 0.4 * z, 0.62 * z, Math.PI, 0); cx.fill(); cx.fillStyle = '#74cc5b'; cx.beginPath(); cx.arc(-0.12 * z, 0.4 * z, 0.45 * z, Math.PI * 1.1, Math.PI * 1.7); cx.lineTo(-0.12 * z, 0.4 * z); cx.fill(); },
    lak: (cx, z) => { const k = mk(cx, z); k.e('#8d6e63', 0, 0.02, 0.52, 0.28); k.e('#4aa8e8', 0, 0, 0.48, 0.25); k.e('#7cc4f5', -0.1, -0.05, 0.25, 0.1); k.l('#d6f0ff', 0.015, [0.1, 0.07], [0.2, 0.05], [0.3, 0.07]); },
    pth: (cx, z) => { const k = mk(cx, z); k.p('#6e6e6e', [-0.12, -0.45], [0.12, -0.45], [0.5, 0.45], [-0.5, 0.45]); [-0.35, -0.1, 0.18].forEach((y, i) => k.l('#fff', 0.02 + i * 0.008, [0, y], [0, y + 0.1 + i * 0.03])); },
  });
  const WIDE = { riv: 1.5, brg: 0.75, bwd: 0.55, fen: 0.6, hil: 0.65, pth: 0.55, lak: 0.55 };
  const bb = (o) => [(WIDE[o.id] || 0.5) * o.z, 0.5 * o.z];
  const rid = () => Math.random().toString(36).slice(2, 10);
  const opDraw = (cx, o) => {
    if (o.t === 's') { if (!o.p.length) return; cx.strokeStyle = o.c; cx.lineWidth = o.w; cx.lineCap = 'round'; cx.lineJoin = 'round'; cx.beginPath(); cx.moveTo(o.p[0][0], o.p[0][1]); if (o.p.length === 1) cx.lineTo(o.p[0][0] + 0.1, o.p[0][1]); for (let i = 1; i < o.p.length; i++) cx.lineTo(o.p[i][0], o.p[i][1]); cx.stroke(); return; }
    cx.save(); cx.translate(o.x, o.y);
    if (C[o.id]) C[o.id](cx, o.z); else { cx.font = Math.round(o.z) + 'px "Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(o.id, 0, 0); }
    cx.restore();
  };
  const render = (b, ghost) => { const cx = b.cx; cx.clearRect(0, 0, W, H); bgDraw(cx, b.bg); b.ops.forEach((o) => opDraw(cx, o)); if (ghost) { cx.globalAlpha = 0.55; opDraw(cx, ghost); cx.globalAlpha = 1; }
    if (b.sel && b.ops.includes(b.sel)) { const q = b.sel, [hw, hh] = bb(q); cx.save(); cx.strokeStyle = '#7c5cff'; cx.lineWidth = 4; cx.setLineDash([14, 10]); cx.strokeRect(q.x - hw, q.y - hh, hw * 2, hh * 2); cx.setLineDash([]); cx.fillStyle = '#7c5cff'; [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, c]) => { cx.beginPath(); cx.arc(q.x + a * hw, q.y + c * hh, 9, 0, 7); cx.fill(); }); cx.restore(); } };

  /* ---------- پاک‌سازی ورودی از حریف ---------- */
  const okId = (id) => (CUSTOM[id] ? id : (typeof id === 'string' && EMOSET.has(id) ? id : null));
  const cleanOp = (o) => {
    if (!o || typeof o !== 'object') return null;
    if (o.t === 's') { const p = (Array.isArray(o.p) ? o.p : []).slice(0, 600).map((q) => [clamp(q[0], 0, W), clamp(q[1], 0, H)]); return { t: 's', c: /^#[0-9a-f]{6}$/i.test(o.c) ? o.c : '#111111', w: clamp(o.w, 1, 60), p }; }
    if (o.t === 'm') { const id = okId(o.id); if (!id) return null; return { t: 'm', id, i: typeof o.i === 'string' ? o.i.slice(0, 12) : '', x: clamp(o.x, 0, W), y: clamp(o.y, 0, H), z: clamp(o.z, 30, 400) }; }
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
    const t = el('div'); t.style.cssText = 'position:sticky;bottom:0;max-height:46vh;overflow-y:auto;margin-top:auto;padding:8px 8px 18px;background:#111826;box-shadow:0 -4px 12px #0008;display:flex;flex-direction:column;gap:8px';
    const row = () => { const r = el('div'); r.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;align-items:center'; return r; };
    const chip = (x, on, f) => { const b = el('button', '', x); b.type = 'button'; b.style.cssText = 'font:inherit;font-size:14px;border-radius:14px;border:1px solid #ffffff33;padding:6px 10px;color:#fff;background:' + (on ? '#7c5cff' : '#ffffff14'); b.onclick = f; return b; };
    const thumb = (id) => { const b = el('button'); b.type = 'button'; b.dataset.st = id; b.style.cssText = 'border-radius:12px;border:2px solid ' + (P.stamp === id ? '#7c5cff' : '#ffffff22') + ';background:#ffffffee;padding:0;width:52px;height:52px'; const c = el('canvas'); c.width = c.height = 52; const x = c.getContext('2d'); x.translate(26, 26); try { C[id](x, id === 'riv' ? 30 : 40); } catch (e) { /* ignore */ } b.append(c); b.onclick = () => { P.stamp = id; P.tool = 'stamp'; refresh(); }; return b; };
    const r1 = row(), r2 = row(), r3 = row(), r6 = row(), r4 = row(), r5 = row(), hint = el('div');
    hint.style.cssText = 'font-size:12px;opacity:.75';
    const desel = () => { P.mine.sel = null; render(P.mine); };
    const sync = (o, force) => { const n = Date.now(); if (force || n - (P.lastMv || 0) > 80) { P.lastMv = n; send('mv', { i: o.i, x: o.x, y: o.y, z: o.z }); } };
    const bump = (d) => { const o = P.mine.sel; if (!o) return; o.z = clamp(o.z + d, 30, 400); render(P.mine); sync(o, true); refresh(); };
    const dup = () => { const o = P.mine.sel; if (!o) return; const n = { ...o, i: rid(), x: clamp(o.x + 50, 0, W), y: clamp(o.y + 40, 0, H) }; addOp(P.mine, n, true); P.mine.sel = n; render(P.mine); refresh(); };
    const delSel = () => { const o = P.mine.sel; if (!o) return; P.mine.ops = P.mine.ops.filter((x) => x !== o); P.mine.sel = null; render(P.mine); send('del', { i: o.i }); refresh(); };
    const refresh = () => { [r1, r2, r3, r6, r4, r5].forEach((r) => r.replaceChildren()); hint.textContent = '';
      [['pen', '✏️ قلم'], ['er', '🧽 پاک‌کن'], ['stamp', '🧩 برچسب'], ['sel', '✋ انتخاب و جابجایی']].forEach(([k, l]) => r1.append(chip(l, P.tool === k, () => { P.tool = k; if (k === 'pen' || k === 'er') desel(); refresh(); })));
      r1.append(chip('↩️ برگردان', false, undo), chip('🗑️ پاک‌کردن همه', false, clear));
      COLORS.forEach((c) => { const b = el('button'); b.type = 'button'; b.style.cssText = 'width:30px;height:30px;border-radius:50%;border:3px solid ' + (P.col === c && P.tool === 'pen' ? '#fff' : '#ffffff44') + ';background:' + c; b.onclick = () => { P.col = c; P.tool = 'pen'; desel(); refresh(); }; r2.append(b); });
      if (P.tool === 'pen' || P.tool === 'er') [4, 9, 18, 32].forEach((w) => r3.append(chip('● ' + w, P.wd === w, () => { P.wd = w; refresh(); })));
      else r3.append(...[['کوچک', 70], ['متوسط', 120], ['بزرگ', 200], ['خیلی بزرگ', 320]].map(([l, z]) => chip(l, P.z === z, () => { P.z = z; refresh(); })));
      r3.append(...Object.entries(BGS).map(([k, l]) => chip(l, P.mine && P.mine.bg === k, () => { P.mine.bg = k; render(P.mine); send('bg', { b: k }); refresh(); })));
      if (P.tool === 'stamp' || P.tool === 'sel') {
        hint.textContent = P.tool === 'stamp' ? '👆 برچسب را بکش و رها کن. بعد از گذاشتن، با دو انگشت روی تخته کوچک و بزرگش کن.' : '👆 روی یک برچسب بزن تا انتخاب شود؛ بکش تا جابجا شود و با دو انگشت اندازه‌اش را عوض کن.';
        const o = P.mine.sel;
        if (o) { const sl = el('input'); sl.type = 'range'; sl.min = 30; sl.max = 400; sl.value = o.z; sl.style.cssText = 'flex:1;min-width:110px'; sl.oninput = () => { o.z = +sl.value; render(P.mine); sync(o, false); }; sl.onchange = () => sync(o, true); P.sl = sl;
          r6.append(chip('➖', false, () => bump(-25)), sl, chip('➕', false, () => bump(25)), chip('📋 کپی', false, dup), chip('🗑️ حذف', false, delSel), chip('✖', false, () => { desel(); refresh(); })); }
        r4.style.cssText += ';flex-wrap:nowrap;overflow-x:auto;padding-bottom:4px'; r4.append(...Object.keys(G).map((k) => chip(k, P.tab === k, () => { P.tab = k; refresh(); })), ...Object.keys(EMO).map((k) => chip(k, P.tab === k, () => { P.tab = k; refresh(); })));
        if (G[P.tab]) G[P.tab].forEach((id) => r5.append(thumb(id)));
        else (EMO[P.tab] || []).forEach((e) => { const b = chip(e, P.stamp === e, () => { P.stamp = e; P.tool = 'stamp'; refresh(); }); b.style.fontSize = '24px'; r5.append(b); });
      }
    };
    P.refresh = refresh; refresh(); t.append(r1, r2, r3, hint, r6, r4, r5); return t;
  }
  function bind(cv) {
    let cur = null, ghost = null, lastSend = 0, sent = 0, sid = 0, drag = null, pinch = null, lastMv = 0;
    const ptrs = new Map();
    const pt = (e) => { const r = cv.getBoundingClientRect(); return [Math.round(((e.clientX - r.left) / r.width) * W), Math.round(((e.clientY - r.top) / r.height) * H)]; };
    const flush = (done) => { if (!cur) return; const pts = cur.p.slice(sent); if (pts.length || done) { send('st', { id: sid, c: cur.c, w: cur.w, p: pts.slice(0, 200), d: done ? 1 : 0 }); sent = cur.p.length; } lastSend = Date.now(); };
    const mv = (o, force) => { if (!force && Date.now() - lastMv < 80) return; lastMv = Date.now(); send('mv', { i: o.i, x: o.x, y: o.y, z: o.z }); };
    const hit = (q) => { for (let n = P.mine.ops.length - 1; n >= 0; n--) { const o = P.mine.ops[n]; if (o.t !== 'm') continue; const [hw, hh] = bb(o); if (Math.abs(q[0] - o.x) <= hw && Math.abs(q[1] - o.y) <= hh) return o; } return null; };
    cv.addEventListener('pointerdown', (e) => {
      e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
      ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      const s0 = P.mine.sel;
      if (ptrs.size === 2 && s0 && (P.tool === 'stamp' || P.tool === 'sel')) {
        if (cur) { flush(true); cur = null; } ghost = null; drag = null;
        const [a, b] = [...ptrs.values()]; pinch = { d0: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, z0: s0.z }; render(P.mine); return;
      }
      if (ptrs.size > 1 || pinch) return;
      const q = pt(e);
      if (P.tool === 'sel') { const h = hit(q); P.mine.sel = h; drag = h ? { dx: h.x - q[0], dy: h.y - q[1] } : null; render(P.mine); P.refresh(); return; }
      if (P.tool === 'stamp') { ghost = { t: 'm', id: P.stamp, i: rid(), x: q[0], y: q[1], z: P.z }; render(P.mine, ghost); return; }
      cur = { t: 's', c: P.tool === 'er' ? '#ffffff' : P.col, w: P.tool === 'er' ? 34 : P.wd, p: [q] }; sid = Date.now() % 1e9; sent = 0; P.mine.ops.push(cur); render(P.mine); flush(false);
    });
    cv.addEventListener('pointermove', (e) => {
      if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      if (pinch) { const s = P.mine.sel; if (ptrs.size >= 2 && s) { const [a, b] = [...ptrs.values()]; s.z = clamp(Math.round(pinch.z0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d0), 30, 400); render(P.mine); mv(s, false); if (P.sl) P.sl.value = s.z; } return; }
      if (ptrs.size > 1) return;
      const q = pt(e);
      if (drag && P.mine.sel) { const s = P.mine.sel; s.x = clamp(q[0] + drag.dx, 0, W); s.y = clamp(q[1] + drag.dy, 0, H); render(P.mine); mv(s, false); return; }
      if (ghost) { ghost.x = q[0]; ghost.y = q[1]; render(P.mine, ghost); return; }
      if (!cur) return; const l = cur.p[cur.p.length - 1]; if (Math.abs(q[0] - l[0]) + Math.abs(q[1] - l[1]) < 4) return; if (cur.p.length < 600) cur.p.push(q); render(P.mine); if (Date.now() - lastSend > 120) flush(false);
    });
    const up = (e) => {
      ptrs.delete(e.pointerId);
      if (pinch) { if (ptrs.size < 2) { pinch = null; if (P.mine.sel) mv(P.mine.sel, true); P.refresh(); } return; }
      if (drag) { drag = null; if (P.mine.sel) mv(P.mine.sel, true); return; }
      if (ghost) { const o = { ...ghost }; ghost = null; addOp(P.mine, o, true); P.mine.sel = o; render(P.mine); P.refresh(); return; }
      if (!cur) return; flush(true); cur = null; if (P.mine.ops.length > MAXOPS) P.mine.ops.shift(); render(P.mine);
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  }
  function undo() { if (!P || !P.mine.ops.length) return; const o = P.mine.ops.pop(); if (o === P.mine.sel) P.mine.sel = null; render(P.mine); send('und'); P.refresh(); }
  function clear() { if (!P || !window.confirm('تختهٔ تو پاک شود؟')) return; P.mine.ops = []; P.mine.sel = null; render(P.mine); send('clr'); P.refresh(); }
  async function shareImg() { try { const sv = P.mine.sel; P.mine.sel = null; render(P.mine); const out = el('canvas'); out.width = W; out.height = H * 2; const x = out.getContext('2d'); x.drawImage(P.mine.cv, 0, 0); x.drawImage(P.theirs.cv, 0, H); const b = await new Promise((r) => out.toBlob(r, 'image/png')); P.mine.sel = sv; render(P.mine); await sendFile(new File([b], 'painting-' + Date.now() + '.png', { type: 'image/png' }), { key: P.peer }); toast('📤 تصویر در چت فرستاده شد'); } catch (e) { toast('ارسال تصویر ناموفق بود'); } }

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
  const fresh = (peer, host, joined) => ({ peer, host, joined, tool: 'pen', col: COLORS[0], wd: 9, stamp: 'hse', z: 150, tab: '🏠 خانه‌ها', pend: [] });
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
    else if (a === 'op') { const o = cleanOp(b.o); if (o) { const ex = o.i && P.theirs.ops.find((x) => x.i === o.i); if (ex) { Object.assign(ex, o); render(P.theirs); } else addOp(P.theirs, o, false); } }
    else if (a === 'mv') { const o = P.theirs.ops.find((x) => x.i && x.i === String(b.i)); if (o) { o.x = clamp(b.x, 0, W); o.y = clamp(b.y, 0, H); o.z = clamp(b.z, 30, 400); render(P.theirs); } }
    else if (a === 'del') { P.theirs.ops = P.theirs.ops.filter((x) => !(x.i && x.i === String(b.i))); render(P.theirs); }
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
  return { invite, onCtl, end, isOpen: () => !!P, close: () => end(true), _t: { P: () => P, CUSTOM, EMO, G } };
})();
window.XT12 = XT12;
