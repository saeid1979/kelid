/* XT15: پخش همزمان — یک صوت یا ویدیو (قصه، کارتون…) را دو نفر هم‌زمان گوش می‌دهند/می‌بینند */
const XT15 = (() => {
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const FA = (n) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
  let P = null;
  const send = (a, extra) => { if (P) sendCtl(P.peer, { k: 'sy', a, ...(extra || {}) }); };
  const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); return FA(Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')); };
  const findMsg = (key, fid) => (S.chats.get(key) || []).find((x) => x.f && x.f.fid === fid);
  const isMedia = (m) => m && m.f && ['audio', 'voice', 'video'].includes(m.f.kind) && !m.f.vo;

  function mount(blob, kind, title) {
    const box = el('div'); box.id = 'syn'; box.style.cssText = 'position:fixed;inset:0;z-index:31;background:#0e1420;color:#fff;display:flex;flex-direction:column;font-size:15px';
    const hd = el('div'); hd.style.cssText = 'display:flex;align-items:center;gap:8px;padding:8px 10px;background:#111826;flex:none';
    const t = el('b', '', '👥 پخش همزمان با ' + titleOf(P.peer)); t.style.cssText = 'flex:1;font-size:16px'; const x = el('button', '', '✕'); x.type = 'button'; x.style.cssText = 'font:inherit;font-size:20px;border:0;border-radius:12px;padding:6px 12px;background:#ffffff1f;color:#fff'; x.onclick = () => end(true); hd.append(t, x);
    const stage = el('div'); stage.style.cssText = 'flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:8px';
    const isV = kind === 'video', m = el(isV ? 'video' : 'audio'); m.src = URL.createObjectURL(blob); m.setAttribute('playsinline', ''); m.preload = 'auto';
    if (isV) m.style.cssText = 'max-width:100%;max-height:100%;border-radius:12px;background:#000'; else { m.style.display = 'none'; const d = el('div', '', '🎧'); d.style.cssText = 'font-size:96px'; const n = el('div', '', title); n.style.cssText = 'font-size:20px;text-align:center'; stage.append(d, n); }
    stage.prepend(m);
    const ctl = el('div'); ctl.style.cssText = 'flex:none;display:flex;align-items:center;gap:10px;padding:10px 12px 18px;background:#111826';
    const pb = el('button', '', '▶️'); pb.type = 'button'; pb.style.cssText = 'font:inherit;font-size:26px;border:0;border-radius:14px;padding:8px 18px;background:#7c5cff;color:#fff';
    const sk = el('input'); sk.type = 'range'; sk.min = 0; sk.max = 1000; sk.value = 0; sk.style.flex = '1'; const tm = el('span', '', fmt(0)); tm.style.cssText = 'font-size:13px;min-width:78px;text-align:center';
    ctl.append(pb, sk, tm); box.append(hd, stage, ctl); document.body.append(box);
    P.box = box; P.m = m; P.pb = pb; P.sk = sk; P.tm = tm; P.url = m.src; let seeking = false;
    m.addEventListener('loadedmetadata', () => { if (m.duration === Infinity) { const h = () => { m.removeEventListener('timeupdate', h); m.currentTime = 0; }; m.addEventListener('timeupdate', h); m.currentTime = 1e101; } });
    m.addEventListener('loadedmetadata', () => { tm.textContent = fmt(0) + ' / ' + fmt(m.duration); });
    m.addEventListener('timeupdate', () => { if (!seeking && m.duration) sk.value = Math.round((m.currentTime / m.duration) * 1000); tm.textContent = fmt(m.currentTime) + ' / ' + fmt(m.duration); });
    m.addEventListener('play', () => { pb.textContent = '⏸️'; if (!P.quiet) send('ev', { s: 'p', t: m.currentTime }); });
    m.addEventListener('pause', () => { pb.textContent = '▶️'; if (!P.quiet && !m.ended) send('ev', { s: 'q', t: m.currentTime }); });
    m.addEventListener('ended', () => { pb.textContent = '▶️'; });
    pb.onclick = () => { if (m.paused) m.play().catch(() => toast('برای پخش، دکمهٔ ▶️ را بزن')); else m.pause(); };
    sk.oninput = () => { seeking = true; };
    sk.onchange = () => { seeking = false; if (m.duration) { m.currentTime = (sk.value / 1000) * m.duration; send('ev', { s: 'k', t: m.currentTime, pl: m.paused ? 0 : 1 }); } };
    P.hb = setInterval(() => { if (P && P.host && !m.paused) send('hb', { t: m.currentTime }); }, 3000);
  }
  async function open(key, m, host) {
    let blob; try { blob = await loadFile(m); } catch (e) { toast('فایل در دسترس نیست'); return false; }
    P = { peer: key, host, fid: m.f.fid }; mount(blob, m.f.kind === 'video' ? 'video' : 'audio', (m.sty && m.sty.title) || (m.f.kind === 'video' ? 'ویدیو' : 'صوت')); return true;
  }
  function end(notify) { const p = P; if (!p) return; if (notify) send('end'); clearInterval(p.hb); try { p.m.pause(); } catch (e) { /* ignore */ } if (p.url) URL.revokeObjectURL(p.url); P = null; if (p.box) p.box.remove(); toast('پخش همزمان بسته شد'); }
  async function invite(key, m) {
    if (isGroup(key) || isBot(key)) return toast('پخش همزمان فقط در گفتگوی دو نفره است'); if (P) return toast('پخش همزمان باز است');
    if (!isMedia(m)) return toast('فقط صوت و ویدیو');
    if (!(await open(key, m, true))) return; send('inv', { fid: m.f.fid, kind: m.f.kind === 'video' ? 'video' : 'audio', title: ((m.sty && m.sty.title) || '').slice(0, 60) }); toast('دعوت فرستاده شد؛ منتظر پیوستن ' + titleOf(key));
  }
  function menuItems(m, items) { if (isMedia(m) && !isGroup(S.cur) && !isBot(S.cur)) items.splice(Math.max(0, items.length - 1), 0, { label: '👥 پخش همزمان با ' + titleOf(S.cur), fn: () => invite(S.cur, m) }); }
  function fromStory(u) {
    if (!u.blob) return toast('پخش همزمان برای قصهٔ فقط‌متنی نیست؛ آن را با «ارسال» بفرست');
    if (u.blob.size > 38 * 1048576) return toast('حداکثر حجم ۴۰ مگابایت است');
    const list = S.contacts.filter((c) => !isBot(c.name) && !c.left && !isGroup(c.name) && !c.channel).sort((a, b) => b.ts - a.ts).slice(0, 40); if (!list.length) return toast('گفتگویی نیست');
    XT3M.pick('👥 پخش همزمان قصه با…', list, async (keys) => {
      const k = keys && keys[0]; if (!k) return; const sty = { title: u.title, ico: u.ico, kind: u.kind, text: u.text || '' }, ext = (u.mime.split('/')[1] || 'bin').split(';')[0].replace('mpeg', 'mp3');
      await sendFile(new File([u.blob], 'story-' + Date.now() + '.' + ext, { type: u.mime }), { key: k, sty });
      const m = [...(S.chats.get(k) || [])].reverse().find((x) => x.me && x.f && x.sty); if (m) invite(k, m); else toast('ارسال انجام نشد');
    });
  }
  async function onCtl(d, b) {
    const from = d.from, a = String(b.a || '');
    if (a === 'inv') {
      if (P && P.peer === from) return; if (P || (typeof call !== 'undefined' && call)) return sendCtl(from, { k: 'sy', a: 'busy' });
      const fid = String(b.fid || ''), ttl = String(b.title || '').slice(0, 60);
      pushMsg(from, { id: uid(), me: false, sys: true, t: '👥 ' + titleOf(from) + ' تو را به پخش همزمان دعوت کرد' + (ttl ? ' («' + ttl + '»)' : ''), ts: Date.now() });
      if (document.visibilityState !== 'visible') notify(titleOf(from), { body: '👥 دعوت به پخش همزمان', tag: 'sy' });
      openSheet('👥 ' + titleOf(from) + ' تو را به پخش همزمان دعوت کرد' + (ttl ? ' («' + ttl + '»)' : ''), [
        { label: '✅ بپیوند', fn: async () => { if (P) return; let m = findMsg(from, fid); for (let i = 0; !m && i < 16; i++) { await new Promise((x) => setTimeout(x, 500)); m = findMsg(from, fid); } if (!m) return toast('فایل هنوز نرسیده؛ کمی بعد دوباره امتحان کن'); if (await open(from, m, false)) send('acc'); } },
        { label: '❌ رد', fn: () => sendCtl(from, { k: 'sy', a: 'rej' }) },
      ]); return;
    }
    if (!P || P.peer !== from) return;
    if (a === 'acc') { toast(titleOf(from) + ' پیوست؛ «▶️» را بزن'); }
    else if (a === 'rej' || a === 'busy') { toast(a === 'rej' ? 'دعوت رد شد' : titleOf(from) + ' مشغول است'); end(false); }
    else if (a === 'end') { toast(titleOf(from) + ' پخش را بست'); end(false); if (typeof openChat === 'function') openChat(from); }
    else if (a === 'ev' && P.m) {
      const m = P.m, t = +b.t || 0; P.quiet = true; try { if (b.s === 'p') { if (Math.abs(m.currentTime - t) > 0.4) m.currentTime = t; m.play().catch(() => toast('برای هم‌زمانی، دکمهٔ ▶️ را بزن')); } else if (b.s === 'q') { m.pause(); m.currentTime = t; } else if (b.s === 'k') { m.currentTime = t; if (b.pl) m.play().catch(() => {}); } } catch (e) { /* ignore */ } setTimeout(() => { if (P) P.quiet = false; }, 300);
    } else if (a === 'hb' && P.m && !P.m.paused) { const diff = Math.abs(P.m.currentTime - (+b.t || 0) - 0.15); if (diff > 0.8) { P.quiet = true; P.m.currentTime = (+b.t || 0) + 0.15; setTimeout(() => { if (P) P.quiet = false; }, 300); } }
  }
  return { invite, fromStory, menuItems, onCtl, end, isOpen: () => !!P, close: () => end(true), _t: { P: () => P } };
})();
window.XT15 = XT15;
