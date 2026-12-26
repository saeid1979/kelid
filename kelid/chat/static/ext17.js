/* XT17: میدان بازی‌های گرافیکی دو نفره — لحظه‌ای (هاکی، پینگ‌پنگ، مار، طناب‌کشی، مسابقه، دوئل) و نوبتی (نبرد دریایی، نقطه و جعبه، مار و پله).
   بازی‌های لحظه‌ای: میزبان (دعوت‌کننده) شبیه‌سازی می‌کند و وضعیت را می‌فرستد؛ مهمان فقط ورودی می‌فرستد. بازی‌های نوبتی: هر دو طرف قواعد یکسان را اجرا می‌کنند. */
const XT17 = (() => {
  const W = 360, H = 560;
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const FA = (n) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));
  let P = null;
  const glOK = (() => { try { const c = document.createElement('canvas'); return !!(window.THREE && (c.getContext('webgl2') || c.getContext('webgl'))); } catch (e) { return false; } })();

  // ---------- امتیاز بین دو نفر ----------
  const SK = (peer) => 'xt17s_' + peer;
  const getSc = (peer) => { try { return JSON.parse(localStorage.getItem(SK(peer)) || '[0,0]'); } catch (e) { return [0, 0]; } };
  const addSc = (peer, i) => { const s = getSc(peer); s[i]++; try { localStorage.setItem(SK(peer), JSON.stringify(s)); } catch (e) { /* ignore */ } return s; };

  // ---------- بازی‌ها ----------
  const D = {}; window.__XT17D = D;
  const txt = (c, s, x, y, size, col, al) => { c.font = 'bold ' + (size || 18) + 'px sans-serif'; c.fillStyle = col || '#fff'; c.textAlign = al || 'center'; c.textBaseline = 'middle'; c.fillText(s, x, y); };

  /* ----- هاکی روی هوا ----- */
  D.hk = {
    name: 'هاکی روی هوا', ico: '🏒', rt: true, hint: 'دستت را روی صفحه بکش تا راکت حرکت کند؛ توپ را به دروازهٔ بالا بزن. اولین نفری که ۵ گل بزند می‌برد.',
    make(env) {
      const R = 30, r = 16, G0 = 110, G1 = 250, WIN = 5;
      const s = { puck: [W / 2, H / 2, 0, 0], p: [[W / 2, H - 90], [W / 2, 90]], t: [[W / 2, H - 90], [W / 2, 90]], sc: [0, 0], pause: 1, over: -1 };
      const serve = (to) => { s.puck = [W / 2, H / 2, (Math.random() - 0.5) * 120, to === 0 ? 220 : -220]; s.pause = 0.9; };
      serve(rnd(0, 1));
      return {
        _s: s,
        step(dt) {
          if (s.over >= 0) return;
          for (let i = 0; i < 2; i++) { const p = s.p[i], t = s.t[i], lo = i === 0 ? H / 2 + R : R, hi = i === 0 ? H - R : H / 2 - R; const tx = cl(t[0], R, W - R), ty = cl(t[1], lo, hi), dx = tx - p[0], dy = ty - p[1], d = Math.hypot(dx, dy) || 1, mv = Math.min(d, 1100 * dt); p[0] += (dx / d) * mv; p[1] += (dy / d) * mv; p[2] = ((dx / d) * mv) / dt; p[3] = ((dy / d) * mv) / dt; if (d < 0.5) { p[2] = 0; p[3] = 0; } }
          const u = s.puck;
          if (s.pause > 0) { s.pause -= dt; return; }
          u[0] += u[2] * dt; u[1] += u[3] * dt; const f = Math.max(0, 1 - 0.35 * dt); u[2] *= f; u[3] *= f;
          if (u[0] < r) { u[0] = r; u[2] = Math.abs(u[2]); } if (u[0] > W - r) { u[0] = W - r; u[2] = -Math.abs(u[2]); }
          if (u[1] < r) { if (u[0] > G0 && u[0] < G1) { s.sc[0]++; goal(0); return; } u[1] = r; u[3] = Math.abs(u[3]); }
          if (u[1] > H - r) { if (u[0] > G0 && u[0] < G1) { s.sc[1]++; goal(1); return; } u[1] = H - r; u[3] = -Math.abs(u[3]); }
          for (let i = 0; i < 2; i++) {
            const p = s.p[i], dx = u[0] - p[0], dy = u[1] - p[1], d = Math.hypot(dx, dy);
            if (d < R + r && d > 0.01) { const nx = dx / d, ny = dy / d; u[0] = p[0] + nx * (R + r); u[1] = p[1] + ny * (R + r); const rv = (u[2] - (p[2] || 0)) * nx + (u[3] - (p[3] || 0)) * ny; if (rv < 0) { u[2] -= 1.9 * rv * nx; u[3] -= 1.9 * rv * ny; } }
          }
          const sp = Math.hypot(u[2], u[3]); if (sp > 950) { u[2] *= 950 / sp; u[3] *= 950 / sp; }
        },
        snap() { const u = s.puck; return { u: [Math.round(u[0]), Math.round(u[1])], p: s.p.map((q) => [Math.round(q[0]), Math.round(q[1])]), sc: s.sc, o: s.over }; },
        apply(x) { s.puck[0] = x.u[0]; s.puck[1] = x.u[1]; s.p[0] = x.p[0]; s.p[1] = x.p[1]; if (x.sc[0] !== s.sc[0] || x.sc[1] !== s.sc[1]) { try { navigator.vibrate && navigator.vibrate(40); } catch (e) { /* ignore */ } } s.sc = x.sc; if (x.o >= 0 && s.over < 0) { s.over = x.o; env.over(x.o); } },
        input(m) { s.t[1] = [m.x, m.y]; },
        pointer(ty, x, y) { if (ty === 'd' || ty === 'm') { if (env.host) s.t[0] = [x, y]; else env.send('in', { x: Math.round(x), y: Math.round(y) }, 30); } },
        draw(c, flip) {
          c.fillStyle = '#0b3d5c'; c.fillRect(0, 0, W, H); c.save(); if (flip) { c.translate(W, H); c.rotate(Math.PI); }
          c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, H / 2); c.lineTo(W, H / 2); c.stroke(); c.beginPath(); c.arc(W / 2, H / 2, 54, 0, 7); c.stroke();
          c.fillStyle = '#ffd54f'; c.fillRect(G0, 0, G1 - G0, 8); c.fillRect(G0, H - 8, G1 - G0, 8);
          const pad = (p, col) => { c.fillStyle = col; c.beginPath(); c.arc(p[0], p[1], R, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.arc(p[0], p[1], R * 0.55, 0, 7); c.fill(); };
          pad(s.p[1], '#ef5350'); pad(s.p[0], '#42a5f5'); c.fillStyle = '#fff'; c.beginPath(); c.arc(s.puck[0], s.puck[1], r, 0, 7); c.fill(); c.strokeStyle = '#333'; c.lineWidth = 3; c.stroke(); c.restore();
          const my = flip ? s.sc[1] : s.sc[0], th = flip ? s.sc[0] : s.sc[1]; txt(c, FA(th), 24, H / 2 - 24, 26, '#ef9a9a'); txt(c, FA(my), 24, H / 2 + 24, 26, '#90caf9');
        },
        winner: () => s.over,
        _setOver(w) { s.over = w; },
        checkOver() { if (s.over < 0 && (s.sc[0] >= WIN || s.sc[1] >= WIN)) { s.over = s.sc[0] >= WIN ? 0 : 1; env.over(s.over); } },
      };
      function goal(by) { try { navigator.vibrate && navigator.vibrate(40); } catch (e) { /* ignore */ } serve(by === 0 ? 1 : 0); }
    },
  };

  /* ----- پینگ‌پنگ ----- */
  D.pg = {
    name: 'پینگ‌پنگ', ico: '🏓', rt: true, hint: 'راکتت را با انگشت به چپ و راست ببر و توپ را به سمت حریف برگردان. اولین نفر با ۵ امتیاز برنده است.',
    make(env) {
      const PW = 84, WIN = 5, s = { b: [W / 2, H / 2, 0, 0], x: [W / 2, W / 2], t: [W / 2, W / 2], sc: [0, 0], pause: 1, over: -1, sp: 300 };
      const serve = (to) => { s.sp = 300; const a = (Math.random() - 0.5) * 0.8; s.b = [W / 2, H / 2, Math.sin(a) * s.sp, (to === 0 ? 1 : -1) * Math.cos(a) * s.sp]; s.pause = 0.9; };
      serve(rnd(0, 1));
      return {
        _s: s,
        step(dt) {
          if (s.over >= 0) return;
          for (let i = 0; i < 2; i++) { const d = cl(s.t[i], PW / 2, W - PW / 2) - s.x[i]; s.x[i] += cl(d, -900 * dt, 900 * dt); }
          if (s.pause > 0) { s.pause -= dt; return; }
          const b = s.b; b[0] += b[2] * dt; b[1] += b[3] * dt;
          if (b[0] < 8) { b[0] = 8; b[2] = Math.abs(b[2]); } if (b[0] > W - 8) { b[0] = W - 8; b[2] = -Math.abs(b[2]); }
          const hit = (i, y) => { if (Math.abs(b[0] - s.x[i]) < PW / 2 + 8) { const off = (b[0] - s.x[i]) / (PW / 2); s.sp = Math.min(680, s.sp + 28); const a = off * 1.0; b[2] = Math.sin(a) * s.sp; b[3] = (i === 0 ? -1 : 1) * Math.cos(a) * s.sp; b[1] = y; return true; } return false; };
          if (b[3] > 0 && b[1] > H - 46) { if (!hit(0, H - 47) && b[1] > H - 8) { s.sc[1]++; serve(0); } }
          if (b[3] < 0 && b[1] < 46) { if (!hit(1, 47) && b[1] < 8) { s.sc[0]++; serve(1); } }
        },
        snap() { return { b: [Math.round(s.b[0]), Math.round(s.b[1])], x: s.x.map(Math.round), sc: s.sc, o: s.over }; },
        apply(x) { s.b[0] = x.b[0]; s.b[1] = x.b[1]; s.x = x.x; s.sc = x.sc; if (x.o >= 0 && s.over < 0) { s.over = x.o; env.over(x.o); } },
        input(m) { s.t[1] = m.x; },
        pointer(ty, x) { if (ty === 'd' || ty === 'm') { if (env.host) s.t[0] = x; else env.send('in', { x: Math.round(x) }, 30); } },
        draw(c, flip) {
          c.fillStyle = '#1b5e20'; c.fillRect(0, 0, W, H); c.save(); if (flip) { c.translate(W, H); c.rotate(Math.PI); }
          c.strokeStyle = 'rgba(255,255,255,.5)'; c.setLineDash([10, 10]); c.lineWidth = 3; c.beginPath(); c.moveTo(0, H / 2); c.lineTo(W, H / 2); c.stroke(); c.setLineDash([]);
          c.fillStyle = '#ef5350'; c.fillRect(s.x[1] - PW / 2, 32, PW, 12); c.fillStyle = '#42a5f5'; c.fillRect(s.x[0] - PW / 2, H - 44, PW, 12);
          c.fillStyle = '#fff'; c.beginPath(); c.arc(s.b[0], s.b[1], 8, 0, 7); c.fill(); c.restore();
          const my = flip ? s.sc[1] : s.sc[0], th = flip ? s.sc[0] : s.sc[1]; txt(c, FA(th), 26, H / 2 - 24, 26, '#ef9a9a'); txt(c, FA(my), 26, H / 2 + 24, 26, '#90caf9');
        },
        checkOver() { if (s.over < 0 && (s.sc[0] >= WIN || s.sc[1] >= WIN)) { s.over = s.sc[0] >= WIN ? 0 : 1; env.over(s.over); } },
      };
    },
  };

  /* ----- مار دو نفره ----- */
  D.sn = {
    name: 'مار دو نفره', ico: '🐍', rt: true, hint: 'روی صفحه بکش (به بالا، پایین، چپ یا راست) تا مارت بچرخد. میوه‌ها را بخور و به دیوار و مارها نخور!',
    make(env) {
      const C = 18, Rw = 28, Z = 20, DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
      const s = { sn: [[[5, 8], [4, 8], [3, 8]], [[12, 20], [13, 20], [14, 20]]], d: [1, 3], nd: [1, 3], f: [], t: 0, over: -1, cd: 1.2 };
      const occ = (x, y) => s.sn.some((a) => a.some((q) => q[0] === x && q[1] === y)) || s.f.some((q) => q[0] === x && q[1] === y);
      const food = () => { for (let i = 0; i < 200; i++) { const x = rnd(0, C - 1), y = rnd(0, Rw - 1); if (!occ(x, y)) { s.f.push([x, y]); return; } } };
      for (let i = 0; i < 4; i++) food();
      let sx = 0, sy = 0, sd = false;
      return {
        _s: s,
        step(dt) {
          if (s.over >= 0) return; if (s.cd > 0) { s.cd -= dt; return; }
          s.t += dt; if (s.t < 0.13) return; s.t = 0;
          const nh = [0, 1].map((i) => { s.d[i] = s.nd[i]; const h = s.sn[i][0]; return [h[0] + DX[s.d[i]], h[1] + DY[s.d[i]]]; }), dead = [false, false];
          for (let i = 0; i < 2; i++) { const h = nh[i]; if (h[0] < 0 || h[1] < 0 || h[0] >= C || h[1] >= Rw) dead[i] = true; for (let j = 0; j < 2; j++) { const body = s.sn[j]; for (let k = 0; k < body.length - 1; k++) if (body[k][0] === h[0] && body[k][1] === h[1]) dead[i] = true; } }
          if (nh[0][0] === nh[1][0] && nh[0][1] === nh[1][1]) dead[0] = dead[1] = true;
          if (dead[0] || dead[1]) { s.over = dead[0] && dead[1] ? 2 : dead[0] ? 1 : 0; env.over(s.over); return; }
          for (let i = 0; i < 2; i++) { s.sn[i].unshift(nh[i]); const fi = s.f.findIndex((q) => q[0] === nh[i][0] && q[1] === nh[i][1]); if (fi >= 0) { s.f.splice(fi, 1); food(); } else s.sn[i].pop(); }
        },
        snap() { return { a: s.sn[0].flat(), b: s.sn[1].flat(), f: s.f.flat(), o: s.over, cd: s.cd > 0 ? 1 : 0 }; },
        apply(x) { const un = (a) => { const r = []; for (let i = 0; i < a.length; i += 2) r.push([a[i], a[i + 1]]); return r; }; s.sn = [un(x.a), un(x.b)]; s.f = un(x.f); s.cd = x.cd; if (x.o >= 0 && s.over < 0) { s.over = x.o; env.over(x.o); } },
        input(m) { const d = +m.d; if (d >= 0 && d < 4 && (d + 2) % 4 !== s.d[1]) s.nd[1] = d; },
        pointer(ty, x, y) {
          if (ty === 'd') { sx = x; sy = y; sd = true; return; } if (ty === 'u') { sd = false; return; } if (ty !== 'm' || !sd) return;
          const dx = x - sx, dy = y - sy; if (Math.hypot(dx, dy) < 18) return; const d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0); sx = x; sy = y;
          if (env.host) { if ((d + 2) % 4 !== s.d[0]) s.nd[0] = d; } else env.send('in', { d }, 0);
        },
        draw(c) {
          c.fillStyle = '#10261a'; c.fillRect(0, 0, W, H); c.strokeStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i <= C; i++) { c.beginPath(); c.moveTo(i * Z, 0); c.lineTo(i * Z, H); c.stroke(); } for (let j = 0; j <= Rw; j++) { c.beginPath(); c.moveTo(0, j * Z); c.lineTo(W, j * Z); c.stroke(); }
          s.f.forEach((q) => txt(c, '🍎', q[0] * Z + Z / 2, q[1] * Z + Z / 2 + 1, 17));
          const cols = [['#42a5f5', '#90caf9'], ['#ef5350', '#ef9a9a']];
          s.sn.forEach((a, i) => a.forEach((q, k) => { c.fillStyle = k === 0 ? cols[i][1] : cols[i][0]; c.beginPath(); c.roundRect ? c.roundRect(q[0] * Z + 1, q[1] * Z + 1, Z - 2, Z - 2, k === 0 ? 8 : 5) : c.rect(q[0] * Z + 1, q[1] * Z + 1, Z - 2, Z - 2); c.fill(); }));
          const me = env.me; if (s.sn[me][0]) txt(c, '⬇️ تو', s.sn[me][0][0] * Z + Z / 2, Math.max(12, s.sn[me][0][1] * Z - 14), 12, '#fff');
          if (s.cd > 0) txt(c, 'آماده باش…', W / 2, H / 2, 30, '#fff');
        },
        checkOver() { /* در step */ },
      };
    },
  };

  /* ----- طناب‌کشی ----- */
  D.tw = {
    name: 'طناب‌کشی', ico: '🪢', rt: true, hint: 'هرچه سریع‌تر روی صفحه ضربه بزن تا طناب را به سمت خودت بکشی. نشانهٔ وسط طناب را به لبهٔ خودت برسان!',
    make(env) {
      const s = { p: 0, over: -1, cd: 1.5, n: [0, 0] };
      return {
        _s: s,
        step(dt) { if (s.over >= 0) return; if (s.cd > 0) { s.cd -= dt; return; } if (Math.abs(s.p) >= 1) { s.over = s.p > 0 ? 0 : 1; env.over(s.over); } },
        snap() { return { p: Math.round(s.p * 1000) / 1000, o: s.over, cd: s.cd > 0 ? 1 : 0 }; },
        apply(x) { s.p = x.p; s.cd = x.cd; if (x.o >= 0 && s.over < 0) { s.over = x.o; env.over(x.o); } },
        input(m) { if (s.cd <= 0 && s.over < 0) s.p -= 0.022 * Math.min(3, +m.n || 1); },
        pointer(ty) { if (ty !== 'd') return; if (env.host) { if (s.cd <= 0 && s.over < 0) s.p += 0.022; } else env.send('in', { n: 1 }, 0); },
        draw(c, flip) {
          c.fillStyle = '#4e342e'; c.fillRect(0, 0, W, H); c.save(); if (flip) { c.translate(W, H); c.rotate(Math.PI); }
          c.fillStyle = '#6d4c41'; c.fillRect(0, 0, W, 90); c.fillRect(0, H - 90, W, 90);
          c.strokeStyle = '#d7ccc8'; c.lineWidth = 12; c.beginPath(); c.moveTo(W / 2, 90); c.lineTo(W / 2, H - 90); c.stroke();
          const y = H / 2 + s.p * (H / 2 - 90); c.fillStyle = '#ffd54f'; c.fillRect(W / 2 - 40, y - 8, 80, 16); c.strokeStyle = '#fff'; c.lineWidth = 2; c.setLineDash([6, 6]); c.beginPath(); c.moveTo(0, H / 2); c.lineTo(W, H / 2); c.stroke(); c.setLineDash([]);
          txt(c, '🧒', W / 2, H - 50 + Math.max(0, s.p) * 8, 56); txt(c, '🧒', W / 2, 50 - Math.max(0, -s.p) * 8, 56); c.restore();
          if (s.cd > 0) txt(c, 'آماده باش…', W / 2, H / 2 - 60, 30, '#fff'); else if (s.over < 0) txt(c, '👆 ضربه بزن!', W / 2, H / 2 + 60, 24, 'rgba(255,255,255,.8)');
        },
        checkOver() { /* در step */ },
      };
    },
  };

  /* ----- مسابقهٔ ماشین‌ها ----- */
  D.rc = {
    name: 'مسابقهٔ ماشین', ico: '🏎️', rt: true, hint: 'پشت سر هم روی صفحه ضربه بزن تا ماشینت جلو برود. اول به خط پایان برس!',
    make(env) {
      const s = { p: [0, 0], over: -1, cd: 2 };
      return {
        _s: s,
        step(dt) { if (s.over >= 0) return; if (s.cd > 0) { s.cd -= dt; return; } for (let i = 0; i < 2; i++) if (s.p[i] >= 1) { s.over = i; env.over(i); return; } },
        snap() { return { p: s.p.map((v) => Math.round(v * 1000) / 1000), o: s.over, cd: s.cd > 0 ? Math.ceil(s.cd) : 0 }; },
        apply(x) { s.p = x.p; s.cd = x.cd; if (x.o >= 0 && s.over < 0) { s.over = x.o; env.over(x.o); } },
        input() { if (s.cd <= 0 && s.over < 0) s.p[1] += 0.017; },
        pointer(ty) { if (ty !== 'd') return; if (env.host) { if (s.cd <= 0 && s.over < 0) s.p[0] += 0.017; } else env.send('in', {}, 0); },
        draw(c) {
          c.fillStyle = '#37474f'; c.fillRect(0, 0, W, H);
          const L = [W * 0.27, W * 0.73], top = 70, bot = H - 70; c.fillStyle = '#455a64'; L.forEach((x) => c.fillRect(x - 55, 0, 110, H));
          c.strokeStyle = 'rgba(255,255,255,.35)'; c.setLineDash([16, 16]); c.lineWidth = 4; c.beginPath(); c.moveTo(W / 2, 0); c.lineTo(W / 2, H); c.stroke(); c.setLineDash([]);
          for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? '#fff' : '#111'; c.fillRect(L[0] - 55 + i * 10, top - 20, 10, 10); c.fillRect(L[1] - 55 + i * 10, top - 20, 10, 10); }
          for (let i = 0; i < 2; i++) { const y = bot - Math.min(1, s.p[i]) * (bot - top); txt(c, i === 0 ? '🏎️' : '🚙', L[i], y, 54); txt(c, i === env.me ? 'تو' : 'حریف', L[i], bot + 40, 16, i === env.me ? '#90caf9' : '#ef9a9a'); }
          if (s.cd > 0) txt(c, FA(s.cd), W / 2, H / 2, 90, '#fff'); else if (s.over < 0) txt(c, '👆 تند ضربه بزن!', W / 2, H / 2, 22, 'rgba(255,255,255,.85)');
        },
        checkOver() { /* در step */ },
      };
    },
  };

  /* ----- دوئل کابویی (نوبتی/لحظه‌ای با پیام) ----- */
  D.qd = {
    name: 'دوئل کابویی', ico: '🤠', rt: false, hint: 'منتظر بمان تا «شلیک!» ظاهر شود؛ بعد سریع‌تر از حریف ضربه بزن. زودتر بزنی، آن دور را می‌بازی! بهترین از ۳ دور.',
    make(env) {
      const s = { round: 0, w: [0, 0], phase: 'wait', goAt: 0, rt: [null, null], msg: 'آماده باش…', over: -1, timer: 0 };
      const resolve = () => {
        if (env.host === false) return; let win = -1;
        const [a, b] = s.rt; if (a == null && b == null) return; if (s.phase === 'res') return;
        if (a != null && a < 0 && b != null && b < 0) win = -1; else if (a != null && a < 0) win = 1; else if (b != null && b < 0) win = 0; else if (a == null || b == null) return; else win = a < b ? 0 : a > b ? 1 : -1;
        clearTimeout(s.timer); clearTimeout(s.tm2);
        env.sendEv({ t: 'res', win, rt: s.rt }); applyRes(win, s.rt);
      };
      const applyRes = (win, rt) => { s.phase = 'res'; s.rt = rt; if (win >= 0) s.w[win]++; s.msg = win < 0 ? 'مساوی!' : (win === env.me ? '🎉 این دور را بردی!' : '😅 این دور را باختی'); if (s.w[0] >= 2 || s.w[1] >= 2) { s.over = s.w[0] >= 2 ? 0 : 1; env.over(s.over); } else setTimeout(() => { if (P && !s.dead) newRound(); }, 2200); };
      const newRound = () => { s.round++; s.phase = 'wait'; s.rt = [null, null]; s.msg = 'آماده باش…'; if (env.host) { const d = rnd(1800, 5200); s.timer = setTimeout(() => { env.sendEv({ t: 'go' }); goLocal(); }, d); } };
      const goLocal = () => { s.phase = 'go'; s.goAt = performance.now(); s.msg = '🔫 شلیک!'; if (env.host) s.tm2 = setTimeout(() => { if (s.phase === 'go') { if (s.rt[0] == null) s.rt[0] = 99999; if (s.rt[1] == null) s.rt[1] = 99999; resolve(); } }, 3000); };
      const report = (v) => { s.rt[env.me] = v; if (env.host) resolve(); else env.sendEv({ t: 'tap', rt: v }); };
      setTimeout(() => { if (P && !s.dead) newRound(); }, 1200);
      return {
        _s: s,
        ev(m) {
          if (m.t === 'go') goLocal();
          else if (m.t === 'tap' && env.host) { s.rt[1] = m.rt; resolve(); }
          else if (m.t === 'res') applyRes(m.win, m.rt);
          else if (m.t === 'foul' && env.host) { /* همان tap با rt منفی */ }
        },
        pointer(ty) {
          if (ty !== 'd' || s.over >= 0 || s.rt[env.me] != null || s.phase === 'res') return;
          if (s.phase === 'wait') { if (env.host) clearTimeout(s.timer); report(-1); s.msg = '⛔ زود زدی!'; return; }
          if (s.phase === 'go') report(Math.round(performance.now() - s.goAt));
        },
        dispose() { s.dead = true; clearTimeout(s.timer); clearTimeout(s.tm2); },
        draw(c) {
          c.fillStyle = s.phase === 'go' ? '#b71c1c' : '#e0a458'; c.fillRect(0, 0, W, H);
          c.fillStyle = '#c68a3f'; c.fillRect(0, H * 0.62, W, H * 0.38);
          txt(c, '🌵', 28, H * 0.7, 52); txt(c, '🌵', 334, H * 0.72, 46); txt(c, '☀️', 300, 70, 50);
          txt(c, env.me === 0 ? '🤠' : '🤠', 90, H * 0.5, 100); txt(c, '🤠', 270, H * 0.5, 100);
          txt(c, 'تو', env.me === 0 ? 90 : 270, H * 0.5 + 70, 20, '#fff'); txt(c, 'حریف', env.me === 0 ? 270 : 90, H * 0.5 + 70, 20, '#fff');
          txt(c, s.msg, W / 2, 140, s.phase === 'go' ? 44 : 28, '#fff');
          txt(c, 'دور ' + FA(Math.min(3, s.round)) + ' از ۳', W / 2, 40, 18, '#fff');
          txt(c, FA(s.w[env.me]) + '  —  ' + FA(s.w[1 - env.me]), W / 2, 80, 26, '#fff');
          if (s.phase === 'res' && s.rt[0] != null) { const f = (v) => (v < 0 ? 'زودهنگام' : FA(v) + ' هزارم ثانیه'); txt(c, 'تو: ' + f(s.rt[env.me]), W / 2, H * 0.78, 18, '#fff'); txt(c, 'حریف: ' + f(s.rt[1 - env.me]), W / 2, H * 0.78 + 28, 18, '#fff'); }
        },
      };
    },
  };

  /* ----- نبرد دریایی ----- */
  D.bs = {
    name: 'نبرد دریایی', ico: '🚢', rt: false, hint: 'کشتی‌هایت به‌طور تصادفی چیده می‌شوند (می‌توانی دوباره بچینی). نوبتی روی خانه‌های دریای حریف بزن. اگر بزنی به کشتی، دوباره شلیک می‌کنی!',
    make(env) {
      const N = 8, LENS = [4, 3, 3, 2, 2];
      const s = { phase: 'place', ships: [], grid: Array(64).fill(-1), shots: Array(64).fill(0), mine: Array(64).fill(0), ready: [false, false], turn: 0, over: -1, last: '' };
      const place = () => {
        for (;;) { const g = Array(64).fill(-1), ships = []; let ok = true; LENS.forEach((L, id) => { if (!ok) return; for (let t = 0; t < 100; t++) { const h = Math.random() < 0.5, x = rnd(0, h ? N - L : N - 1), y = rnd(0, h ? N - 1 : N - L), cells = []; for (let k = 0; k < L; k++) cells.push((y + (h ? 0 : k)) * N + x + (h ? k : 0)); if (cells.every((q) => g[q] < 0)) { cells.forEach((q) => { g[q] = id; }); ships.push(cells); return; } } ok = false; }); if (ok) { s.grid = g; s.ships = ships; return; } }
      };
      place(); env.setBar([{ label: '🔀 چیدن دوباره', fn: () => place() }, { label: '✅ آماده‌ام', fn: () => ready() }]); env.setStatus('کشتی‌هایت را ببین؛ اگر خوب نبود دوباره بچین، بعد «آماده‌ام» را بزن.');
      const ready = () => { s.ready[env.me] = true; env.setBar([]); env.sendEv({ t: 'rdy' }); check(); };
      const check = () => { if (s.ready[0] && s.ready[1] && s.phase === 'place') { s.phase = 'play'; s.turn = 0; status(); } else if (s.phase === 'place') env.setStatus('منتظر آماده شدن حریف…'); };
      const status = () => { if (s.over >= 0) return; env.setStatus(s.turn === env.me ? '🎯 نوبت توست؛ یک خانه از دریای حریف را بزن' : '⏳ نوبت حریف است…'); };
      const sunk = (id) => s.ships[id].every((q) => s.mine[q] === 1);
      const cell = (x, y, ox, oy, z) => [ox + x * z, oy + y * z];
      const geo = { ex: 44, ey: 62, ez: 34, mx: 44, my: 366, mz: 22 };
      return {
        _s: s,
        ev(m) {
          if (m.t === 'rdy') { s.ready[1 - env.me] = true; check(); }
          else if (m.t === 'f' && s.phase === 'play' && s.turn !== env.me) {
            const c = +m.c; if (!(c >= 0 && c < 64) || s.mine[c]) return; const id = s.grid[c]; s.mine[c] = id >= 0 ? 1 : 2; let sk = null, lost = false;
            if (id >= 0 && sunk(id)) sk = s.ships[id]; if (id >= 0) lost = s.ships.every((_, i) => sunk(i));
            env.sendEv({ t: 'r', c, h: id >= 0 ? 1 : 0, s: sk, l: lost ? 1 : 0 }); if (id < 0) s.turn = env.me; if (lost) { s.over = 1 - env.me; env.over(s.over); } status();
          } else if (m.t === 'r') {
            const c = +m.c; s.shots[c] = m.h ? 2 : 1; if (m.s) m.s.forEach((q) => { s.shots[q] = 3; }); s.turn = m.h ? env.me : 1 - env.me; if (m.l) { s.over = env.me; env.over(env.me); } status();
          }
        },
        pointer(ty, x, y) {
          if (ty !== 'd' || s.phase !== 'play' || s.turn !== env.me || s.over >= 0) return;
          const gx = Math.floor((x - geo.ex) / geo.ez), gy = Math.floor((y - geo.ey) / geo.ez); if (gx < 0 || gy < 0 || gx >= N || gy >= N) return; const c = gy * N + gx; if (s.shots[c]) return; env.sendEv({ t: 'f', c }); s.turn = -1; env.setStatus('…');
        },
        draw(c) {
          c.fillStyle = '#0d2b45'; c.fillRect(0, 0, W, H); txt(c, '🎯 دریای حریف', W / 2, 38, 18, '#90caf9'); txt(c, '⚓ دریای تو', W / 2, 352, 15, '#a5d6a7');
          const grid = (ox, oy, z, f) => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const [px, py] = cell(x, y, ox, oy, z); f(y * N + x, px, py, z); c.strokeStyle = 'rgba(255,255,255,.18)'; c.strokeRect(px, py, z, z); } };
          grid(geo.ex, geo.ey, geo.ez, (i, px, py, z) => { const v = s.shots[i]; c.fillStyle = v === 3 ? '#b71c1c' : v === 2 ? '#e65100' : v === 1 ? '#1565c0' : '#12486f'; c.fillRect(px, py, z, z); if (v === 1) txt(c, '•', px + z / 2, py + z / 2, 22, '#bbdefb'); if (v >= 2) txt(c, v === 3 ? '💥' : '🔥', px + z / 2, py + z / 2 + 1, 19); });
          grid(geo.mx, geo.my, geo.mz, (i, px, py, z) => { const id = s.grid[i], v = s.mine[i]; c.fillStyle = id >= 0 ? '#607d8b' : '#12486f'; c.fillRect(px, py, z, z); if (v === 1) txt(c, '🔥', px + z / 2, py + z / 2, 15); else if (v === 2) txt(c, '•', px + z / 2, py + z / 2, 18, '#bbdefb'); });
          let hs = 0; s.shots.forEach((v) => { if (v >= 2) hs++; }); txt(c, 'اصابت‌های تو: ' + FA(hs) + ' از ۱۴', W / 2, H - 10, 13, '#fff');
        },
      };
    },
  };

  /* ----- نقطه و جعبه ----- */
  D.db = {
    name: 'نقطه و جعبه', ico: '🔲', rt: false, hint: 'نوبتی یک خط بین دو نقطه بکش. هر کس خانهٔ چهارم یک جعبه را ببندد، آن جعبه مال اوست و دوباره بازی می‌کند. هر کس جعبهٔ بیشتر داشته باشد برنده است.',
    make(env) {
      const N = 5, Z = 60, OX = 30, OY = 120;
      const s = { ln: Array(60).fill(-1), bx: Array(25).fill(-1), turn: 0, over: -1 };
      const boxLines = (r, c) => [r * N + c, (r + 1) * N + c, 30 + r * 6 + c, 30 + r * 6 + c + 1];
      const status = () => { if (s.over >= 0) return; env.setStatus(s.turn === env.me ? '✏️ نوبت توست؛ نزدیک یک خط بین دو نقطه بزن' : '⏳ نوبت حریف است…'); };
      const move = (by, i) => {
        if (s.over >= 0 || s.turn !== by || i < 0 || i >= 60 || s.ln[i] >= 0) return false; s.ln[i] = by; let got = 0;
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (s.bx[r * N + c] < 0 && boxLines(r, c).every((l) => s.ln[l] >= 0)) { s.bx[r * N + c] = by; got++; }
        if (!got) s.turn = 1 - by; if (s.bx.every((v) => v >= 0)) { const a = s.bx.filter((v) => v === 0).length, b = 25 - a; s.over = a > b ? 0 : a < b ? 1 : 2; env.over(s.over); } status(); return true;
      };
      status();
      return {
        _s: s,
        ev(m) { if (m.t === 'm') move(1 - env.me, +m.i); },
        pointer(ty, x, y) {
          if (ty !== 'd' || s.turn !== env.me || s.over >= 0) return; let best = -1, bd = 22;
          for (let r = 0; r <= N; r++) for (let c = 0; c < N; c++) { const cx = OX + c * Z + Z / 2, cy = OY + r * Z, d = Math.hypot(x - cx, y - cy); if (d < bd) { bd = d; best = r * N + c; } }
          for (let r = 0; r < N; r++) for (let c = 0; c <= N; c++) { const cx = OX + c * Z, cy = OY + r * Z + Z / 2, d = Math.hypot(x - cx, y - cy); if (d < bd) { bd = d; best = 30 + r * 6 + c; } }
          if (best >= 0 && move(env.me, best)) env.sendEv({ t: 'm', i: best });
        },
        draw(c) {
          c.fillStyle = '#1a1f3a'; c.fillRect(0, 0, W, H); const cols = ['#42a5f5', '#ef5350'];
          for (let r = 0; r < N; r++) for (let q = 0; q < N; q++) { const o = s.bx[r * N + q]; if (o >= 0) { c.fillStyle = cols[o] + '66'; c.fillRect(OX + q * Z + 4, OY + r * Z + 4, Z - 8, Z - 8); txt(c, o === env.me ? 'تو' : 'او', OX + q * Z + Z / 2, OY + r * Z + Z / 2, 16, '#fff'); } }
          for (let i = 0; i < 60; i++) { const o = s.ln[i]; let x1, y1, x2, y2; if (i < 30) { const r = (i / N) | 0, q = i % N; x1 = OX + q * Z; y1 = OY + r * Z; x2 = x1 + Z; y2 = y1; } else { const j = i - 30, r = (j / 6) | 0, q = j % 6; x1 = OX + q * Z; y1 = OY + r * Z; x2 = x1; y2 = y1 + Z; } c.strokeStyle = o >= 0 ? cols[o] : 'rgba(255,255,255,.14)'; c.lineWidth = o >= 0 ? 6 : 2; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
          c.fillStyle = '#fff'; for (let r = 0; r <= N; r++) for (let q = 0; q <= N; q++) { c.beginPath(); c.arc(OX + q * Z, OY + r * Z, 5, 0, 7); c.fill(); }
          const a = s.bx.filter((v) => v === env.me).length, b = s.bx.filter((v) => v === 1 - env.me).length; txt(c, 'تو: ' + FA(a) + '   حریف: ' + FA(b), W / 2, 50, 22, '#fff');
        },
      };
    },
  };

  /* ----- مار و پله ----- */
  D.sl = {
    name: 'مار و پله', ico: '🎲', rt: false, hint: 'نوبتی تاس بینداز و مهره‌ات را جلو ببر. از پله بالا می‌روی و مار تو را پایین می‌آورد. اول به ۱۰۰ برس. اگر ۶ بیاوری، یک بار دیگر می‌اندازی!',
    make(env) {
      const LAD = { 4: 14, 9: 31, 20: 38, 28: 84, 40: 59, 51: 67, 63: 81, 71: 91 }, SNK = { 17: 7, 54: 34, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 99: 78 }, Z = 34, OX = 10, OY = 90;
      const s = { pos: [0, 0], turn: 0, last: 0, who: -1, over: -1, note: '' };
      const xy = (n) => { const i = n - 1, r = (i / 10) | 0, c = r % 2 ? 9 - (i % 10) : i % 10; return [OX + c * Z + Z / 2, OY + (9 - r) * Z + Z / 2]; };
      const status = () => { if (s.over >= 0) return; env.setStatus(s.turn === env.me ? '🎲 نوبت توست' : '⏳ نوبت حریف است…'); };
      const bar = () => { if (s.over >= 0) return; env.setBar(s.turn === env.me ? [{ label: '🎲 تاس بینداز', fn: () => roll() }] : []); };
      const apply = (by, v) => {
        s.last = v; s.who = by; let np = s.pos[by] + v; s.note = ''; if (np <= 100) { if (LAD[np]) { s.note = '🪜 پله!'; np = LAD[np]; } else if (SNK[np]) { s.note = '🐍 مار!'; np = SNK[np]; } s.pos[by] = np; }
        if (s.pos[by] === 100) { s.over = by; env.over(by); } else if (v !== 6) s.turn = 1 - by; status(); bar();
      };
      const roll = () => { if (s.turn !== env.me || s.over >= 0) return; const v = rnd(1, 6); env.sendEv({ t: 'r', v }); apply(env.me, v); };
      status(); bar();
      return {
        _s: s,
        ev(m) { if (m.t === 'r' && s.turn !== env.me && s.over < 0) apply(1 - env.me, cl(+m.v | 0, 1, 6)); },
        pointer() {},
        draw(c) {
          c.fillStyle = '#263238'; c.fillRect(0, 0, W, H);
          for (let n = 1; n <= 100; n++) { const [x, y] = xy(n); c.fillStyle = (((n - 1) % 10) + (((n - 1) / 10) | 0)) % 2 ? '#fff3c4' : '#c8e6c9'; c.fillRect(x - Z / 2, y - Z / 2, Z, Z); txt(c, FA(n), x - Z / 2 + 11, y - Z / 2 + 8, 9, '#6d6d6d'); }
          c.lineCap = 'round'; Object.entries(LAD).forEach(([a, b]) => { const p = xy(+a), q = xy(+b); c.strokeStyle = '#795548'; c.lineWidth = 5; c.beginPath(); c.moveTo(p[0] - 5, p[1]); c.lineTo(q[0] - 5, q[1]); c.stroke(); c.beginPath(); c.moveTo(p[0] + 5, p[1]); c.lineTo(q[0] + 5, q[1]); c.stroke(); });
          Object.entries(SNK).forEach(([a, b]) => { const p = xy(+a), q = xy(+b), mx = (p[0] + q[0]) / 2 + 30, my = (p[1] + q[1]) / 2; c.strokeStyle = '#2e7d32'; c.lineWidth = 7; c.beginPath(); c.moveTo(p[0], p[1]); c.quadraticCurveTo(mx, my, q[0], q[1]); c.stroke(); txt(c, '🐍', p[0], p[1], 16); });
          [0, 1].forEach((i) => { const p = s.pos[i] ? xy(s.pos[i]) : [OX + 12 + i * 22, OY + 10 * Z + 18]; txt(c, i === env.me ? '🔵' : '🔴', p[0] + (i ? 6 : -6), p[1], 18); });
          txt(c, '🔵 تو: ' + FA(s.pos[env.me]) + '      🔴 حریف: ' + FA(s.pos[1 - env.me]), W / 2, 40, 18, '#fff');
          if (s.who >= 0) txt(c, (s.who === env.me ? 'تو' : 'حریف') + ' ' + FA(s.last) + ' آورد ' + (s.note ? ' — ' + s.note : ''), W / 2, OY + 10 * Z + 52, 18, '#ffd54f');
        },
      };
    },
  };

  const ORDER = [['hk', '🕹️ لحظه‌ای'], ['pg', ''], ['sn', ''], ['tw', ''], ['rc', ''], ['qd', ''], ['bs', '🎲 نوبتی'], ['db', ''], ['sl', '']];

  // ---------- جلسه ----------
  const send = (a, x) => { if (P) sendCtl(P.peer, { k: 'g2', a, ...(x || {}) }); };
  function mount() {
    const box = el('div'); box.id = 'g2'; box.style.cssText = 'position:fixed;inset:0;z-index:31;background:#0e1420;color:#fff;display:flex;flex-direction:column;font-size:15px;user-select:none;-webkit-user-select:none;touch-action:none';
    const hd = el('div'); hd.style.cssText = 'display:flex;align-items:center;gap:8px;padding:6px 10px;background:#111826;flex:none';
    const t = el('b', '', ''); t.id = 'g2t'; t.style.cssText = 'flex:1;font-size:15px'; const sc = el('span', '', ''); sc.id = 'g2s'; sc.style.cssText = 'font-size:14px;background:rgba(255,255,255,.12);border-radius:10px;padding:3px 10px';
    const x = el('button', '', '✕'); x.type = 'button'; x.style.cssText = 'font:inherit;font-size:20px;border:0;border-radius:12px;padding:4px 12px;background:rgba(255,255,255,.14);color:#fff'; x.onclick = () => end(true);
    hd.append(x, t, sc);
    const st = el('div'); st.id = 'g2st'; st.style.cssText = 'flex:none;text-align:center;padding:4px 10px;min-height:26px;font-size:14px;color:#cfd8dc';
    const wrap = el('div'); wrap.style.cssText = 'flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:4px;position:relative';
    const cv = el('canvas'); cv.width = W * 2; cv.height = H * 2; cv.style.cssText = 'max-width:100%;max-height:100%;aspect-ratio:' + W + '/' + H + ';border-radius:12px;touch-action:none;background:#000'; wrap.append(cv);
    const hud = el('div'); hud.id = 'g2h'; hud.style.cssText = 'position:absolute;left:50%;top:10px;transform:translateX(-50%);pointer-events:none;font-weight:bold;font-size:20px;text-shadow:0 2px 6px #000;white-space:nowrap;text-align:center'; wrap.append(hud);
    const jy = el('div'); jy.id = 'g2j'; jy.style.cssText = 'position:absolute;pointer-events:none;display:none;width:90px;height:90px;border-radius:50%;border:3px solid rgba(255,255,255,.45);background:rgba(255,255,255,.08)'; const jt = el('div'); jt.style.cssText = 'position:absolute;width:40px;height:40px;border-radius:50%;background:rgba(255,255,255,.55);left:25px;top:25px'; jy.append(jt); wrap.append(jy); P.joy = jy; P.joyT = jt; P.hud = hud; P.wrap = wrap;
    const bar = el('div'); bar.id = 'g2b'; bar.style.cssText = 'flex:none;display:flex;gap:8px;justify-content:center;padding:6px 10px 12px;min-height:50px;flex-wrap:wrap';
    box.append(hd, st, wrap, bar); document.body.append(box);
    P.box = box; P.cv = cv; if (!D[P.game].gl) { P.c = cv.getContext('2d'); P.c.scale(2, 2); } P.st = st; P.bar = bar;
    const pos = (e) => { const r = cv.getBoundingClientRect(); let x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H; if (P.flip) { x = W - x; y = H - y; } return [x, y]; };
    const pe = (ty) => (e) => { e.preventDefault(); if (!P || !P.G || !P.G.pointer) return; const [x, y] = pos(e); if (ty === 'd') { try { cv.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ } P.down = true; } if (ty === 'm' && !P.down) return; if (ty === 'u') P.down = false; P.G.pointer(ty, x, y); };
    cv.addEventListener('pointerdown', pe('d')); cv.addEventListener('pointermove', pe('m')); cv.addEventListener('pointerup', pe('u')); cv.addEventListener('pointercancel', pe('u'));
    refresh();
  }
  function refreshScoreOld() { if (!P || !P.box) return; const s = getSc(P.peer), me = P.host ? 0 : 1; P.box.querySelector('#g2s').textContent = 'امتیاز: تو ' + FA(s[P.host ? 0 : 1]) + ' – ' + FA(s[P.host ? 1 : 0]) + ' ' + titleOf(P.peer).slice(0, 10); void me; }
  // امتیاز را از دید «من» ذخیره می‌کنیم: index 0 = من، 1 = حریف
  const mySc = (peer) => getSc(peer);
  function refresh() { if (!P || !P.box) return; const s = mySc(P.peer); P.box.querySelector('#g2s').textContent = 'تو ' + FA(s[0]) + ' – ' + FA(s[1]) + ' ' + titleOf(P.peer).slice(0, 10); }
  function setBar(items) { if (!P || !P.bar) return; P.bar.textContent = ''; items.forEach((it) => { const b = el('button', '', it.label); b.type = 'button'; b.style.cssText = 'font:inherit;font-size:16px;border:0;border-radius:14px;padding:10px 18px;background:#7c5cff;color:#fff'; if (it.down) { b.style.cssText += ';font-size:20px;padding:12px 26px;touch-action:none'; b.onpointerdown = (e) => { e.preventDefault(); it.fn(); }; } else b.onclick = it.fn; P.bar.append(b); }); }
  function setStatus(s) { if (P && P.st) P.st.textContent = s || ''; }
  function begin() {
    const def = D[P.game]; P.over = -1; P.flip = !P.host && def.rt && !def.gl && ['hk', 'pg', 'tw'].includes(P.game); if (P.hud) P.hud.textContent = ''; if (P.joy) P.joy.style.display = 'none'; P.down = false; clearInterval(P.tm); if (P.G && P.G.dispose) P.G.dispose();
    const env = { host: P.host, me: P.host ? 0 : 1, send: (a, x, gap) => { const now = performance.now(); if (gap && now - (P.lastIn || 0) < gap) return; P.lastIn = now; send(a, x); }, sendEv: (x) => send('ev', x), setBar, setStatus, over: (w) => finish(w), cv: P.cv, W, H, hud: (t) => { if (P && P.hud && P.hud.textContent !== t) P.hud.textContent = t; }, joy: (on, ox, oy, vx, vy) => { const j = P && P.joy; if (!j) return; j.style.display = on ? 'block' : 'none'; if (on) { const r = P.cv.getBoundingClientRect(), wr = P.wrap.getBoundingClientRect(); j.style.left = (r.left - wr.left + (ox / W) * r.width - 45) + 'px'; j.style.top = (r.top - wr.top + (oy / H) * r.height - 45) + 'px'; P.joyT.style.left = (25 + vx * 30) + 'px'; P.joyT.style.top = (25 + vy * 30) + 'px'; } } };
    P.env = env; setBar([]); setStatus(def.hint); P.G = def.make(env); refresh();
    if (P.box) P.box.querySelector('#g2t').textContent = def.ico + ' ' + def.name;
    let last = performance.now(), snapT = 0;
    P.tm = setInterval(() => {
      if (!P || !P.G) return; const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (def.rt && P.host && P.over < 0) { P.G.step(dt); if (P.G.checkOver) P.G.checkOver(); snapT += dt; if (snapT >= 0.05) { snapT = 0; send('st', { s: P.G.snap() }); } }
      else if (def.rt && P.host && P.over >= 0) { snapT += dt; if (snapT >= 0.25) { snapT = 0; send('st', { s: P.G.snap() }); } }
      P.G.draw(P.c, P.flip);
    }, 16);
  }
  function finish(w) {
    if (!P || P.over >= 0) return; P.over = w; const me = P.host ? 0 : 1; let msg;
    if (w === 2 || w < 0) msg = '🤝 مساوی شد!'; else { const mine = w === me; msg = mine ? '🏆 تو بردی!' : '😅 حریف برد'; if (mine) addSc(P.peer, 0); else addSc(P.peer, 1); }
    refresh(); setStatus(msg); if (P.host && D[P.game].rt) send('st', { s: P.G.snap() });
    setBar([{ label: '🔁 دوباره', fn: () => { send('rs'); begin(); } }, { label: '🎮 بازی دیگر', fn: () => { end(true); } }]);
  }
  function end(notify) { const p = P; if (!p) return; if (notify) send('end'); clearInterval(p.tm); if (p.G && p.G.dispose) p.G.dispose(); P = null; if (p.box) p.box.remove(); }
  function invite(key, game) {
    if (isGroup(key) || isBot(key)) return toast('بازی دو نفره فقط در گفتگوی دو نفره است'); if (P) return toast('یک بازی باز است'); if (D[game].gl && !glOK) return toast('این گوشی سه‌بعدی (WebGL) را پشتیبانی نمی‌کند'); if (typeof call !== 'undefined' && call) return toast('در تماس نمی‌توانی بازی را شروع کنی');
    P = { peer: key, host: true, game, waiting: true }; mount(); P.box.querySelector('#g2t').textContent = D[game].ico + ' ' + D[game].name; setStatus('⏳ منتظر پذیرفتن ' + titleOf(key) + '…'); setBar([]); refresh();
    send('inv', { g: game }); toast('دعوت فرستاده شد');
  }
  function onCtl(d, b) {
    const from = d.from, a = String(b.a || '');
    if (a === 'inv') {
      const g = String(b.g || ''); if (!D[g]) return;
      if (D[g].gl && !glOK) return sendCtl(from, { k: 'g2', a: 'nogl' }); if (P && P.peer === from) return; if (P || (typeof call !== 'undefined' && call)) return sendCtl(from, { k: 'g2', a: 'busy' });
      pushMsg(from, { id: uid(), me: false, sys: true, t: D[g].ico + ' ' + titleOf(from) + ' تو را به بازی «' + D[g].name + '» دعوت کرد', ts: Date.now() });
      if (document.visibilityState !== 'visible') notify(titleOf(from), { body: D[g].ico + ' دعوت به بازی ' + D[g].name, tag: 'g2' });
      openSheet(D[g].ico + ' ' + titleOf(from) + ' تو را به «' + D[g].name + '» دعوت کرد', [
        { label: '✅ بازی می‌کنم', fn: () => { if (P) return; P = { peer: from, host: false, game: g }; mount(); sendCtl(from, { k: 'g2', a: 'acc' }); begin(); } },
        { label: '❌ نه، ممنون', fn: () => sendCtl(from, { k: 'g2', a: 'rej' }) },
      ]); return;
    }
    if (!P || P.peer !== from) return;
    if (a === 'acc' && P.waiting) { P.waiting = false; begin(); }
    else if (a === 'rej') { toast(titleOf(from) + ' نخواست بازی کند'); end(false); if (typeof openChat === 'function') openChat(from); }
    else if (a === 'nogl') { toast('گوشی ' + titleOf(from) + ' از بازی سه‌بعدی پشتیبانی نمی‌کند'); end(false); }
    else if (a === 'busy') { toast(titleOf(from) + ' مشغول است'); end(false); }
    else if (a === 'end') { toast(titleOf(from) + ' بازی را بست'); end(false); if (typeof openChat === 'function') openChat(from); }
    else if (a === 'rs') begin();
    else if (a === 'in' && P.host && P.G && P.G.input) P.G.input(b);
    else if (a === 'st' && !P.host && P.G && P.G.apply) P.G.apply(b.s);
    else if (a === 'ev' && P.G && P.G.ev) P.G.ev(b);
  }
  function menu(classic) {
    const ids = Object.keys(D).filter((id) => !(glOK ? D[id].gl === false : D[id].gl) || true).filter((id) => !(D[id].replaces && glOK)).filter((id) => !D[id].gl || glOK);
    ids.sort((a, b) => (D[b].gl ? 1 : 0) - (D[a].gl ? 1 : 0));
    const items = ids.map((id) => ({ label: D[id].ico + ' ' + D[id].name + (D[id].gl ? '  ✨ سه‌بعدی' : ''), fn: () => invite(S.cur, id) }));
    items.push({ label: '📜 بازی‌های کلاسیک در چت (دوز، شطرنج، اتللو…)', fn: () => classic && classic() });
    openSheet('👫 بازی‌های دو نفرهٔ سه‌بعدی و گرافیکی (' + FA(ids.length) + ' بازی)', items);
  }
  return { menu, invite, onCtl, end, close: () => end(true), isOpen: () => !!P, _t: { P: () => P, D, begin, glOK, W, H } };
})();
window.XT17 = XT17;
