/* XT18: نسخهٔ سه‌بعدی بازی‌های دو نفره (three.js — رایگان، MIT) + بازی‌های جدید: تانک‌ها، فوتبال، سومو، چهار در ردیف سه‌بعدی.
   شبیه‌سازی همان قبلی است (میزبان اجرا می‌کند و مهمان فقط ورودی می‌فرستد)؛ اینجا فقط نمایش سه‌بعدی، صدا و جلوه‌ها اضافه شده. */
(() => {
  const T = window.THREE, D = window.__XT17D; if (!T || !D) return;
  const W = 360, H = 560, FA = (n) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1)), cl = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- صدا ----------
  let AC = null;
  const ac = () => { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) { /* ignore */ } return AC; };
  function tone(f0, f1, dur, type, vol, when) { const a = ac(); if (!a) return; const t = a.currentTime + (when || 0), o = a.createOscillator(), g = a.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(vol || 0.12, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.02); }
  function noise(dur, vol) { const a = ac(); if (!a) return; const n = Math.floor(a.sampleRate * dur), b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = a.createBufferSource(), g = a.createGain(); s.buffer = b; g.gain.value = vol || 0.2; s.connect(g); g.connect(a.destination); s.start(); }
  const SFX = {
    hit: () => tone(520, 300, 0.08, 'triangle', 0.14), tap: () => tone(760, 600, 0.04, 'square', 0.05), fire: () => { tone(260, 70, 0.16, 'sawtooth', 0.12); noise(0.08, 0.08); }, boom: () => { noise(0.45, 0.3); tone(120, 40, 0.4, 'sine', 0.2); },
    goal: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, f * 1.01, 0.18, 'triangle', 0.14, i * 0.09)); }, win: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.22, 'square', 0.09, i * 0.11)); }, drop: () => tone(300, 120, 0.12, 'sine', 0.18), kick: () => { tone(200, 60, 0.1, 'sine', 0.22); noise(0.05, 0.1); }, fall: () => tone(500, 60, 0.7, 'sine', 0.14),
  };
  window.XT18sfx = SFX;

  // ---------- بافت‌ها ----------
  const ctex = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
  const mat = (col, o) => new T.MeshStandardMaterial(Object.assign({ color: col, roughness: 0.45, metalness: 0.15 }, o || {}));

  // ---------- کیت مشترک ----------
  function kit(env, o) {
    const cv = env.cv; let R = cv._r;
    if (!R) { R = cv._r = new T.WebGLRenderer({ canvas: cv, antialias: XTQ.aa(), powerPreference: 'high-performance' }); R.setPixelRatio(1); R.setSize(Math.round(W * [1, 1.4, 2][XTQ.tier()]), Math.round(H * [1, 1.4, 2][XTQ.tier()]), false); R.shadowMap.enabled = XTQ.shadows(); R.shadowMap.type = T.PCFSoftShadowMap; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.15; R.outputColorSpace = T.SRGBColorSpace; }
    const scene = new T.Scene(); XTQ.reg(R, scene, (t) => { const f2 = [1, 1.4, 2][t]; R.setSize(Math.round(W * f2), Math.round(H * f2), false); }); scene.background = new T.Color(o.bg || 0x0b1020); if (o.fog) scene.fog = new T.Fog(o.bg || 0x0b1020, o.fog[0], o.fog[1]);
    const cam = new T.PerspectiveCamera(o.fov || 48, W / H, 1, 4000), sgn = env.host ? 1 : -1, base = o.pos ? new T.Vector3(o.pos[0], o.pos[1], o.pos[2]) : new T.Vector3(0, o.h, sgn * o.d), look = o.look ? new T.Vector3(o.look[0], o.look[1], o.look[2]) : new T.Vector3(0, 0, 0);
    cam.position.copy(base); cam.lookAt(look); cam.updateMatrixWorld(true);
    scene.add(new T.HemisphereLight(0xbfd8ff, 0x20242e, 1.1));
    const sun = new T.DirectionalLight(0xffffff, 2.6); sun.position.set(-160, 520, 220); sun.castShadow = XTQ.shadows(); sun.shadow.mapSize.set(XTQ.sm(1536), XTQ.sm(1536)); const sc = sun.shadow.camera; sc.left = -330; sc.right = 330; sc.top = 420; sc.bottom = -420; sc.near = 50; sc.far = 1400; sun.shadow.bias = -0.0006; scene.add(sun);
    const rc = new T.Raycaster(), pl = new T.Plane(new T.Vector3(0, 1, 0), 0), v = new T.Vector3();
    const toSim = (x, y) => { rc.setFromCamera({ x: (x / W) * 2 - 1, y: -((y / H) * 2 - 1) }, cam); return rc.ray.intersectPlane(pl, v) ? [v.x + W / 2, v.z + H / 2] : null; };
    // ذرات
    const N = 360, geo = new T.BufferGeometry(), pos = new Float32Array(N * 3).fill(-9999), col = new Float32Array(N * 3), base3 = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N);
    geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3));
    const pts = new T.Points(geo, new T.PointsMaterial({ size: 9, vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); pts.frustumCulled = false; scene.add(pts);
    let ni = 0, shake = 0;
    const burst = (x, y, z, color, n, sp) => { const c = new T.Color(color); for (let k = 0; k < n; k++) { const i = ni++ % N; pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; const a = Math.random() * 6.283, b = Math.random() * 2.2, s = (sp || 160) * (0.3 + Math.random()); vel[i * 3] = Math.cos(a) * s; vel[i * 3 + 1] = Math.sin(b) * s * 0.8 + 40; vel[i * 3 + 2] = Math.sin(a) * s; base3[i * 3] = c.r; base3[i * 3 + 1] = c.g; base3[i * 3 + 2] = c.b; life[i] = 0.5 + Math.random() * 0.6; } };
    const update = (dt) => {
      for (let i = 0; i < N; i++) { if (life[i] <= 0) { pos[i * 3 + 1] = -9999; continue; } life[i] -= dt; pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt; vel[i * 3 + 1] -= 260 * dt; const f = Math.min(1, life[i] * 1.6); col[i * 3] = base3[i * 3] * f; col[i * 3 + 1] = base3[i * 3 + 1] * f; col[i * 3 + 2] = base3[i * 3 + 2] * f; }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
      shake = Math.max(0, shake - dt * 2.2); cam.position.set(base.x + (Math.random() - 0.5) * shake * 14, base.y + (Math.random() - 0.5) * shake * 9, base.z); cam.lookAt(look);
    };
    return { R, scene, cam, sun, toSim, burst, update, shake: (a) => { shake = Math.max(shake, a || 1); }, render: () => { XTQ.frame(performance.now()); R.render(scene, cam); }, dispose: () => { scene.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) { (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => { if (x.map) x.map.dispose(); x.dispose(); }); } }); } };
  }
  const wx = (x) => x - W / 2, wz = (y) => y - H / 2;
  const clock = () => { let t = performance.now(); return () => { const n = performance.now(), d = Math.min(0.05, (n - t) / 1000); t = n; return d; }; };

  // ---------- جوی‌استیک ----------
  function stick(env, onVec) {
    let ox = 0, oy = 0, on = false, vx = 0, vy = 0;
    return (ty, x, y) => {
      if (ty === 'd') { ox = x; oy = y; on = true; vx = 0; vy = 0; env.joy(true, ox, oy, 0, 0); onVec(0, 0); return; }
      if (ty === 'u') { on = false; vx = vy = 0; env.joy(false); onVec(0, 0); return; }
      if (ty === 'm' && on) { let dx = (x - ox) / 55, dy = (y - oy) / 55; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } vx = dx; vy = dy; env.joy(true, ox, oy, vx, vy); onVec(vx, vy); }
    };
  }
  // بردار صفحه → بردار دنیا (دوربین مهمان برعکس است)
  const worldVec = (env, jx, jy) => (env.host ? [jx, jy] : [-jx, -jy]);

  // ---------- هاکی ۳ بعدی ----------
  D.hk.replaces = D.pg.replaces = D.rc.replaces = true;
  D.h3 = Object.assign({}, D.hk, {
    name: 'هاکی روی هوا', ico: '🏒', gl: true, replaces: false,
    make(env) {
      const G = D.hk.make(env), s = G._s, k = kit(env, { h: 640, d: 470, fov: 46, bg: 0x060a16, fog: [900, 1800] }), tick = clock(), sc = k.scene;
      const tbl = ctex(720, 1120, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0f4c75'); g.addColorStop(0.5, '#1b78b0'); g.addColorStop(1, '#0f4c75'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 8; c.beginPath(); c.moveTo(0, h / 2); c.lineTo(w, h / 2); c.stroke(); c.beginPath(); c.arc(w / 2, h / 2, 108, 0, 7); c.stroke(); c.strokeStyle = 'rgba(255,255,255,.25)'; c.lineWidth = 2; for (let i = 0; i < 40; i++) { c.beginPath(); c.moveTo(Math.random() * w, 0); c.lineTo(Math.random() * w, h); c.stroke(); } c.fillStyle = 'rgba(255,214,79,.9)'; c.fillRect(220, 0, 280, 14); c.fillRect(220, h - 14, 280, 14); });
      const floor = new T.Mesh(new T.PlaneGeometry(W, H), new T.MeshStandardMaterial({ map: tbl, roughness: 0.12, metalness: 0.25 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
      const rimM = mat(0x1a1f2e, { roughness: 0.3, metalness: 0.6 }), rim = (x, z, w, d) => { const m = new T.Mesh(new T.BoxGeometry(w, 26, d), rimM); m.position.set(x, 13, z); m.castShadow = m.receiveShadow = true; sc.add(m); };
      rim(-W / 2 - 10, 0, 20, H + 40); rim(W / 2 + 10, 0, 20, H + 40); [-1, 1].forEach((sd) => { rim(wx(55) - 0, sd * (H / 2 + 10), 110, 20); rim(wx(305), sd * (H / 2 + 10), 110, 20); const g = new T.Mesh(new T.BoxGeometry(140, 8, 6), new T.MeshStandardMaterial({ color: 0xffd54f, emissive: 0xffa000, emissiveIntensity: 1.6 })); g.position.set(0, 6, sd * (H / 2 + 14)); sc.add(g); });
      const puck = new T.Mesh(new T.CylinderGeometry(16, 16, 9, 32), new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xaad4ff, emissiveIntensity: 0.9, roughness: 0.2 })); puck.castShadow = true; sc.add(puck); const pl = new T.PointLight(0x9fd4ff, 5200, 260); pl.position.y = 24; puck.add(pl);
      const padM = (c) => { const g = new T.Group(), a = new T.Mesh(new T.CylinderGeometry(30, 32, 12, 40), new T.MeshStandardMaterial({ color: c, roughness: 0.25, metalness: 0.5, emissive: c, emissiveIntensity: 0.25 })), b = new T.Mesh(new T.CylinderGeometry(13, 15, 18, 28), new T.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.2, metalness: 0.8 })); b.position.y = 14; a.castShadow = b.castShadow = true; g.add(a, b); return g; };
      const pads = [padM(0x2f8cff), padM(0xff4a4a)]; pads.forEach((p) => sc.add(p));
      let prev = null, psp = 0, sc0 = [0, 0];
      G.draw = () => {
        const dt = tick(); puck.position.set(wx(s.puck[0]), 6, wz(s.puck[1])); pads.forEach((p, i) => p.position.set(wx(s.p[i][0]), 6, wz(s.p[i][1])));
        if (prev) { const vx = (s.puck[0] - prev[0]) / Math.max(dt, 0.001), vy = (s.puck[1] - prev[1]) / Math.max(dt, 0.001), sp = Math.hypot(vx, vy); if (psp > 90 && Math.abs(sp - psp) > 170 && sp < 1200) { SFX.hit(); k.burst(puck.position.x, 10, puck.position.z, 0x9fd4ff, 10, 140); k.shake(0.25); } psp = sp; if (sp > 120) k.burst(puck.position.x, 6, puck.position.z, 0x6fb7ff, 1, 20); } prev = [s.puck[0], s.puck[1]];
        if (s.sc[0] !== sc0[0] || s.sc[1] !== sc0[1]) { SFX.goal(); const up = s.sc[0] !== sc0[0]; k.burst(0, 14, up ? -H / 2 : H / 2, 0xffd54f, 70, 260); k.shake(1); sc0 = s.sc.slice(); }
        const me = env.me; env.hud('🔵 ' + FA(s.sc[me]) + '  —  ' + FA(s.sc[1 - me]) + ' 🔴'); k.update(dt); k.render();
      };
      const op = G.pointer; G.pointer = (ty, x, y) => { const q = k.toSim(x, y); if (q) op(ty, q[0], q[1]); }; G.dispose = () => k.dispose(); return G;
    },
  });

  // ---------- پینگ‌پنگ نئونی ----------
  D.p3 = Object.assign({}, D.pg, {
    name: 'پینگ‌پنگ نئونی', ico: '🏓', gl: true, replaces: false,
    make(env) {
      const G = D.pg.make(env), s = G._s, k = kit(env, { h: 640, d: 470, fov: 46, bg: 0x05020f, fog: [900, 1800] }), tick = clock(), sc = k.scene;
      const tex = ctex(720, 1120, (c, w, h) => { c.fillStyle = '#0a0620'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(120,80,255,.35)'; c.lineWidth = 2; for (let x = 0; x <= w; x += 40) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } for (let y = 0; y <= h; y += 40) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } c.strokeStyle = '#00e5ff'; c.lineWidth = 8; c.setLineDash([30, 24]); c.beginPath(); c.moveTo(0, h / 2); c.lineTo(w, h / 2); c.stroke(); });
      const fl = new T.Mesh(new T.PlaneGeometry(W, H), new T.MeshStandardMaterial({ map: tex, roughness: 0.3, metalness: 0.4 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; sc.add(fl);
      const edge = (x, w) => { const m = new T.Mesh(new T.BoxGeometry(w, 20, H + 20), new T.MeshStandardMaterial({ color: 0x7c4dff, emissive: 0x7c4dff, emissiveIntensity: 1.3 })); m.position.set(x, 10, 0); sc.add(m); };
      edge(-W / 2 - 6, 12); edge(W / 2 + 6, 12);
      const ball = new T.Mesh(new T.SphereGeometry(9, 24, 24), new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff176, emissiveIntensity: 1.4 })); ball.castShadow = true; sc.add(ball); const bl = new T.PointLight(0xfff176, 4200, 240); bl.position.y = 20; ball.add(bl);
      const bar = (c) => { const m = new T.Mesh(new T.BoxGeometry(84, 14, 14), new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.1, roughness: 0.3 })); m.castShadow = true; sc.add(m); return m; };
      const b0 = bar(0x00b0ff), b1 = bar(0xff4081); let sc0 = [0, 0], pb = null;
      G.draw = () => {
        const dt = tick(); ball.position.set(wx(s.b[0]), 9, wz(s.b[1])); b0.position.set(wx(s.x[0]), 8, H / 2 - 38); b1.position.set(wx(s.x[1]), 8, -H / 2 + 38); k.burst(ball.position.x, 9, ball.position.z, 0xffe57f, 1, 30);
        if (pb && Math.abs(s.b[1] - pb[1]) > 0 && Math.sign(s.b[1] - pb[1]) !== Math.sign(pb[1] - (pb[2] || pb[1]))) { /* تغییر جهت عمودی */ } pb = [s.b[0], s.b[1], pb ? pb[1] : s.b[1]];
        if (pb[1] !== pb[2] && ((pb[1] > 270 && pb[1] < 520) === false)) { /* no-op */ }
        if (s.sc[0] !== sc0[0] || s.sc[1] !== sc0[1]) { SFX.goal(); k.burst(ball.position.x, 14, ball.position.z, 0xff80ab, 60, 240); k.shake(0.8); sc0 = s.sc.slice(); }
        const me = env.me; env.hud('🔵 ' + FA(s.sc[me]) + '  —  ' + FA(s.sc[1 - me]) + ' 🔴'); k.update(dt); k.render();
      };
      let lastSp = 0, lastV = 0; const od = G.draw; G.draw = () => { const b = [s.b[0], s.b[1]]; od(); const vy = s.b[1] - (G._py != null ? G._py : s.b[1]); if (G._py != null && Math.sign(vy) !== 0 && Math.sign(vy) !== Math.sign(lastV) && lastV !== 0) { SFX.hit(); k.burst(ball.position.x, 10, ball.position.z, 0x80d8ff, 14, 150); k.shake(0.2); } if (vy !== 0) lastV = vy; G._py = s.b[1]; void lastSp; void b; };
      const op = G.pointer; G.pointer = (ty, x, y) => { const q = k.toSim(x, y); if (q) op(ty, q[0], q[1]); }; G.dispose = () => k.dispose(); return G;
    },
  });

  // ---------- مسابقهٔ ماشین ۳ بعدی ----------
  D.r3 = Object.assign({}, D.rc, {
    name: 'مسابقهٔ ماشین', ico: '🏎️', gl: true, replaces: false,
    make(env) {
      const G = D.rc.make(env), s = G._s, k = kit(env, { pos: [0, 300, 520], look: [0, 0, -120], fov: 52, bg: 0x87c4ff, fog: [700, 2200] }), tick = clock(), sc = k.scene;
      k.sun.position.set(-200, 700, 300);
      const road = ctex(256, 1024, (c, w, h) => { c.fillStyle = '#3b3f48'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; for (let y = 0; y < h; y += 128) c.fillRect(w / 2 - 4, y, 8, 64); c.fillStyle = '#ffd54f'; c.fillRect(8, 0, 6, h); c.fillRect(w - 14, 0, 6, h); });
      road.wrapS = road.wrapT = T.RepeatWrapping; road.repeat.set(1, 4);
      const rd = new T.Mesh(new T.PlaneGeometry(230, 1600), new T.MeshStandardMaterial({ map: road, roughness: 0.8 })); rd.rotation.x = -Math.PI / 2; rd.position.z = -300; rd.receiveShadow = true; sc.add(rd);
      const gr = new T.Mesh(new T.PlaneGeometry(2400, 2400), mat(0x3a8c3a, { roughness: 1 })); gr.rotation.x = -Math.PI / 2; gr.position.y = -1; sc.add(gr);
      for (let i = 0; i < 16; i++) [-1, 1].forEach((sd) => { const t = new T.Group(), tr = new T.Mesh(new T.CylinderGeometry(4, 5, 24, 8), mat(0x6d4c41)), lf = new T.Mesh(new T.ConeGeometry(20, 52, 10), mat(0x1b7a3a)); tr.position.y = 12; lf.position.y = 48; tr.castShadow = lf.castShadow = true; t.add(tr, lf); t.position.set(sd * (150 + Math.random() * 90), 0, 360 - i * 105); sc.add(t); });
      const fin = new T.Mesh(new T.BoxGeometry(230, 6, 10), new T.MeshStandardMaterial({ map: ctex(256, 16, (c, w, h) => { for (let x = 0; x < w; x += 16) for (let y = 0; y < h; y += 8) { c.fillStyle = ((x + y) / 8) % 2 ? '#fff' : '#111'; c.fillRect(x, y, 16, 8); } }) })); fin.position.set(0, 90, -500); sc.add(fin);
      [-115, 115].forEach((x) => { const p = new T.Mesh(new T.BoxGeometry(8, 92, 8), mat(0xdddddd)); p.position.set(x, 46, -500); sc.add(p); });
      const car = (c) => { const g = new T.Group(), body = new T.Mesh(new T.BoxGeometry(34, 12, 64), new T.MeshStandardMaterial({ color: c, roughness: 0.25, metalness: 0.7 })), cab = new T.Mesh(new T.BoxGeometry(26, 11, 28), new T.MeshStandardMaterial({ color: 0x223344, roughness: 0.1, metalness: 0.9 })); body.position.y = 11; cab.position.set(0, 21, -4); body.castShadow = cab.castShadow = true; g.add(body, cab); [[-18, 18], [18, 18], [-18, -20], [18, -20]].forEach(([x, z]) => { const w = new T.Mesh(new T.CylinderGeometry(8, 8, 8, 16), mat(0x111111)); w.rotation.z = Math.PI / 2; w.position.set(x, 8, z); w.castShadow = true; g.add(w); }); const hl = new T.Mesh(new T.BoxGeometry(26, 4, 2), new T.MeshStandardMaterial({ color: 0xfff59d, emissive: 0xfff59d, emissiveIntensity: 1.5 })); hl.position.set(0, 12, -33); g.add(hl); return g; };
      const cars = [car(0x1e88e5), car(0xe53935)]; cars[0].position.x = -48; cars[1].position.x = 48; cars.forEach((c) => { c.position.z = 215; }); cars.forEach((c) => sc.add(c));
      let cd0 = 99, lastP = [0, 0];
      G.draw = () => {
        const dt = tick(); for (let i = 0; i < 2; i++) { const z = 215 - Math.min(1, s.p[i]) * 715; cars[i].position.z += (z - cars[i].position.z) * Math.min(1, 14 * dt); if (s.p[i] > lastP[i] + 0.0001 && Math.random() < 0.7) k.burst(cars[i].position.x, 6, cars[i].position.z + 34, 0xcccccc, 1, 40); } if (s.p[0] !== lastP[0] || s.p[1] !== lastP[1]) { if (Math.random() < 0.4) SFX.tap(); lastP = s.p.slice(); }
        if (s.cd !== cd0) { cd0 = s.cd; if (s.cd > 0) tone(440, 440, 0.12, 'square', 0.08); else tone(880, 880, 0.3, 'square', 0.1); }
        road.offset.y = -Math.min(1, Math.max(s.p[0], s.p[1])) * 6; const me = env.me; env.hud(s.cd > 0 ? FA(s.cd) : (me === 0 ? '🔵 ماشین تو (چپ)' : '🔴 ماشین تو (راست)')); k.update(dt); k.render();
      };
      G.pointer = (function (op) { return (ty, x, y) => { if (ty === 'd') SFX.tap(); op(ty, x, y); }; })(G.pointer); G.dispose = () => k.dispose(); return G;
    },
  });

  // ---------- تانک‌ها ----------
  const WL0 = [[180, 280, 90, 22], [75, 190, 22, 100], [110, 95, 80, 20]], WL = WL0.concat(WL0.map(([x, y, w, h]) => [W - x, H - y, w, h]));
  D.tk = {
    name: 'جنگ تانک‌ها', ico: '🛡️', rt: true, gl: true, hint: 'با کشیدن انگشت روی صفحه تانکت را حرکت بده و با دکمهٔ 🔥 شلیک کن. هر تانک ۳ جان دارد.',
    make(env) {
      const R = 18, s = { t: [[180, 500, -Math.PI / 2, 3], [180, 60, Math.PI / 2, 3]], sh: [], j: [[0, 0], [0, 0]], cd: [0, 0], fire: [0, 0], over: -1, cdn: 1.4 };
      let myv = [0, 0], myf = 0;
      const push = (t) => { WL.forEach(([rx, ry, w, h]) => { const cx = cl(t[0], rx - w / 2, rx + w / 2), cy = cl(t[1], ry - h / 2, ry + h / 2), dx = t[0] - cx, dy = t[1] - cy, d = Math.hypot(dx, dy); if (d < R) { if (d > 0.001) { t[0] = cx + (dx / d) * R; t[1] = cy + (dy / d) * R; } else t[0] += R; } }); t[0] = cl(t[0], R, W - R); t[1] = cl(t[1], R, H - R); };
      const inWall = (x, y) => WL.some(([rx, ry, w, h]) => Math.abs(x - rx) < w / 2 + 3 && Math.abs(y - ry) < h / 2 + 3);
      const G = {
        _s: s,
        step(dt) {
          if (s.over >= 0) return; if (s.cdn > 0) { s.cdn -= dt; return; }
          for (let i = 0; i < 2; i++) {
            const t = s.t[i], v = s.j[i], l = Math.hypot(v[0], v[1]); s.cd[i] -= dt;
            if (l > 0.15) { const tgt = Math.atan2(v[1], v[0]); let df = tgt - t[2]; while (df > Math.PI) df -= 6.283; while (df < -Math.PI) df += 6.283; t[2] += cl(df, -9 * dt, 9 * dt); const sp = 125 * Math.min(1, l) * (Math.abs(df) > 1.2 ? 0.25 : 1); t[0] += Math.cos(t[2]) * sp * dt; t[1] += Math.sin(t[2]) * sp * dt; }
            push(t);
            if (s.fire[i] && s.cd[i] <= 0) { s.sh.push([t[0] + Math.cos(t[2]) * (R + 6), t[1] + Math.sin(t[2]) * (R + 6), Math.cos(t[2]) * 400, Math.sin(t[2]) * 400, i, 1.2]); s.cd[i] = 0.55; }
            s.fire[i] = 0;
          }
          const d = Math.hypot(s.t[0][0] - s.t[1][0], s.t[0][1] - s.t[1][1]); if (d < R * 2) { const nx = (s.t[0][0] - s.t[1][0]) / (d || 1), ny = (s.t[0][1] - s.t[1][1]) / (d || 1), pu = (R * 2 - d) / 2; s.t[0][0] += nx * pu; s.t[0][1] += ny * pu; s.t[1][0] -= nx * pu; s.t[1][1] -= ny * pu; }
          s.sh = s.sh.filter((b) => { b[0] += b[2] * dt; b[1] += b[3] * dt; b[5] -= dt; if (b[5] <= 0 || b[0] < 0 || b[1] < 0 || b[0] > W || b[1] > H || inWall(b[0], b[1])) return false; const o = 1 - b[4], t = s.t[o]; if (Math.hypot(b[0] - t[0], b[1] - t[1]) < R + 4) { t[3]--; return false; } return true; });
          if (s.t[0][3] <= 0 || s.t[1][3] <= 0) { s.over = s.t[0][3] <= 0 && s.t[1][3] <= 0 ? 2 : s.t[0][3] <= 0 ? 1 : 0; env.over(s.over); }
        },
        snap() { return { t: s.t.map((t) => [Math.round(t[0]), Math.round(t[1]), Math.round(t[2] * 100) / 100, t[3]]), sh: s.sh.map((b) => [Math.round(b[0]), Math.round(b[1]), b[4]]), o: s.over, cd: s.cdn > 0 ? 1 : 0 }; },
        apply(x) { s.t = x.t; s.sh = x.sh.map((b) => [b[0], b[1], 0, 0, b[2], 1]); s.cdn = x.cd; if (x.o >= 0 && s.over < 0) { s.over = x.o; env.over(x.o); } },
        input(m) { s.j[1] = [cl(+m.jx || 0, -1, 1), cl(+m.jy || 0, -1, 1)]; if (m.f) s.fire[1] = 1; },
        checkOver() { /* در step */ },
      };
      const k = kit(env, { h: 640, d: 470, fov: 46, bg: 0x10141c, fog: [900, 1800] }), tick = clock(), sc = k.scene;
      const gtex = ctex(720, 1120, (c, w, h) => { c.fillStyle = '#2b3440'; c.fillRect(0, 0, w, h); for (let i = 0; i < 2500; i++) { c.fillStyle = 'rgba(255,255,255,' + Math.random() * 0.05 + ')'; c.fillRect(Math.random() * w, Math.random() * h, 3, 3); } c.strokeStyle = 'rgba(255,255,255,.08)'; c.lineWidth = 3; for (let x = 0; x <= w; x += 80) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } for (let y = 0; y <= h; y += 80) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } });
      const fl = new T.Mesh(new T.PlaneGeometry(W, H), new T.MeshStandardMaterial({ map: gtex, roughness: 0.9 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; sc.add(fl);
      const wm = mat(0x8d8f93, { roughness: 0.8 }); WL.forEach(([rx, ry, w, h]) => { const m = new T.Mesh(new T.BoxGeometry(w, 30, h), wm); m.position.set(wx(rx), 15, wz(ry)); m.castShadow = m.receiveShadow = true; sc.add(m); const t = new T.Mesh(new T.BoxGeometry(w + 2, 4, h + 2), mat(0xffb300, { emissive: 0xff8f00, emissiveIntensity: 0.5 })); t.position.set(wx(rx), 31, wz(ry)); sc.add(t); });
      [[0, -H / 2 - 6, W + 24, 12], [0, H / 2 + 6, W + 24, 12], [-W / 2 - 6, 0, 12, H], [W / 2 + 6, 0, 12, H]].forEach(([x, z, w, d]) => { const m = new T.Mesh(new T.BoxGeometry(w, 22, d), wm); m.position.set(x, 11, z); m.castShadow = true; sc.add(m); });
      const tank = (c) => { const g = new T.Group(), body = new T.Mesh(new T.BoxGeometry(44, 12, 32), new T.MeshStandardMaterial({ color: c, roughness: 0.4, metalness: 0.5 })), tur = new T.Mesh(new T.CylinderGeometry(10, 12, 9, 20), new T.MeshStandardMaterial({ color: c, roughness: 0.3, metalness: 0.6 })), br = new T.Mesh(new T.CylinderGeometry(3, 3, 32, 12), mat(0x222222, { metalness: 0.8 })); body.position.y = 10; tur.position.y = 20; br.rotation.z = Math.PI / 2; br.position.set(22, 20, 0); body.castShadow = tur.castShadow = br.castShadow = true; g.add(body, tur, br); [-1, 1].forEach((z) => { const tr = new T.Mesh(new T.BoxGeometry(48, 8, 7), mat(0x151515, { roughness: 0.9 })); tr.position.set(0, 6, z * 18); tr.castShadow = true; g.add(tr); }); return g; };
      const tk = [tank(0x2f8cff), tank(0xff5252)]; tk.forEach((t) => sc.add(t));
      const shm = new T.MeshStandardMaterial({ color: 0xffeb3b, emissive: 0xffc107, emissiveIntensity: 2 }), shells = []; for (let i = 0; i < 14; i++) { const m = new T.Mesh(new T.SphereGeometry(5, 10, 10), shm); m.visible = false; sc.add(m); shells.push(m); }
      let hp0 = [3, 3], nsh = 0;
      G.draw = () => {
        const dt = tick(); for (let i = 0; i < 2; i++) { const t = s.t[i]; tk[i].position.set(wx(t[0]), 0, wz(t[1])); tk[i].rotation.y = -t[2]; if (t[3] < hp0[i]) { SFX.boom(); k.burst(tk[i].position.x, 20, tk[i].position.z, 0xff9100, 50, 200); k.shake(0.9); hp0[i] = t[3]; } }
        if (s.sh.length > nsh) { SFX.fire(); const b = s.sh[s.sh.length - 1], tt = s.t[b[4]]; k.burst(wx(tt[0]) + Math.cos(tt[2]) * 28, 20, wz(tt[1]) + Math.sin(tt[2]) * 28, 0xffd54f, 8, 90); } nsh = s.sh.length;
        shells.forEach((m, i) => { const b = s.sh[i]; m.visible = !!b; if (b) { m.position.set(wx(b[0]), 20, wz(b[1])); } });
        env.hud('🔵 ' + '❤️'.repeat(Math.max(0, s.t[env.me][3])) + '   ⚔️   ' + '❤️'.repeat(Math.max(0, s.t[1 - env.me][3])) + ' 🔴'); k.update(dt); k.render();
      };
      const st = stick(env, (jx, jy) => { const w = worldVec(env, jx, jy); myv = w; if (env.host) s.j[0] = w; else env.send('in', { jx: w[0], jy: w[1] }, jx === 0 && jy === 0 ? 0 : 45); });
      G.pointer = st; G.dispose = () => { k.dispose(); env.joy(false); };
      env.setBar([{ label: '🔥 شلیک', down: true, fn: () => { if (env.host) s.fire[0] = 1; else env.send('in', { jx: myv[0], jy: myv[1], f: 1 }, 0); } }]); void myf;
      const og = G; return og;
    },
  };
  // پس از پایان بازی نوار اولیه (شلیک) پاک می‌شود؛ بازی دوباره نوار را می‌سازد.

  // ---------- فوتبال ----------
  D.sc = {
    name: 'فوتبال', ico: '⚽', rt: true, gl: true, hint: 'با کشیدن انگشت بازیکنت را حرکت بده، توپ را با دکمهٔ ⚽ شوت کن و گل بزن. اولین نفر با ۳ گل برنده است.',
    make(env) {
      const R = 22, r = 12, G0 = 115, G1 = 245, WIN = 3, st0 = () => [[180, 440], [180, 120]];
      const s = { p: st0(), v: [[0, 0], [0, 0]], j: [[0, 0], [0, 0]], kick: [0, 0], b: [180, 280, 0, 0], sc: [0, 0], pause: 1.3, over: -1, a: [-Math.PI / 2, Math.PI / 2] };
      const reset = (to) => { s.p = st0(); s.v = [[0, 0], [0, 0]]; s.b = [180, 280, 0, 0]; s.pause = 1.3; void to; };
      let myv = [0, 0];
      const G = {
        _s: s,
        step(dt) {
          if (s.over >= 0) return; if (s.pause > 0) { s.pause -= dt; return; }
          for (let i = 0; i < 2; i++) { const j = s.j[i], p = s.p[i], v = s.v[i]; v[0] += (j[0] * 210 - v[0]) * Math.min(1, 7 * dt); v[1] += (j[1] * 210 - v[1]) * Math.min(1, 7 * dt); p[0] = cl(p[0] + v[0] * dt, R, W - R); p[1] = cl(p[1] + v[1] * dt, R, H - R); if (Math.hypot(j[0], j[1]) > 0.2) s.a[i] = Math.atan2(j[1], j[0]); }
          const d = Math.hypot(s.p[0][0] - s.p[1][0], s.p[0][1] - s.p[1][1]); if (d < R * 2 && d > 0.01) { const nx = (s.p[0][0] - s.p[1][0]) / d, ny = (s.p[0][1] - s.p[1][1]) / d, pu = (R * 2 - d) / 2; s.p[0][0] += nx * pu; s.p[0][1] += ny * pu; s.p[1][0] -= nx * pu; s.p[1][1] -= ny * pu; }
          const b = s.b; b[0] += b[2] * dt; b[1] += b[3] * dt; const f = Math.max(0, 1 - 0.7 * dt); b[2] *= f; b[3] *= f;
          if (b[0] < r) { b[0] = r; b[2] = Math.abs(b[2]) * 0.8; } if (b[0] > W - r) { b[0] = W - r; b[2] = -Math.abs(b[2]) * 0.8; }
          const inG = b[0] > G0 && b[0] < G1; if (b[1] < r) { if (inG) { s.sc[0]++; after(0); return; } b[1] = r; b[3] = Math.abs(b[3]) * 0.8; } if (b[1] > H - r) { if (inG) { s.sc[1]++; after(1); return; } b[1] = H - r; b[3] = -Math.abs(b[3]) * 0.8; }
          for (let i = 0; i < 2; i++) {
            const p = s.p[i], v = s.v[i], dx = b[0] - p[0], dy = b[1] - p[1], dd = Math.hypot(dx, dy);
            if (dd < R + r && dd > 0.01) { const nx = dx / dd, ny = dy / dd; b[0] = p[0] + nx * (R + r); b[1] = p[1] + ny * (R + r); const rv = (b[2] - v[0]) * nx + (b[3] - v[1]) * ny; if (rv < 0) { b[2] -= 1.5 * rv * nx; b[3] -= 1.5 * rv * ny; } }
            if (s.kick[i]) { if (dd < R + r + 16) { const nx = dx / (dd || 1), ny = dy / (dd || 1); b[2] = nx * 640; b[3] = ny * 640; s.ev = (s.ev || 0) + 1; } s.kick[i] = 0; }
          }
          const sp = Math.hypot(b[2], b[3]); if (sp > 760) { b[2] *= 760 / sp; b[3] *= 760 / sp; }
        },
        snap() { return { p: s.p.map((q) => [Math.round(q[0]), Math.round(q[1])]), a: s.a.map((x) => Math.round(x * 100) / 100), b: [Math.round(s.b[0]), Math.round(s.b[1])], sc: s.sc, o: s.over, ev: s.ev || 0 }; },
        apply(x) { s.p = x.p; s.a = x.a; s.b[0] = x.b[0]; s.b[1] = x.b[1]; s.sc = x.sc; s.evg = x.ev; if (x.o >= 0 && s.over < 0) { s.over = x.o; env.over(x.o); } },
        input(m) { s.j[1] = [cl(+m.jx || 0, -1, 1), cl(+m.jy || 0, -1, 1)]; if (m.f) s.kick[1] = 1; },
        checkOver() { if (s.over < 0 && (s.sc[0] >= WIN || s.sc[1] >= WIN)) { s.over = s.sc[0] >= WIN ? 0 : 1; env.over(s.over); } },
      };
      function after(by) { reset(by); }
      const k = kit(env, { h: 650, d: 480, fov: 46, bg: 0x0a1a2a, fog: [900, 1800] }), tick = clock(), sc = k.scene;
      const pitch = ctex(720, 1120, (c, w, h) => { for (let i = 0; i < 14; i++) { c.fillStyle = i % 2 ? '#2e8b3e' : '#37a049'; c.fillRect(0, (i * h) / 14, w, h / 14 + 1); } c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 6; c.strokeRect(10, 10, w - 20, h - 20); c.beginPath(); c.moveTo(10, h / 2); c.lineTo(w - 10, h / 2); c.stroke(); c.beginPath(); c.arc(w / 2, h / 2, 90, 0, 7); c.stroke(); c.strokeRect(190, 10, 340, 130); c.strokeRect(190, h - 140, 340, 130); });
      const fl = new T.Mesh(new T.PlaneGeometry(W, H), new T.MeshStandardMaterial({ map: pitch, roughness: 0.95 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; sc.add(fl);
      const around = new T.Mesh(new T.PlaneGeometry(1600, 1800), mat(0x1c3b24, { roughness: 1 })); around.rotation.x = -Math.PI / 2; around.position.y = -1; sc.add(around);
      [-1, 1].forEach((sd) => { const z = sd * (H / 2); const fr = mat(0xf5f5f5, { roughness: 0.3, metalness: 0.4 }); [[-65, 0], [65, 0]].forEach(([x]) => { const p = new T.Mesh(new T.CylinderGeometry(3.5, 3.5, 40, 10), fr); p.position.set(x, 20, z); p.castShadow = true; sc.add(p); }); const bar = new T.Mesh(new T.BoxGeometry(134, 5, 5), fr); bar.position.set(0, 40, z); bar.castShadow = true; sc.add(bar); const net = new T.Mesh(new T.PlaneGeometry(130, 40), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, side: T.DoubleSide })); net.position.set(0, 20, z + sd * 18); sc.add(net); });
      const bt = ctex(128, 128, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#222'; [[30, 30], [96, 40], [60, 90], [20, 100], [105, 105], [64, 12]].forEach(([x, y]) => { c.beginPath(); c.arc(x, y, 13, 0, 7); c.fill(); }); });
      const ball = new T.Mesh(new T.SphereGeometry(r, 24, 24), new T.MeshStandardMaterial({ map: bt, roughness: 0.4 })); ball.castShadow = true; sc.add(ball);
      const player = (c) => { const g = new T.Group(), body = new T.Mesh(new T.CylinderGeometry(13, 16, 30, 20), new T.MeshStandardMaterial({ color: c, roughness: 0.5 })), head = new T.Mesh(new T.SphereGeometry(10, 18, 18), mat(0xffd9b3)), nose = new T.Mesh(new T.BoxGeometry(14, 4, 6), mat(0x222222)); body.position.y = 18; head.position.y = 42; nose.position.set(10, 12, 0); body.castShadow = head.castShadow = true; g.add(body, head, nose); return g; };
      const pl = [player(0x2f8cff), player(0xff4b4b)]; pl.forEach((p) => sc.add(p));
      let sc0 = [0, 0], ev0 = 0, rot = [0, 0];
      G.draw = () => {
        const dt = tick(); for (let i = 0; i < 2; i++) { pl[i].position.set(wx(s.p[i][0]), 0, wz(s.p[i][1])); const tgt = -s.a[i]; let df = tgt - rot[i]; while (df > Math.PI) df -= 6.283; while (df < -Math.PI) df += 6.283; rot[i] += df * Math.min(1, 14 * dt); pl[i].rotation.y = rot[i]; }
        ball.position.set(wx(s.b[0]), r, wz(s.b[1])); ball.rotation.x += 0.05; ball.rotation.z += 0.05;
        const e = env.host ? s.ev || 0 : s.evg || 0; if (e !== ev0) { ev0 = e; SFX.kick(); k.burst(ball.position.x, 10, ball.position.z, 0xffffff, 12, 120); }
        if (s.sc[0] !== sc0[0] || s.sc[1] !== sc0[1]) { SFX.goal(); k.burst(ball.position.x, 20, ball.position.z, 0xffeb3b, 80, 260); k.shake(1); sc0 = s.sc.slice(); }
        const me = env.me; env.hud('🔵 ' + FA(s.sc[me]) + '  —  ' + FA(s.sc[1 - me]) + ' 🔴'); k.update(dt); k.render();
      };
      const stk = stick(env, (jx, jy) => { const w = worldVec(env, jx, jy); myv = w; if (env.host) s.j[0] = w; else env.send('in', { jx: w[0], jy: w[1] }, jx === 0 && jy === 0 ? 0 : 45); });
      G.pointer = stk; G.dispose = () => { k.dispose(); env.joy(false); };
      env.setBar([{ label: '⚽ شوت', down: true, fn: () => { if (env.host) s.kick[0] = 1; else env.send('in', { jx: myv[0], jy: myv[1], f: 1 }, 0); } }]);
      return G;
    },
  };

  // ---------- سومو ----------
  D.sm = {
    name: 'سومو توپ‌ها', ico: '🥋', rt: true, gl: true, hint: 'با کشیدن انگشت توپت را حرکت بده و حریف را از سکوی در حال کوچک‌شدن بیرون بینداز. بهترین از ۳ دور.',
    make(env) {
      const Rb = 26, C = [180, 280], st = () => [[C[0] - 80, C[1], 0, 0], [C[0] + 80, C[1], 0, 0]];
      const s = { b: st(), j: [[0, 0], [0, 0]], R: 190, f: [0, 0], sc: [0, 0], rd: 1, t: 0, pause: 1.4, over: -1, endT: 0 };
      const G = {
        _s: s,
        step(dt) {
          if (s.over >= 0) return; if (s.pause > 0) { s.pause -= dt; return; }
          s.t += dt; s.R = Math.max(120, 190 - s.t * 2);
          if (!s.f[0] && !s.f[1]) {
            for (let i = 0; i < 2; i++) { const b = s.b[i], j = s.j[i]; b[2] += j[0] * 620 * dt; b[3] += j[1] * 620 * dt; const f = Math.max(0, 1 - 1.15 * dt); b[2] *= f; b[3] *= f; b[0] += b[2] * dt; b[1] += b[3] * dt; }
            const a = s.b[0], c = s.b[1], dx = c[0] - a[0], dy = c[1] - a[1], d = Math.hypot(dx, dy);
            if (d < Rb * 2 && d > 0.01) { const nx = dx / d, ny = dy / d, pu = (Rb * 2 - d) / 2; a[0] -= nx * pu; a[1] -= ny * pu; c[0] += nx * pu; c[1] += ny * pu; const rv = (c[2] - a[2]) * nx + (c[3] - a[3]) * ny; if (rv < 0) { const jm = (-(1 + 1.3) * rv) / 2; a[2] -= jm * nx; a[3] -= jm * ny; c[2] += jm * nx; c[3] += jm * ny; s.hit = (s.hit || 0) + 1; } }
            for (let i = 0; i < 2; i++) { const b = s.b[i]; if (Math.hypot(b[0] - C[0], b[1] - C[1]) > s.R + 6) s.f[i] = 1; }
            if (s.f[0] || s.f[1]) { s.endT = 1.6; if (s.f[0] && s.f[1]) { /* هر دو افتادند */ } else s.sc[s.f[0] ? 1 : 0]++; }
          } else {
            s.endT -= dt; for (let i = 0; i < 2; i++) if (s.f[i]) { s.b[i][0] += s.b[i][2] * dt; s.b[i][1] += s.b[i][3] * dt; }
            if (s.endT <= 0) { if (s.sc[0] >= 2 || s.sc[1] >= 2) { s.over = s.sc[0] >= 2 ? 0 : 1; env.over(s.over); return; } s.b = st(); s.f = [0, 0]; s.R = 190; s.t = 0; s.rd++; s.pause = 1.2; }
          }
        },
        snap() { return { b: s.b.map((q) => [Math.round(q[0]), Math.round(q[1])]), R: Math.round(s.R), f: s.f, sc: s.sc, rd: s.rd, o: s.over, pz: s.pause > 0 ? 1 : 0 }; },
        apply(x) { s.b = x.b.map((q) => [q[0], q[1], 0, 0]); s.R = x.R; s.f = x.f; s.sc = x.sc; s.rd = x.rd; s.pause = x.pz; if (x.o >= 0 && s.over < 0) { s.over = x.o; env.over(x.o); } },
        input(m) { s.j[1] = [cl(+m.jx || 0, -1, 1), cl(+m.jy || 0, -1, 1)]; },
        checkOver() { /* در step */ },
      };
      const k = kit(env, { h: 600, d: 440, fov: 46, bg: 0x1a0505, fog: [800, 1700] }), tick = clock(), sc = k.scene; k.sun.color.set(0xffe0c0);
      const lava = new T.Mesh(new T.PlaneGeometry(1600, 1600), new T.MeshStandardMaterial({ color: 0xff5a00, emissive: 0xff3d00, emissiveIntensity: 1.2, roughness: 0.6 })); lava.rotation.x = -Math.PI / 2; lava.position.y = -90; sc.add(lava);
      const plat = new T.Mesh(new T.CylinderGeometry(1, 1, 40, 64), new T.MeshStandardMaterial({ map: ctex(512, 512, (c, w, h) => { c.fillStyle = '#6b5b4b'; c.fillRect(0, 0, w, h); for (let i = 0; i < 3000; i++) { c.fillStyle = 'rgba(0,0,0,' + Math.random() * 0.12 + ')'; c.fillRect(Math.random() * w, Math.random() * h, 4, 4); } c.strokeStyle = '#e8c9a0'; c.lineWidth = 10; c.beginPath(); c.arc(w / 2, h / 2, 230, 0, 7); c.stroke(); }), roughness: 0.85 })); plat.position.y = -20; plat.receiveShadow = true; plat.castShadow = true; sc.add(plat);
      const ring = new T.Mesh(new T.TorusGeometry(1, 0.025, 12, 80), new T.MeshStandardMaterial({ color: 0xff5252, emissive: 0xff1744, emissiveIntensity: 1.6 })); ring.rotation.x = Math.PI / 2; ring.position.y = 1; sc.add(ring);
      const ball = (c) => { const m = new T.Mesh(new T.SphereGeometry(Rb, 32, 32), new T.MeshStandardMaterial({ color: c, roughness: 0.22, metalness: 0.75 })); m.castShadow = true; sc.add(m); return m; };
      const bl = [ball(0x29b6f6), ball(0xec407a)], fy = [0, 0]; let sc0 = [0, 0], f0 = [0, 0], rd0 = 1;
      G.draw = () => {
        const dt = tick(); plat.scale.set(s.R, 1, s.R); ring.scale.set(s.R + 4, s.R + 4, s.R + 4); ring.material.emissiveIntensity = 1 + Math.sin(performance.now() / 160) * 0.6;
        for (let i = 0; i < 2; i++) { if (s.f[i]) { fy[i] -= 420 * dt; if (!f0[i]) { SFX.fall(); k.burst(wx(s.b[i][0]), 10, wz(s.b[i][1]), 0xff9100, 30, 180); k.shake(0.6); } } else fy[i] = 0; f0[i] = s.f[i]; bl[i].position.set(wx(s.b[i][0]), Rb + fy[i], wz(s.b[i][1])); bl[i].visible = bl[i].position.y > -150; }
        if (s.rd !== rd0) { rd0 = s.rd; } if (s.sc[0] !== sc0[0] || s.sc[1] !== sc0[1]) { sc0 = s.sc.slice(); }
        const me = env.me; env.hud('🥋 دور ' + FA(s.rd) + ' — ' + FA(s.sc[me]) + ' : ' + FA(s.sc[1 - me])); k.update(dt); k.render();
      };
      const stk = stick(env, (jx, jy) => { const w = worldVec(env, jx, jy); if (env.host) s.j[0] = w; else env.send('in', { jx: w[0], jy: w[1] }, jx === 0 && jy === 0 ? 0 : 45); });
      G.pointer = stk; G.dispose = () => { k.dispose(); env.joy(false); };
      return G;
    },
  };

  // ---------- چهار در ردیف سه‌بعدی ----------
  D.c3 = {
    name: 'چهار در ردیف', ico: '🔴', rt: false, gl: true, hint: 'روی ستونی که می‌خواهی مهره بیفتد بزن. چهار مهرهٔ هم‌رنگ پشت سر هم (افقی، عمودی یا مورب) ببری برنده‌ای!',
    make(env) {
      const s = { g: Array(42).fill(-1), turn: 0, over: -1, win: [] }, Z = 50, anim = [];
      const status = () => { if (s.over >= 0) return; env.setStatus(s.turn === env.me ? '🎯 نوبت توست؛ روی یک ستون بزن' : '⏳ نوبت حریف است…'); };
      const check = (by) => { const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]]; for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) for (const [dc, dr] of dirs) { const cells = []; for (let i = 0; i < 4; i++) { const rr = r + dr * i, cc = c + dc * i; if (rr < 0 || rr > 5 || cc < 0 || cc > 6 || s.g[rr * 7 + cc] !== by) break; cells.push(rr * 7 + cc); } if (cells.length === 4) return cells; } return null; };
      const drop = (by, c) => {
        if (s.over >= 0 || s.turn !== by || c < 0 || c > 6) return false; let r = 5; while (r >= 0 && s.g[r * 7 + c] >= 0) r--; if (r < 0) return false; s.g[r * 7 + c] = by; anim.push({ i: r * 7 + c, y0: 330, t: 0 }); SFX.drop();
        const w = check(by); if (w) { s.win = w; s.over = by; env.over(by); } else if (s.g.every((v) => v >= 0)) { s.over = 2; env.over(2); } else s.turn = 1 - by; status(); return true;
      };
      status();
      const k = kit(env, { pos: [0, 210, 760], look: [0, 150, 0], fov: 44, bg: 0x101a33 }), tick = clock(), sc = k.scene; k.sun.position.set(-150, 500, 500);
      const wall = new T.Mesh(new T.PlaneGeometry(1400, 900), mat(0x1c2a52, { roughness: 1 })); wall.position.set(0, 300, -60); sc.add(wall); const gnd = new T.Mesh(new T.PlaneGeometry(1400, 900), mat(0x0e1630, { roughness: 0.6 })); gnd.rotation.x = -Math.PI / 2; gnd.position.y = -8; gnd.receiveShadow = true; sc.add(gnd);
      const cs = new T.Shape(); cs.moveTo(-25, -25); cs.lineTo(25, -25); cs.lineTo(25, 25); cs.lineTo(-25, 25); cs.lineTo(-25, -25);
      const hole = new T.Path(); hole.absarc(0, 0, 21, 0, Math.PI * 2, true); cs.holes.push(hole);
      const cellG = new T.ExtrudeGeometry(cs, { depth: 22, bevelEnabled: false, curveSegments: 28 }), frM = new T.MeshStandardMaterial({ color: 0x1565c0, roughness: 0.3, metalness: 0.3 }), frame = new T.Group();
      for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) { const m = new T.Mesh(cellG, frM); m.position.set(-150 + c * Z, 25 + (5 - r) * Z, -11); m.castShadow = m.receiveShadow = true; frame.add(m); }
      sc.add(frame);
      const feet = [-1, 1].forEach((sd) => { const f = new T.Mesh(new T.BoxGeometry(18, 12, 70), mat(0x0d47a1)); f.position.set(sd * 172, -2, 0); sc.add(f); }); void feet;
      const discs = [], dm = [new T.MeshStandardMaterial({ color: 0xe53935, roughness: 0.25, metalness: 0.2, emissive: 0x440000 }), new T.MeshStandardMaterial({ color: 0xfdd835, roughness: 0.25, metalness: 0.2, emissive: 0x443300 })];
      for (let i = 0; i < 42; i++) { const d = new T.Mesh(new T.CylinderGeometry(20, 20, 14, 32), dm[0]); d.rotation.x = Math.PI / 2; d.visible = false; d.castShadow = true; sc.add(d); discs.push(d); }
      const ghost = new T.Mesh(new T.CylinderGeometry(20, 20, 14, 32), new T.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 })); ghost.rotation.x = Math.PI / 2; sc.add(ghost); let hov = 3;
      const rc = new T.Raycaster(), pl = new T.Plane(new T.Vector3(0, 0, 1), 0), v = new T.Vector3();
      const colAt = (x, y) => { rc.setFromCamera({ x: (x / W) * 2 - 1, y: -((y / H) * 2 - 1) }, k.cam); if (!rc.ray.intersectPlane(pl, v)) return -1; return Math.floor((v.x + 175) / Z); };
      const G = {
        _s: s,
        ev(m) { if (m.t === 'd') { if (drop(1 - env.me, +m.c)) { /* ok */ } } },
        pointer(ty, x, y) { const c = colAt(x, y); if (c >= 0 && c <= 6) hov = c; if (ty !== 'd' || s.turn !== env.me || s.over >= 0) return; if (drop(env.me, c)) env.sendEv({ t: 'd', c }); },
        draw() {
          const dt = tick(); for (let i = 0; i < 42; i++) { const d = discs[i], val = s.g[i]; d.visible = val >= 0; if (val >= 0) { d.material = dm[val]; const r = (i / 7) | 0, c = i % 7, ty = 25 + (5 - r) * Z, an = anim.find((a) => a.i === i); let y = ty; if (an) { an.t += dt; const g = 1500, t = an.t; y = Math.max(ty, an.y0 - 0.5 * g * t * t); if (y <= ty) { y = ty + Math.abs(Math.sin((t - Math.sqrt(2 * (an.y0 - ty) / g)) * 11)) * 8 * Math.exp(-(t - Math.sqrt(2 * (an.y0 - ty) / g)) * 6); if (t > 1.4) anim.splice(anim.indexOf(an), 1); } } d.position.set(-150 + c * Z, y, 0); d.scale.setScalar(s.win.includes(i) ? 1 + Math.sin(performance.now() / 120) * 0.08 : 1); } }
          ghost.visible = s.over < 0 && s.turn === env.me; ghost.position.set(-150 + hov * Z, 330, 0); ghost.material.color.set(env.me === 0 ? 0xe53935 : 0xfdd835);
          env.hud((env.me === 0 ? '🔴 تو' : '🟡 تو') + '   |   ' + (env.me === 0 ? '🟡 حریف' : '🔴 حریف')); k.update(dt); k.render();
        },
        dispose() { k.dispose(); },
        _k: k,
      };
      return G;
    },
  };

  // ---------- ابزار مشترک بازی‌های جوی‌استیکی ----------
  const arena = (k, tex) => { const sc = k.scene; const fl = new T.Mesh(new T.PlaneGeometry(W, H), new T.MeshStandardMaterial({ map: tex, roughness: 0.85 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; sc.add(fl); const wm = mat(0x37474f, { roughness: 0.6 }); [[0, -H / 2 - 6, W + 24, 12], [0, H / 2 + 6, W + 24, 12], [-W / 2 - 6, 0, 12, H], [W / 2 + 6, 0, 12, H]].forEach(([x, z, w, d]) => { const m = new T.Mesh(new T.BoxGeometry(w, 20, d), wm); m.position.set(x, 10, z); m.castShadow = true; sc.add(m); }); };
  const checker = (a, b) => ctex(720, 1120, (c, w, h) => { for (let y = 0; y < 14; y++) for (let x = 0; x < 9; x++) { c.fillStyle = (x + y) % 2 ? a : b; c.fillRect((x * w) / 9, (y * h) / 14, w / 9 + 1, h / 14 + 1); } });
  const ball3 = (sc, col, r) => { const m = new T.Mesh(new T.SphereGeometry(r, 28, 28), new T.MeshStandardMaterial({ color: col, roughness: 0.25, metalness: 0.5, emissive: col, emissiveIntensity: 0.12 })); m.castShadow = true; sc.add(m); const e = new T.Mesh(new T.SphereGeometry(r * 0.28, 12, 12), mat(0xffffff)); e.position.set(r * 0.8, r * 0.35, r * 0.35); const e2 = e.clone(); e2.position.z = -r * 0.35; const p1 = new T.Mesh(new T.SphereGeometry(r * 0.13, 8, 8), mat(0x111111)); p1.position.set(r * 0.98, r * 0.35, r * 0.35); const p2 = p1.clone(); p2.position.z = -r * 0.35; m.add(e, e2, p1, p2); return m; };
  const inputOf = (m, s) => { s.j[1] = [cl(+m.jx || 0, -1, 1), cl(+m.jy || 0, -1, 1)]; };
  const mkStick = (env, s, onFire) => stick(env, (jx, jy) => { const w = worldVec(env, jx, jy); onFire.v = w; if (env.host) s.j[0] = w; else env.send('in', { jx: w[0], jy: w[1] }, jx === 0 && jy === 0 ? 0 : 45); });
  const hudScore = (env, a, b) => env.hud('🔵 ' + a + '  —  ' + b + ' 🔴');

  // ---------- جمع‌آوری سکه ----------
  D.cl = {
    name: 'شکار سکه', ico: '🪙', rt: true, gl: true, hint: 'با کشیدن انگشت توپت را حرکت بده و تا ۴۵ ثانیه سکه جمع کن. سکهٔ طلایی ۳ امتیاز دارد. هر که بیشتر جمع کند برنده است.',
    make(env) {
      const R = 18, s = { p: [[110, 420], [250, 140]], v: [[0, 0], [0, 0]], j: [[0, 0], [0, 0]], c: [], sc: [0, 0], t: 45, sp: 0, over: -1, pause: 1.2 };
      const G = {
        _s: s,
        step(dt) {
          if (s.over >= 0) return; if (s.pause > 0) { s.pause -= dt; return; }
          s.t -= dt; s.sp -= dt;
          if (s.sp <= 0 && s.c.length < 7) { s.sp = 0.7; s.c.push([rnd(30, W - 30), rnd(30, H - 30), Math.random() < 0.2 ? 3 : 1]); }
          for (let i = 0; i < 2; i++) { const j = s.j[i], p = s.p[i], v = s.v[i]; v[0] += (j[0] * 190 - v[0]) * Math.min(1, 8 * dt); v[1] += (j[1] * 190 - v[1]) * Math.min(1, 8 * dt); p[0] = cl(p[0] + v[0] * dt, R, W - R); p[1] = cl(p[1] + v[1] * dt, R, H - R); }
          s.c = s.c.filter((c) => { for (let i = 0; i < 2; i++) if (Math.hypot(c[0] - s.p[i][0], c[1] - s.p[i][1]) < R + 10) { s.sc[i] += c[2]; s.got = (s.got || 0) + 1; s.gi = i; return false; } return true; });
          if (s.t <= 0) { s.t = 0; s.over = s.sc[0] === s.sc[1] ? 2 : s.sc[0] > s.sc[1] ? 0 : 1; env.over(s.over); }
        },
        snap() { return { p: s.p.map((q) => [Math.round(q[0]), Math.round(q[1])]), c: s.c, sc: s.sc, t: Math.ceil(s.t), o: s.over, g: s.got || 0 }; },
        apply(x) { s.p = x.p; s.c = x.c; s.sc = x.sc; s.t = x.t; s.gg = x.g; if (x.o >= 0 && s.over < 0) { s.over = x.o; env.over(x.o); } },
        input(m) { inputOf(m, s); }, checkOver() {},
      };
      const k = kit(env, { h: 640, d: 470, fov: 46, bg: 0x10202b, fog: [900, 1800] }), tick = clock(), sc = k.scene; arena(k, checker('#3e5c76', '#44688a'));
      const pl = [ball3(sc, 0x29b6f6, R), ball3(sc, 0xec407a, R)], coins = [], cm = [mat(0xffc107, { metalness: 0.9, roughness: 0.2, emissive: 0xff8f00, emissiveIntensity: 0.5 }), mat(0xffee58, { metalness: 0.9, roughness: 0.15, emissive: 0xffd600, emissiveIntensity: 0.9 })];
      for (let i = 0; i < 9; i++) { const m = new T.Mesh(new T.CylinderGeometry(10, 10, 3, 24), cm[0]); m.rotation.x = Math.PI / 2; const g = new T.Group(); g.add(m); g.visible = false; g.castShadow = true; sc.add(g); coins.push(g); }
      let g0 = 0, sc0 = [0, 0];
      G.draw = () => {
        const dt = tick(); for (let i = 0; i < 2; i++) { pl[i].position.set(wx(s.p[i][0]), R, wz(s.p[i][1])); pl[i].rotation.y = -Math.atan2(s.p[i][1] - (G['_py' + i] || s.p[i][1]), s.p[i][0] - (G['_px' + i] || s.p[i][0])) || pl[i].rotation.y; G['_px' + i] = s.p[i][0]; G['_py' + i] = s.p[i][1]; }
        coins.forEach((g, i) => { const c = s.c[i]; g.visible = !!c; if (c) { g.position.set(wx(c[0]), 16 + Math.sin(performance.now() / 300 + i) * 3, wz(c[1])); g.rotation.y += dt * 3; g.scale.setScalar(c[2] === 3 ? 1.4 : 1); g.children[0].material = cm[c[2] === 3 ? 1 : 0]; } });
        if (s.sc[0] !== sc0[0] || s.sc[1] !== sc0[1]) { const i = s.sc[0] !== sc0[0] ? 0 : 1; SFX.goal(); k.burst(pl[i].position.x, 26, pl[i].position.z, 0xffd54f, 22, 150); sc0 = s.sc.slice(); }
        void g0; const me = env.me; env.hud('⏱ ' + FA(Math.max(0, Math.ceil(s.t))) + '   🔵 ' + FA(s.sc[me]) + ' — ' + FA(s.sc[1 - me]) + ' 🔴'); k.update(dt); k.render();
      };
      const f = {}; G.pointer = mkStick(env, s, f); G.dispose = () => { k.dispose(); env.joy(false); }; return G;
    },
  };

  // ---------- دنبال‌بازی ----------
  D.tg = {
    name: 'دنبال‌بازی', ico: '🏃', rt: true, gl: true, hint: 'یکی از شما «گرگ» (قرمز) است. گرگ باید دیگری را لمس کند تا نقش عوض شود. بعد از ۶۰ ثانیه هر که کمتر گرگ بوده برنده است.',
    make(env) {
      const R = 18, s = { p: [[100, 440], [260, 120]], v: [[0, 0], [0, 0]], j: [[0, 0], [0, 0]], it: 1, cd: 0, tm: [0, 0], t: 60, over: -1, pause: 1.3 };
      const G = {
        _s: s,
        step(dt) {
          if (s.over >= 0) return; if (s.pause > 0) { s.pause -= dt; return; }
          s.t -= dt; s.cd -= dt; s.tm[s.it] += dt;
          for (let i = 0; i < 2; i++) { const j = s.j[i], p = s.p[i], v = s.v[i], mx = i === s.it ? 200 : 185; v[0] += (j[0] * mx - v[0]) * Math.min(1, 7 * dt); v[1] += (j[1] * mx - v[1]) * Math.min(1, 7 * dt); p[0] = cl(p[0] + v[0] * dt, R, W - R); p[1] = cl(p[1] + v[1] * dt, R, H - R); }
          if (s.cd <= 0 && Math.hypot(s.p[0][0] - s.p[1][0], s.p[0][1] - s.p[1][1]) < R * 2 + 2) { s.it = 1 - s.it; s.cd = 1.5; s.sw = (s.sw || 0) + 1; }
          if (s.t <= 0) { s.t = 0; const a = s.tm[0], b = s.tm[1]; s.over = Math.abs(a - b) < 0.3 ? 2 : a < b ? 0 : 1; env.over(s.over); }
        },
        snap() { return { p: s.p.map((q) => [Math.round(q[0]), Math.round(q[1])]), it: s.it, tm: s.tm.map((x) => Math.round(x * 10) / 10), t: Math.ceil(s.t), o: s.over, sw: s.sw || 0 }; },
        apply(x) { s.p = x.p; s.it = x.it; s.tm = x.tm; s.t = x.t; s.swg = x.sw; if (x.o >= 0 && s.over < 0) { s.over = x.o; env.over(x.o); } },
        input(m) { inputOf(m, s); }, checkOver() {},
      };
      const k = kit(env, { h: 640, d: 470, fov: 46, bg: 0x1b1030, fog: [900, 1800] }), tick = clock(), sc = k.scene; arena(k, checker('#4a2c6d', '#533278'));
      const pl = [ball3(sc, 0x29b6f6, R), ball3(sc, 0xec407a, R)], ring = new T.Mesh(new T.TorusGeometry(26, 2.5, 8, 32), new T.MeshStandardMaterial({ color: 0xff1744, emissive: 0xff1744, emissiveIntensity: 2 })); ring.rotation.x = Math.PI / 2; sc.add(ring);
      let sw0 = 0;
      G.draw = () => {
        const dt = tick(); for (let i = 0; i < 2; i++) { pl[i].position.set(wx(s.p[i][0]), R, wz(s.p[i][1])); pl[i].scale.setScalar(i === s.it ? 1.18 : 1); pl[i].material.emissiveIntensity = i === s.it ? 0.9 : 0.12; pl[i].material.emissive.set(i === s.it ? 0xff1744 : (i ? 0xec407a : 0x29b6f6)); G['_x' + i] = s.p[i][0]; }
        ring.position.set(wx(s.p[s.it][0]), 3, wz(s.p[s.it][1])); ring.rotation.z += dt * 4; k.burst(ring.position.x, 6, ring.position.z, 0xff5252, 1, 40);
        const sw = env.host ? s.sw || 0 : s.swg || 0; if (sw !== sw0) { sw0 = sw; SFX.boom(); k.burst(ring.position.x, 20, ring.position.z, 0xff5252, 40, 200); k.shake(0.7); }
        const me = env.me; env.hud('⏱ ' + FA(Math.max(0, Math.ceil(s.t))) + '   ' + (s.it === me ? '🔴 تو گرگی! بگیرش' : '🟢 فرار کن!')); k.update(dt); k.render(); void me;
      };
      const f = {}; G.pointer = mkStick(env, s, f); G.dispose = () => { k.dispose(); env.joy(false); }; return G;
    },
  };

  // ---------- توپ‌بازی (دج‌بال) ----------
  D.dg = {
    name: 'توپ‌بازی', ico: '🔴', rt: true, gl: true, hint: 'حرکت کن و با دکمهٔ 🎯 توپ را به سمت حریف پرتاب کن. توپ از دیوارها برمی‌گردد. هر کس ۳ جان دارد.',
    make(env) {
      const R = 18, s = { p: [[180, 470], [180, 90]], v: [[0, 0], [0, 0]], j: [[0, 0], [0, 0]], a: [[0, -1], [0, 1]], b: [], hp: [3, 3], cd: [0, 0], f: [0, 0], over: -1, pause: 1.2 };
      let fv = [0, 0];
      const G = {
        _s: s,
        step(dt) {
          if (s.over >= 0) return; if (s.pause > 0) { s.pause -= dt; return; }
          for (let i = 0; i < 2; i++) {
            const j = s.j[i], p = s.p[i], v = s.v[i]; s.cd[i] -= dt; v[0] += (j[0] * 170 - v[0]) * Math.min(1, 8 * dt); v[1] += (j[1] * 170 - v[1]) * Math.min(1, 8 * dt); p[0] = cl(p[0] + v[0] * dt, R, W - R); p[1] = cl(p[1] + v[1] * dt, R, H - R);
            const l = Math.hypot(j[0], j[1]); if (l > 0.3) s.a[i] = [j[0] / l, j[1] / l];
            if (s.f[i] && s.cd[i] <= 0) { const a = s.a[i]; s.b.push([p[0] + a[0] * (R + 8), p[1] + a[1] * (R + 8), a[0] * 360, a[1] * 360, i, 0, 2]); s.cd[i] = 0.7; s.sh = (s.sh || 0) + 1; } s.f[i] = 0;
          }
          s.b = s.b.filter((b) => {
            b[0] += b[2] * dt; b[1] += b[3] * dt; b[5] += dt;
            if (b[0] < 8 || b[0] > W - 8) { b[2] *= -1; b[0] = cl(b[0], 8, W - 8); b[6]--; } if (b[1] < 8 || b[1] > H - 8) { b[3] *= -1; b[1] = cl(b[1], 8, H - 8); b[6]--; } if (b[6] < 0) return false;
            const o = 1 - b[4]; if (Math.hypot(b[0] - s.p[o][0], b[1] - s.p[o][1]) < R + 8) { s.hp[o]--; s.hit = (s.hit || 0) + 1; return false; } return true;
          });
          if (s.hp[0] <= 0 || s.hp[1] <= 0) { s.over = s.hp[0] <= 0 && s.hp[1] <= 0 ? 2 : s.hp[0] <= 0 ? 1 : 0; env.over(s.over); }
        },
        snap() { return { p: s.p.map((q) => [Math.round(q[0]), Math.round(q[1])]), b: s.b.map((b) => [Math.round(b[0]), Math.round(b[1]), b[4]]), hp: s.hp, o: s.over, sh: s.sh || 0, ht: s.hit || 0 }; },
        apply(x) { s.p = x.p; s.b = x.b.map((b) => [b[0], b[1], 0, 0, b[2], 0, 0]); s.hp = x.hp; s.shg = x.sh; s.htg = x.ht; if (x.o >= 0 && s.over < 0) { s.over = x.o; env.over(x.o); } },
        input(m) { inputOf(m, s); if (m.f) s.f[1] = 1; }, checkOver() {},
      };
      const k = kit(env, { h: 640, d: 470, fov: 46, bg: 0x2a0f0f, fog: [900, 1800] }), tick = clock(), sc = k.scene; arena(k, checker('#8d3b2f', '#9a4638'));
      const lineM = new T.Mesh(new T.BoxGeometry(W, 0.6, 3), mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.6 })); lineM.position.y = 0.4; sc.add(lineM);
      const pl = [ball3(sc, 0x29b6f6, R), ball3(sc, 0xec407a, R)], bm = [], bmat = [mat(0x81d4fa, { emissive: 0x29b6f6, emissiveIntensity: 1 }), mat(0xf48fb1, { emissive: 0xec407a, emissiveIntensity: 1 })];
      for (let i = 0; i < 10; i++) { const m = new T.Mesh(new T.SphereGeometry(8, 16, 16), bmat[0]); m.visible = false; m.castShadow = true; sc.add(m); bm.push(m); }
      let sh0 = 0, ht0 = 0, hp0 = [3, 3];
      G.draw = () => {
        const dt = tick(); for (let i = 0; i < 2; i++) { pl[i].position.set(wx(s.p[i][0]), R, wz(s.p[i][1])); if (s.hp[i] < hp0[i]) { SFX.boom(); k.burst(pl[i].position.x, 20, pl[i].position.z, 0xff7043, 40, 200); k.shake(0.8); } hp0[i] = s.hp[i]; }
        bm.forEach((m, i) => { const b = s.b[i]; m.visible = !!b; if (b) { m.position.set(wx(b[0]), 12, wz(b[1])); m.material = bmat[b[4]]; } });
        const sh = env.host ? s.sh || 0 : s.shg || 0; if (sh !== sh0) { if (sh > sh0) SFX.fire(); sh0 = sh; } void ht0;
        const me = env.me; env.hud('🔵 ' + '❤️'.repeat(Math.max(0, s.hp[me])) + '  ⚔️  ' + '❤️'.repeat(Math.max(0, s.hp[1 - me])) + ' 🔴'); k.update(dt); k.render();
      };
      const f = {}; G.pointer = mkStick(env, s, f); G.dispose = () => { k.dispose(); env.joy(false); }; fv = [0, 0]; void fv;
      env.setBar([{ label: '🎯 پرتاب', down: true, fn: () => { if (env.host) s.f[0] = 1; else { const w = f.v || [0, 0]; env.send('in', { jx: w[0], jy: w[1], f: 1 }, 0); } } }]);
      return G;
    },
  };

  // ---------- دوز سه‌بعدی ----------
  D.xo = {
    name: 'دوز', ico: '❌', rt: false, gl: true, hint: 'روی خانه‌ای بزن. سه تا هم‌شکل در یک خط (افقی، عمودی یا مورب) ببری برنده‌ای! میزبان ❌ و مهمان ⭕ است.',
    make(env) {
      const s = { g: Array(9).fill(-1), turn: 0, over: -1, win: [] }, CS = 92, LN = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
      const status = () => { if (s.over >= 0) return; env.setStatus(s.turn === env.me ? '🎯 نوبت توست' : '⏳ نوبت حریف است…'); };
      const place = (by, c) => { if (s.over >= 0 || s.turn !== by || c < 0 || c > 8 || s.g[c] >= 0) return false; s.g[c] = by; s.pop = (s.pop || 0) + 1; SFX.drop(); const w = LN.find((l) => l.every((i) => s.g[i] === by)); if (w) { s.win = w; s.over = by; env.over(by); SFX.win(); } else if (s.g.every((v) => v >= 0)) { s.over = 2; env.over(2); } else s.turn = 1 - by; status(); return true; };
      status();
      const k = kit(env, { pos: [0, 470, 330], look: [0, 0, 20], fov: 46, bg: 0x13201a }), tick = clock(), sc = k.scene;
      const bd = new T.Mesh(new T.BoxGeometry(CS * 3 + 24, 14, CS * 3 + 24), mat(0x2e7d32, { roughness: 0.5 })); bd.position.y = -7; bd.receiveShadow = true; sc.add(bd);
      const tb = new T.Mesh(new T.PlaneGeometry(W * 3, H * 2), mat(0x0b140f, { roughness: 1 })); tb.rotation.x = -Math.PI / 2; tb.position.y = -14; sc.add(tb);
      const lm = mat(0xe8f5e9, { emissive: 0x66bb6a, emissiveIntensity: 0.4 }); [-1, 1].forEach((d) => { const a = new T.Mesh(new T.BoxGeometry(CS * 3, 3, 5), lm); a.position.set(0, 1.5, d * CS / 2); const b = new T.Mesh(new T.BoxGeometry(5, 3, CS * 3), lm); b.position.set(d * CS / 2, 1.5, 0); sc.add(a, b); });
      const cx = (c) => ((c % 3) - 1) * CS, cz = (c) => (((c / 3) | 0) - 1) * CS;
      const mk = (by) => { const g = new T.Group(); if (by === 0) { const m = mat(0xff5252, { emissive: 0xd50000, emissiveIntensity: 0.4 }); [1, -1].forEach((d) => { const b = new T.Mesh(new T.BoxGeometry(62, 16, 12), m); b.rotation.y = d * Math.PI / 4; b.position.y = 8; b.castShadow = true; g.add(b); }); } else { const t = new T.Mesh(new T.TorusGeometry(25, 7, 16, 40), mat(0x40c4ff, { emissive: 0x0091ea, emissiveIntensity: 0.4 })); t.rotation.x = Math.PI / 2; t.position.y = 8; t.castShadow = true; g.add(t); } g.visible = false; sc.add(g); return g; };
      const mk2 = Array.from({ length: 9 }, () => null), ghost = new T.Mesh(new T.BoxGeometry(CS - 10, 4, CS - 10), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25 })); ghost.position.y = 2; sc.add(ghost); let hov = -1, pop0 = 0, seen = Array(9).fill(false);
      const cellAt = (x, y) => { const q = k.toSim(x, y); if (!q) return -1; const px = q[0] - W / 2, pz = q[1] - H / 2, c = Math.floor(px / CS + 1.5), r = Math.floor(pz / CS + 1.5); return c < 0 || c > 2 || r < 0 || r > 2 ? -1 : r * 3 + c; };
      const G = {
        _s: s,
        ev(m) { if (m.t === 'm') place(1 - env.me, +m.c); },
        pointer(ty, x, y) { hov = cellAt(x, y); if (ty !== 'd' || s.turn !== env.me || s.over >= 0 || hov < 0) return; if (place(env.me, hov)) env.sendEv({ t: 'm', c: hov }); },
        draw() {
          const dt = tick(); for (let i = 0; i < 9; i++) { if (s.g[i] >= 0 && !seen[i]) { seen[i] = true; const m = mk(s.g[i]); m.position.set(cx(i), 0, cz(i)); m.visible = true; m.scale.setScalar(0.01); m.userData.t = 0; mk2[i] = m; k.burst(cx(i), 10, cz(i), s.g[i] ? 0x40c4ff : 0xff5252, 14, 90); } const m = mk2[i]; if (m) { m.userData.t += dt; const t = Math.min(1, m.userData.t * 4); m.scale.setScalar(t < 1 ? 1.2 * t : 1 + (s.win.includes(i) ? Math.sin(performance.now() / 120) * 0.1 : 0)); } }
          ghost.visible = s.over < 0 && s.turn === env.me && hov >= 0 && s.g[hov] < 0; if (ghost.visible) ghost.position.set(cx(hov), 2, cz(hov)); void pop0;
          env.hud((env.me === 0 ? '❌ تو' : '⭕ تو') + '   |   ' + (env.me === 0 ? '⭕ حریف' : '❌ حریف')); k.update(dt); k.render();
        },
        dispose() { k.dispose(); },
      };
      return G;
    },
  };
})();
