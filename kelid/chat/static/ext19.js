/* XT12_3D: استودیوی نقاشی سه‌بعدی — دو تختهٔ بزرگ روی سه‌پایه در یک اتاق نقاشی (three.js)، ابزارها در منوهای پایین.
   منطق نقاشی، همگام‌سازی، صدا و ضبط همان XT12 است؛ اینجا فقط نمایش سه‌بعدی و رابط تازه ساخته می‌شود. */
(() => {
  const T = window.THREE; if (!T) return;
  let glOk = null;
  const ok = () => { if (glOk === null) { try { const c = document.createElement('canvas'); glOk = !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { glOk = false; } } return glOk; };
  const ctex = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
  const std = (col, o) => new T.MeshStandardMaterial(Object.assign({ color: col, roughness: 0.6, metalness: 0.05 }, o || {}));
  const woodTex = (base, dark) => ctex(512, 512, (c, w, h) => { c.fillStyle = base; c.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { c.strokeStyle = dark; c.globalAlpha = 0.06 + Math.random() * 0.12; c.lineWidth = 1 + Math.random() * 3; c.beginPath(); const y = Math.random() * h; c.moveTo(0, y); c.bezierCurveTo(w * 0.3, y + (Math.random() - 0.5) * 14, w * 0.7, y + (Math.random() - 0.5) * 14, w, y + (Math.random() - 0.5) * 10); c.stroke(); } c.globalAlpha = 1; });

  function mount(api) {
    const P = api.P(), el = api.el, [W, H] = api.dims(), COL = api.COLORS, BGS = api.BGS, G = api.G, EMO = api.EMO, C = api.C, send = api.send, clamp = api.clamp, rid = api.rid;
    const sfx = window.XT18sfx || {};
    /* ---------- DOM ---------- */
    const box = el('div'); box.id = 'pnt'; box.style.cssText = 'position:fixed;inset:0;z-index:31;overflow:hidden;background:#141a26;color:#fff;display:flex;flex-direction:column;font-size:15px';
    const hd = el('div'); hd.style.cssText = 'display:flex;align-items:center;gap:6px;padding:6px 8px;background:#0d121c;flex:none';
    const ttl = el('b', '', '🎨 نقاشی با ' + titleOf(P.peer)); ttl.style.cssText = 'flex:1;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
    const hb = (t, f) => { const b = el('button', '', t); b.type = 'button'; b.style.cssText = 'font:inherit;font-size:18px;border:0;border-radius:12px;padding:5px 10px;background:#ffffff1f;color:#fff'; b.onclick = f; return b; };
    P.mic = hb('🎤', () => api.voiceToggle()); P.mic.id = 'pntMic'; P.recBtn = hb('🔴', () => (P.rec ? api.recStop() : api.recStart())); P.recBtn.id = 'pntRec';
    hd.append(ttl, P.mic, P.recBtn, hb('📤', api.shareImg), hb('✕', () => api.end(true)));
    const stage = el('div'); stage.style.cssText = 'flex:1;min-height:0;position:relative;overflow:hidden';
    const cv = el('canvas'); cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block'; stage.append(cv);
    const views = el('div'); views.style.cssText = 'position:absolute;top:8px;left:8px;display:flex;gap:6px;z-index:2';
    const hint = el('div'); hint.style.cssText = 'position:absolute;top:50px;right:8px;left:8px;text-align:center;font-size:12px;pointer-events:none;z-index:1;text-shadow:0 1px 3px #000;opacity:.9';
    const selBar = el('div'); selBar.style.cssText = 'position:absolute;left:8px;right:8px;bottom:8px;display:none;gap:6px;justify-content:center;z-index:2;flex-wrap:wrap';
    const drawer = el('div'); drawer.style.cssText = 'position:absolute;left:0;right:0;bottom:0;max-height:46%;overflow-y:auto;background:#0d121cf2;padding:10px 10px 12px;display:none;z-index:3;box-shadow:0 -6px 16px #000a;border-radius:16px 16px 0 0';
    stage.append(views, hint, selBar, drawer);
    const bar = el('div'); bar.style.cssText = 'flex:none;display:flex;gap:6px;overflow-x:auto;padding:7px 8px calc(7px + env(safe-area-inset-bottom));background:#0d121c;box-shadow:0 -3px 10px #0008';
    box.append(hd, stage, bar); document.body.append(box); P.box = box;

    /* ---------- بوم‌های دوبعدی (بافت تخته‌ها) ---------- */
    const mkc = () => { const c = el('canvas'); c.width = W; c.height = H; return c; };
    P.mine = { ops: [], bg: 'day', cv: mkc() }; P.theirs = { ops: [], bg: 'day', cv: mkc() };
    P.mine.cx = P.mine.cv.getContext('2d'); P.theirs.cx = P.theirs.cv.getContext('2d');

    /* ---------- صحنهٔ سه‌بعدی ---------- */
    const R = new T.WebGLRenderer({ canvas: cv, antialias: XTQ.aa() }); R.setPixelRatio(XTQ.dpr(2)); R.shadowMap.enabled = XTQ.shadows(); R.shadowMap.type = T.PCFSoftShadowMap; R.outputColorSpace = T.SRGBColorSpace; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
    const scene = new T.Scene(); scene.background = new T.Color(0xd9cdbd); scene.fog = new T.Fog(0xd9cdbd, 60, 140); XTQ.reg(R, scene, null, { max: 2 });
    const cam = new T.PerspectiveCamera(38, 1, 0.5, 400), BH = 10, BWd = (BH * W) / H, GAP = 3.2, X1 = BWd + GAP;
    scene.add(new T.HemisphereLight(0xfff3e0, 0x6b5848, 1.15));
    const sun = new T.DirectionalLight(0xfff0d8, 2.4); sun.position.set(-14, 22, 26); sun.target.position.set(X1 / 2, 0, 0); sun.castShadow = XTQ.shadows(); sun.shadow.mapSize.set(XTQ.sm(2048), XTQ.sm(2048)); const sc = sun.shadow.camera; sc.left = -28; sc.right = 28; sc.top = 20; sc.bottom = -20; sc.near = 5; sc.far = 80; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; scene.add(sun, sun.target);
    const lamp = new T.PointLight(0xffc27a, 380, 60); lamp.position.set(X1 / 2, 9, 9); scene.add(lamp);
    const floorY = -BH / 2 - 1.3;
    const ft = woodTex('#a9794a', '#5a3a1f'); ft.wrapS = ft.wrapT = T.RepeatWrapping; ft.repeat.set(10, 5);
    const floor = new T.Mesh(new T.PlaneGeometry(160, 90), std(0xffffff, { map: ft, roughness: 0.55 })); floor.rotation.x = -Math.PI / 2; floor.position.set(X1 / 2, floorY, 20); floor.receiveShadow = true; scene.add(floor);
    const wallTex = ctex(512, 512, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#f1e6d3'); g.addColorStop(1, '#d8c7ad'); c.fillStyle = g; c.fillRect(0, 0, w, h); for (let i = 0; i < 4000; i++) { c.fillStyle = 'rgba(120,90,60,' + Math.random() * 0.05 + ')'; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); } });
    const wall = new T.Mesh(new T.PlaneGeometry(160, 60), std(0xffffff, { map: wallTex, roughness: 0.95 })); wall.position.set(X1 / 2, floorY + 30, -7); wall.receiveShadow = true; scene.add(wall);
    const base = new T.Mesh(new T.BoxGeometry(160, 1.6, 0.4), std(0xf7f1e6)); base.position.set(X1 / 2, floorY + 0.8, -6.8); base.receiveShadow = true; scene.add(base);
    const win = new T.Mesh(new T.PlaneGeometry(9, 12), new T.MeshBasicMaterial({ map: ctex(256, 340, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#8fd3ff'); g.addColorStop(1, '#e9f7ff'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.beginPath(); c.arc(80, 90, 26, 0, 7); c.arc(110, 80, 32, 0, 7); c.arc(145, 92, 24, 0, 7); c.fill(); c.strokeStyle = '#f5efe4'; c.lineWidth = 12; c.strokeRect(0, 0, w, h); c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.moveTo(0, h / 2); c.lineTo(w, h / 2); c.stroke(); }) })); win.position.set(X1 + 11, 2, -6.7); scene.add(win);
    const rug = new T.Mesh(new T.CircleGeometry(15, 48), std(0x6a4c93, { roughness: 1 })); rug.rotation.x = -Math.PI / 2; rug.position.set(X1 / 2, floorY + 0.02, 11); rug.receiveShadow = true; scene.add(rug);

    const frameM = std(0xffffff, { map: woodTex('#c18a4f', '#6b4423'), roughness: 0.5 }), legM = std(0xffffff, { map: woodTex('#b37a45', '#5a3a1f'), roughness: 0.6 });
    const boards = {};
    const easel = (name, x, yaw, isMine) => {
      const g = new T.Group(); g.position.set(x, 0, 0); g.rotation.y = yaw; scene.add(g);
      const bw = BWd, bh = BH, fr = 0.5, dp = 0.5;
      [[0, bh / 2 + fr / 2, bw + fr * 2, fr], [0, -bh / 2 - fr / 2, bw + fr * 2, fr], [-bw / 2 - fr / 2, 0, fr, bh], [bw / 2 + fr / 2, 0, fr, bh]].forEach(([px, py, w, h]) => { const m = new T.Mesh(new T.BoxGeometry(w, h, dp), frameM); m.position.set(px, py, 0); m.castShadow = m.receiveShadow = true; g.add(m); });
      const tex = new T.CanvasTexture(isMine ? P.mine.cv : P.theirs.cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true; tex.minFilter = T.LinearMipmapLinearFilter;
      const plane = new T.Mesh(new T.PlaneGeometry(bw, bh), new T.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0 })); plane.position.z = dp / 2 - 0.02; plane.receiveShadow = true; g.add(plane);
      const back = new T.Mesh(new T.BoxGeometry(bw, bh, 0.2), std(0xf3ecdc)); back.position.z = -0.1; g.add(back);
      // پایه‌ها
      [-1, 1].forEach((sd) => { const l = new T.Mesh(new T.BoxGeometry(0.55, bh + 6, 0.55), legM); l.position.set(sd * (bw / 2 - 0.4), floorY + (bh + 6) / 2 - 0.2, -0.7); l.rotation.x = 0.06; g.add(l); const f = new T.Mesh(new T.BoxGeometry(0.55, floorY * -1 + bh / 2 - 1, 0.55), legM); f.position.set(sd * (bw / 2 + 0.3), floorY + (-floorY + bh / 2 - 1) / 2 - 0.2, 1.1); f.rotation.x = -0.05; g.add(f); });
      const tray = new T.Mesh(new T.BoxGeometry(bw + 2.2, 0.45, 1.8), frameM); tray.position.set(0, -bh / 2 - 1.2, 0.8); tray.castShadow = tray.receiveShadow = true; g.add(tray);
      const lip = new T.Mesh(new T.BoxGeometry(bw + 2.2, 0.6, 0.2), frameM); lip.position.set(0, -bh / 2 - 0.95, 1.65); g.add(lip);
      ['#e53935', '#fdd835', '#43a047', '#1e88e5', '#8e24aa', '#fb8c00'].forEach((c, i) => { const pot = new T.Mesh(new T.CylinderGeometry(0.34, 0.3, 0.55, 18), std(c, { roughness: 0.3 })); pot.position.set(-bw / 2 + 1.1 + i * 0.85, -bh / 2 - 0.7, 0.8); pot.castShadow = true; g.add(pot); const lid = new T.Mesh(new T.CylinderGeometry(0.36, 0.36, 0.1, 18), std(0xf5f5f5)); lid.position.set(pot.position.x, -bh / 2 - 0.4, 0.8); g.add(lid); });
      const cup = new T.Mesh(new T.CylinderGeometry(0.5, 0.42, 0.9, 18), std(0x90a4ae, { metalness: 0.6, roughness: 0.3 })); cup.position.set(bw / 2 - 1, -bh / 2 - 0.5, 0.8); cup.castShadow = true; g.add(cup);
      [0, 0.25, -0.25].forEach((o, i) => { const br = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 1.7, 8), std(0x7b4a24)); br.position.set(bw / 2 - 1 + o, -bh / 2 + 0.3, 0.8 + o * 0.6); br.rotation.z = (i - 1) * 0.25; g.add(br); const tip = new T.Mesh(new T.ConeGeometry(0.1, 0.35, 8), std(['#e53935', '#1e88e5', '#43a047'][i])); tip.position.set(br.position.x + Math.sin(-br.rotation.z) * 0.95, br.position.y + Math.cos(br.rotation.z) * 0.95, br.position.z); tip.rotation.z = br.rotation.z; g.add(tip); });
      const label = ctex(512, 96, (c, w, h) => { c.fillStyle = '#2b1d12'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffe9b0'; c.font = 'bold 44px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name, w / 2, h / 2 + 2); });
      const plate = new T.Mesh(new T.PlaneGeometry(3.6, 0.68), new T.MeshStandardMaterial({ map: label, roughness: 0.4 })); plate.position.set(0, -bh / 2 - 1.18, 1.72); g.add(plate);
      boards[isMine ? 'mine' : 'theirs'] = { g, plane, tex, b: isMine ? P.mine : P.theirs, x };
    };
    easel('✏️ تختهٔ من', 0, 0.04, true); easel('🎨 ' + titleOf(P.peer), X1, -0.04, false);
    // ذرات رنگ
    const N = 500, geo = new T.BufferGeometry(), pos = new Float32Array(N * 3).fill(-999), col = new Float32Array(N * 3), cb = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N);
    geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3));
    const pts = new T.Points(geo, new T.PointsMaterial({ size: 0.42, vertexColors: true, transparent: true, depthWrite: false })); pts.frustumCulled = false; scene.add(pts); let ni = 0;
    const emit = (p, color, n, sp) => { const c = new T.Color(color); for (let k = 0; k < n; k++) { const i = ni++ % N; pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z + 0.4; const a = Math.random() * 6.283, s = sp * (0.3 + Math.random()); vel[i * 3] = Math.cos(a) * s; vel[i * 3 + 1] = Math.sin(a) * s + sp * 0.3; vel[i * 3 + 2] = Math.random() * s * 0.8; cb[i * 3] = c.r; cb[i * 3 + 1] = c.g; cb[i * 3 + 2] = c.b; life[i] = 0.5 + Math.random() * 0.5; } };
    // گردوغبار معلق در نور
    const dust = new T.Points(new T.BufferGeometry(), new T.PointsMaterial({ size: 0.12, color: 0xfff3d0, transparent: true, opacity: 0.5, depthWrite: false })); const dp3 = new Float32Array(120 * 3); for (let i = 0; i < 120; i++) { dp3[i * 3] = (Math.random() - 0.3) * 40; dp3[i * 3 + 1] = Math.random() * 18 - 6; dp3[i * 3 + 2] = Math.random() * 20 - 2; } dust.geometry.setAttribute('position', new T.BufferAttribute(dp3, 3)); scene.add(dust);

    /* ---------- دوربین ---------- */
    let view = 'mine'; const cur = { x: 0, y: 0, z: 30 }, goal = { x: 0, y: 0, z: 30 };
    const fitDist = (bw, bh) => { const asp = cam.aspect, t = Math.tan((cam.fov * Math.PI) / 360); return Math.max((bh + 2.2) / 2 / t, (bw + 1.7) / 2 / t / asp) * 1.0; };
    const setGoal = () => {
      if (view === 'mine') { goal.x = boards.mine.x; goal.y = 0.2; goal.z = fitDist(BWd, BH); }
      else if (view === 'theirs') { goal.x = boards.theirs.x; goal.y = 0.2; goal.z = fitDist(BWd, BH); }
      else { goal.x = X1 / 2; goal.y = 0.2; goal.z = fitDist(BWd * 2 + GAP, BH) + 1; }
    };
    const resize = () => { const w = stage.clientWidth || 300, h = stage.clientHeight || 300; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); setGoal(); };
    const ro = new ResizeObserver(resize); ro.observe(stage);
    const vbtn = (k, t) => { const b = el('button', '', t); b.type = 'button'; b.dataset.v = k; b.style.cssText = 'font:inherit;font-size:13px;border:0;border-radius:14px;padding:6px 11px;color:#fff;background:#000a'; b.onclick = () => { view = k; setGoal(); paint(); }; return b; };
    views.append(vbtn('mine', '✏️ تختهٔ من'), vbtn('theirs', '👁 ' + titleOf(P.peer)), vbtn('both', '↔️ هر دو'));
    const paintViews = () => [...views.children].forEach((b) => { b.style.background = b.dataset.v === view ? '#7c5cff' : '#000a'; });

    /* ---------- تبدیل لمس به مختصات تخته ---------- */
    const rc = new T.Raycaster(), v2 = new T.Vector2(), inv = new T.Matrix4();
    const hit3 = (e) => { const r = cv.getBoundingClientRect(); v2.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); rc.setFromCamera(v2, cam); const bd = boards.mine; bd.g.updateMatrixWorld(true); inv.copy(bd.g.matrixWorld).invert(); const o = rc.ray.origin.clone().applyMatrix4(inv), d = rc.ray.direction.clone().transformDirection(inv); const z0 = bd.plane.position.z; if (Math.abs(d.z) < 1e-6) return null; const t = (z0 - o.z) / d.z; if (t < 0) return null; const p = o.add(d.multiplyScalar(t)); return { lx: p.x, ly: p.y, wp: p.clone().applyMatrix4(bd.g.matrixWorld) }; };
    cv._pt = (e, down) => { if (view !== 'mine') return null; const h = hit3(e); if (!h) return null; let x = (h.lx / BWd + 0.5) * W, y = (0.5 - h.ly / BH) * H; if (down && (x < 0 || y < 0 || x > W || y > H)) return null; if (down && drawer.style.display !== 'none') closeDrawer(); P.lastW = h.wp; return [Math.round(clamp(x, 0, W)), Math.round(clamp(y, 0, H))]; };
    let pressed = false; cv.addEventListener('pointerdown', () => { pressed = true; }); const rel = () => { pressed = false; }; cv.addEventListener('pointerup', rel); cv.addEventListener('pointercancel', rel);
    cv.addEventListener('pointermove', (e) => { if (!pressed || view !== 'mine' || (P.tool !== 'pen' && P.tool !== 'er')) return; const h = hit3(e); if (!h) return; emit(h.wp, P.tool === 'er' ? 0xffffff : (P.col === 'rb' ? new T.Color().setHSL((performance.now() / 600) % 1, 0.9, 0.55) : P.col), 2, 3.2); });
    cv.addEventListener('pointerup', () => { if (P.tool === 'stamp' && P.lastW) { emit(P.lastW, 0xfff3b0, 22, 6); if (sfx.tap) sfx.tap(); } });

    /* ---------- رابط: نوار ابزار و منوها ---------- */
    const chip = (x, on, f, sz) => { const b = el('button', '', x); b.type = 'button'; b.style.cssText = 'font:inherit;font-size:' + (sz || 14) + 'px;border-radius:14px;border:1px solid #ffffff33;padding:7px 11px;color:#fff;background:' + (on ? '#7c5cff' : '#ffffff14'); b.onclick = f; return b; };
    const sec = (t) => { const d = el('div', '', t); d.style.cssText = 'font-size:12px;opacity:.75;margin:8px 0 5px'; return d; };
    const rowEl = () => { const r = el('div'); r.style.cssText = 'display:flex;gap:7px;flex-wrap:wrap;align-items:center'; return r; };
    let panel = null;
    const closeDrawer = () => { drawer.style.display = 'none'; panel = null; paint(); };
    const open = (name, build) => { if (panel === name) return closeDrawer(); panel = name; drawer.replaceChildren(); build(drawer); drawer.style.display = 'block'; paint(); };
    const desel = () => { P.mine.sel = null; api.render(P.mine); };
    const sync = (o) => send('mv', { i: o.i, x: o.x, y: o.y, z: o.z });
    const bump = (d) => { const o = P.mine.sel; if (!o) return; o.z = clamp(o.z + d, 30, 400); api.render(P.mine); sync(o); };
    const dup = () => { const o = P.mine.sel; if (!o) return; const n = { ...o, i: rid(), x: clamp(o.x + 60, 0, W), y: clamp(o.y + 50, 0, H) }; api.addOp(P.mine, n, true); P.mine.sel = n; api.render(P.mine); P.refresh(); };
    const delSel = () => { const o = P.mine.sel; if (!o) return; P.mine.ops = P.mine.ops.filter((x) => x !== o); P.mine.sel = null; api.render(P.mine); send('del', { i: o.i }); P.refresh(); };
    const swatch = (c, f, on) => { const b = el('button'); b.type = 'button'; const rb = c === 'rb'; b.style.cssText = 'width:44px;height:44px;border-radius:50%;border:4px solid ' + (on ? '#fff' : '#ffffff44') + ';background:' + (rb ? 'conic-gradient(red,orange,yellow,green,cyan,blue,magenta,red)' : c); b.onclick = f; return b; };
    const thumb = (id) => { const b = el('button'); b.type = 'button'; b.style.cssText = 'border-radius:12px;border:3px solid ' + (P.stamp === id ? '#7c5cff' : '#ffffff22') + ';background:#ffffffee;padding:0;width:62px;height:62px'; const c = el('canvas'); c.width = c.height = 62; const x = c.getContext('2d'); x.translate(31, 31); try { C[id](x, id === 'riv' ? 36 : 48); } catch (e) { /* ignore */ } b.append(c); b.onclick = () => { P.stamp = id; P.tool = 'stamp'; closeDrawer(); P.refresh(); }; return b; };

    const menus = {
      pen(d) { d.append(sec('نوع قلم')); const r = rowEl(); [['', '✏️ ساده'], ['s', '⭐ ستاره‌ای'], ['h', '💖 قلبی']].forEach(([k, l]) => r.append(chip(l, P.tool === 'pen' && (P.brush || '') === k, () => { P.brush = k; P.tool = 'pen'; desel(); closeDrawer(); P.refresh(); }, 16))); d.append(r); },
      col(d) { d.append(sec('رنگ')); const r = rowEl(); COL.forEach((c) => r.append(swatch(c, () => { P.col = c; if (P.tool !== 'fill') P.tool = 'pen'; desel(); closeDrawer(); P.refresh(); }, P.col === c))); r.append(swatch('rb', () => { P.col = 'rb'; if (P.tool !== 'fill') P.tool = 'pen'; desel(); closeDrawer(); P.refresh(); }, P.col === 'rb')); d.append(r); },
      size(d) {
        if (P.tool === 'stamp' || P.tool === 'sel') { d.append(sec('اندازهٔ برچسب')); const r = rowEl(); [['کوچک', 90], ['متوسط', 160], ['بزرگ', 260], ['خیلی بزرگ', 380]].forEach(([l, z]) => r.append(chip(l, P.z === z, () => { P.z = z; if (P.mine.sel) { P.mine.sel.z = z; api.render(P.mine); sync(P.mine.sel); } closeDrawer(); P.refresh(); }, 16))); d.append(r); }
        else { d.append(sec('ضخامت قلم')); const r = rowEl(); [4, 9, 18, 32, 52].forEach((w) => { const b = el('button'); b.type = 'button'; b.style.cssText = 'width:56px;height:56px;border-radius:14px;border:3px solid ' + (P.wd === w ? '#fff' : '#ffffff33') + ';background:#ffffff14;display:flex;align-items:center;justify-content:center'; const dot = el('div'); const s = Math.min(46, 6 + w * 0.8); dot.style.cssText = 'border-radius:50%;background:#fff;width:' + s + 'px;height:' + s + 'px'; b.append(dot); b.onclick = () => { P.wd = w; if (P.tool !== 'er') P.tool = 'pen'; closeDrawer(); P.refresh(); }; r.append(b); }); d.append(r); }
      },
      bg(d) { d.append(sec('پس‌زمینهٔ تخته')); const r = rowEl(); Object.entries(BGS).forEach(([k, l]) => r.append(chip(l, P.mine.bg === k, () => { P.mine.bg = k; api.render(P.mine); send('bg', { b: k }); closeDrawer(); }, 16))); d.append(r); },
      stamp(d) {
        d.append(sec('دسته‌بندی برچسب‌ها (بکش و ببین)')); const r = rowEl(); r.style.flexWrap = 'nowrap'; r.style.overflowX = 'auto'; r.style.paddingBottom = '4px'; [...Object.keys(G), ...Object.keys(EMO)].forEach((k) => r.append(chip(k, P.tab === k, () => { P.tab = k; panel = null; open('stamp', menus.stamp); }, 14))); r.querySelectorAll('button').forEach((b) => { b.style.flex = 'none'; b.style.whiteSpace = 'nowrap'; }); d.append(r);
        d.append(sec('یکی را بزن؛ بعد روی تخته بگذارش (با دو انگشت کوچک و بزرگش کن)')); const g = rowEl();
        if (G[P.tab]) G[P.tab].forEach((id) => g.append(thumb(id)));
        else (EMO[P.tab] || []).forEach((e) => { const b = chip(e, P.stamp === e, () => { P.stamp = e; P.tool = 'stamp'; closeDrawer(); P.refresh(); }, 28); g.append(b); });
        d.append(g);
      },
    };
    const tb = (id, label, f) => { const b = el('button'); b.type = 'button'; b.dataset.t = id; b.style.cssText = 'flex:none;min-width:58px;font:inherit;border:0;border-radius:14px;padding:6px 9px;color:#fff;display:flex;flex-direction:column;align-items:center;gap:2px;background:#ffffff14'; b.onclick = f; const i = el('div', '', label[0]); i.style.cssText = 'font-size:22px;line-height:1.1'; const t = el('div', '', label[1]); t.style.cssText = 'font-size:11px;opacity:.85;white-space:nowrap'; b.append(i, t); return b; };
    const bPen = tb('pen', ['✏️', 'قلم'], () => { P.tool = 'pen'; desel(); closeDrawer(); open('pen', menus.pen); });
    const bCol = tb('col', ['', 'رنگ'], () => open('col', menus.col));
    const bSize = tb('size', ['📏', 'اندازه'], () => open('size', menus.size));
    const bFill = tb('fill', ['🪣', 'سطل رنگ'], () => { P.tool = 'fill'; desel(); closeDrawer(); P.refresh(); });
    const bEr = tb('er', ['🧽', 'پاک‌کن'], () => { P.tool = 'er'; desel(); closeDrawer(); P.refresh(); });
    const bSt = tb('stamp', ['🧩', 'برچسب'], () => { P.tool = 'stamp'; desel(); open('stamp', menus.stamp); P.refresh(); });
    const bSel = tb('sel', ['✋', 'جابجایی'], () => { P.tool = 'sel'; closeDrawer(); P.refresh(); });
    const bBg = tb('bg', ['🌄', 'پس‌زمینه'], () => open('bg', menus.bg));
    const bUn = tb('un', ['↩️', 'برگردان'], () => api.undo());
    const bClr = tb('clr', ['🗑️', 'پاک‌کردن'], () => api.clear());
    bar.append(bPen, bCol, bSize, bFill, bEr, bSt, bSel, bBg, bUn, bClr);
    const colDot = el('div'); colDot.style.cssText = 'width:24px;height:24px;border-radius:50%;border:3px solid #fff'; bCol.firstChild.replaceWith(colDot);

    function paint() {
      paintViews();
      [bPen, bFill, bEr, bSt, bSel].forEach((b) => { const on = b.dataset.t === P.tool; b.style.background = on ? '#7c5cff' : '#ffffff14'; });
      bCol.style.background = panel === 'col' ? '#7c5cff' : '#ffffff14'; bSize.style.background = panel === 'size' ? '#7c5cff' : '#ffffff14'; bBg.style.background = panel === 'bg' ? '#7c5cff' : '#ffffff14';
      colDot.style.background = P.col === 'rb' ? 'conic-gradient(red,orange,yellow,green,cyan,blue,magenta,red)' : P.col;
      const msg = { pen: '✏️ روی تخته نقاشی کن', fill: '🪣 روی یک ناحیهٔ بسته بزن تا رنگ شود', er: '🧽 پاک‌کن: روی خطوط بکش', stamp: '🧩 روی تخته بزن تا برچسب بنشیند', sel: '✋ برچسبی را بگیر و بکش؛ با دو انگشت اندازه بده' }[P.tool] || '';
      hint.textContent = view === 'mine' ? msg : (view === 'theirs' ? '👁 فقط تماشا — برای نقاشی «تختهٔ من» را بزن' : '↔️ نمای هر دو تخته — برای نقاشی «تختهٔ من» را بزن');
      const s = P.mine.sel; selBar.replaceChildren(); selBar.style.display = s && (P.tool === 'stamp' || P.tool === 'sel') && !panel ? 'flex' : 'none';
      if (s) selBar.append(chip('➖', false, () => bump(-25)), chip('➕', false, () => bump(25)), chip('📋 کپی', false, dup), chip('🗑️ حذف', false, delSel), chip('✖', false, () => { desel(); P.refresh(); }));
    }
    P.refresh = paint; P.sl = null; paint();

    /* ---------- حلقهٔ نمایش ---------- */
    let raf = 0, last = performance.now(), alive = true;
    const loop = () => {
      if (!alive) return; raf = requestAnimationFrame(loop); const n = performance.now(), dt = Math.min(0.05, (n - last) / 1000); last = n;
      for (const k of ['mine', 'theirs']) { const bd = boards[k]; if (bd.b.dirty) { bd.b.dirty = false; bd.tex.needsUpdate = true; } }
      const f = Math.min(1, dt * 5); cur.x += (goal.x - cur.x) * f; cur.y += (goal.y - cur.y) * f; cur.z += (goal.z - cur.z) * f;
      cam.position.set(cur.x, cur.y + cur.z * 0.075, cur.z + 0.5); cam.lookAt(cur.x, cur.y, 0);
      for (let i = 0; i < N; i++) { if (life[i] <= 0) { pos[i * 3 + 1] = -999; continue; } life[i] -= dt; pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt; vel[i * 3 + 1] -= 9 * dt; const a = Math.min(1, life[i] * 2); col[i * 3] = cb[i * 3] * a; col[i * 3 + 1] = cb[i * 3 + 1] * a; col[i * 3 + 2] = cb[i * 3 + 2] * a; }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; dust.rotation.y += dt * 0.01; dust.position.y = Math.sin(n / 3000) * 0.4;
      XTQ.frame(performance.now()); R.render(scene, cam);
    };
    P.stop3 = () => { alive = false; cancelAnimationFrame(raf); try { ro.disconnect(); } catch (e) { /* ignore */ } try { scene.traverse((m) => { if (m.geometry) m.geometry.dispose(); }); R.dispose(); if (R.forceContextLoss) R.forceContextLoss(); } catch (e) { /* ignore */ } };
    api.render(P.mine); api.render(P.theirs); api.bind(cv); resize(); cur.x = goal.x; cur.z = goal.z + 12; loop();
    // ایمنی: ورودی تخته در نمای دیگر نادیده گرفته می‌شود (cv._pt)
    window.__XT12_3D_T = { view: () => view, setView: (v) => { view = v; setGoal(); paint(); }, cv, cam, boards, hit3, emit };
  }
  window.XT12_3D = { ok, mount };
})();
