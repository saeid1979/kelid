/* XT20: شخصیت‌های سه‌بعدی زنده (بابا نوئل، حیوانات، آدم‌برفی، هدیه…) — ساخته‌شده با three.js، بدون هیچ فایل بیرونی.
   ۱) واکنش زندهٔ تماس: شخصیت روی صفحهٔ تماس هر دو نفر ظاهر می‌شود و سلام می‌کند، می‌رقصد، می‌خندد…
   ۲) برچسب‌های نقاشی: از همین مدل‌ها عکس سه‌بعدی (با نور و سایه) ساخته و به دستهٔ «سه‌بعدی» برچسب‌ها اضافه می‌شود. */
const XT20 = (() => {
  const T = window.THREE;
  const NAMES = { santa: 'بابا نوئل', snow: 'آدم‌برفی', deer: 'گوزن', bear: 'خرس', panda: 'پاندا', cat: 'گربه', dog: 'سگ', rabbit: 'خرگوش', fox: 'روباه', lion: 'شیر', penguin: 'پنگوئن', duck: 'اردک', eleph: 'فیل', tree: 'درخت کریسمس', gift: 'هدیه', heart: 'قلب', star: 'ستاره' };
  const IDS = Object.keys(NAMES), ACTS = { wave: '👋 سلام', dance: '💃 رقص', laugh: '😂 خنده', love: '❤️ دوستت دارم', party: '🎉 جشن' };
  const glOK = () => { try { const c = document.createElement('canvas'); return !!(T && (c.getContext('webgl2') || c.getContext('webgl'))); } catch (e) { return false; } };

  /* ---------- ساخت مدل‌ها ---------- */
  const SPH = T && new T.SphereGeometry(1, 36, 28);
  const mat = (c, o) => new T.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.62, metalness: 0 }, o || {}));
  const M = (g, m, x, y, z, sx, sy, sz) => { const o = new T.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); o.scale.set(sx == null ? 1 : sx, sy == null ? (sx == null ? 1 : sx) : sy, sz == null ? (sx == null ? 1 : sx) : sz); o.castShadow = true; o.receiveShadow = true; return o; };
  const ball = (m, r, x, y, z, sx, sy, sz) => M(SPH, m, x, y, z, r * (sx || 1), r * (sy || 1), r * (sz || 1));
  const cap = (r, len) => new T.CapsuleGeometry(r, len, 8, 20);
  const eye = (o, r, x, y, z, col) => { const g = new T.Group(); g.position.set(x, y, z); g.add(M(SPH, mat(col || 0x111111, { roughness: 0.15, metalness: 0.3 }), 0, 0, 0, r, r * 1.15, r * 0.7)); g.add(M(SPH, new T.MeshBasicMaterial({ color: 0xffffff }), r * 0.35, r * 0.4, r * 0.55, r * 0.3, r * 0.3, r * 0.2)); g.add(M(SPH, new T.MeshBasicMaterial({ color: 0xffffff }), -r * 0.3, -r * 0.3, r * 0.6, r * 0.14, r * 0.14, r * 0.1)); o.add(g); return g; };
  const arm = (col, x, y, len, r, hand) => { const p = new T.Group(); p.position.set(x, y, 0); const a = M(cap(r, len), mat(col), 0, -len / 2 - r * 0.3, 0); p.add(a); if (hand) p.add(ball(mat(hand), r * 1.12, 0, -len - r * 0.9, 0)); return p; };
  const heartShape = () => { const s = new T.Shape(); s.moveTo(0, -1); s.bezierCurveTo(-0.2, -0.75, -1.2, -0.2, -1.1, 0.4); s.bezierCurveTo(-1.0, 1.0, -0.2, 1.1, 0, 0.5); s.bezierCurveTo(0.2, 1.1, 1.0, 1.0, 1.1, 0.4); s.bezierCurveTo(1.2, -0.2, 0.2, -0.75, 0, -1); return s; };
  const HG = T && new T.ExtrudeGeometry(heartShape(), { depth: 0.45, bevelEnabled: true, bevelSize: 0.14, bevelThickness: 0.16, bevelSegments: 6, curveSegments: 24 });
  if (HG) HG.translate(0, 0, -0.22);
  const starShape = () => { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.45 : 1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } s.closePath(); return s; };

  /* حیوان بامزهٔ سه‌بعدی: بدن + سر + چشم‌های درخشان + گوش + پوزه + دم؛ هر حیوان با چند پارامتر ساخته می‌شود */
  function animal(o) {
    const root = new T.Group(), body = new T.Group(); root.add(body);
    const fur = mat(o.body, { roughness: 0.85 }), furH = o.head ? mat(o.head, { roughness: 0.85 }) : fur, belly = mat(o.belly || o.body, { roughness: 0.85 });
    const torso = ball(fur, 0.78, 0, 0.95, 0, 1, 1.08, 0.9); body.add(torso); body.add(ball(belly, 0.55, 0, 0.9, 0.5, 1, 1.05, 0.55));
    const head = new T.Group(); head.position.set(0, 2.0, 0.05); body.add(head);
    head.add(ball(furH, 0.82, 0, 0, 0, 1.08, 0.95, 0.98));
    const eyes = [eye(head, 0.14, -0.3, 0.1, 0.78), eye(head, 0.14, 0.3, 0.1, 0.78)];
    if (o.patch) { [-1, 1].forEach((s) => head.add(ball(mat(0x151515), 0.19, s * 0.3, 0.1, 0.72, 1, 1.35, 0.5))); eyes.forEach((e) => e.position.z += 0.06); }
    const sn = o.snout || 'small'; let nose = null;
    if (sn !== 'none') {
      const sm = mat(o.snoutCol || o.belly || 0xf2dcc0, { roughness: 0.8 });
      if (sn === 'beak') { head.add(M(SPH, mat(o.beak || 0xff9800, { roughness: 0.35 }), 0, -0.2, 0.86, 0.3, 0.12, 0.28)); }
      else if (sn === 'trunk') { const cv = new T.CatmullRomCurve3([new T.Vector3(0, -0.15, 0.75), new T.Vector3(0, -0.5, 1.15), new T.Vector3(0, -1.1, 1.2), new T.Vector3(0, -1.5, 1.0)]); head.add(M(new T.TubeGeometry(cv, 24, 0.2, 14, false), fur)); }
      else { const L = sn === 'long' ? 1.35 : 1; head.add(ball(sm, 0.36, 0, -0.22, 0.66 * L, 1.1, 0.8, 0.9 * L)); nose = ball(mat(o.nose || 0x2b1b17, { roughness: 0.2, metalness: 0.2 }), 0.1, 0, -0.1, 0.66 * L + 0.28 * (L - 1) + 0.22, 1.3, 0.9, 0.9); head.add(nose); }
    }
    if (o.cheek !== false) [-1, 1].forEach((s) => head.add(ball(mat(0xff8a9a, { roughness: 1, transparent: true, opacity: 0.55 }), 0.11, s * 0.52, -0.12, 0.66, 1, 0.65, 0.3)));
    const ears = [];
    const mkEar = (s) => {
      const g = new T.Group(); const t = o.ear || 'round';
      if (t === 'round') { g.position.set(s * 0.62, 0.62, 0); g.add(ball(mat(o.earCol || o.body), 0.3, 0, 0, 0, 1, 1, 0.55)); g.add(ball(mat(o.earIn || 0xf1b8a0), 0.17, 0, 0, 0.1, 1, 1, 0.5)); }
      else if (t === 'point') { g.position.set(s * 0.5, 0.74, 0); const c = M(new T.ConeGeometry(0.3, 0.62, 24), mat(o.earCol || o.body), 0, 0.3, 0); c.scale.z = 0.5; g.add(c); const ci = M(new T.ConeGeometry(0.18, 0.4, 20), mat(o.earIn || 0xf4a6b0), 0, 0.26, 0.07); ci.scale.z = 0.4; g.add(ci); g.rotation.z = -s * 0.2; }
      else if (t === 'long') { g.position.set(s * 0.3, 0.8, 0); const c = M(cap(0.17, 1.0), mat(o.earCol || o.body), 0, 0.65, 0); c.scale.z = 0.5; g.add(c); const ci = M(cap(0.09, 0.8), mat(o.earIn || 0xf4a6b0), 0, 0.65, 0.05); ci.scale.z = 0.4; g.add(ci); g.rotation.z = -s * 0.14; }
      else if (t === 'floppy') { g.position.set(s * 0.72, 0.4, 0); const c = M(cap(0.26, 0.55), mat(o.earCol || o.body), 0, -0.3, 0); c.scale.z = 0.5; g.add(c); g.rotation.z = s * 0.22; }
      else if (t === 'big') { g.position.set(s * 0.82, 0.12, 0); const c = M(SPH, mat(o.earCol || o.body, { roughness: 0.9 }), 0, -0.1, 0, 0.12, 0.7, 0.62); c.scale.set(0.2, 0.75, 0.62); g.add(c); g.rotation.y = s * 0.5; g.rotation.z = s * 0.1; }
      head.add(g); ears.push(g); g.userData.r0 = g.rotation.z; return g;
    };
    if (o.ear !== 'none') { mkEar(-1); mkEar(1); }
    if (o.mane) { for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; head.add(ball(mat(o.mane, { roughness: 1 }), 0.34, Math.cos(a) * 0.82, Math.sin(a) * 0.74, -0.15, 1, 1, 1)); } for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; head.add(ball(mat(o.mane, { roughness: 1 }), 0.3, Math.cos(a) * 0.55, Math.sin(a) * 0.5, -0.42)); } }
    if (o.whisk) [-1, 1].forEach((s) => [-0.05, -0.2].forEach((y, i) => { const w = M(new T.CylinderGeometry(0.012, 0.012, 0.65, 6), mat(0xffffff), s * 0.62, y - 0.1, 0.64, 1, 1, 1); w.rotation.z = Math.PI / 2 + s * (i ? -0.2 : 0.15); head.add(w); }));
    if (o.stripes) [-0.12, 0, 0.12].forEach((x) => head.add(M(new T.BoxGeometry(0.05, 0.22, 0.04), mat(o.stripes), x, 0.62, 0.62, 1, 1, 1)));
    if (o.teeth) head.add(M(new T.BoxGeometry(0.13, 0.15, 0.04), mat(0xffffff), 0, -0.45, 0.88));
    if (o.tongue) head.add(ball(mat(0xff6f8a), 0.1, 0, -0.52, 0.82, 1, 1.4, 0.35));
    if (o.antlers) [-1, 1].forEach((s) => { const g = new T.Group(); g.position.set(s * 0.45, 0.8, 0); const m = mat(0x6d4c41); g.add(M(cap(0.05, 0.7), m, 0, 0.4, 0)); [[0.3, 0.45], [0.5, 0.6], [0.7, 0.35]].forEach(([y, l]) => { const b = M(cap(0.04, l), m, s * 0.18, y, 0); b.rotation.z = -s * 0.9; g.add(b); }); g.rotation.z = -s * 0.25; head.add(g); });
    if (o.redNose) { nose.material = mat(0xff1744, { emissive: 0xff1744, emissiveIntensity: 0.9, roughness: 0.2 }); nose.scale.multiplyScalar(2.2); }
    const armL = arm(o.armCol || o.body, -0.74, 1.35, 0.4, 0.17, o.hand), armR = arm(o.armCol || o.body, 0.74, 1.35, 0.4, 0.17, o.hand); body.add(armL, armR); armL.rotation.z = 0.2; armR.rotation.z = -0.2;
    const feetCol = mat(o.feet || o.armCol || o.body); [-0.36, 0.36].forEach((x) => body.add(ball(feetCol, 0.3, x, 0.2, 0.2, 1, 0.65, 1.25)));
    let tail = null; const tl = o.tail;
    if (tl === 'puff') tail = ball(mat(o.tailCol || 0xffffff), 0.2, 0, 0.5, -0.78);
    else if (tl === 'long') { tail = new T.Group(); tail.position.set(0, 0.5, -0.7); const c = M(cap(0.1, 0.9), fur, 0, 0.45, -0.15); c.rotation.x = -0.6; tail.add(c); }
    else if (tl === 'bushy') { tail = new T.Group(); tail.position.set(0, 0.5, -0.7); const c = M(SPH, fur, 0, 0.35, -0.45, 0.25, 0.3, 0.7); c.rotation.x = -0.5; tail.add(c); tail.add(ball(mat(0xffffff), 0.2, 0, 0.6, -0.9, 1, 1, 1.2)); }
    else if (tl === 'short') tail = ball(fur, 0.14, 0, 0.5, -0.8);
    if (tail) body.add(tail);
    if (o.belt) { /* جای افزونه */ }
    if (o.wing) { armL.children[0].scale.set(1, 1.1, 0.5); armR.children[0].scale.set(1, 1.1, 0.5); }
    return { root, body, head, eyes, ears, armL, armR, tail, torso, h: 3.1 };
  }

  function santa() {
    const root = new T.Group(), body = new T.Group(); root.add(body);
    const red = mat(0xc4161c, { roughness: 0.75 }), white = mat(0xffffff, { roughness: 1 }), skin = mat(0xf2b69a, { roughness: 0.6 }), blk = mat(0x1a1a1a, { roughness: 0.4 });
    const torso = ball(red, 0.95, 0, 1.15, 0, 1, 1.12, 0.95); body.add(torso);
    const belt = M(new T.TorusGeometry(0.95, 0.1, 14, 40), blk, 0, 1.0, 0, 1, 1, 1); belt.rotation.x = Math.PI / 2; belt.scale.set(1.0, 0.95, 1); body.add(belt); const buck = M(new T.BoxGeometry(0.34, 0.3, 0.08), mat(0xffc107, { metalness: 0.9, roughness: 0.2 }), 0, 1.0, 0.92, 1, 1, 1); body.add(buck); body.add(M(new T.BoxGeometry(0.18, 0.16, 0.1), blk, 0, 1.0, 0.94, 1, 1, 1));
    const trim = M(new T.CylinderGeometry(0.1, 0.1, 1.95, 16), white, 0, 1.2, 0.93, 1, 1, 1); trim.scale.x = 1; trim.rotation.z = 0; trim.scale.set(1, 0.6, 0.45); body.add(trim);
    const head = new T.Group(); head.position.set(0, 2.55, 0.05); body.add(head);
    head.add(ball(skin, 0.62, 0, 0, 0, 1, 1, 0.98));
    eye(head, 0.075, -0.22, 0.08, 0.56); eye(head, 0.075, 0.22, 0.08, 0.56);
    [-1, 1].forEach((s) => { const b = M(cap(0.035, 0.22), white, s * 0.22, 0.26, 0.58); b.rotation.z = Math.PI / 2 - s * 0.18; head.add(b); head.add(ball(mat(0xff8a8a, { roughness: 1, transparent: true, opacity: 0.55 }), 0.11, s * 0.36, -0.08, 0.5, 1, 0.7, 0.3)); });
    head.add(ball(mat(0xf08080, { roughness: 0.4 }), 0.12, 0, -0.04, 0.62, 1.1, 1, 1));
    const beard = []; for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 1.15 - Math.PI * 0.075, r = 0.58; beard.push(ball(white, 0.2 + (i % 3) * 0.02, -Math.cos(a) * r * 0.95 + 0.0, -0.18 - Math.sin(a) * 0.52 + 0.02, 0.28 + Math.sin(a) * 0.3)); } beard.forEach((b) => head.add(b));
    for (let i = 0; i < 7; i++) head.add(ball(white, 0.2, (i - 3) * 0.14, -0.62 - Math.cos(i * 0.9) * 0.08, 0.5 - Math.abs(i - 3) * 0.05));
    [-1, 1].forEach((s) => { const m = ball(white, 0.17, s * 0.15, -0.17, 0.64, 1.5, 0.8, 0.9); m.rotation.z = -s * 0.25; head.add(m); });
    head.add(M(new T.TorusGeometry(0.55, 0.17, 18, 36), white, 0, 0.32, 0.02, 1, 1, 0.75)).rotation.x = Math.PI / 2.35;
    const hat = M(new T.ConeGeometry(0.6, 1.05, 32), red, -0.05, 1.02, 0, 1, 1, 1); hat.rotation.z = 0.35; hat.position.set(-0.17, 0.95, 0); head.add(hat);
    head.add(ball(white, 0.2, -0.5, 1.28, 0.0, 1, 1, 1));
    const armL = arm(0xc4161c, -0.98, 1.85, 0.5, 0.26, 0xffffff), armR = arm(0xc4161c, 0.98, 1.85, 0.5, 0.26, 0xffffff); body.add(armL, armR); armL.rotation.z = 0.25; armR.rotation.z = -0.25;
    [armL, armR].forEach((a) => { const cuff = M(new T.TorusGeometry(0.27, 0.1, 12, 24), white, 0, -0.85, 0, 1, 1, 1); cuff.rotation.x = Math.PI / 2; a.add(cuff); a.children[0].material = red; });
    [-0.42, 0.42].forEach((x) => { body.add(M(cap(0.3, 0.25), mat(0xc4161c), x, 0.32, 0)); body.add(ball(blk, 0.36, x, 0.05, 0.1, 1, 0.7, 1.5)); body.add(ball(white, 0.33, x, 0.3, 0.02, 1.05, 0.28, 1.05)); });
    return { root, body, head, eyes: [], ears: [], armL, armR, tail: null, torso, h: 3.9 };
  }
  function snow() {
    const root = new T.Group(), body = new T.Group(); root.add(body); const w = mat(0xf4f9ff, { roughness: 0.9 });
    const torso = ball(w, 0.95, 0, 0.9, 0); body.add(torso); const head = new T.Group(); head.position.set(0, 2.25, 0); body.add(head); head.add(ball(w, 0.68, 0, 0, 0));
    const eyes = [-0.24, 0.24].map((x) => { const g = new T.Group(); g.position.set(x, 0.14, 0.6); g.add(ball(mat(0x111111, { roughness: 0.3 }), 0.07, 0, 0, 0)); head.add(g); return g; });
    const nose = M(new T.ConeGeometry(0.1, 0.6, 20), mat(0xff7a1a, { roughness: 0.5 }), 0, -0.02, 0.8, 1, 1, 1); nose.rotation.x = Math.PI / 2; head.add(nose);
    for (let i = 0; i < 6; i++) { const a = -0.9 + i * 0.36; head.add(ball(mat(0x111111), 0.045, Math.sin(a) * 0.3, -0.24 - Math.cos(a) * 0.12 + 0.12, 0.6)); }
    const brim = M(new T.CylinderGeometry(0.62, 0.62, 0.07, 32), mat(0x1b1b1f, { roughness: 0.4 }), 0, 0.58, 0, 1, 1, 1), top = M(new T.CylinderGeometry(0.4, 0.42, 0.55, 32), mat(0x1b1b1f, { roughness: 0.4 }), 0, 0.88, 0, 1, 1, 1), band = M(new T.CylinderGeometry(0.43, 0.43, 0.1, 32), mat(0xc4161c), 0, 0.7, 0, 1, 1, 1); head.add(brim, top, band);
    const sc = M(new T.TorusGeometry(0.58, 0.14, 14, 36), mat(0xc4161c, { roughness: 0.9 }), 0, -0.55, 0, 1, 1, 1); sc.rotation.x = Math.PI / 2; head.add(sc);
    [0.5, 1.2, 1.7].forEach((y, i) => body.add(ball(mat(0x222222), 0.07, 0, y + 0.55 - i * 0.0, 0.93 - i * 0.12)));
    const stick = (s) => { const p = new T.Group(); p.position.set(s * 0.85, 1.35, 0); const st = M(cap(0.045, 0.9), mat(0x6d4c41), s * 0.45, -0.1, 0); st.rotation.z = s * 1.15; p.add(st); const tw = M(cap(0.03, 0.3), mat(0x6d4c41), s * 0.75, 0.2, 0); tw.rotation.z = -s * 0.5; p.add(tw); return p; };
    const armL = stick(-1), armR = stick(1); body.add(armL, armR);
    return { root, body, head, eyes, ears: [], armL, armR, tail: null, torso, h: 3.2, stick: true };
  }
  function tree() {
    const root = new T.Group(), body = new T.Group(); root.add(body);
    body.add(M(new T.CylinderGeometry(0.22, 0.3, 0.7, 14), mat(0x6d4c41), 0, 0.35, 0, 1, 1, 1));
    const lights = []; const gm = mat(0x1b8a3a, { roughness: 0.85 });
    [[1.25, 1.3, 0.55], [1.0, 1.15, 1.45], [0.75, 1.0, 2.3]].forEach(([r, h, y]) => body.add(M(new T.ConeGeometry(r, h, 32), gm, 0, y + 0.3, 0, 1, 1, 1)));
    const cols = [0xff1744, 0xffd600, 0x2979ff, 0xff9100, 0xd500f9];
    for (let i = 0; i < 20; i++) { const lv = i % 3, y = 0.85 + lv * 0.85 + Math.random() * 0.5, r = 1.15 - lv * 0.3 - (y - 0.85 - lv * 0.85) * 0.5, a = Math.random() * 6.283, c = cols[i % 5]; const b = ball(mat(c, { roughness: 0.15, metalness: 0.6, emissive: c, emissiveIntensity: 0.35 }), 0.1, Math.cos(a) * Math.max(0.25, r), y, Math.sin(a) * Math.max(0.25, r)); body.add(b); lights.push(b); }
    const st = M(new T.ExtrudeGeometry(starShape(), { depth: 0.14, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03 }), mat(0xffd600, { emissive: 0xffa000, emissiveIntensity: 0.9, metalness: 0.5, roughness: 0.3 }), 0, 3.55, 0, 0.32, 0.32, 1); body.add(st);
    return { root, body, head: st, eyes: [], ears: [], armL: null, armR: null, tail: null, torso: body, h: 3.9, lights, spin: true, obj: true };
  }
  function gift() {
    const root = new T.Group(), body = new T.Group(); root.add(body); const red = mat(0xd32f2f, { roughness: 0.35, metalness: 0.1 }), gold = mat(0xffca28, { roughness: 0.25, metalness: 0.8 });
    body.add(M(new T.BoxGeometry(1.7, 1.4, 1.7), red, 0, 0.7, 0, 1, 1, 1)); const lid = M(new T.BoxGeometry(1.85, 0.34, 1.85), red, 0, 1.55, 0, 1, 1, 1); body.add(lid);
    body.add(M(new T.BoxGeometry(0.3, 1.42, 1.74), gold, 0, 0.7, 0, 1, 1, 1)); body.add(M(new T.BoxGeometry(1.74, 1.42, 0.3), gold, 0, 0.7, 0, 1, 1, 1)); body.add(M(new T.BoxGeometry(0.34, 0.36, 1.9), gold, 0, 1.55, 0, 1, 1, 1)); body.add(M(new T.BoxGeometry(1.9, 0.36, 0.34), gold, 0, 1.55, 0, 1, 1, 1));
    [-1, 1].forEach((s) => { const l = M(new T.TorusGeometry(0.34, 0.1, 14, 28), gold, s * 0.36, 1.95, 0, 1, 1.3, 1); l.rotation.y = Math.PI / 2; l.rotation.z = s * 0.4; l.rotation.x = 0; body.add(l); });
    body.add(ball(gold, 0.16, 0, 1.82, 0));
    return { root, body, head: lid, eyes: [], ears: [], armL: null, armR: null, tail: null, torso: body, h: 2.3, obj: true, bounce: true };
  }
  function heartObj() { const root = new T.Group(), body = new T.Group(); root.add(body); body.add(M(HG, mat(0xe91e63, { roughness: 0.18, metalness: 0.25, emissive: 0x7a0030, emissiveIntensity: 0.5 }), 0, 1.1, 0, 1.05, 1.05, 1.05)); return { root, body, head: body, eyes: [], ears: [], armL: null, armR: null, tail: null, torso: body, h: 2.4, obj: true, pulse: true }; }
  function starObj() { const root = new T.Group(), body = new T.Group(); root.add(body); body.add(M(new T.ExtrudeGeometry(starShape(), { depth: 0.35, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.08, bevelSegments: 5 }), mat(0xffd600, { roughness: 0.22, metalness: 0.7, emissive: 0xff8f00, emissiveIntensity: 0.6 }), 0, 1.1, -0.17, 1.15, 1.15, 1)); return { root, body, head: body, eyes: [], ears: [], armL: null, armR: null, tail: null, torso: body, h: 2.5, obj: true, spin: true }; }

  const BUILD = {
    santa, snow, tree, gift, heart: heartObj, star: starObj,
    bear: () => animal({ body: 0x8d5a34, belly: 0xc9a074, ear: 'round', snout: 'small', tail: 'short' }),
    panda: () => animal({ body: 0xffffff, ear: 'round', earCol: 0x151515, earIn: 0x151515, belly: 0xffffff, snoutCol: 0xffffff, patch: true, armCol: 0x151515, feet: 0x151515, tail: 'puff', tailCol: 0xffffff, nose: 0x111111 }),
    cat: () => animal({ body: 0xf29b3d, belly: 0xffe6c7, ear: 'point', snout: 'small', tail: 'long', whisk: true, stripes: 0xb4601a, nose: 0xff7f9a, snoutCol: 0xffe6c7 }),
    dog: () => animal({ body: 0xd9a066, belly: 0xfff0d6, ear: 'floppy', earCol: 0x7a4a28, snout: 'long', snoutCol: 0xfff0d6, tail: 'short', tongue: true }),
    rabbit: () => animal({ body: 0xf1ede6, belly: 0xffffff, ear: 'long', snout: 'small', snoutCol: 0xffffff, tail: 'puff', teeth: true, nose: 0xff8aa0 }),
    fox: () => animal({ body: 0xe8631a, belly: 0xffffff, ear: 'point', earCol: 0xe8631a, earIn: 0x3a2a22, snout: 'long', snoutCol: 0xffffff, tail: 'bushy', armCol: 0x3a2a22, feet: 0x3a2a22 }),
    lion: () => animal({ body: 0xe5b45a, belly: 0xf5dca2, ear: 'round', snout: 'small', tail: 'long', mane: 0x9a5a1a, snoutCol: 0xf5dca2 }),
    penguin: () => animal({ body: 0x1d2a3a, belly: 0xffffff, ear: 'none', snout: 'beak', tail: 'none', beak: 0xff9800, feet: 0xff9800, wing: true, cheek: false }),
    duck: () => animal({ body: 0xffd23c, belly: 0xfff1a8, ear: 'none', snout: 'beak', tail: 'puff', tailCol: 0xffd23c, beak: 0xff8f00, feet: 0xff8f00, wing: true }),
    deer: () => animal({ body: 0xa0693a, belly: 0xf0d9b5, ear: 'point', earIn: 0xf0d9b5, snout: 'small', snoutCol: 0xf0d9b5, tail: 'short', antlers: true, redNose: true }),
    eleph: () => animal({ body: 0x9aa7b4, belly: 0xb9c4cf, ear: 'big', snout: 'trunk', tail: 'long', cheek: true }),
  };

  /* ---------- حرکت‌ها ---------- */
  function animate(ch, t, mode, k) {
    const { root, body, head, eyes, ears, armL, armR, tail } = ch, s = Math.sin;
    root.rotation.y = ch.base || 0; root.position.y = 0; body.rotation.set(0, 0, 0); body.scale.set(1, 1 + s(t * 2.2) * 0.018, 1); if (head && !ch.obj) head.rotation.set(0, s(t * 0.9) * 0.14, s(t * 1.3) * 0.05);
    if (armL) { armL.rotation.z = 0.22 + s(t * 2) * 0.03; armR.rotation.z = -0.22 - s(t * 2) * 0.03; armL.rotation.x = armR.rotation.x = 0; }
    const bl = (t % 3.2) > 3.08 ? 0.12 : 1; eyes.forEach((e) => { e.scale.y = bl; });
    if (ears.length) ears.forEach((e, i) => { e.rotation.z = e.userData.r0 + s(t * 1.7 + i) * 0.03; });
    if (tail) tail.rotation.y = s(t * 3) * 0.25;
    if (ch.spin) body.rotation.y = t * 1.2; if (ch.lights) ch.lights.forEach((l, i) => { l.material.emissiveIntensity = 0.25 + (s(t * 4 + i * 1.7) * 0.5 + 0.5) * 1.1; });
    if (ch.pulse) body.scale.setScalar(1 + Math.pow(s(t * 5) * 0.5 + 0.5, 3) * 0.14);
    if (ch.bounce) root.position.y = Math.abs(s(t * 4)) * 0.35;
    if (mode === 'wave' && armR) { armR.rotation.z = -2.5 + s(t * 9) * 0.42; armR.rotation.x = 0; if (ch.stick) armR.rotation.z = -1.2 + s(t * 9) * 0.35; head.rotation.z += s(t * 3) * 0.06; }
    else if (mode === 'dance') { root.position.y = Math.abs(s(t * 6)) * 0.3; root.rotation.y = (ch.base || 0) + s(t * 3) * 0.55; body.rotation.z = s(t * 6) * 0.1; if (armL) { armL.rotation.z = 1.9 + s(t * 6) * 0.5; armR.rotation.z = -1.9 + s(t * 6 + 3) * 0.5; } if (tail) tail.rotation.y = s(t * 12) * 0.5; ears.forEach((e, i) => { e.rotation.z = e.userData.r0 + s(t * 10 + i) * 0.14; }); }
    else if (mode === 'laugh') { root.position.y = Math.abs(s(t * 11)) * 0.12; if (head && !ch.obj) { head.rotation.x = -0.28 + s(t * 11) * 0.06; head.rotation.z = s(t * 5) * 0.08; } eyes.forEach((e) => { e.scale.y = 0.3; }); body.rotation.x = -0.05; if (armL) { armL.rotation.x = -0.6 + s(t * 11) * 0.15; armR.rotation.x = -0.6 + s(t * 11) * 0.15; } }
    else if (mode === 'love') { body.scale.setScalar(1 + Math.pow(s(t * 5) * 0.5 + 0.5, 3) * 0.07); if (armL) { armL.rotation.z = 1.3; armR.rotation.z = -1.3; armL.rotation.x = armR.rotation.x = -1.0; } if (head && !ch.obj) head.rotation.z = s(t * 2.5) * 0.12; }
    else if (mode === 'party') { root.position.y = Math.abs(s(t * 7)) * 0.4; root.rotation.y = (ch.base || 0) + t * 3; if (armL) { armL.rotation.z = 2.4; armR.rotation.z = -2.4; } }
    void k;
  }

  /* ---------- صحنه‌سازی مشترک ---------- */
  function lights(sc) { sc.add(new T.HemisphereLight(0xffffff, 0x8892a6, 1.25)); const d = new T.DirectionalLight(0xfff2de, 2.8); d.position.set(3, 6, 5); d.castShadow = XTQ.shadows(); d.shadow.mapSize.set(XTQ.sm(1024), XTQ.sm(1024)); d.shadow.camera.left = -4; d.shadow.camera.right = 4; d.shadow.camera.top = 5; d.shadow.camera.bottom = -2; d.shadow.bias = -0.0005; sc.add(d); const r = new T.DirectionalLight(0x9fc4ff, 1.4); r.position.set(-4, 3, -4); sc.add(r); }
  const make = (id) => { const ch = BUILD[id](); ch.id = id; ch.base = ch.obj ? 0 : -0.35; const bx = new T.Box3().setFromObject(ch.root), sz = bx.getSize(new T.Vector3()); ch.size = sz; return ch; };

  /* ---------- عکس سه‌بعدی برای برچسب‌های نقاشی ---------- */
  const SNAP = {};
  function snapshots() {
    if (!glOK()) return false;
    const R = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); R.setSize(300, 300, false); R.setPixelRatio(1); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.outputColorSpace = T.SRGBColorSpace; R.toneMapping = T.ACESFilmicToneMapping; R.setClearColor(0x000000, 0);
    const sc = new T.Scene(); lights(sc); const cam = new T.PerspectiveCamera(28, 1, 0.1, 100);
    const gr = new T.Mesh(new T.CircleGeometry(2.2, 40), new T.ShadowMaterial({ opacity: 0.28 })); gr.rotation.x = -Math.PI / 2; gr.receiveShadow = true; sc.add(gr);
    IDS.forEach((id) => {
      try {
        const ch = make(id); sc.add(ch.root); animate(ch, 0.4, 'idle'); if (ch.id === 'tree') ch.body.rotation.y = 0.5; if (ch.id === 'star') ch.body.rotation.y = 0.35; if (ch.id === 'heart') ch.body.rotation.y = -0.4;
        const h = ch.size.y + 0.2, d = Math.max(h, ch.size.x * 1.1) / 2 / Math.tan((28 * Math.PI) / 360) * 1.12; cam.position.set(0, h * 0.55, d); cam.lookAt(0, h * 0.47, 0);
        R.render(sc, cam); const c = document.createElement('canvas'); c.width = c.height = 300; c.getContext('2d').drawImage(R.domElement, 0, 0); SNAP[id] = c; sc.remove(ch.root);
      } catch (e) { /* ignore */ }
    });
    try { R.dispose(); if (R.forceContextLoss) R.forceContextLoss(); } catch (e) { /* ignore */ }
    return true;
  }
  let snapDone = false;
  function initStamps() {
    if (snapDone || typeof XT12 === 'undefined' || !XT12.lib) return; if (!snapshots()) return; snapDone = true;
    const L = XT12.lib, ids = IDS.filter((i) => SNAP[i]).map((i) => '3d_' + i);
    ids.forEach((k) => { const id = k.slice(3); L.C[k] = (cx, z) => { const im = SNAP[id]; if (im) { cx.drawImage(im, -z * 0.58, -z * 0.64, z * 1.16, z * 1.16); } }; XT12._t.CUSTOM[k] = 1; });
    const old = Object.entries(L.G); Object.keys(L.G).forEach((k) => delete L.G[k]); L.G['🎅 سه‌بعدی (واقعی‌تر)'] = ids; old.forEach(([k, v]) => { L.G[k] = v; });
  }

  /* ---------- واکنش زنده در تماس ---------- */
  let ov = null; const actors = [], parts = [];
  function overlay() {
    if (ov) return ov;
    const cv = document.createElement('canvas'); cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:65'; document.body.append(cv);
    const R = new T.WebGLRenderer({ canvas: cv, alpha: true, antialias: XTQ.aa() }); R.setPixelRatio(XTQ.dpr(2)); R.shadowMap.enabled = XTQ.shadows(); R.shadowMap.type = T.PCFSoftShadowMap; R.outputColorSpace = T.SRGBColorSpace; R.toneMapping = T.ACESFilmicToneMapping; R.setClearColor(0x000000, 0);
    const sc = new T.Scene(); lights(sc); const cam = new T.PerspectiveCamera(30, 1, 0.1, 100); const gr = new T.Mesh(new T.PlaneGeometry(40, 40), new T.ShadowMaterial({ opacity: 0.25 })); gr.rotation.x = -Math.PI / 2; gr.receiveShadow = true; sc.add(gr);
    ov = { cv, R, sc, cam, raf: 0, last: performance.now() }; resize(); window.addEventListener('resize', resize); return ov;
  }
  function resize() { if (!ov) return; const w = innerWidth, h = innerHeight; ov.R.setSize(w, h, false); ov.cam.aspect = w / h; ov.cam.updateProjectionMatrix(); const vh = 2 * Math.tan((30 * Math.PI) / 360); ov.cam.position.set(0, 3.4, 14.5); ov.cam.lookAt(0, 3.0, 0); ov.unit = vh * 14.5; }
  function killOverlay() { if (!ov) return; cancelAnimationFrame(ov.raf); window.removeEventListener('resize', resize); try { ov.R.dispose(); if (ov.R.forceContextLoss) ov.R.forceContextLoss(); } catch (e) { /* ignore */ } ov.cv.remove(); ov = null; actors.length = 0; parts.length = 0; }
  const spawnPart = (kind, x, y, z) => {
    if (!ov) return; let m;
    if (kind === 'heart') m = M(HG, mat(0xff2d6f, { roughness: 0.2, metalness: 0.2, emissive: 0xa00040, emissiveIntensity: 0.6 }), x, y, z, 0.2, 0.2, 0.2);
    else { const c = [0xff1744, 0xffd600, 0x00e676, 0x2979ff, 0xd500f9][Math.floor(Math.random() * 5)]; m = M(new T.BoxGeometry(0.1, 0.18, 0.02), mat(c, { roughness: 0.3, emissive: c, emissiveIntensity: 0.3 }), x, y, z, 1, 1, 1); m.rotation.set(Math.random() * 6, Math.random() * 6, 0); }
    m.castShadow = false; ov.sc.add(m); parts.push({ m, vx: (Math.random() - 0.5) * (kind === 'heart' ? 1.2 : 4), vy: kind === 'heart' ? 1.6 + Math.random() : 3 + Math.random() * 3, vz: (Math.random() - 0.2) * 1.2, life: kind === 'heart' ? 2.6 : 2.2, kind, sp: Math.random() * 6 });
  };
  function show(id, act, mine) {
    if (!glOK() || !BUILD[id]) return; const o = overlay(), ch = make(id); ch.act = ACTS[act] ? act : 'wave'; ch.t0 = performance.now(); ch.dur = 4.6; ch.mine = mine;
    const sameSide = actors.filter((a) => a.mine === mine); if (sameSide.length >= 2) { const old = sameSide[0]; o.sc.remove(old.root); actors.splice(actors.indexOf(old), 1); }
    const slot = actors.filter((a) => a.mine === mine).length; const half = (o.unit * o.cam.aspect) / 2, sc = Math.min((o.unit * 0.44) / ch.size.y, (half * 0.92) / ch.size.x); ch.x = (mine ? 1 : -1) * half * 0.5 * (slot ? 0.55 : 1); ch.root.scale.setScalar(sc); ch.root.position.set(ch.x, 0, slot ? -1.6 : 0); ch.sc = sc;
    o.sc.add(ch.root); actors.push(ch); if (window.XT18sfx && window.XT18sfx.tap) window.XT18sfx.tap();
    if (!o.raf) { o.last = performance.now(); loop(); }
  }
  function loop() {
    if (!ov) return; ov.raf = requestAnimationFrame(loop); const n = performance.now(), dt = Math.min(0.05, (n - ov.last) / 1000); ov.last = n;
    for (let i = actors.length - 1; i >= 0; i--) {
      const a = actors[i], t = (n - a.t0) / 1000; let k = 1; if (t < 0.4) { const u = t / 0.4; k = 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2); k = Math.max(0.001, 1 - Math.pow(1 - u, 3) * Math.cos(u * 7)); } else if (t > a.dur - 0.45) k = Math.max(0.001, (a.dur - t) / 0.45);
      if (t > a.dur) { ov.sc.remove(a.root); actors.splice(i, 1); continue; }
      const px = a.root.position.y; animate(a, t, a.act, k); a.root.position.y += px * 0; a.root.scale.setScalar(a.sc * k);
      if (a.act === 'love' && Math.random() < dt * 5) spawnPart('heart', a.x + (Math.random() - 0.5) * 1.2, a.h * a.sc * (0.6 + Math.random() * 0.4), 0.8);
      if (a.act === 'party' && Math.random() < dt * 26) spawnPart('conf', a.x + (Math.random() - 0.5) * 3, a.h * a.sc * 1.1, 0.4);
      if (a.act === 'laugh' && Math.random() < dt * 2) spawnPart('heart', a.x + (Math.random() - 0.5) * 1.6, a.h * a.sc * 0.9, 0.6);
    }
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.life -= dt; if (p.life <= 0) { ov.sc.remove(p.m); parts.splice(i, 1); continue; } p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt; if (p.kind === 'conf') { p.vy -= 6 * dt; p.m.rotation.x += dt * 6; p.m.rotation.y += dt * 5; } else { p.m.rotation.y += dt * 2; p.m.scale.setScalar(Math.min(0.22, 0.22 * p.life)); } }
    XTQ.frame(performance.now()); ov.R.render(ov.sc, ov.cam);
    if (!actors.length && !parts.length) killOverlay();
  }

  /* ---------- انتخاب شخصیت داخل تماس ---------- */
  let pick = null, act = 'wave', lastSend = 0;
  const peerOf = () => (typeof call !== 'undefined' && call ? call.peer : null);
  function fire(id) {
    const to = peerOf(); if (!to) return toast('فقط داخل تماس'); const n = Date.now(); if (n - lastSend < 500) return; lastSend = n;
    sendCtl(to, { k: 'lv', c: id, a: act }); show(id, act, true);
  }
  function openPicker() {
    if (!glOK()) return toast('این گوشی سه‌بعدی (WebGL) ندارد');
    if (pick) { pick.remove(); pick = null; return; }
    if (!snapDone) initStamps();
    const p = document.createElement('div'); p.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:70;background:#0d121cf5;color:#fff;border-radius:18px 18px 0 0;padding:10px 10px calc(14px + env(safe-area-inset-bottom));box-shadow:0 -8px 24px #000a;font-size:14px'; pick = p;
    const hd = document.createElement('div'); hd.style.cssText = 'display:flex;align-items:center;gap:8px;margin-bottom:8px'; const tt = document.createElement('b'); tt.textContent = 'شخصیت زنده برای ' + (typeof titleOf === 'function' && peerOf() ? titleOf(peerOf()) : 'طرف مقابل'); tt.style.flex = '1'; const x = document.createElement('button'); x.textContent = '✕'; x.style.cssText = 'font:inherit;font-size:18px;border:0;border-radius:12px;padding:4px 12px;background:#ffffff1f;color:#fff'; x.onclick = () => { p.remove(); pick = null; }; hd.append(tt, x); p.append(hd);
    const ar = document.createElement('div'); ar.style.cssText = 'display:flex;gap:6px;overflow-x:auto;padding-bottom:8px'; const paint = () => [...ar.children].forEach((b) => { b.style.background = b.dataset.a === act ? '#7c5cff' : '#ffffff14'; });
    Object.entries(ACTS).forEach(([k, l]) => { const b = document.createElement('button'); b.textContent = l; b.dataset.a = k; b.style.cssText = 'flex:none;font:inherit;border:1px solid #ffffff33;border-radius:14px;padding:7px 12px;color:#fff'; b.onclick = () => { act = k; paint(); }; ar.append(b); }); paint(); p.append(ar);
    const gr = document.createElement('div'); gr.style.cssText = 'display:flex;gap:8px;overflow-x:auto;padding-bottom:4px';
    IDS.forEach((id) => { const b = document.createElement('button'); b.style.cssText = 'flex:none;width:84px;border:1px solid #ffffff22;border-radius:14px;background:#ffffff10;color:#fff;padding:4px;display:flex;flex-direction:column;align-items:center;gap:2px;font:inherit;font-size:12px'; if (SNAP[id]) { const im = document.createElement('canvas'); im.width = im.height = 120; im.style.cssText = 'width:72px;height:72px'; im.getContext('2d').drawImage(SNAP[id], 0, 0, 120, 120); b.append(im); } const l = document.createElement('div'); l.textContent = NAMES[id]; b.append(l); b.onclick = () => fire(id); gr.append(b); });
    p.append(gr); document.body.append(p);
  }
  function onCtl(d, b) {
    const to = peerOf(); if (!to || to !== d.from) return; const id = String(b.c || ''), a = String(b.a || ''); if (!BUILD[id]) return; show(id, a, false);
  }
  function hook() { const bt = document.getElementById('cLive'); if (bt && !bt._lv) { bt._lv = 1; bt.onclick = openPicker; } }
  if (typeof document !== 'undefined') { const go = () => { hook(); setTimeout(initStamps, 2500); }; if (document.readyState !== 'loading') go(); else document.addEventListener('DOMContentLoaded', go); }
  return { onCtl, openPicker, show, initStamps, IDS, NAMES, _t: { SNAP, make, animate, BUILD, actors, lights } };
})();
window.XT20 = XT20;
