'use strict';
/* پیام‌رسان خصوصی: رمزنگاری سرتاسری (ECDH P-256 + HKDF + AES-GCM) و تماس WebRTC.
   سرور فقط متن رمزشده را می‌بیند؛ کلید خصوصی هرگز از دستگاه بیرون نمی‌رود. */

const $ = (s) => document.querySelector(s);
const enc = new TextEncoder(), dec = new TextDecoder();
const toB64 = (buf) => { const a = new Uint8Array(buf); let s = ''; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); };
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const uid = () => crypto.randomUUID();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- ذخیره‌سازی محلی (IndexedDB) ---------- */
const MEM = new Map(); let idbOk = false;
/* در سافاری آیفون (حالت خصوصی/نمای داخلی/Lockdown) گاهی IndexedDB یا خطا می‌دهد یا هرگز جواب نمی‌دهد؛
   در آن صورت بعد از ۳٫۵ ثانیه به حافظهٔ موقت می‌رویم تا برنامه بالا بیاید. */
const idb = new Promise((res) => {
  let done = false; const fin = (v) => { if (!done) { done = true; idbOk = !!v; res(v); } };
  try {
    const r = indexedDB.open('priv-chat', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => fin(r.result);
    r.onerror = () => fin(null); r.onblocked = () => fin(null);
  } catch { fin(null); }
  setTimeout(() => fin(null), 3500);
});
async function kvGet(k) { const db = await idb; if (!db) return MEM.get(k); return new Promise((res) => { try { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(MEM.get(k)); } catch { res(MEM.get(k)); } }); }
async function kvSet(k, v) { const db = await idb; if (!db) { MEM.set(k, v); return; } return new Promise((res) => { try { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = res; t.onerror = () => { MEM.set(k, v); res(); }; } catch { MEM.set(k, v); res(); } }); }
async function kvWipe() { MEM.clear(); const db = await idb; if (!db) return; return new Promise((res) => { try { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').clear(); t.oncomplete = res; t.onerror = res; } catch { res(); } }); }

const S = { me: null, token: null, priv: null, pub: null, ws: null, wsTry: 0, peers: new Map(), contacts: [], cur: null, chats: new Map(), outbox: [], calls: [], pres: {}, hide: false };

/* ---------- رمزنگاری ---------- */
const ECDH = { name: 'ECDH', namedCurve: 'P-256' };
const canon = (j) => ({ kty: 'EC', crv: 'P-256', x: j.x, y: j.y });

async function ensureKeys() {
  let priv = await kvGet('priv'), pub = await kvGet('pub');
  if (!priv || !pub) {
    const kp = await crypto.subtle.generateKey(ECDH, false, ['deriveBits']); // کلید خصوصی غیرقابل استخراج
    priv = kp.privateKey;
    pub = canon(await crypto.subtle.exportKey('jwk', kp.publicKey));
    await kvSet('priv', priv); await kvSet('pub', pub);
  }
  S.priv = priv; S.pub = pub;
}
async function fingerprint(jwk) {
  const h = await crypto.subtle.digest('SHA-256', enc.encode(jwk.x + '.' + jwk.y));
  return toB64(h);
}
async function deriveAes(peerJwk) {
  const pk = await crypto.subtle.importKey('jwk', canon(peerJwk), ECDH, false, []);
  const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: pk }, S.priv, 256);
  const hk = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode('private-chat-v1') }, hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function encryptFor(peer, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, peer.aes, enc.encode(JSON.stringify(obj)));
  return { iv: toB64(iv), ct: toB64(ct) };
}
async function decryptFrom(peer, p) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(p.iv) }, peer.aes, fromB64(p.ct));
  return JSON.parse(dec.decode(pt));
}

/* ---------- API ---------- */
const relayOn = () => { try { return localStorage.getItem('relay') === '1'; } catch { return false; } };
const icePol = (ice) => (relayOn() ? { iceTransportPolicy: 'relay' } : {});
const aiWarnOn = () => { try { return localStorage.getItem('aiw') !== '0'; } catch { return true; } };
let aiUntil = 0;
/* هشدار قبل از هر استفاده از هوش مصنوعی: متن/صدا از رمزنگاری سرتاسری خارج می‌شود */
async function aiGate(ttl = 60000, what = '') {
  if (!aiWarnOn() || Date.now() < aiUntil) return true;
  const ok = await ask('⚠️ ارسال به هوش مصنوعی', { msg: (what ? what + '\n\n' : '') + 'این قابلیت متن یا صدای مربوط را به سرویس هوش مصنوعی می‌فرستد و آن بخش دیگر رمزنگاری سرتاسری ندارد. ادامه می‌دهی؟', ok: 'ادامه' });
  if (ok) aiUntil = Date.now() + ttl; return ok;
}
window.aiGate = aiGate;
async function api(path, body) {
  if (/^\/api\/ai(\/|$)/.test(path) && !/^\/api\/ai\/status/.test(path) && !(await aiGate())) throw new Error('لغو شد');
  const r = await fetch(path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(S.token ? { Authorization: 'Bearer ' + S.token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'خطای ' + r.status), { status: r.status });
  return j;
}
async function getPeer(name, force = false) {
  let p = S.peers.get(name);
  if (p && !force) return p;
  const info = await api('/api/user/' + encodeURIComponent(name));
  const jwk = canon(JSON.parse(info.pubkey));
  const fp = await fingerprint(jwk);
  const stored = await kvGet('peer:' + name);
  p = { name, jwk, fp, changed: false, aes: await deriveAes(jwk) };
  if (!stored) await kvSet('peer:' + name, { fp, jwk });
  else if (stored.fp !== fp) p.changed = true;
  S.peers.set(name, p);
  return p;
}
async function safetyNumber(peer) {
  const a = [await fingerprint(S.pub), peer.fp].sort().join('|');
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(a)));
  const g = [];
  for (let i = 0; i < 6; i++) g.push((((h[3 * i] << 16) | (h[3 * i + 1] << 8) | h[3 * i + 2]) % 100000).toString().padStart(5, '0'));
  return g.join(' ');
}

/* ---------- مخاطبین، گروه‌ها و پیام‌ها ---------- */
const USERNAME = /^[a-z0-9_]{3,20}$/;
const isGroup = (k) => !!k && k.startsWith('g:');
const isNotes = (k) => k === 'b:notes';
const isBot = (k) => k === 'b:bot' || k === 'b:notes';
const logical = (id) => String(id).split(':')[0];
const fmtTime = (ts) => new Date(ts).toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit' });
const fmtDate = (ts) => new Date(ts).toLocaleDateString(LOC(), { month: 'short', day: 'numeric' }) + ' ' + fmtTime(ts);
const fmtSize = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
const HUES = [['#14b8a6', '#0e7490'], ['#6366f1', '#4338ca'], ['#ec4899', '#be185d'], ['#10b981', '#047857'], ['#f59e0b', '#b45309'], ['#8b5cf6', '#6d28d9'], ['#06b6d4', '#0369a1'], ['#f43f5e', '#be123c']];
function hueOf(name) { let h = 0; for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return HUES[h % HUES.length]; }
function paintAv(el, name, group) { const [a, b] = hueOf(name); el.style.setProperty('--a', a); el.style.setProperty('--b', b); const p = !group && PROF[name]; if (p && p.photo) { el.textContent = ''; el.style.backgroundImage = 'url(' + p.photo + ')'; el.style.backgroundSize = 'cover'; el.style.backgroundPosition = 'center'; return el; } el.style.backgroundImage = ''; if (group) el.innerHTML = '<svg class="i"><use href="#i-users"/></svg>'; else el.textContent = isBot(name) ? '🤖' : String((p && p.dn) || name)[0] || '?'; return el; }
function avEl(name, group, cls) { const a = document.createElement('div'); a.className = 'av' + (cls ? ' ' + cls : ''); return paintAv(a, name, group); }
const dayKey = (ts) => { const d = new Date(ts); return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); };
const dayLabel = (ts) => (dayKey(ts) === dayKey(Date.now()) ? 'امروز' : dayKey(ts) === dayKey(Date.now() - 864e5) ? 'دیروز' : new Date(ts).toLocaleDateString(LOC(), { weekday: 'long', month: 'long', day: 'numeric' }));
const fmtWhen = (ts) => (dayKey(ts) === dayKey(Date.now()) ? fmtTime(ts) : dayKey(ts) === dayKey(Date.now() - 864e5) ? 'دیروز' : new Date(ts).toLocaleDateString(LOC(), { month: 'short', day: 'numeric' }));
const sameGroup = (a, b) => !!(a && b && !a.sys && !b.sys && a.me === b.me && (a.from || '') === (b.from || '') && b.ts - a.ts < 300000 && dayKey(a.ts) === dayKey(b.ts));
const sumOf = (m) => (m.cap && Date.now() < m.cap ? '⏳ کپسول زمان' : m.pl ? '📊 ' + m.pl.q : m.f && m.f.rd ? '🎥 ویدیو پیام' : m.gm ? '🎮 بازی ' + XT.gameName(m.gm.type) : m.loc ? '📍 موقعیت مکانی' : m.f && m.f.kind === 'sticker' ? '🏷️ استیکر' : m.f ? (m.f.kind === 'image' ? '📷 عکس' : m.f.kind === 'voice' ? '🎤 پیام صوتی' : m.f.kind === 'audio' ? '🎵 ' + m.f.name : m.f.kind === 'video' ? '🎬 ' + m.f.name : '📎 ' + m.f.name) : window.XT22 && XT22.isTok(m.t) ? '🎅 استیکر زنده' : m.t || '');
async function kvDel(k) { const db = await idb; return new Promise((res) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').delete(k); t.oncomplete = res; t.onerror = res; }); }
async function loadChat(name) { if (!S.chats.has(name)) S.chats.set(name, (await kvGet('chat:' + name)) || []); return S.chats.get(name); }
async function saveContacts() { await kvSet('contacts', S.contacts); renderContacts(); }
function contact(name) { let c = S.contacts.find((x) => x.name === name); if (!c) { c = { name, last: '', ts: Date.now(), unread: 0 }; S.contacts.push(c); } return c; }
const findC = (k) => S.contacts.find((x) => x.name === k);
const PROF = {}, PROF_TRY = {};
function loadProf(u, force) {
  if (!u || isGroup(u) || isBot(u) || (PROF_TRY[u] && !force) || !S.token) return; PROF_TRY[u] = 1;
  api('/api/user/' + encodeURIComponent(u)).then((i) => { const n = { dn: i.dn || '', photo: i.photo || '', bio: i.bio || '' }, o = PROF[u]; PROF[u] = n; if (u === S.me) paintMe(); if (!o || o.dn !== n.dn || o.photo !== n.photo || o.bio !== n.bio) { renderContacts(); renderCalls(); if (S.cur) { $('#peerName').textContent = titleOf(S.cur); paintAv($('#peerAv'), S.cur); } paintAv($('#meAv'), S.me); } }).catch(() => {});
}
const titleOf = (k) => { if (isNotes(k)) return '📝 یادداشت‌های من'; if (isBot(k)) return '🤖 ربات'; if (isGroup(k)) return (findC(k) || {}).title || 'گروه'; loadProf(k); return (PROF[k] && PROF[k].dn) || k; };
const recipients = (k) => (isBot(k) ? [] : isGroup(k) ? ((findC(k) || {}).members || []).filter((m) => m !== S.me) : [k]);

function renderContacts() {
  const ul = $('#contacts'); ul.textContent = ''; try { XT5.bar(); } catch {}
  if (!S.contacts.length) { const li = document.createElement('li'); li.className = 'none'; li.textContent = 'هنوز گفتگویی نیست. با نام کاربری یک مخاطب اضافه کن.'; ul.append(li); return; }
  [...S.contacts].filter((c) => !!c.arch === !!S.showArch && XT11.kidOk(c.name)).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.ts - a.ts).forEach((c) => {
    const li = document.createElement('li'); if (c.name === S.cur) li.className = 'on';
    const ci = document.createElement('div'); ci.className = 'ci';
    const b = document.createElement('b'); b.textContent = (c.pinned ? '📌 ' : '') + titleOf(c.name); if (!c.group && !isBot(c.name) && !(PROF[c.name] && PROF[c.name].dn)) b.style.direction = 'ltr';
    const s = document.createElement('small'); s.textContent = c.draft && c.name !== S.cur ? '✏️ پیش‌نویس: ' + c.draft.slice(0, 40) : c.last || 'بدون پیام'; if (c.draft && c.name !== S.cur) s.style.color = 'var(--acc)';
    ci.append(b, s);
    const cr = document.createElement('div'); cr.className = 'cr';
    const w = document.createElement('span'); w.className = 'when'; w.textContent = c.last ? fmtWhen(c.ts) : ''; cr.append(w);
    if (c.unread) { const u = document.createElement('span'); u.className = 'badge'; u.textContent = c.unread; cr.append(u); }
    const av = avEl(c.name, !!c.group); av.style.cursor = 'pointer'; av.onclick = (ev) => { ev.stopPropagation(); openContactProfile(c.name); }; li.append(av, ci, cr);
    li.onclick = () => openChat(c.name); onLong(li, () => rowMenu(c.name));
    ul.append(li);
  });
  XT2.decorateList(ul);
}

/* ----- فایل‌ها: رمزنگاری سرتاسری؛ سرور فقط بایت‌های رمزشده را نگه می‌دارد (۱۴ روز) ----- */
const inflight = new Map();
function loadFile(m) {
  if (inflight.has(m.id)) return inflight.get(m.id);
  const p = (async () => {
    const key = 'blob:' + m.id; let b = await kvGet(key); if (b) return b;
    const f = m.f; if (!f || !f.fid) throw new Error('no file');
    const r = await fetch('/api/blob/' + encodeURIComponent(f.fid), { headers: { Authorization: 'Bearer ' + S.token } });
    if (!r.ok) throw new Error('gone');
    const buf = new Uint8Array(await r.arrayBuffer());
    const k = await crypto.subtle.importKey('raw', fromB64(f.key), 'AES-GCM', false, ['decrypt']);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.subarray(0, 12) }, k, buf.subarray(12));
    b = new Blob([pt], { type: f.mime || 'application/octet-stream' });
    await kvSet(key, b); return b;
  })().finally(() => inflight.delete(m.id));
  inflight.set(m.id, p); return p;
}
const EXT = {
  audio: { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', flac: 'audio/flac', weba: 'audio/webm', amr: 'audio/amr', '3ga': 'audio/3gpp', mid: 'audio/midi', midi: 'audio/midi', wma: 'audio/x-ms-wma', aiff: 'audio/aiff', aif: 'audio/aiff', mka: 'audio/x-matroska' },
  video: { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska', '3gp': 'video/3gpp', '3g2': 'video/3gpp2', avi: 'video/x-msvideo', ogv: 'video/ogg', mpg: 'video/mpeg', mpeg: 'video/mpeg', wmv: 'video/x-ms-wmv', flv: 'video/x-flv', ts: 'video/mp2t' },
  image: { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', svg: 'image/svg+xml', ico: 'image/x-icon', heic: 'image/heic', heif: 'image/heif', tif: 'image/tiff', tiff: 'image/tiff' },
};
function mediaKind(name, mime) {
  const m = String(mime || '').toLowerCase(), e = String(name || '').toLowerCase().split('.').pop();
  for (const k of ['image', 'audio', 'video']) if (m.startsWith(k + '/')) return { kind: k, mime: mime };
  for (const k of ['image', 'audio', 'video']) if (EXT[k][e]) return { kind: k, mime: EXT[k][e] };
  return { kind: 'file', mime: mime || 'application/octet-stream' };
}
async function openExternal(blob, name) {
  if (window.AndroidApp && AndroidApp.openFile) { try { AndroidApp.openFile(name, blob.type || 'application/octet-stream', toB64(await blob.arrayBuffer())); return; } catch (e) { toast('باز کردن ممکن نشد: ' + e.message); return; } }
  await saveBlob(blob, name);
}
async function saveBlob(blob, name) {
  if (window.AndroidApp && AndroidApp.saveFile) {
    try { AndroidApp.saveFile(name, blob.type || 'application/octet-stream', toB64(await blob.arrayBuffer())); return; } catch (e) { toast('ذخیره ناموفق: ' + e.message); return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
}
function audioUi(au, f) {
  au._nm = (f && f.name || '').replace(/\.[^.]+$/, '');
  const w = document.createElement('div'); w.className = 'aui';
  const pp = document.createElement('button'); pp.type = 'button'; pp.className = 'apl'; pp.textContent = '▶';
  const mid = document.createElement('div'); mid.className = 'amid'; const nm = document.createElement('b'); nm.textContent = (f.name || '').replace(/\.[^.]+$/, ''); const bar = document.createElement('input'); bar.type = 'range'; bar.min = 0; bar.max = 1000; bar.value = 0;
  const tm = document.createElement('small'); tm.textContent = '0:00'; mid.append(nm, bar, tm);
  const sp = document.createElement('button'); sp.type = 'button'; sp.className = 'spd'; sp.textContent = '1×';
  const fm = (s) => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  pp.onclick = () => { au.paused ? au.play().catch(() => {}) : au.pause(); };
  au.onplay = () => { pp.textContent = '⏸'; document.querySelectorAll('audio,video').forEach((o) => { if (o !== au && !o.paused) o.pause(); }); }; au.onpause = () => { pp.textContent = '▶'; };
  au.ontimeupdate = () => { if (au.duration) bar.value = Math.round(au.currentTime / au.duration * 1000); tm.textContent = fm(au.currentTime) + ' / ' + fm(au.duration); };
  au.onloadedmetadata = () => { tm.textContent = '0:00 / ' + fm(au.duration); }; au.onended = () => { pp.textContent = '▶'; bar.value = 0; };
  bar.oninput = () => { if (au.duration) au.currentTime = bar.value / 1000 * au.duration; };
  sp.onclick = () => { const n = { 1: 1.5, 1.5: 2, 2: 1 }[au.playbackRate] || 1; au.playbackRate = n; sp.textContent = n + '×'; };
  w.append(pp, mid, sp); return w;
}
function openVid(url, blob, name) {
  let v = $('#vidView');
  if (!v) {
    v = document.createElement('div'); v.id = 'vidView'; v.hidden = true;
    const x = document.createElement('button'); x.type = 'button'; x.className = 'vx'; x.textContent = '✕'; x.onclick = () => closeVid();
    const sv = document.createElement('button'); sv.type = 'button'; sv.className = 'vsv'; sv.id = 'vidSave'; sv.textContent = '💾';
    const el2 = document.createElement('video'); el2.controls = true; el2.playsInline = true; el2.setAttribute('playsinline', ''); el2.id = 'vidEl';
    v.append(x, sv, el2); document.body.append(v);
  }
  const el2 = $('#vidEl'); document.querySelectorAll('audio,video').forEach((o) => { if (o !== el2 && !o.paused) o.pause(); });
  el2.src = url; $('#vidSave').onclick = () => saveBlob(blob, name); v.hidden = false; el2.play().catch(() => {});
}
function closeVid() { const v = $('#vidView'); if (!v) return; const e = $('#vidEl'); try { e.pause(); } catch {} v.hidden = true; }
function mediaEl(m) {
  const f = m.f, g = f.kind === 'file' ? mediaKind(f.name, f.mime) : { kind: f.kind === 'sticker' ? 'image' : f.kind, mime: f.mime };
  const k = g.kind, box = document.createElement('div'); box.className = 'media ' + (k === 'file' ? 'file' : k) + (f.kind === 'sticker' ? ' sticker' : '');
  if (f.vo && k === 'image') return XT2.voEl(m, loadFile, openViewer);
  const ph = document.createElement('div'); ph.className = 'ph'; box.append(ph);
  const icon = { image: '🖼️', voice: '🎤', audio: '🎵', video: '🎬', file: '📎' }[k];
  const fail = () => { ph.textContent = '⚠️ فایل در دسترس نیست (منقضی شده یا حذف شده)'; ph.onclick = null; };
  const unsupported = (b) => { box.textContent = ''; const t = document.createElement('div'); t.className = 'ph'; t.textContent = '⚠️ این قالب (' + (f.name.split('.').pop() || '?') + ') در خود برنامه پخش نمی‌شود'; const bar = document.createElement('div'); bar.className = 'mbar';
    if (window.AndroidApp && AndroidApp.openFile) { const o = document.createElement('button'); o.textContent = '↗️ باز کردن با برنامه دیگر'; o.onclick = () => openExternal(b, f.name); bar.append(o); }
    const sv = document.createElement('button'); sv.textContent = '💾 ذخیره'; sv.onclick = () => saveBlob(b, f.name); bar.append(sv); box.append(t, bar); };
  const player = (b, auto = true) => {
    const url = URL.createObjectURL(b.type === g.mime || !g.mime ? b : b.slice(0, b.size, g.mime)); ph.remove();
    if (k === 'image') { const img = document.createElement('img'); img.onerror = () => unsupported(b); img.src = url; img.onclick = () => openViewer(url, b, f.name); box.append(img); return; }
    const e = document.createElement(k === 'video' ? 'video' : 'audio'); e.controls = true; e.preload = 'metadata'; if (k === 'video') { e.playsInline = true; e.setAttribute('playsinline', ''); }
    e.onerror = () => unsupported(b); e.src = url;
    const custom = (k === 'audio' && f.kind !== 'voice'), vidOv = (k === 'video' && !f.rd);
    if (custom) { e.controls = false; e.style.display = 'none'; box.classList.add('aplayer'); box.append(e, audioUi(e, f)); if (auto) e.play().catch(() => {}); }
    else if (vidOv) {
      e.controls = false; e.muted = true; box.classList.add('vthumb'); box.append(e); e.addEventListener('loadeddata', () => { try { e.currentTime = 0.1; } catch {} });
      const pl = document.createElement('button'); pl.type = 'button'; pl.className = 'vplay'; pl.textContent = '▶'; box.append(pl);
      const go = () => openVid(url, b, f.name); pl.onclick = go; e.onclick = go;
    } else box.append(e);
    if (f.rd && k === 'video') { box.classList.add('round'); e.controls = false; e.loop = false; e.onclick = () => { e.paused ? e.play() : e.pause(); }; e.play().catch(() => {}); }
    if (f.kind === 'voice') { const sp = document.createElement('button'); sp.type = 'button'; sp.className = 'spd'; sp.textContent = '1×'; sp.onclick = () => { const n = { 1: 1.5, 1.5: 2, 2: 1 }[e.playbackRate] || 1; e.playbackRate = n; sp.textContent = n + '×'; }; box.append(sp); }
    if ((k === 'audio' && !custom) || k === 'video') { const nm = document.createElement('div'); nm.className = 'mname'; nm.textContent = f.name + ' · ' + fmtSize(f.size); box.append(nm); }
    if (k === 'video' || (k === 'audio' && f.kind !== 'voice')) { const bar = document.createElement('div'); bar.className = 'mbar'; if (window.AndroidApp && AndroidApp.openFile) { const o = document.createElement('button'); o.textContent = '↗️ باز کردن با برنامه دیگر'; o.onclick = () => openExternal(b, f.name); bar.append(o); } const sv = document.createElement('button'); sv.textContent = '💾 ذخیره'; sv.onclick = () => saveBlob(b, f.name); bar.append(sv); box.append(bar); }
  };
  if (k === 'image' || k === 'voice' || (f.rd && k === 'video')) { ph.textContent = icon + ' در حال بارگیری…'; loadFile(m).then(player).catch(fail); return box; }
  if (k === 'audio' || k === 'video') {
    ph.className = 'ph dlcard'; ph.style.cursor = 'pointer'; ph.textContent = '';
    const db = document.createElement('span'); db.className = 'dlb'; db.textContent = '⬇️'; const dt = document.createElement('div'); dt.className = 'dlt';
    const dn = document.createElement('b'); dn.textContent = icon + ' ' + f.name; const ds = document.createElement('small'); ds.textContent = fmtSize(f.size) + ' · برای دانلود و پخش لمس کن'; dt.append(dn, ds); ph.append(db, dt);
    ph.onclick = () => { ph.onclick = null; db.textContent = '⏳'; ds.textContent = 'در حال دانلود…'; loadFile(m).then((b) => { try { player(b); } catch { fail(); } }).catch(fail); };
    kvGet('blob:' + m.id).then((b) => { if (b && ph.onclick) { try { player(b, false); } catch {} } }).catch(() => {});
    return box;
  }
  ph.style.cursor = 'pointer'; ph.textContent = icon + ' ' + f.name + ' (' + fmtSize(f.size) + ') — برای ذخیره لمس کن';
  ph.onclick = async () => { try { ph.textContent = '… در حال بارگیری'; const b = await loadFile(m); await saveBlob(b, f.name); ph.textContent = icon + ' ' + f.name + ' ✓ ذخیره شد'; } catch { fail(); } };
  return box;
}
function openViewer(url, blob, name) {
  $('#viewImg').src = url; $('#viewer').hidden = false;
  $('#viewSave').onclick = () => saveBlob(blob, name);
  $('#viewClose').onclick = () => ($('#viewer').hidden = true);
}
async function shrinkImage(file) {
  const bmp = await createImageBitmap(file), max = 1600, sc = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('img'))), 'image/jpeg', 0.82));
}

/* ----- نمایش پیام‌ها ----- */
function msgEl(m, prev) {
  const d = document.createElement('div'), cont = sameGroup(prev, m);
  d.className = 'msg ' + (m.sys ? 'sys' : m.me ? 'me' : 'peer') + (cont ? ' cont' : ''); d.dataset.id = m.id || '';
  if (isGroup(S.cur) && !m.me && !m.sys && m.from && !cont) { const w = document.createElement('b'); w.className = 'who'; w.textContent = m.from; d.append(w); }
  if (XT11.locked(m)) { XT11.fillLocked(d, m); const mt = document.createElement('span'); mt.className = 'meta'; mt.textContent = fmtTime(m.ts); d.append(mt); if (m.id) attachMenu(d, m); return d; }
  if (m.r) {
    const q = document.createElement('div'); q.className = 'quote'; const qb = document.createElement('b'); qb.textContent = m.r.who; const qt = document.createElement('span'); qt.textContent = m.r.t;
    q.append(qb, qt); q.onclick = (e) => { e.stopPropagation(); scrollToMsg(m.r.id); }; d.append(q);
  }
  if (m.f && m.f.kind === 'sticker') d.classList.add('stk');
  XT2.decorate(d, m);
  if (m.gm) d.append(XT.gameEl(m));
  if (m.loc) d.append(XT.locEl(m));
  if (m.f) d.append(mediaEl(m));
  if (m.tr) { const tr = document.createElement('div'); tr.className = 'tr'; tr.dir = 'auto'; tr.textContent = '📝 ' + m.tr; d.append(tr); }
  if (m.t) { const l3 = window.XT22 && XT22.isTok(m.t) ? XT22.live(m.t) : null; if (l3) { d.append(l3); d.classList.add('stk'); } else d.append(XT2.richText(m.t)); }
  XT2.extras(d, m); { const dl = XT10.btn(m); if (dl) d.append(dl); } { const sb = XTS.btn(m); if (sb) d.append(sb); }
  if (!m.sys) {
    const meta = document.createElement('span'); meta.className = 'meta'; meta.textContent = fmtTime(m.ts); XT2.metaMarks(meta, m);
    if (m.me) { const tk = document.createElement('span'); tk.className = 'tk' + (m.st === 3 ? ' read' : ''); tk.textContent = ['⏳', '✓', '✓✓', '✓✓'][m.st || 0]; meta.append(tk); }
    d.append(meta);
    if (m.rx && Object.keys(m.rx).length) {
      const cnt = {}; Object.values(m.rx).forEach((e) => (cnt[e] = (cnt[e] || 0) + 1));
      const r = document.createElement('div'); r.className = 'rx'; r.textContent = Object.entries(cnt).map(([e, n]) => e + (n > 1 ? ' ' + n : '')).join('  '); d.append(r);
    }
    if (m.id) attachMenu(d, m);
  }
  return d;
}
function attachMenu(d, m) {
  let tm; const open = () => { if (!$('#sheet').hidden) return; clearTimeout(tm); msgMenu(m); };
  d.addEventListener('contextmenu', (e) => { e.preventDefault(); open(); });
  d.addEventListener('touchstart', () => { tm = setTimeout(open, 550); }, { passive: true });
  ['touchend', 'touchmove', 'touchcancel'].forEach((ev) => d.addEventListener(ev, () => clearTimeout(tm), { passive: true }));
}
function updateLast(key) {
  const arr = S.chats.get(key) || [], c = findC(key); if (!c) return;
  const m = [...arr].reverse().find((x) => !x.sys) || arr[arr.length - 1];
  c.last = m ? (m.me ? '✓ ' : '') + sumOf(m).slice(0, 40) : ''; renderContacts();
}
async function pushMsg(name, m) {
  const arr = await loadChat(name);
  if (m.id && arr.some((x) => x.id === m.id)) return false; // جلوگیری از تکرار
  const prevM = arr[arr.length - 1]; arr.push(m); if (arr.length > 2000) arr.splice(0, arr.length - 2000);
  await kvSet('chat:' + name, arr);
  const c = contact(name); if (!m.me && !m.sys && c.arch) c.arch = false; c.last = (m.me ? '✓ ' : isGroup(name) && m.from ? m.from + ': ' : '') + sumOf(m).slice(0, 40); c.ts = m.ts;
  const seen = S.cur === name && document.visibilityState === 'visible';
  if (!m.me && !m.sys && !seen) c.unread++;
  await saveContacts();
  if (S.cur === name) {
    const box = $('#msgs'), stick = m.me || nearBottom(box, 140); appendMsg(box, m, prevM, true);
    if (stick) { stickUntil = Date.now() + 2500; pendNew = 0; box.style.scrollBehavior = 'auto'; box.scrollTop = box.scrollHeight; } else if (!m.sys) pendNew++;
    updDn();
  }
  return true;
}
async function setStatus(id, st) {
  id = logical(id);
  for (const [name, arr] of S.chats) {
    const m = arr.find((x) => x.id === id && x.me);
    if (m && (m.st || 0) < st) { m.st = st; await kvSet('chat:' + name, arr); if (S.cur === name) renderMsgs(); return; }
  }
}
function appendMsg(box, m, prev, isNew) {
  if (!m.sys || m.ts) if (!prev || dayKey(prev.ts) !== dayKey(m.ts)) { const d = document.createElement('div'); d.className = 'day'; d.textContent = dayLabel(m.ts); box.append(d); }
  const el = msgEl(m, prev); if (isNew) el.classList.add('new'); box.append(el);
}
const MLIM = {};
/* دکمهٔ «پایین» و حباب پیام‌های جدید (مثل واتساپ) */
let pendNew = 0, stickUntil = 0, dnBound = false;
const nearBottom = (box, t) => box.scrollHeight - box.scrollTop - box.clientHeight < (t || 120);
function updDn() {
  const box = $('#msgs'); if (!box) return;
  let b = document.getElementById('dnBtn');
  if (!b) { b = document.createElement('button'); b.id = 'dnBtn'; b.type = 'button'; b.hidden = true; b.onclick = () => { pendNew = 0; stickUntil = Date.now() + 1500; box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' }); updDn(); }; }
  if (b.parentElement !== box) box.append(b);
  if (!dnBound) { dnBound = true; box.addEventListener('scroll', () => { if (nearBottom(box, 60)) pendNew = 0; updDn(); }, { passive: true }); box.addEventListener('load', () => { if (stickUntil > Date.now()) box.scrollTop = box.scrollHeight; }, true); }
  const far = !nearBottom(box, 260);
  b.hidden = !(far || pendNew);
  b.textContent = pendNew ? '⬇ ' + Number(pendNew).toLocaleString('fa-IR') + ' پیام جدید' : '⬇';
  b.classList.toggle('has', !!pendNew);
}
function renderMsgs(keepScroll) {
  const box = $('#msgs'), list = S.chats.get(S.cur) || [], lim = MLIM[S.cur] || 60, start = Math.max(0, list.length - lim);
  const h0 = box.scrollHeight; box.style.scrollBehavior = 'auto'; box.textContent = '';
  if (start > 0) { const b = document.createElement('button'); b.className = 'older'; b.textContent = `نمایش پیام‌های قدیمی‌تر (${start})`; b.onclick = () => { MLIM[S.cur] = lim + 60; renderMsgs(true); }; box.appendChild(b); }
  let prev = start > 0 ? list[start - 1] : null;
  for (let i = start; i < list.length; i++) { appendMsg(box, list[i], prev, false); prev = list[i]; }
  box.scrollTop = keepScroll ? box.scrollHeight - h0 : box.scrollHeight; box.style.scrollBehavior = ''; if (!keepScroll) { pendNew = 0; stickUntil = Date.now() + 2000; } updDn();
}
async function removeMsgs(key, ids) {
  const arr = await loadChat(key), set = new Set(ids);
  const keep = arr.filter((m) => !set.has(m.id));
  if (keep.length === arr.length) return;
  arr.length = 0; arr.push(...keep); await kvSet('chat:' + key, arr);
  for (const id of set) kvDel('blob:' + id);
  if (S.cur === key) renderMsgs(); updateLast(key); await saveContacts();
}

async function openChat(name) {
  if (!XT11.kidOk(name)) return toast('در حالت کودک این گفتگو بسته است');
  if (S.cur && S.cur !== name) XT2.leaveRoom(S.cur);
  S.cur = name; document.body.classList.add('inroom');
  const g = isGroup(name), c = findC(name);
  $('#empty').hidden = true; $('#room').hidden = false; $('#peerName').textContent = titleOf(name); paintAv($('#peerAv'), name, g); syncSend();
  $('#btnVerify').hidden = g || isBot(name); $('#keyWarn').hidden = true; clearReply(); updStat(); refreshPresence();
  $('#sendForm').hidden = !!(c && (c.left || (c.channel && c.admin !== S.me))); XT2.enterRoom(name);
  await loadChat(name); renderMsgs();
  if (c) { c.unread = 0; await saveContacts(); }
  XT.roomUi(name); XT2.roomUi(name);
  if (!g && !isBot(name)) { try { const p = await getPeer(name); $('#keyWarn').hidden = !p.changed; } catch (e) { toast(e.message); } }
  markRead(name);
}

async function sendMessage(key, body, opts = {}) {
  const c = findC(key);
  if (c && c.left) return toast('از این گروه خارج شده‌اید');
  const to = recipients(key); if (!to.length) return toast('گیرنده‌ای وجود ندارد');
  const peers = [];
  for (const r of to) {
    let p; try { p = await getPeer(r); } catch (e) { toast(r + ': ' + e.message); continue; }
    if (p.changed) { toast('اول کلید جدید ' + r + ' را بپذیرید'); if (!isGroup(key)) return; continue; }
    peers.push(p);
  }
  if (!peers.length) return;
  const id = uid(), ts = Date.now(), full = { ...body, id };
  if (isGroup(key)) full.g = key.slice(2);
  if (replyTo && !opts.noReply) { full.r = replyTo; clearReply(); }
  const m = { id, me: true, t: body.t || '', ts, st: 0 }; if (body.f) m.f = body.f; if (body.gm) m.gm = body.gm; if (body.loc) m.loc = body.loc; if (full.r) m.r = full.r;
  XT2.outFields(key, body, full, m);
  if (opts.blob) await kvSet('blob:' + id, opts.blob);
  if (opts.at) { const ids = []; for (const p of peers) { const mid = isGroup(key) ? id + ':' + p.name : id; ids.push(mid); wsSend({ type: 'msg', to: p.name, id: mid, at: opts.at / 1000, ...(await encryptFor(p, full)) }); } return { id, ids }; }
  await pushMsg(key, m);
  for (const p of peers) wsSend({ type: 'msg', to: p.name, id: isGroup(key) ? id + ':' + p.name : id, ...(await encryptFor(p, full)) });
  return id;
}
async function sendCtl(to, body) {
  try { const p = await getPeer(to); if (p.changed) return; wsSend({ type: 'msg', to, id: uid(), ctl: true, ...(await encryptFor(p, body)) }); } catch {}
}
const sendText = async (text) => { if (XT2.isEditing()) return XT2.commitEdit(text); if (!S.cur || !text.trim()) return null; if (isNotes(S.cur)) return XT2.noteAdd(text.trim()); if (isBot(S.cur)) return XT.botAsk(text.trim()); const lp = await XT2.previewFor(text); const k0 = S.cur, id0 = await sendMessage(k0, { t: text, ...(lp ? { lp } : {}) }); XT2.maybeAI(k0, text); return id0; };
async function sendFile(file, opts = {}) {
  const key = opts.key || S.cur; if (!key) return;
  const c = findC(key); if (c && c.left) return toast('از این گروه خارج شده‌اید');
  let blob = file, name = file.name || 'file', mime = file.type || 'application/octet-stream';
  let kind = opts.kind;
  if (!kind) { const g = mediaKind(name, mime); kind = g.kind; if (g.kind !== 'file') { mime = g.mime; if (!file.type) blob = new Blob([file], { type: mime }); } }
  if (kind === 'image' && mime !== 'image/gif' && mime !== 'image/svg+xml') { try { blob = await shrinkImage(file); mime = 'image/jpeg'; name = name.replace(/\.[^.]+$/, '') + '.jpg'; } catch { if (!opts.kind) kind = 'file'; } }
  if (blob.size > 40 * 1048576) return toast("حداکثر حجم فایل ۴۰ مگابایت است");
  const to = recipients(key); if (!to.length) return;
  toast('در حال ارسال…');
  try {
    const raw = crypto.getRandomValues(new Uint8Array(32)), iv = crypto.getRandomValues(new Uint8Array(12));
    const ak = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, ak, await blob.arrayBuffer()));
    const body = new Uint8Array(12 + ct.length); body.set(iv); body.set(ct, 12);
    const r = await fetch('/api/blob?to=' + encodeURIComponent(to.join(',')), { method: 'POST', headers: { Authorization: 'Bearer ' + S.token, 'Content-Type': 'application/octet-stream' }, body });
    const j = await r.json().catch(() => ({})); if (!r.ok) return toast(j.error || 'ارسال فایل ناموفق بود');
    await sendMessage(key, { t: '', f: { fid: j.id, key: toB64(raw), name, mime, size: blob.size, kind, dur: opts.dur || 0, ...(opts.rd ? { rd: 1 } : {}), ...(opts.vo ? { vo: 1 } : {}) }, ...(opts.fw ? { fw: opts.fw } : {}), ...(opts.sty ? { sty: opts.sty } : {}) }, { blob, noReply: !!opts.fw });
  } catch (e) { toast('ارسال فایل ناموفق بود: ' + (e.message || '')); }
}

/* ----- خواندن‌شدن، حذف، گروه ----- */
async function markRead(key) {
  if (isBot(key)) return;
  const arr = S.chats.get(key) || [], by = new Map();
  for (const m of arr) if (!m.me && !m.sys && m.id && !m.rd) { m.rd = true; const to = isGroup(key) ? m.from : key; if (to) { if (!by.has(to)) by.set(to, []); by.get(to).push(m.id); } }
  if (!by.size) return;
  await kvSet('chat:' + key, arr);
  for (const [to, ids] of by) sendCtl(to, { k: 'read', ids: ids.slice(-100) });
}
async function onControl(d, b) {
  if (b.k === 'alb' || b.k === 'cal') { await XT11.onCtl(d, b); return; }
  if (b.k === 'pt') { XT12.onCtl(d, b); return; }
  if (b.k === 'pz') { XT13.onCtl(d, b); return; }
  if (b.k === 'sy') { XT15.onCtl(d, b); return; }
  if (b.k === 'g2') { XT17.onCtl(d, b); return; }
  if (b.k === 'lv') { XT20.onCtl(d, b); return; }
  if (b.k === 'av') { XT22.onCtl(d, b); return; }
  if (b.k === 'mt') { XT23.onCtl(d, b); return; }
  if (b.k === 'read') { for (const id of (b.ids || []).slice(0, 200)) await setStatus(String(id), 3); }
  else if (b.k === 'del') {
    const key = b.g ? 'g:' + b.g : d.from, arr = await loadChat(key), ids = new Set((b.ids || []).map(String));
    await removeMsgs(key, arr.filter((m) => ids.has(m.id) && !m.me && (m.from || d.from) === d.from).map((m) => m.id));
  } else if (b.k === 'ginfo') {
    const gk = 'g:' + String(b.gid || ''); let c = findC(gk); const admin = String(b.admin || '');
    if (c ? c.admin !== d.from : d.from !== admin) return;
    const members = [...new Set((b.members || []).map((x) => String(x).toLowerCase()))].filter((x) => USERNAME.test(x)).slice(0, 50);
    if (!members.includes(S.me)) { if (c && !c.left) { c.left = true; await saveContacts(); pushMsg(gk, { id: '', me: false, sys: true, t: '⛔ شما از گروه حذف شدید', ts: Date.now() }); } return; }
    const isNew = !c;
    if (!c) { c = { name: gk, group: true, last: '', ts: Date.now(), unread: 0 }; S.contacts.push(c); }
    c.title = String(b.name || 'گروه').slice(0, 40); c.channel = !!b.ch; c.members = members; c.admin = admin; c.left = false;
    await saveContacts(); pushMsg(gk, { id: '', me: false, sys: true, t: isNew ? '👥 گروه «' + c.title + '» ساخته شد' : '👥 اعضای گروه به‌روز شد', ts: Date.now() });
    if (S.cur === gk) openChat(gk);
  } else if (b.k === 'react') {
    const key = b.g ? 'g:' + b.g : d.from, c = findC(key);
    if (b.g && !(c && c.members.includes(d.from))) return;
    await setRx(key, String(b.id || ''), d.from, String(b.e || '').slice(0, 8));
  } else if (b.k === 'edit' || b.k === 'vote' || b.k === 'pin' || b.k === 'ttl' || b.k === 'wt' || b.k === 'wb') { await XT2.onCtl(d, b);
  } else if (b.k === 'nf') { XT6.onCtl(d, b);
  } else if (b.k === 'ch') { XT7.chCtl(d, b);
  } else if (b.k === 'mf') { XT8.onCtl(d, b);
  } else if (b.k === 'pg') { XT9.recv(d, b);
  } else if (b.k === 'story' || b.k === 'sdel' || b.k === 'sview') { await XT5.onCtl(d, b);
  } else if (b.k === 'cs' || b.k === 'mu') { await XT3.onCtl(d, b);
  } else if (b.k === 'gmv' || b.k === 'loc') { await XT.onCtl(d, b);
  } else if (b.k === 'gleave') {
    const gk = 'g:' + String(b.gid || ''), c = findC(gk);
    if (c && c.members.includes(d.from)) { c.members = c.members.filter((x) => x !== d.from); await saveContacts(); pushMsg(gk, { id: '', me: false, sys: true, t: d.from + ' از گروه خارج شد', ts: Date.now() }); if (S.cur === gk) updStat(); }
  }
}
async function setRx(key, id, user, e) {
  const arr = await loadChat(key), m = arr.find((x) => x.id === id); if (!m) return;
  m.rx = m.rx || {}; if (e) m.rx[user] = e; else delete m.rx[user];
  await kvSet('chat:' + key, arr);
  if (S.cur === key) { const el = document.querySelector('.msg[data-id="' + CSS.escape(id) + '"]'); if (el) el.replaceWith(msgEl(m, arr[arr.indexOf(m) - 1])); }
}
function react(m, e) {
  const key = S.cur, ne = m.rx && m.rx[S.me] === e ? '' : e;
  setRx(key, m.id, S.me, ne); recipients(key).forEach((r) => sendCtl(r, { k: 'react', id: m.id, e: ne, ...(isGroup(key) ? { g: key.slice(2) } : {}) }));
}
let replyTo = null;
function setReply(m) { replyTo = { id: m.id, who: m.me ? S.me : m.from || S.cur, t: sumOf(m).slice(0, 80) }; $('#replyBar').hidden = false; $('#replyTxt').textContent = replyTo.who + ': ' + replyTo.t; $('#msgIn').focus(); }
function clearReply() { XT2.cancelEdit(); replyTo = null; const b = $('#replyBar'); if (b) b.hidden = true; }
function scrollToMsg(id) {
  const el = document.querySelector('.msg[data-id="' + CSS.escape(id) + '"]'); if (!el) return toast('پیام اصلی پیدا نشد');
  el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1600);
}
function broadcastGroup(c) { c.members.filter((m) => m !== S.me).forEach((m) => sendCtl(m, { k: 'ginfo', gid: c.name.slice(2), name: c.title, members: c.members, admin: c.admin, ch: c.channel ? 1 : 0 })); }
async function createGroup() {
  const name = await ask('گروه جدید', { input: true, placeholder: 'نام گروه' }); if (!name) return;
  const list = await ask('اعضا', { input: true, msg: 'نام کاربری اعضا را با کاما جدا کنید (مثلاً ali,sara)', placeholder: 'ali,sara' }); if (!list) return;
  const names = [...new Set(list.toLowerCase().split(/[,،\s]+/).filter(Boolean))].filter((x) => x !== S.me);
  if (!names.length || names.length > 30) return toast('حداقل یک عضو لازم است');
  for (const n of names) { try { await getPeer(n); } catch { return toast('کاربر «' + n + '» پیدا نشد'); } }
  const gid = uid().replace(/-/g, '').slice(0, 12), c = { name: 'g:' + gid, group: true, title: name.slice(0, 40), members: [S.me, ...names], admin: S.me, last: '', ts: Date.now(), unread: 0 };
  S.contacts.push(c); await saveContacts(); broadcastGroup(c);
  await pushMsg(c.name, { id: '', me: false, sys: true, t: '👥 گروه «' + c.title + '» ساخته شد', ts: Date.now() });
  openChat(c.name);
}
function openSheet(title, items) {
  $('#sheetTitle').textContent = title; const box = $('#sheetBtns'); box.textContent = ''; let host = box;
  items.forEach((it) => {
    if (it.emojis) { const row = document.createElement('div'); row.className = 'emrow'; it.emojis.forEach((e) => { const b = document.createElement('button'); b.textContent = e; b.onclick = () => { $('#sheet').hidden = true; it.fn(e); }; row.append(b); }); host.append(row); return; }
    if (it.head && it.acc) { // سرفصل کشویی: با لمس، زیرمنوها زیر همین سرفصل باز و بسته می‌شوند
      const h = document.createElement('button'); h.className = 'accH'; h.type = 'button'; const arr = document.createElement('span'); arr.textContent = '▾'; const tt = document.createElement('b'); tt.textContent = it.head; h.append(tt, arr);
      const body = document.createElement('div'); body.className = 'accB'; body.hidden = true;
      h.onclick = () => { body.hidden = !body.hidden; arr.textContent = body.hidden ? '▾' : '▴'; h.classList.toggle('open', !body.hidden); };
      box.append(h, body); host = body; return;
    }
    if (it.head) { const h = document.createElement('div'); h.className = 'shead'; h.textContent = it.head; host = box; box.append(h); return; }
    const b = document.createElement('button'); b.textContent = it.label.replace(/^[^\p{L}\p{N}]+/u, ''); if (it.danger) b.className = 'danger'; b.onclick = () => { $('#sheet').hidden = true; it.fn(); }; host.append(b); });
  const x = document.createElement('button'); x.textContent = 'بستن'; x.style.textAlign = 'center'; x.onclick = () => ($('#sheet').hidden = true); box.append(x);
  $('#sheet').hidden = false;
}
function msgMenu(m) {
  const key = S.cur, items = [{ emojis: ['👍', '❤️', '😂', '😮', '😢', '🙏'], fn: (e) => react(m, e) }, { label: '↩️ پاسخ', fn: () => setReply(m) }];
  if (m.t) items.push({ label: '📋 کپی متن', fn: () => { (navigator.clipboard ? navigator.clipboard.writeText(m.t) : Promise.reject()).then(() => toast('کپی شد'), () => toast('کپی ممکن نشد')); } });
  if (m.f && window.AndroidApp && AndroidApp.openFile) items.push({ label: '↗️ باز کردن با برنامه دیگر', fn: async () => { try { await openExternal(await loadFile(m), m.f.name); } catch { toast('فایل در دسترس نیست'); } } });
  if (m.f) items.push({ label: '💾 ذخیره فایل', fn: async () => { try { await saveBlob(await loadFile(m), m.f.name); } catch { toast('فایل در دسترس نیست'); } } });
  XT.menuItems(m, items); XT2.menuItems(m, items); XT11.menuItems(m, items); XTS.menuItems(m, items); XT13.menuItems(m, items); XT15.menuItems(m, items);
  items.push({ label: '🗑️ حذف برای من', fn: () => removeMsgs(key, [m.id]) });
  if (m.me) items.push({ label: '🗑️ حذف برای همه', danger: true, fn: async () => {
    if (!(await ask('حذف برای همه', { msg: 'این پیام از دستگاه گیرنده‌ها هم پاک می‌شود.', ok: 'حذف' }))) return;
    await removeMsgs(key, [m.id]); recipients(key).forEach((r) => sendCtl(r, { k: 'del', ids: [m.id], ...(isGroup(key) ? { g: key.slice(2) } : {}) }));
  } });
  openSheet(m.f ? (m.f.kind === 'image' ? 'عکس' : m.f.kind === 'voice' ? 'پیام صوتی' : m.f.name) : 'پیام', items);
}
async function exportChat(key) {
  const arr = await loadChat(key), kinds = { image: 'عکس', voice: 'پیام صوتی', file: 'فایل', audio: 'صوت', video: 'ویدیو' };
  const lines = arr.map((m) => `[${new Date(m.ts).toLocaleString(LOC())}] ${m.sys ? '—' : m.me ? S.me : m.from || key}: ${m.f ? '[' + kinds[m.f.kind] + ': ' + m.f.name + ']' + (m.t ? ' ' : '') : ''}${m.t || ''}`);
  await saveBlob(new Blob(['\ufeff' + lines.join('\n')], { type: 'text/plain;charset=utf-8' }), 'chat-' + titleOf(key).replace(/[^\w.-]+/g, '_') + '.txt');
}
function roomMenu() {
  const key = S.cur; if (!key) return; const c = findC(key), items = [{ label: '📤 خروجی متنی از چت', fn: () => exportChat(key) }];
  if (isGroup(key) && c) {
    items.push({ label: '👥 اعضای گروه', fn: () => ask('اعضای گروه', { msg: c.members.map((x) => x + (x === c.admin ? ' (مدیر)' : '')).join('\n'), ok: 'باشه' }) });
    if (c.admin === S.me && !c.left) items.push({ label: '➕ افزودن عضو', fn: async () => {
      const n = await ask('افزودن عضو', { input: true, placeholder: 'نام کاربری' }); if (!n) return; const u = n.toLowerCase();
      if (c.members.includes(u)) return toast('قبلاً عضو است');
      try { await getPeer(u); } catch { return toast('کاربر پیدا نشد'); }
      c.members.push(u); await saveContacts(); broadcastGroup(c); updStat();
      pushMsg(key, { id: '', me: false, sys: true, t: u + ' به گروه اضافه شد', ts: Date.now() });
    } });
    if (!c.left) items.push({ label: '🚪 ترک گروه', danger: true, fn: async () => {
      if (!(await ask('ترک گروه', { msg: 'از این گروه خارج می‌شوید؟', ok: 'ترک' }))) return;
      recipients(key).forEach((r) => sendCtl(r, { k: 'gleave', gid: key.slice(2) })); c.left = true; await saveContacts(); openChat(key);
    } });
  }
  items.push({ label: '🧹 پاک کردن تاریخچه (فقط روی این گوشی)', danger: true, fn: async () => {
    if (!(await ask('پاک کردن تاریخچه', { msg: 'همه پیام‌های این گفتگو از این دستگاه پاک می‌شود.', ok: 'پاک کن' }))) return;
    const arr = await loadChat(key); await removeMsgs(key, arr.map((m) => m.id).filter(Boolean)); arr.length = 0; await kvSet('chat:' + key, arr); renderMsgs(); updateLast(key);
  } });
  XT2.roomItems(key, items); items.unshift(...XT11.roomItems(key));
  openSheet(titleOf(key), items);
}
function ask(title, o = {}) {
  return new Promise((res) => {
    $('#askTitle').textContent = title; $('#askMsg').textContent = o.msg || ''; $('#askMsg').hidden = !o.msg;
    const i = $('#askIn'); i.hidden = !o.input; i.type = o.password ? 'password' : 'text'; i.value = ''; i.placeholder = o.placeholder || ''; $('#askYes').textContent = o.ok || 'تأیید'; $('#ask').hidden = false;
    if (o.input) i.focus();
    const done = (v) => { $('#ask').hidden = true; $('#askYes').onclick = $('#askNo').onclick = null; res(v); };
    $('#askYes').onclick = () => done(o.input ? i.value.trim() : true); $('#askNo').onclick = () => done(o.input ? null : false);
  });
}


/* ---------- نگه‌داشتن انگشت روی یک ردیف: منوی حذف و ... ---------- */
function onLong(elm, fn) {
  let tm = 0, fired = false, x0 = 0, y0 = 0;
  const cancel = () => { clearTimeout(tm); tm = 0; };
  elm.addEventListener('touchstart', (e) => { fired = false; const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; cancel(); tm = setTimeout(() => { fired = true; if (navigator.vibrate) try { navigator.vibrate(15); } catch {} fn(); }, 520); }, { passive: true });
  elm.addEventListener('touchmove', (e) => { const t = e.touches[0]; if (Math.abs(t.clientX - x0) + Math.abs(t.clientY - y0) > 10) cancel(); }, { passive: true });
  ['touchend', 'touchcancel'].forEach((ev) => elm.addEventListener(ev, cancel, { passive: true }));
  elm.addEventListener('click', (e) => { if (fired) { e.stopImmediatePropagation(); e.preventDefault(); fired = false; } }, true);
  elm.addEventListener('contextmenu', (e) => { e.preventDefault(); cancel(); fn(); });
}
async function deleteConv(key) {
  const c = findC(key), notes = key === 'b:notes';
  const ok = await ask('حذف گفتگو با «' + titleOf(key) + '»؟', { msg: notes ? 'همهٔ یادداشت‌ها برای همیشه پاک می‌شوند.' : isGroup(key) ? 'کل پیام‌های این گروه فقط از این گوشی پاک می‌شود و از فهرست برداشته می‌شود. (با پیام جدید دوباره ظاهر می‌شود.)' : 'کل پیام‌ها فقط از این گوشی پاک می‌شود؛ طرف مقابل چیزی از دست نمی‌دهد.', ok: 'حذف' });
  if (!ok) return;
  if (S.cur === key) $('#btnBack').click();
  const arr = await loadChat(key); for (const m of arr) if (m.id) kvDel('blob:' + m.id);
  await kvDel('chat:' + key); S.chats.delete(key); S.contacts = S.contacts.filter((x) => x.name !== key); await saveContacts(); renderContacts(); toast('گفتگو حذف شد');
  void c;
}
function rowMenu(key) {
  const c = findC(key); if (!c) return;
  openSheet(titleOf(key), [...XT2.rowItems(key), { label: '🗑️ حذف کل گفتگو', danger: true, fn: () => deleteConv(key) }]);
}
async function deleteCallEntry(e) {
  if (!(await ask('حذف این تماس از تاریخچه؟', { ok: 'حذف' }))) return;
  S.calls = S.calls.filter((x) => x !== e); await kvSet('calls', S.calls); renderCalls();
}
/* ----- تاریخچه تماس‌ها ----- */
async function logCall(e) { S.calls.unshift(e); S.calls = S.calls.slice(0, 200); await kvSet('calls', S.calls); renderCalls(); }
function renderCalls() {
  const ul = $('#callsList'); ul.textContent = '';
  if (!S.calls.length) { const li = document.createElement('li'); li.className = 'none'; li.textContent = 'هنوز تماسی نیست'; ul.append(li); return; }
  const st = { done: '', noans: 'بی‌پاسخ', missed: 'از دست رفته', rejected: 'رد شد', busy: 'مشغول بود', nomedia: 'بدون اجازهٔ میکروفون', failed: 'برقرار نشد', cancel: 'لغو شد' };
  const ico = (n) => '<svg class="i"><use href="#i-' + n + '"/></svg>';
  S.calls.forEach((e) => {
    const li = document.createElement('li'); const bad = e.status !== 'done';
    const ci = document.createElement('div'); ci.className = 'ci';
    const b = document.createElement('b'); b.textContent = titleOf(e.peer); if (!isGroup(e.peer)) b.style.direction = 'ltr'; if (e.status === 'missed') b.style.color = 'var(--red)';
    const s = document.createElement('small'); s.textContent = (e.dir === 'in' ? '↙ ' : '↗ ') + (e.video ? 'تصویری · ' : 'صوتی · ') + fmtDate(e.ts) + (e.dur ? ' · ' + Math.floor(e.dur / 60) + ':' + String(e.dur % 60).padStart(2, '0') : '') + (bad && st[e.status] ? ' · ' + st[e.status] : '');
    ci.append(b, s);
    const v = document.createElement('button'); v.className = 'icon'; v.innerHTML = ico('phone'); v.title = 'تماس صوتی'; v.onclick = (ev) => { ev.stopPropagation(); openChat(e.peer).then(() => startCall(false)); };
    const w = document.createElement('button'); w.className = 'icon'; w.innerHTML = ico('video'); w.title = 'تماس تصویری'; w.onclick = (ev) => { ev.stopPropagation(); openChat(e.peer).then(() => startCall(true)); };
    li.append(avEl(e.peer, isGroup(e.peer)), ci, v, w); li.onclick = () => openChat(e.peer); onLong(li, () => openSheet(titleOf(e.peer), [{ label: '🗑️ حذف این تماس از تاریخچه', danger: true, fn: () => deleteCallEntry(e) }, { label: '🗑️ پاک کردن کل تاریخچه تماس‌ها', danger: true, fn: async () => { if (await ask('کل تاریخچهٔ تماس‌ها پاک شود؟', { ok: 'پاک کن' })) { S.calls = []; await kvSet('calls', S.calls); renderCalls(); } } }])); ul.append(li);
  });
}
function showTab(t) {
  const calls = t === 'calls'; $('#tabChats').className = calls ? '' : 'on'; $('#tabCalls').className = calls ? 'on' : '';
  $('#contacts').hidden = calls; $('#storyBar').hidden = calls; $('#addForm').hidden = calls; $('#btnGroup').hidden = calls; $('#callsList').hidden = !calls; if (calls) renderCalls();
}

/* ----- پیام صوتی ----- */
let rec = null;
async function startRec() {
  if (rec || !S.cur) return; let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return toast('دسترسی به میکروفون داده نشد'); }
  const mt = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
  let mr; try { mr = new MediaRecorder(stream, mt ? { mimeType: mt } : {}); } catch { stream.getTracks().forEach((t) => t.stop()); return toast('ضبط صدا در این دستگاه ممکن نیست'); }
  const r = rec = { mr, stream, chunks: [], t0: Date.now(), cancel: false, key: S.cur, mt: mr.mimeType || mt };
  mr.ondataavailable = (e) => e.data && e.data.size && r.chunks.push(e.data);
  mr.onstop = () => {
    stream.getTracks().forEach((t) => t.stop()); clearInterval(r.tm); rec = null; $('#recBar').hidden = true; $('#sendForm').hidden = false;
    const dur = Math.round((Date.now() - r.t0) / 1000);
    if (r.cancel || !r.chunks.length || dur < 1) return;
    const type = (r.mt || 'audio/webm').split(';')[0];
    sendFile(new File([new Blob(r.chunks, { type })], 'voice-' + Date.now() + (type.includes('mp4') ? '.m4a' : '.webm'), { type }), { kind: 'voice', dur, key: r.key });
  };
  mr.start(); $('#sendForm').hidden = true; $('#recBar').hidden = false;
  r.tm = setInterval(() => { const s = Math.floor((Date.now() - r.t0) / 1000); $('#recTime').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); if (s >= 300) stopRec(false); }, 300);
}
function stopRec(cancel) { if (!rec) return; rec.cancel = !!cancel; try { rec.mr.stop(); } catch {} }

/* ---------- اعلان و Push ---------- */
async function notify(title, opts) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try { const reg = await navigator.serviceWorker.ready; await reg.showNotification(title, { icon: '/icon-192.png', badge: '/icon-192.png', ...opts, ...(opts && opts.body ? { body: T(opts.body) } : {}) }); } catch { try { new Notification(title, opts); } catch {} }
}
const b64u = (k) => { const p = '='.repeat((4 - (k.length % 4)) % 4); return Uint8Array.from(atob((k + p).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)); };
async function setupPush(manual) {
  const btn = $('#btnNotif');
  if (window.AndroidApp) { btn.hidden = true; $('#btnTest').hidden = true; return true; } // اپ اندروید خودش اعلان تماس را مدیریت می‌کند
  const set = (ok, why) => { btn.hidden = ok; if (!ok) { btn.textContent = '🔔 ' + why + ' — لمس کن'; if (manual) toast(why); } return ok; };
  if (!('Notification' in window)) return set(false, 'اعلان در این مرورگر پشتیبانی نمی‌شود');
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return set(false, 'Push در این مرورگر پشتیبانی نمی‌شود');
  if (Notification.permission === 'denied') return set(false, 'اعلان مسدود است؛ از تنظیمات گوشی (Notifications) روشنش کن');
  if (Notification.permission !== 'granted') return set(false, 'اجازه اعلان داده نشده');
  try {
    const reg = await navigator.serviceWorker.ready;
    const { key } = await api('/api/push/key');
    let sub = await reg.pushManager.getSubscription();
    if (sub) {  // a subscription made for another server key (e.g. after moving the server) must be renewed
      const cur = sub.options && sub.options.applicationServerKey;
      const curKey = cur ? btoa(String.fromCharCode(...new Uint8Array(cur))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : '';
      if (curKey !== key) { await sub.unsubscribe().catch(() => {}); sub = null; }
    }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(key) });
    await api('/api/push/subscribe', { subscription: sub.toJSON() });
    if (manual) toast('اعلان تماس و پیام فعال شد ✓');
    return set(true);
  } catch (e) { console.warn('push', e); return set(false, 'ثبت Push ناموفق: ' + (e.name || '') + ' ' + (e.message || '')); }
}
async function dropPush() {
  try { const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription(); if (sub) { await api('/api/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); } } catch {}
}
$('#btnNotif').onclick = async () => {
  toast('نسخه ۴ · وضعیت اجازه اعلان: ' + (('Notification' in window) ? Notification.permission : 'پشتیبانی نمی‌شود'));
  if ('Notification' in window && Notification.permission === 'default') {
    await Promise.race([Notification.requestPermission().catch(() => {}), sleep(10000)]);
    toast('بعد از درخواست، اجازه: ' + Notification.permission);
    await sleep(1500);
  }
  await setupPush(true);
};

$('#btnTest').onclick = async () => {
  toast('۱) الان یک اعلان محلی می‌آید. ۲) بعد ۱۰ ثانیه Push واقعی می‌آید: اپ را کامل ببند و صفحه را قفل کن', );
  try {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification('آزمایش محلی ✓', { body: 'اگر این را می‌بینی، نمایش اعلان روی گوشی کار می‌کند', icon: '/icon-192.png', tag: 'local-test' });
  } catch (e) { toast('اعلان محلی ناموفق: ' + (e.name || '') + ' ' + (e.message || '')); }
  api('/api/push/test', {}).catch((e) => toast('Push آزمایشی ناموفق: ' + e.message));
};

/* ---------- WebSocket ---------- */
function setConn(ok) { setTimeout(() => { try { callStatus(); } catch {} }, 50); const e = document.querySelector('.me small'); if (e) e.textContent = '🔒 رمزنگاری سرتاسری · ' + (ok ? '🟢 متصل' : '🔴 قطع'); }
function wsSend(o) { if (S.ws && S.ws.readyState === 1) { S.ws.send(JSON.stringify(o)); return true; } if (o.type === 'msg') { S.outbox.push(o); kvSet('outbox', S.outbox.slice(-200)).catch(() => {}); } return false; }
function connect() {
  if (!S.token) return;
  const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
  S.ws = ws;
  ws.onopen = () => ws.send(JSON.stringify({ type: 'auth', token: S.token, web: true }));
  ws.onmessage = (e) => onWs(JSON.parse(e.data)).catch((x) => console.warn(x));
  ws.onclose = () => { setConn(false); if (S.ws !== ws || !S.token) return; setTimeout(connect, Math.min(15000, 1000 * 2 ** S.wsTry++)); $('#peerStat').textContent = 'در حال اتصال مجدد…'; };
}
/* بازگشت از پس‌زمینه: اتصال را فوراً بررسی و در صورت مرده‌بودن دوباره وصل کن (سوکت بعد از Doze/پس‌زمینه گاهی بی‌صدا می‌میرد) */
let wsPongAt = 0, wsChk = 0;
function wsCheck() {
  if (!S.token) return; clearTimeout(wsChk);
  const w = S.ws;
  if (!w || w.readyState > 1) { S.wsTry = 0; connect(); return; }
  if (w.readyState === 0) return;
  const t0 = Date.now(); try { w.send(JSON.stringify({ type: 'ping' })); } catch { try { w.close(); } catch {} S.wsTry = 0; connect(); return; }
  wsChk = setTimeout(() => { if (wsPongAt < t0) { try { w.onclose = null; w.close(); } catch {} setConn(false); S.wsTry = 0; connect(); } }, 4000);
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') wsCheck(); });
window.addEventListener('pageshow', wsCheck); window.addEventListener('focus', wsCheck); window.addEventListener('online', () => setTimeout(wsCheck, 300));
window.wsCheck = wsCheck;
/* صفحه‌ای که روزها در پس‌زمینه مانده کد قدیمی دارد؛ با تغییر نسخهٔ سرور، در زمان بیکاری خودکار تازه می‌شود */
let BUILD0 = null;
async function buildCheck() {
  try {
    const j = await (await fetch('/api/build', { cache: 'no-store' })).json();
    if (BUILD0 === null) { BUILD0 = j.build; window.BUILD = j.build; return; }
    if (j.build && j.build !== '0' && j.build !== BUILD0 && !call && !pendingInv && !g && !(typeof rec !== 'undefined' && rec)) { try { clog('auto-reload', BUILD0 + '→' + j.build); } catch {} location.reload(); }
  } catch {}
}
buildCheck(); setInterval(buildCheck, 5 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(buildCheck, 500); });
setInterval(() => { if (document.visibilityState === 'visible') wsCheck(); }, 30000);
async function onWs(d) {
  if (d.type === 'pong') { wsPongAt = Date.now(); return; }
  switch (d.type) {
    case 'ready': setConn(true); S.wsTry = 0; setTimeout(() => flushCallNotes().catch(() => {}), 1500); { const q = S.outbox.splice(0); kvSet('outbox', []).catch(() => {}); q.forEach((o) => wsSend(o)); } if (S.cur) updStat(); wsSend({ type: 'prefs', hide: S.hide }); refreshPresence(); break;
    case 'auth_failed': logout(true); break;
    case 'sent': setStatus(d.id, 1); break;
    case 'sched_ok': case 'sched_err': case 'sched_deleted': case 'sched_info': XT7.onWs(d); break;
    case 'sched_sent': break;
    case 'delivered': setStatus(d.id, 2); break;
    case 'missed': {
      wsSend({ type: 'ack', id: d.id });
      if (S.calls.some((x) => x.mid === d.id)) break;
      await logCall({ mid: d.id, peer: d.from, dir: 'in', status: 'missed', video: false, ts: Math.round(d.ts * 1000) });
      await pushMsg(d.from, { id: '', me: false, sys: true, t: '📵 تماس بی‌پاسخ', ts: Math.round(d.ts * 1000) });
      break;
    }
    case 'no_such_user': toast('کاربر پیدا نشد'); break;
    case 'calling': if (call && call.peer === d.to && call.role === 'caller') { call.ack = true; if (call.ph !== 'ringing' && call.ph !== 'connecting') call.ph = 'calling'; callStatus(); } break;
    case 'unavailable': if (call && call.peer === d.to) endCall(d.seen ? 'در دسترس نیست؛ اپ چت او بسته است یا از سرور قطع است (آخرین حضور: ' + lastSeenText(d.seen * 1000) + ')' : 'در دسترس نیست؛ اپ چت او بسته است یا از سرور قطع است', true); else if (g && g.members.includes(d.to)) toast(d.to + ' آنلاین نیست'); break;
    case 'msg': await onMsg(d); break;
    case 'bot': XT.onBot(d); break;
    case 'signal': await onSignal(d); break;
    case 'typing': onTyping(d); break;
    case 'presence': Object.assign(S.pres, d.data || {}); if (S.cur && !isGroup(S.cur)) { if (!(d.data || {})[S.cur]) delete S.pres[S.cur]; updStat(); } renderProf(); break;
  }
}
async function decryptWithRetry(from, d) {
  let p = await getPeer(from);
  try { return await decryptFrom(p, d); } catch { p = await getPeer(from, true); return await decryptFrom(p, d); }
}
async function onMsg(d) {
  let body;
  try { body = await decryptWithRetry(d.from, d); } catch { body = { t: '⚠️ پیام قابل رمزگشایی نبود (کلید عوض شده است)' }; }
  if (body.k) { await onControl(d, body).catch((x) => console.warn(x)); wsSend({ type: 'ack', id: d.id }); return; }
  let key = d.from;
  if (body.g) { key = 'g:' + body.g; const c = findC(key); if (!c || !c.members.includes(d.from)) { wsSend({ type: 'ack', id: d.id }); return; } }
  const m = { id: String(body.id || logical(d.id)).slice(0, 64), me: false, t: String(body.t || ''), ts: Math.round(d.ts * 1000) || Date.now(), from: d.from };
  if (body.r && typeof body.r === 'object') m.r = { id: String(body.r.id || '').slice(0, 64), who: String(body.r.who || '').slice(0, 30), t: String(body.r.t || '').slice(0, 100) };
  const f = body.f;
  if (f && typeof f === 'object') m.f = { fid: String(f.fid || ''), key: String(f.key || ''), name: String(f.name || 'file').slice(0, 120), mime: String(f.mime || ''), size: +f.size || 0, kind: ['image', 'voice', 'file', 'audio', 'video', 'sticker'].includes(f.kind) ? f.kind : 'file', dur: +f.dur || 0, rd: f.kind === 'video' && !!f.rd, vo: f.kind === 'image' && !!f.vo };
  if (body.gm && body.gm.type && XT.validGame(body.gm.type)) m.gm = { type: String(body.gm.type), s: XT.initGame(body.gm.type, body.gm.s) };
  if (body.loc && typeof body.loc === 'object') m.loc = XT.cleanLoc(body.loc);
  if (!XT2.inFields(body, m, key, d)) { wsSend({ type: 'ack', id: d.id }); return; }
  const fresh = await pushMsg(key, m);
  wsSend({ type: 'ack', id: d.id });
  if (!fresh) return;
  XT11.autoTr(key, m);
  if (m.f && ['image', 'voice', 'sticker'].includes(m.f.kind)) loadFile(m).catch(() => {});
  if (document.visibilityState !== 'visible' && !XT2.isMuted(key) && XT11.kidOk(key)) notify(titleOf(key), { body: m.mn ? 'شما را منشن کرد 🔒' : 'پیام جدید 🔒', tag: 'msg-' + key });
  else if (S.cur === key) markRead(key);
}

/* ---------- در حال تایپ و آخرین بازدید ---------- */
const faN = (n) => Number(n).toLocaleString(LOC());
function lastSeenText(ts, short) {
  const now = Date.now(), diff = Math.max(0, Math.floor((now - ts) / 1000)), d = new Date(ts);
  let rel = '';
  if (diff < 45) rel = 'چند لحظه پیش';
  else if (diff < 3600) rel = faN(Math.floor(diff / 60)) + ' دقیقه پیش';
  else if (diff < 6 * 3600) { const hh = Math.floor(diff / 3600), mm = Math.floor((diff % 3600) / 60); rel = faN(hh) + ' ساعت' + (mm ? ' و ' + faN(mm) + ' دقیقه' : '') + ' پیش'; }
  const day = dayKey(ts) === dayKey(now) ? 'امروز' : dayKey(ts) === dayKey(now - 864e5) ? 'دیروز' : d.toLocaleDateString(LOC(), { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
  const exact = day + ' ساعت ' + fmtTime(ts);
  return short ? exact : exact + (rel ? ' — ' + rel : '');
}
function presText(key, short) {
  const i = S.pres[key];
  if (S.hide) return 'برای دیدن وضعیت دیگران، وضعیت خودت را هم نمایان کن';
  if (i && i.o) return '🟢 آنلاین';
  if (i && i.h) return '🔒 وضعیت بازدید را پنهان کرده';
  if (i && i.t) return 'آخرین بازدید ' + lastSeenText(Math.round(i.t * 1000), short);
  return 'آخرین بازدید: نامشخص';
}
function statusText(key) {
  if (isNotes(key)) return 'فقط روی همین دستگاه می‌ماند'; if (isBot(key)) return 'آب‌وهوا و نتیجهٔ فوتبال';
  if (isGroup(key)) { const c = findC(key); return c ? c.members.join('، ') : ''; }
  return presText(key, true);
}
function updStat() { if (S.cur && !typingT) $('#peerStat').textContent = statusText(S.cur); }
let typingT = null, lastTypingSent = 0, presTimer = null;
function refreshPresence() {
  clearInterval(presTimer);
  if (!S.cur || isGroup(S.cur) || isBot(S.cur) || S.hide) return;
  wsSend({ type: 'presence', users: [S.cur] });
  presTimer = setInterval(() => { if (S.cur && !isGroup(S.cur) && document.visibilityState === 'visible') wsSend({ type: 'presence', users: [S.cur] }); }, 25000);
}
function sendTyping() {
  if (!S.cur || S.hide || Date.now() - lastTypingSent < 3000) return; lastTypingSent = Date.now();
  const g = isGroup(S.cur);
  recipients(S.cur).forEach((r) => wsSend({ type: 'typing', to: r, ...(g ? { g: S.cur.slice(2) } : {}) }));
}
function onTyping(d) {
  const key = d.g ? 'g:' + d.g : d.from; if (S.cur !== key) return;
  $('#peerStat').textContent = (d.g ? d.from + ' ' : '') + 'در حال تایپ…';
  clearTimeout(typingT); typingT = setTimeout(() => { typingT = null; updStat(); }, 4500);
}

/* ---------- جست‌وجو در همه پیام‌ها ---------- */
let searchSeq = 0;
async function doSearch() {
  const q = $('#searchIn').value.trim().toLowerCase(), seq = ++searchSeq, box = $('#searchRes');
  box.hidden = !q; $('#contacts').hidden = !!q; if (!q) return; box.textContent = '';
  const hits = [];
  for (const c of S.contacts) {
    if (seq !== searchSeq) return;
    if ((c.title || c.name).toLowerCase().includes(q)) hits.push({ key: c.name, head: c.title || c.name, line: 'گفتگو' });
    const arr = await loadChat(c.name);
    for (let i = arr.length - 1; i >= 0 && hits.length < 60; i--) { const m = arr[i], t = ((m.t || '') + ' ' + (m.f ? m.f.name : '')).toLowerCase(); if (t.includes(q)) hits.push({ key: c.name, id: m.id, head: c.title || c.name, line: sumOf(m).slice(0, 70), ts: m.ts }); }
  }
  if (seq !== searchSeq) return;
  if (!hits.length) { const li = document.createElement('li'); li.className = 'none'; li.textContent = 'نتیجه‌ای پیدا نشد'; box.append(li); return; }
  hits.forEach((h) => {
    const li = document.createElement('li'); const ci = document.createElement('div'); ci.className = 'ci';
    const b = document.createElement('b'); b.textContent = h.head; const sm = document.createElement('small'); sm.textContent = h.line + (h.ts ? ' · ' + fmtDate(h.ts) : ''); ci.append(b, sm); li.append(avEl(h.head, isGroup(h.key)), ci);
    li.onclick = async () => { $('#searchIn').value = ''; await doSearch(); await openChat(h.key); if (h.id) setTimeout(() => scrollToMsg(h.id), 150); };
    box.append(li);
  });
}

/* ---------- پشتیبان‌گیری و بازیابی (رمزشده با رمز خودت) ---------- */
const MAGIC = enc.encode('PCB1');
async function backupKey(pass, salt) {
  const k = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 200000 }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function buildBackup(pass) {
  const chats = {}; for (const c of S.contacts) chats[c.name] = await loadChat(c.name);
  const files = {}; let total = 0;
  outer: for (const arr of Object.values(chats)) for (const m of arr) if (m.f && m.id) {
    const b = await kvGet('blob:' + m.id); if (!b || total + b.size > 12 * 1048576) continue;
    total += b.size; files[m.id] = { type: b.type, d: toB64(await b.arrayBuffer()) };
  }
  const obj = { v: 1, me: S.me, ts: Date.now(), contacts: S.contacts, calls: S.calls, chats, files };
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await backupKey(pass, salt), enc.encode(JSON.stringify(obj))));
  const out = new Uint8Array(4 + 16 + 12 + ct.length); out.set(MAGIC); out.set(salt, 4); out.set(iv, 20); out.set(ct, 32);
  return { bytes: out, nFiles: Object.keys(files).length };
}
async function restoreBackup(bytes, pass) {
  bytes = new Uint8Array(bytes);
  if (bytes.length < 40 || dec.decode(bytes.subarray(0, 4)) !== 'PCB1') throw new Error('فایل پشتیبان معتبر نیست');
  let obj;
  try { obj = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(20, 32) }, await backupKey(pass, bytes.subarray(4, 20)), bytes.subarray(32)))); }
  catch { throw new Error('رمز اشتباه است یا فایل خراب است'); }
  if (obj.me !== S.me) throw new Error('این پشتیبان برای کاربر «' + obj.me + '» است');
  let added = 0;
  for (const c of obj.contacts || []) if (!findC(c.name)) S.contacts.push(c); else if (c.ts > findC(c.name).ts) { const x = findC(c.name); x.last = c.last; x.ts = c.ts; }
  for (const [key, msgs] of Object.entries(obj.chats || {})) {
    const arr = await loadChat(key), have = new Set(arr.filter((m) => m.id).map((m) => m.id)), haveSys = new Set(arr.filter((m) => !m.id).map((m) => m.ts + m.t));
    for (const m of msgs) { if (m.id ? have.has(m.id) : haveSys.has(m.ts + m.t)) continue; arr.push(m); added++; }
    arr.sort((a, b) => a.ts - b.ts); await kvSet('chat:' + key, arr);
  }
  const mids = new Set(S.calls.map((x) => x.mid || x.ts + x.peer));
  for (const e of obj.calls || []) if (!mids.has(e.mid || e.ts + e.peer)) S.calls.push(e);
  S.calls.sort((a, b) => b.ts - a.ts); await kvSet('calls', S.calls);
  for (const [id, f] of Object.entries(obj.files || {})) if (!(await kvGet('blob:' + id))) await kvSet('blob:' + id, new Blob([fromB64(f.d)], { type: f.type }));
  await saveContacts(); renderCalls(); if (S.cur) { await loadChat(S.cur); renderMsgs(); }
  return added;
}
async function askPass(forNew) {
  const p = await ask('رمز پشتیبان', { input: true, placeholder: 'حداقل ۶ کاراکتر', msg: forNew ? 'این رمز را فراموش نکن؛ بدون آن بازیابی ممکن نیست. (کلید امنیتی چت جزو پشتیبان نیست؛ روی گوشی جدید مخاطبین یک بار هشدار «کلید عوض شده» می‌بینند.)' : 'رمزی را که موقع پشتیبان‌گیری گذاشتی بنویس.' });
  if (!p) return null; if (p.length < 6) { toast('رمز باید حداقل ۶ کاراکتر باشد'); return null; } return p;
}
async function backupToServer() {
  const p = await askPass(true); if (!p) return; toast('در حال ساخت پشتیبان…');
  try {
    const { bytes, nFiles } = await buildBackup(p);
    const r = await fetch('/api/backup', { method: 'POST', headers: { Authorization: 'Bearer ' + S.token, 'Content-Type': 'application/octet-stream' }, body: bytes });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'خطا');
    toast('پشتیبان روی سرور ذخیره شد ✓ (' + fmtSize(bytes.length) + '، ' + nFiles + ' فایل)');
  } catch (e) { toast('پشتیبان‌گیری ناموفق: ' + e.message); }
}
async function restoreFromServer() {
  const p = await askPass(false); if (!p) return; toast('در حال دریافت…');
  try {
    const r = await fetch('/api/backup', { headers: { Authorization: 'Bearer ' + S.token } }); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'خطا');
    const n = await restoreBackup(await r.arrayBuffer(), p); toast('بازیابی شد ✓ (' + n + ' پیام اضافه شد)');
  } catch (e) { toast(e.message); }
}
async function backupToFile() {
  const p = await askPass(true); if (!p) return; toast('در حال ساخت پشتیبان…');
  try { const { bytes } = await buildBackup(p); await saveBlob(new Blob([bytes], { type: 'application/octet-stream' }), 'chat-backup-' + new Date().toISOString().slice(0, 10) + '.pcbackup'); } catch (e) { toast('پشتیبان‌گیری ناموفق: ' + e.message); }
}
async function restoreFromFile(file) {
  const p = await askPass(false); if (!p) return;
  try { const n = await restoreBackup(await file.arrayBuffer(), p); toast('بازیابی شد ✓ (' + n + ' پیام اضافه شد)'); } catch (e) { toast(e.message); }
}
async function photoToJpeg(file) {
  const bmp = await createImageBitmap(file), n = 256, s = Math.min(bmp.width, bmp.height);
  const c = document.createElement('canvas'); c.width = c.height = n;
  c.getContext('2d').drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, n, n);
  return c.toDataURL('image/jpeg', 0.8);
}
function openProfile() {
  const me = PROF[S.me] || { dn: '', photo: '', bio: '' }; let photo = me.photo; $('#profBio').value = me.bio || '';
  const av = avEl(S.me, false, 'xl'); const paint = () => { PROF[S.me] = { dn: me.dn, photo, bio: me.bio }; paintAv(av, S.me); };
  const box = $('#profBox'); $('#profAv').replaceChildren(av); $('#profName').value = me.dn || '';
  $('#profPick').onclick = () => $('#profFile').click();
  $('#profFile').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { photo = await photoToJpeg(f); paint(); } catch { toast('تصویر خوانده نشد'); } };
  $('#profDel').onclick = () => { photo = ''; paint(); };
  $('#profNo').onclick = () => { PROF[S.me] = me; paintAv($('#meAv'), S.me); $('#prof').hidden = true; };
  $('#profYes').onclick = async () => {
    const dn = $('#profName').value.trim(), bio = $('#profBio').value.trim().slice(0, 140);
    try { await api('/api/profile', { dn, photo, bio }); PROF[S.me] = { dn, photo, bio }; paintMe(); $('#prof').hidden = true; paintAv($('#meAv'), S.me); toast('پروفایل ذخیره شد'); }
    catch (e) { toast(e.message); }
  };
  $('#profDelAcc').onclick = () => { $('#prof').hidden = true; deleteAccount(); };
  $('#prof').hidden = false;
}
function paintMe() { const b = (PROF[S.me] || {}).bio; const s = $('#meSub'); if (s) s.textContent = b || 'رمزنگاری سرتاسری'; }
async function deleteAccount() {
  if (!(await ask('حذف کامل حساب', { msg: 'حساب «' + S.me + '» از سرور پاک می‌شود: پیام‌های در انتظار، فایل‌ها و نشست‌ها. این کار برگشت‌پذیر نیست و تاریخچهٔ چت همین گوشی هم پاک می‌شود.', ok: 'ادامه' }))) return;
  const pw = await ask('رمز عبور را وارد کن', { input: true, password: true, placeholder: 'رمز عبور حساب', msg: 'برای تأیید نهایی حذف حساب.', ok: '🗑️ حذف دائمی' }); if (!pw) return;
  try { await api('/api/account/delete', { password: pw }); } catch (e) { return toast(e.message || 'حذف انجام نشد'); }
  await logout(); try { localStorage.clear(); indexedDB.deleteDatabase('priv-chat'); if (window.caches) (await caches.keys()).forEach((k) => caches.delete(k)); } catch {}
  toast('حساب حذف شد'); setTimeout(() => location.reload(), 600);
}
let cpKey = null;
function renderProf() {
  if (!cpKey || $('#cprof').hidden) return;
  if (isGroup(cpKey)) return;
  $('#cpStat').textContent = presText(cpKey, false); $('#cpStat').className = 'cpstat' + (S.pres[cpKey] && S.pres[cpKey].o ? ' on' : '');
}
async function openContactProfile(key) {
  cpKey = key; const grp = isGroup(key), box = $('#cprof');
  $('#cpAv').replaceChildren(avEl(key, grp, 'xl')); $('#cpName').textContent = titleOf(key);
  $('#cpUser').textContent = grp ? (findC(key).members.length + ' عضو') : '@' + key; $('#cpSince').textContent = ''; $('#cpMembers').textContent = '';
  $('#cpVerify').hidden = grp; $('#cpStat').hidden = grp; $('#cpSince').hidden = grp; $('#cpMembers').hidden = !grp;
  box.hidden = false;
  if (grp) {
    for (const m of findC(key).members) { loadProf(m); const li = document.createElement('li'); const ci = document.createElement('div'); ci.className = 'ci'; const b = document.createElement('b'); b.textContent = m === S.me ? 'شما' : titleOf(m); const sm = document.createElement('small'); sm.textContent = '@' + m + (findC(key).admin === m ? ' · مدیر' : ''); sm.dir = 'ltr'; ci.append(b, sm); li.append(avEl(m, false, 'sm'), ci); if (m !== S.me) li.onclick = () => { box.hidden = true; openContactProfile(m); }; $('#cpMembers').append(li); }
    return;
  }
  renderProf(); wsSend({ type: 'presence', users: [key] });
  try {
    const i = await api('/api/user/' + encodeURIComponent(key)); if (cpKey !== key) return;
    PROF[key] = { dn: i.dn || '', photo: i.photo || '', bio: i.bio || '' }; $('#cpAv').replaceChildren(avEl(key, false, 'xl')); $('#cpName').textContent = PROF[key].dn || key; $('#cpBio').textContent = PROF[key].bio || ''; $('#cpBio').hidden = !PROF[key].bio;
    if (i.since) $('#cpSince').textContent = 'عضو از ' + new Date(i.since * 1000).toLocaleDateString(LOC(), { year: 'numeric', month: 'long', day: 'numeric' });
    renderContacts();
  } catch {}
}
function closeProf() { $('#cprof').hidden = true; cpKey = null; }
setInterval(() => { updStat(); renderProf(); }, 30000);
const fmtUp = (s) => { const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60); return (d ? d + ' روز ' : '') + (h ? h + ' ساعت ' : '') + m + ' دقیقه'; };
async function serverStatus() {
  let j; try { j = await api('/api/status'); } catch (e) { return toast(e.message || 'خطا'); }
  const L = [
    '⏱️ روشن‌بودن سرور: ' + fmtUp(j.uptime), '👥 کاربران: ' + j.users + ' — آنلاین الان: ' + j.online + (j.online_names.length ? ' (' + j.online_names.join('، ') + ')' : ''),
    '✉️ پیام‌های ردوبدل‌شده (از آخرین روشن‌شدن): ' + j.msgs, '📬 پیام‌های تحویل‌نشده در صف: ' + j.pending, '🔔 اشتراک اعلان‌ها: ' + j.push_subs,
    '📎 فایل‌های ذخیره‌شده: ' + j.blobs + ' (' + j.blobs_mb + ' مگابایت، نگهداری ' + j.blob_days + ' روز؛ سقف هر فایل ' + j.blob_limit_mb + ' مگابایت)',
    '🗄️ پایگاه داده: ' + (j.db_mb == null ? '؟' : j.db_mb + ' مگابایت'), '💾 فضای خالی: ' + (j.disk_free_mb == null ? '؟' : Math.round(j.disk_free_mb / 1024 * 10) / 10 + ' از ' + Math.round(j.disk_total_mb / 1024 * 10) / 10 + ' گیگابایت'),
    '🧠 حافظهٔ سرور: ' + (j.rss_mb == null ? '؟' : j.rss_mb + ' مگابایت') + ' — Python ' + j.py,
    '🤖 هوش مصنوعی: ' + (j.ai.configured ? 'کلید دارد' + (j.ai.model ? ' (مدل ' + j.ai.model + ')' : '') : 'کلید تنظیم نشده'), '📞 سرور TURN: ' + (j.turn ? 'تنظیم شده' : 'ندارد (فقط STUN)'),
  ];
  await ask('📊 وضعیت سرور', { msg: L.join('\n'), ok: 'تازه‌سازی' }).then((r) => { if (r) serverStatus(); });
}
function settingsMenu(cat) {
  if (typeof cat !== 'string') cat = '';
  const th = curTheme(), nextTheme = { auto: 'dark', dark: 'amoled', amoled: 'light', light: 'auto' }[th] || 'auto';
  const items = [
    { label: 'پوسته: ' + THEME_NAMES[th] + ' — تغییر به ' + THEME_NAMES[nextTheme], fn: () => applyTheme(nextTheme) },
    { label: 'پروفایل من (عکس و نام نمایشی)', fn: openProfile },
    { label: 'کیفیت تماس: ' + QUAL().label + ' — تغییر', fn: () => { const n = { hd: 'max', max: 'eco', eco: 'hd' }[qLevel()]; try { localStorage.setItem('q', n); } catch {} toast('کیفیت تماس بعدی: ' + QP[n].label); } },
    { label: 'حذف نویز هوشمند صدا (هوش مصنوعی): ' + (dnOn() ? 'روشن' : 'خاموش'), fn: () => { try { localStorage.setItem('dn', dnOn() ? '0' : '1'); } catch {} toast('حذف نویز ' + (dnOn() ? 'روشن شد' : 'خاموش شد') + '؛ از تماس بعدی'); } },
    { label: '☁️ پشتیبان‌گیری روی سرور', fn: backupToServer },
    { label: '☁️ بازیابی از سرور', fn: restoreFromServer },
    { label: '💾 ذخیره پشتیبان در فایل', fn: backupToFile },
    { label: '📂 بازیابی از فایل', fn: () => $('#restoreIn').click() },
    { label: '🖼️ پس‌زمینهٔ گفتگو', fn: () => XT2.wallMenu() },
    { label: '🔗 پیش‌نمایش لینک: ' + (XT2.lpOn() ? 'روشن (خاموش کن)' : 'خاموش (روشن کن)'), fn: () => XT2.lpToggle() },
    { label: '🌐 زبان / Language: ' + (EN ? 'English' : 'فارسی'), fn: () => openSheet('زبان / Language', [{ label: 'فارسی', fn: () => setLang('fa') }, { label: 'English', fn: () => setLang('en') }]) },
    { label: '🔔 بلندی صدای زنگ تماس: ' + Math.round(ringVol() * 100) + '٪', fn: () => openSheet('بلندی صدای زنگ', [0, 0.1, 0.25, 0.5, 0.75, 1].map((v) => ({ label: (Math.abs(ringVol() - v) < 0.01 ? '✓ ' : '🔔 ') + (v ? Math.round(v * 100) + '٪' : 'بی‌صدا'), fn: () => { try { localStorage.setItem('rv', String(v)); } catch {} ring(true); setTimeout(() => ring(false), 3200); } }))) },
    { label: S.hide ? '👁️ آخرین بازدید و «در حال تایپ»: خاموش (روشن کن)' : '👁️ آخرین بازدید و «در حال تایپ»: روشن (خاموش کن)', fn: async () => { S.hide = !S.hide; await kvSet('hidePres', S.hide); wsSend({ type: 'prefs', hide: S.hide }); refreshPresence(); toast(S.hide ? 'دیگر وضعیت شما دیده نمی‌شود (و وضعیت دیگران را هم نمی‌بینید)' : 'وضعیت آنلاین و تایپ روشن شد'); } },
    { label: '🎵 ملودی زنگ: ' + melody().name, fn: () => openSheet('ملودی زنگ تماس', MELODIES.map((m) => ({ label: (m.id === melody().id ? '✓ ' : '🎵 ') + m.name, fn: () => { try { localStorage.setItem('rt', m.id); } catch {} ring(true); setTimeout(() => ring(false), m.n[m.n.length - 1][1] * 1000 + 800); toast('ملودی: ' + m.name); } }))) },
    { label: '📞 بلندی بوق انتظار (تماس‌گیرنده): ' + Math.round(backVol() * 100) + '٪', fn: () => openSheet('بلندی بوق انتظار', [0, 0.1, 0.25, 0.5, 0.75, 1].map((v) => ({ label: (Math.abs(backVol() - v) < 0.01 ? '✓ ' : '📞 ') + (v ? Math.round(v * 100) + '٪' : 'بی‌صدا'), fn: () => { try { localStorage.setItem('bv', String(v)); } catch {} ring(true, 'back'); setTimeout(() => ring(false), 1500); } }))) },
    { label: '🛡️ پنهان‌کردن IP (همیشه از رله): ' + (relayOn() ? 'روشن' : 'خاموش'), fn: () => { try { localStorage.setItem('relay', relayOn() ? '0' : '1'); } catch {} toast(relayOn() ? 'روشن شد: تماس بعدی از سرور رله می‌گذرد و IP تو دیده نمی‌شود (تأخیر کمی بیشتر)' : 'خاموش شد'); } },
    { label: '⚠️ هشدار قبل از ارسال به هوش مصنوعی: ' + (aiWarnOn() ? 'روشن' : 'خاموش'), fn: () => { try { localStorage.setItem('aiw', aiWarnOn() ? '0' : '1'); } catch {} toast('هشدار ' + (aiWarnOn() ? 'روشن شد' : 'خاموش شد')); } },
    { label: '🧪 گزارش فنی تماس (برای عیب‌یابی)', fn: () => { const t = window.clogText() || 'هنوز رویدادی ثبت نشده'; openSheet('گزارش فنی تماس', [{ label: '📋 کپی گزارش', fn: () => { try { navigator.clipboard.writeText(t); toast('کپی شد'); } catch { toast('کپی نشد'); } } }, { label: t.split('\n').slice(-12).join('\n'), fn: () => {} }]); } },
  ];
  items.push({ label: '🎤 بلندی صدای میکروفون من: ' + Math.round(micG() * 100) + '٪ (از تماس بعدی)', fn: () => openSheet('بلندی صدای میکروفون من', [1.2, 1.8, 2.5, 3.5].map((v) => ({ label: Math.round(v * 100) + '٪' + (v === 1.8 ? ' (پیشنهادی)' : ''), fn: () => { try { localStorage.setItem('micg', String(v)); } catch {} toast('از تماس بعدی اعمال می‌شود'); } }))) });
  items.push({ label: '🎞️ لایه‌های پایداری تصویر (SVC): ' + (svcOn() ? 'روشن' : 'خاموش') + ' — تغییر (از تماس بعدی)', fn: () => { try { localStorage.setItem('svc', svcOn() ? '0' : '1'); } catch {} toast(svcOn() ? 'روشن شد' : 'خاموش شد'); } });
  const iAcc = items.push({ label: '🎨 رنگ برنامه: ' + ACCENTS[curAccent()][0], fn: () => openSheet('رنگ برنامه', Object.entries(ACCENTS).map(([id, v]) => ({ label: (id === curAccent() ? '✓ ' : '🎨 ') + v[0], fn: () => applyAccent(id) }))) }) - 1;
  const iSt = S.admin ? items.push({ label: '📊 وضعیت سرور', fn: serverStatus }) - 1 : -1;
  const sets = { look: [0, iAcc, 1, 8, 10, ...(iSt >= 0 ? [iSt] : [])], call: [2, 3, 13, 11, 14, 15, 17, 18, 19], backup: [4, 5, 6, 7], priv: [12, 9, 16] }, titles = { look: '🎨 ظاهر و پروفایل', call: '📞 تماس', backup: '☁️ پشتیبان‌گیری', priv: '🔒 حریم خصوصی', app: '🔄 برنامه' };
  const upd = window.AndroidApp && AndroidApp.checkUpdate ? [{ label: '🔄 بررسی نسخه جدید برنامه', fn: () => AndroidApp.checkUpdate() }] : [];
  if (cat === 'entries') return Object.keys(titles).filter((k) => k !== 'app' || upd.length).flatMap((k) => [{ head: titles[k], acc: true }, ...(k === 'app' ? upd : sets[k].map((i) => items[i]))]);
  if (cat) return openSheet(titles[cat].replace(/^\S+\s/, ''), cat === 'app' ? upd : sets[cat].map((i) => items[i]));
  openSheet('تنظیمات', settingsMenu('entries'));
}

/* ---------- تماس گروهی (حداکثر ۴ نفر، اتصال مستقیم هر دو نفر با هم) ---------- */
let g = null, pendingInv = null; const gq = {};
const GKIND = { ginvite: 'offer', gjoin: 'answer', gbye: 'bye' };
async function sendG(peer, obj, kind) { try { const p = await getPeer(peer); wsSend({ type: 'signal', to: peer, kind: kind || '', ...(await encryptFor(p, obj)) }); } catch {} }
function gTile(user) {
  const t = document.createElement('div'); t.className = 'gt'; t.ondblclick = () => { const was = t.classList.contains('spot'); document.querySelectorAll('#gGrid .gt.spot').forEach((x) => x.classList.remove('spot')); $('#gGrid').classList.toggle('hasspot', !was); if (!was) t.classList.add('spot'); };
  const av = document.createElement('div'); av.className = 'ga'; av.textContent = user[0].toUpperCase(); { const [a, b] = hueOf(user); av.style.setProperty('--a', a); av.style.setProperty('--b', b); }
  const v = document.createElement('video'); v.autoplay = true; v.playsInline = true; if (user === S.me) { v.muted = true; v.className = 'self'; }
  const n = document.createElement('span'); n.className = 'gn'; n.textContent = user === S.me ? 'شما' : user;
  const st = document.createElement('span'); st.className = 'gs'; st.textContent = user === S.me ? '' : 'در حال اتصال…';
  t.append(av, v, n, st); $('#gGrid').append(t); return { el: t, v, s: st };
}
function gShow() {
  $('#gcall').hidden = false; $('#gcall').className = g.video ? 'video' : 'audio'; $('#gTitle').textContent = (findC(g.key) || {}).title || 'گروه'; $('#gState').textContent = 'در حال تماس…';
  $('#gGrid').textContent = ''; g.self = gTile(S.me); $('#gMute').className = ''; $('#gCam').className = ''; $('#gCam').hidden = !g.video;
  g.ready.then(() => { if (g) { g.self.v.srcObject = g.stream; g.self.v.play().catch(() => {}); } });
}
function newG(id, key, members, video, role) {
  g = { id, key, members, video, role, pcs: {}, pp: {}, cand: {}, connectedOnce: false, t0: 0 };
  g.ready = getMedia(video).then((st) => { g.stream = st; }).catch((e) => { toast('دسترسی به میکروفون/دوربین داده نشد'); endGroupCall('', false, true); throw e; });
  return g;
}
async function startGroupCall(video, key = S.cur) {
  const c = findC(key); if (!c || c.left) return;
  if (call || g || pendingInv) return toast('تماس دیگری باز است');
  if (c.members.length > 4) return toast('تماس گروهی فقط برای گروه‌هایی با حداکثر ۴ نفر ممکن است');
  newG(uid(), key, c.members.slice(), video, 'host'); gShow(); ring(true, 'back');
  const me = g;
  for (const m of c.members) if (m !== S.me) sendG(m, { k: 'ginvite', id: g.id, g: key.slice(2), members: c.members, video, title: c.title }, 'offer');
  g.timer = setTimeout(() => { if (g === me && !Object.keys(g.pcs).length) endGroupCall('کسی پاسخ نداد', true); }, 45000);
}
async function joinGroupCall() {
  const inv = pendingInv; if (!inv || g || call) return; pendingInv = null; $('#incoming').hidden = true; ring(false);
  newG(inv.id, 'g:' + inv.g, inv.members, inv.video, 'guest'); gShow();
  g.ready.then(() => { if (g && g.id === inv.id) for (const m of g.members) if (m !== S.me) sendG(m, { k: 'gjoin', id: g.id }, 'answer'); }).catch(() => {});
}
function declineInv() {
  const inv = pendingInv; if (!inv) return; pendingInv = null; $('#incoming').hidden = true; ring(false);
  sendG(inv.from, { k: 'gbye', id: inv.id, why: 'reject' }, '');
}
function gPeer(user) {
  if (g.pp[user]) return g.pp[user];
  const me = g;
  return (g.pp[user] = (async () => {
    await me.ready;
    let ice = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }; try { ice = await api('/api/ice'); } catch {}
    const pc = new RTCPeerConnection({ ...ice, ...icePol(), bundlePolicy: 'max-bundle', iceCandidatePoolSize: 2 }), e = { pc, cand: [], tile: gTile(user) }; me.pcs[user] = e;
    me.stream.getTracks().forEach((t) => pc.addTrack(t, me.stream)); prefCodecs(pc);
    pc.onicecandidate = (ev) => { if (ev.candidate && g === me) sendG(user, { k: 'gcand', id: me.id, c: ev.candidate.toJSON() }, ''); };
    pc.ontrack = (ev) => { e.tile.v.srcObject = ev.streams[0]; e.tile.v.play().catch(() => {}); };
    pc.onconnectionstatechange = () => {
      if (g !== me || me.pcs[user] !== e) return; const st = pc.connectionState;
      if (st === 'connected') { e.tile.s.textContent = ''; onGConnected(); tuneSenders(pc, Object.keys(me.pcs).length + 1); }
      if (st === 'failed' || st === 'closed') gDrop(user, 'اتصال با ' + user + ' برقرار نشد');
      if (st === 'disconnected') setTimeout(() => { if (g === me && me.pcs[user] === e && pc.connectionState === 'disconnected') gDrop(user, 'ارتباط با ' + user + ' قطع شد'); }, 8000);
    };
    return e;
  })());
}
function onGConnected() {
  if (g.t0) return; uiPoke($('#gcall'), () => g && g.t0 && g.video);
  g.t0 = Date.now(); g.connectedOnce = true; ring(false); clearTimeout(g.timer);
  const me = g; me.tick = setInterval(() => { if (g !== me) return clearInterval(me.tick); const s = Math.floor((Date.now() - me.t0) / 1000); $('#gState').textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }, 500);
  if (navigator.wakeLock) navigator.wakeLock.request('screen').then((w) => (wake = w)).catch(() => {});
}
function gDrop(user, msg) {
  if (!g) return; const e = g.pcs[user]; if (!e) return;
  try { e.pc.close(); } catch {} e.tile.el.remove(); delete g.pcs[user]; delete g.pp[user]; delete g.cand[user]; if (msg) toast(msg);
  if (g.connectedOnce && !Object.keys(g.pcs).length) endGroupCall('تماس تمام شد', true);
}
function onGSignal(d, s) { const u = d.from; gq[u] = (gq[u] || Promise.resolve()).then(() => gHandle(d, s)).catch((e) => console.warn(e)); return gq[u]; }
async function gHandle(d, s) {
  const u = d.from;
  if (s.k === 'ginvite') {
    const members = (s.members || []).map(String).filter((x) => USERNAME.test(x)).slice(0, 4), c = findC('g:' + s.g);
    if (!c || !c.members.includes(u) || !members.includes(S.me)) return;
    if (g || call || pendingInv) return sendG(u, { k: 'gbye', id: s.id, why: 'busy' }, '');
    pendingInv = { id: String(s.id), g: String(s.g), members, video: !!s.video, from: u, title: c.title };
    paintAv($('#inAvatar'), c.title, true); $('#inName').textContent = 'گروه «' + c.title + '»'; $('#inKind').textContent = u + ' شما را به تماس ' + (s.video ? 'تصویری' : 'صوتی') + ' گروهی دعوت کرد'; $('#incoming').hidden = false; ring(true, '', d.from);
    if (S.upg && S.upg.peer === u && Date.now() - S.upg.ts < 20000) { S.upg = null; joinGroupCall(); return; }
    const inv = pendingInv; setTimeout(() => { if (pendingInv === inv) { pendingInv = null; $('#incoming').hidden = true; ring(false); } }, 46000);
    if (window.__wantAnswer && Date.now() - window.__wantAnswer < 60000) { window.__wantAnswer = 0; joinGroupCall(); return; }
    if (document.visibilityState !== 'visible') notify(u, { body: 'تماس گروهی 📞', tag: 'call', requireInteraction: true, vibrate: [300, 150, 300, 150, 300] });
    return;
  }
  if (s.k === 'gbye' && pendingInv && pendingInv.id === s.id && pendingInv.from === u) { pendingInv = null; $('#incoming').hidden = true; ring(false); return; }
  if (!g || g.id !== s.id || !g.members.includes(u)) return;
  if (s.k === 'gbye') return gDrop(u, u + (s.why === 'busy' ? ' در تماس دیگری است' : s.why === 'reject' ? ' تماس را رد کرد' : ' تماس را ترک کرد'));
  if (s.k === 'gjoin') {
    if (g.pcs[u]) gDrop(u, '');
    if (!g) return;
    const e = await gPeer(u); await mkOffer(e.pc);
    return sendG(u, { k: 'goffer', id: g.id, sdp: e.pc.localDescription.toJSON() }, '');
  }
  if (s.k === 'goffer') {
    const e = await gPeer(u); await e.pc.setRemoteDescription(s.sdp);
    for (const x of e.cand.splice(0)) await e.pc.addIceCandidate(x).catch(() => {});
    await mkAnswer(e.pc);
    return sendG(u, { k: 'ganswer', id: g.id, sdp: e.pc.localDescription.toJSON() }, '');
  }
  if (s.k === 'ganswer') { const e = await gPeer(u); await e.pc.setRemoteDescription(s.sdp); for (const x of e.cand.splice(0)) await e.pc.addIceCandidate(x).catch(() => {}); return; }
  if (s.k === 'gcand') { const e = await gPeer(u); if (e.pc.remoteDescription) await e.pc.addIceCandidate(s.c).catch(() => {}); else e.cand.push(s.c); }
}
function endGroupCall(msg, notify = true, silent = false) {
  const x = g; if (!x) return; if (window.FX) FX.stop(); $('#fxPanel').hidden = true; g = null; clearTimeout(x.timer); clearInterval(x.tick); ring(false);
  if (notify) x.members.forEach((m) => { if (m !== S.me) sendG(m, { k: 'gbye', id: x.id, why: 'end' }, 'bye'); });
  if (wake) wake.release().catch(() => {}); wake = null;
  Object.values(x.pcs).forEach((e) => { try { e.pc.close(); } catch {} });
  stopDn(x.stream); if (x.stream) x.stream.getTracks().forEach((t) => t.stop());
  $('#gGrid').textContent = ''; $('#gcall').hidden = true; $('#gcall').classList.remove('mini', 'hideui');
  if (silent) return;
  const kind = x.video ? 'تماس تصویری گروهی' : 'تماس صوتی گروهی', dur = x.t0 ? Math.floor((Date.now() - x.t0) / 1000) : 0;
  logCall({ peer: x.key, dir: x.role === 'host' ? 'out' : 'in', status: x.t0 ? 'done' : x.role === 'host' ? 'noans' : 'cancel', video: x.video, ts: x.t0 || Date.now(), dur });
  pushMsg(x.key, { id: '', me: false, sys: true, t: x.t0 ? `📞 ${kind} — ${Math.floor(dur / 60)}:${String(dur % 60).padStart(2, '0')}` : `📵 ${kind} — ${x.role === 'host' ? 'بی‌پاسخ' : 'لغو شد'}`, ts: Date.now() });
  if (msg) toast(msg);
}

/* ---------- تماس صوتی/تصویری (WebRTC) ---------- */
let call = null, ringTimer = null, ringCtx = null, wake = null, tickTimer = null;
/* تصویر کوچک تماس: کشیدن به هر نقطه (چسبیدن به نزدیک‌ترین گوشه)، لمس = جابجایی با تصویر بزرگ */
const pip = { cx: document.dir === 'rtl' || getComputedStyle(document.documentElement).direction === 'rtl' ? 1 : 0, cy: 0, size: 1 };
function pipSmall() { return $('#call').classList.contains('swap') ? $('#remoteV') : $('#localV'); }
function placePip() {
  const c = $('#call'), sm = pipSmall(), big = sm === $('#localV') ? $('#remoteV') : $('#localV');
  for (const k of ['left', 'right', 'top', 'bottom', 'width', 'height']) big.style[k] = '';
  if (!c.classList.contains('video')) return;
  const w = Math.round(104 * pip.size), h = Math.round(148 * pip.size), m = 14;
  const topOff = 'calc(' + m + 'px + env(safe-area-inset-top))', botOff = 'calc(' + (m + 100) + 'px + env(safe-area-inset-bottom))';
  sm.style.width = w + 'px'; sm.style.height = h + 'px';
  sm.style.left = pip.cx ? 'auto' : m + 'px'; sm.style.right = pip.cx ? m + 'px' : 'auto';
  sm.style.top = pip.cy ? 'auto' : topOff; sm.style.bottom = pip.cy ? botOff : 'auto';
}
function swapVideos() { $('#call').classList.toggle('swap'); placePip(); }
{
  const call$ = $('#call');
  new MutationObserver(placePip).observe(call$, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('resize', placePip);
  let drag = null;
  const down = (e) => {
    if (!call$.classList.contains('video') || e.currentTarget !== pipSmall()) return;
    const r = e.currentTarget.getBoundingClientRect();
    drag = { el: e.currentTarget, x0: e.clientX, y0: e.clientY, ox: r.left, oy: r.top, w: r.width, h: r.height, moved: false, id: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    if (!drag.moved && Math.hypot(dx, dy) < 8) return;
    drag.moved = true; drag.el.style.transition = 'none';
    const x = Math.max(0, Math.min(innerWidth - drag.w, drag.ox + dx)), y = Math.max(0, Math.min(innerHeight - drag.h, drag.oy + dy));
    drag.el.style.left = x + 'px'; drag.el.style.top = y + 'px'; drag.el.style.right = 'auto'; drag.el.style.bottom = 'auto';
  };
  const up = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; d.el.style.transition = '';
    if (!d.moved) return; // لمس ساده: کلیک خودش جابجایی را انجام می‌دهد
    d.el.dataset.noclick = '1'; setTimeout(() => delete d.el.dataset.noclick, 60);
    const r = d.el.getBoundingClientRect();
    pip.cx = r.left + r.width / 2 > innerWidth / 2 ? 1 : 0; pip.cy = r.top + r.height / 2 > innerHeight / 2 ? 1 : 0;
    placePip();
  };
  for (const v of [$('#remoteV'), $('#localV')]) { v.style.touchAction = 'none'; v.addEventListener('pointerdown', down); v.addEventListener('pointermove', move); v.addEventListener('pointerup', up); v.addEventListener('pointercancel', up); }
  let last = 0;
  const onTap = (isSmall) => (e) => {
    if (e.currentTarget.dataset.noclick) return;
    if (!call$.classList.contains('video')) return;
    const now = Date.now(), small = isSmall();
    if (small || now - last < 350) { e.preventDefault(); last = 0; swapVideos(); } else last = now;
  };
  const sw = () => call$.classList.contains('swap');
  $('#remoteV').addEventListener('click', onTap(() => sw()));
  $('#localV').addEventListener('click', onTap(() => !sw()));
  $('#cSwap').onclick = () => swapVideos();
  $('#cSize').onclick = () => { pip.size = pip.size >= 1.9 ? 0.8 : pip.size + 0.55; placePip(); };
}
function fxCtx() {
  if (g && g.video && g.stream && g.self) return { stream: g.stream, pcs: () => (g ? Object.values(g.pcs).map((e) => e.pc) : []), preview: g.self.v };
  if (call && call.video && call.stream) return { stream: call.stream, pcs: () => (call && call.pc ? [call.pc] : []), preview: el.lv };
  return null;
}
let fxTab = 'filter', fxBusy = false;
const FXTABS = { filter: '🎨 فیلتر', bg: '🏞️ پس‌زمینه', face: '🤪 صورت', rain: '🎉 بارش' };
const FXHINT = { filter: 'فیلترهای رنگی و کارتونی؛ سبک و سریع', bg: 'پس‌زمینه‌ات را عوض می‌کند؛ بار اول چند ثانیه آماده‌سازی دارد', face: 'روی صورتت می‌چسبد و با حرکت سرت می‌چرخد؛ صورت باید در تصویر دیده شود', rain: 'چیزهای خنده‌دار روی تصویر می‌بارد' };
function renderFx() {
  const tabs = $('#fxTabs'), row = $('#fxRow'); tabs.textContent = ''; row.textContent = '';
  for (const k of Object.keys(FXTABS)) { const b = document.createElement('button'); b.textContent = FXTABS[k]; b.className = k === fxTab ? 'on' : ''; b.onclick = () => { fxTab = k; renderFx(); }; tabs.append(b); }
  const mk = (id, ic, label) => { const b = document.createElement('button'); b.className = 'fxc' + (FX.cur === id ? ' on' : ''); b.innerHTML = '<span></span><small></small>'; b.firstChild.textContent = ic; b.lastChild.textContent = label; b.onclick = () => fxPick(id); row.append(b); };
  mk('none', '🚫', 'بدون افکت'); FX.LIST[fxTab].forEach(([id, ic, label]) => mk(id, ic, label));
  $('#fxHint').textContent = FXHINT[fxTab];
}
async function fxPick(id) {
  const c = fxCtx(); if (!c || fxBusy) return; fxBusy = true; const was = $('#fxRow'); was.style.opacity = 0.5;
  try { if (id !== 'none') toast('در حال آماده‌سازی افکت…'); await FX.apply(id, c); $('#toast').hidden = true; }
  catch (e) { console.warn(e); toast('این افکت روی این دستگاه اجرا نشد'); try { await FX.apply('none', c); } catch {} }
  fxBusy = false; was.style.opacity = ''; renderFx();
}
function openFx() { if (!fxCtx()) return toast('افکت فقط در تماس تصویری کار می‌کند'); renderFx(); $('#fxPanel').hidden = false; }
async function withFxOff(fn) { const c = fxCtx(), e = FX.cur; if (c && e !== 'none') await FX.apply('none', c); try { await fn(); } finally { const c2 = fxCtx(); if (c2 && e !== 'none') await FX.apply(e, c2).catch(() => {}); } }
let uiT = {};
function uiPoke(root, active) { root.classList.remove('hideui'); clearTimeout(uiT[root.id]); if (active()) uiT[root.id] = setTimeout(() => root.classList.add('hideui'), 4000); }
async function flipStream(stream, pcs, videoEl) {
  const cur = stream.getVideoTracks()[0]; if (!cur) return;
  const was = (cur.getSettings().facingMode || 'user'), want = was === 'environment' ? 'user' : 'environment', en = cur.enabled;
  cur.stop(); stream.removeTrack(cur);
  const get = (f) => navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: f }, width: { ideal: QUAL().w }, height: { ideal: QUAL().h }, frameRate: { ideal: QUAL().fps, max: 30 } } }).then((x) => x.getVideoTracks()[0]);
  let nt, face = want; try { nt = await get(want); } catch { try { nt = await get(was); face = was; toast('دوربین دیگری پیدا نشد'); } catch { return toast('دوربین در دسترس نیست'); } }
  nt.enabled = en; stream.addTrack(nt);
  for (const pc of pcs) pc.getSenders().forEach((x) => { if (x.track && x.track.kind === 'video') x.replaceTrack(nt); });
  videoEl.srcObject = stream; videoEl.play().catch(() => {}); videoEl.classList.toggle('rear', (nt.getSettings().facingMode || face) === 'environment');
}
async function addToCall() {
  if (!call || !call.t0) return toast('بعد از برقراری تماس می‌توانی نفر دیگری را اضافه کنی');
  const items = S.contacts.filter((x) => !x.group && !isBot(x.name) && x.name !== call.peer).map((x) => ({ label: titleOf(x.name), fn: () => upgradeCall(x.name) }));
  items.push({ label: 'نام کاربری دیگر…', fn: async () => { const n = await ask('افزودن به تماس', { input: true, placeholder: 'نام کاربری' }); if (n) upgradeCall(n.toLowerCase()); } });
  openSheet('چه کسی به تماس اضافه شود؟', items);
}
async function upgradeCall(n) {
  if (!call || n === S.me || n === call.peer) return;
  try { await getPeer(n); } catch { return toast('کاربر «' + n + '» پیدا نشد'); }
  const peer = call.peer, video = call.video, gid = uid().replace(/-/g, '').slice(0, 12);
  const gc = { name: 'g:' + gid, group: true, title: 'تماس گروهی', members: [S.me, peer, n], admin: S.me, last: '', ts: Date.now(), unread: 0 };
  S.contacts.push(gc); await saveContacts(); broadcastGroup(gc);
  endCall('', true, false, 'upgrade');
  await new Promise((r) => setTimeout(r, 900));
  await startGroupCall(video, gc.name);
}
const el = { call: $('#call'), rv: $('#remoteV'), lv: $('#localV'), state: $('#callState'), name: $('#callName') };

const MELODIES = [
  { id: 'classic', name: 'کلاسیک', w: 'sine', n: [[784, 0], [988, 0.2], [1175, 0.4], [988, 0.6], [784, 1.0], [988, 1.2], [1175, 1.4], [1319, 1.6]], d: 0.17 },
  { id: 'chime', name: 'زنگوله', w: 'triangle', n: [[1319, 0], [1047, 0.35], [1319, 0.7], [1568, 1.05], [1319, 1.6]], d: 0.3 },
  { id: 'marimba', name: 'ماریمبا', w: 'triangle', n: [[523, 0], [659, 0.15], [784, 0.3], [1047, 0.45], [784, 0.75], [659, 0.9], [784, 1.05], [1047, 1.2]], d: 0.14 },
  { id: 'digital', name: 'دیجیتال', w: 'square', n: [[880, 0], [880, 0.18], [880, 0.36], [1175, 0.8], [1175, 0.98], [1175, 1.16]], d: 0.12, g: 0.4 },
  { id: 'waltz', name: 'والس', w: 'sine', n: [[659, 0], [784, 0.3], [784, 0.6], [880, 0.9], [659, 1.2], [523, 1.5], [659, 1.8]], d: 0.25 },
  { id: 'alarm', name: 'هشدار', w: 'sawtooth', n: [[700, 0], [900, 0.25], [700, 0.5], [900, 0.75], [700, 1.0], [900, 1.25]], d: 0.2, g: 0.35 },
];
const melody = (peer) => { let id = ''; const pc = peer && findC(peer); if (pc && pc.rt) id = pc.rt; else try { id = localStorage.getItem('rt'); } catch {} return MELODIES.find((m) => m.id === id) || MELODIES[0]; };
const backVol = () => { try { const v = parseFloat(localStorage.getItem('bv')); return v >= 0 && v <= 1 ? v : 0.7; } catch { return 0.7; } };
const ringVol = () => { try { const v = parseFloat(localStorage.getItem('rv')); return v >= 0 && v <= 1 ? v : 0.7; } catch { return 0.7; } };
function ringTone(ctx, f, t0, d, v, w) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = w || 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v, t0 + 0.03); g.gain.setValueAtTime(v, t0 + d - 0.06); g.gain.linearRampToValueAtTime(0, t0 + d); o.connect(g); g.connect(ctx.destination); o.start(t0); o.stop(t0 + d + 0.02); }
/* mode: 'ring' = زنگ تماس ورودی (ملودی)، 'back' = بوق انتظار تماس‌گیرنده */
function ring(on, mode, peer) {
  clearInterval(ringTimer); ringTimer = null;
  if (!on) { if (navigator.vibrate) navigator.vibrate(0); if (window.AndroidApp) try { AndroidApp.stopRing(); } catch {} if (ringCtx) { try { ringCtx.close(); } catch {} ringCtx = null; } return; }
  const play = () => {
    try {
      ringCtx = ringCtx || new AudioContext(); if (ringCtx.state === 'suspended') ringCtx.resume().catch(() => {});
      if (mode !== 'back' && peer && XT2.isMuted(peer)) return; const c = ringCtx, t = c.currentTime + 0.05, v = 0.5 * (mode === 'back' ? backVol() : ringVol()); if (v <= 0) return;
      if (mode === 'back') { ringTone(c, 425, t, 1.0, v * 0.7); ringTone(c, 480, t, 1.0, v * 0.5); }
      else { const M = melody(peer); M.n.forEach(([f, o]) => ringTone(c, f, t + o, M.d, v * (M.g || 1), M.w)); if (navigator.vibrate) navigator.vibrate([300, 150, 300]); }
    } catch {}
  };
  play(); ringTimer = setInterval(play, mode === 'back' ? 4000 : 3000);
}
/* اتصال دوباره بدون قطع تماس (مثلاً وقتی وای‌فای و موبایل عوض می‌شود) */
async function restartCall(msg) {
  const c = call; if (!c || !c.pc) return;
  if (msg) toast(msg);
  if (c.role !== 'caller') return sendSignal(c.peer, { k: 'rreq', id: c.id }).catch(() => {});
  if (c.restarting && Date.now() - c.restarting < 4000) return; c.restarting = c.reconn = Date.now();
  try { c.pc.restartIce(); const o = await c.pc.createOffer({ iceRestart: true }); o.sdp = tuneSdp(o.sdp); await c.pc.setLocalDescription(o); await sendSignal(c.peer, { k: 'roffer', id: c.id, sdp: c.pc.localDescription.toJSON() }); } catch (e) { console.warn('restart', e); }
}
window.addEventListener('online', () => { if (call && call.t0) setTimeout(() => restartCall(), 800); });
try { if (navigator.connection) navigator.connection.addEventListener('change', () => { if (call && call.t0) setTimeout(() => restartCall(), 1200); }); } catch {}
async function sendSignal(peerName, obj) { const p = await getPeer(peerName); wsSend({ type: 'signal', to: peerName, kind: obj.k, ...(await encryptFor(p, obj)) }); }
/* ---------- کیفیت تصویر و صدا ---------- */
const QP = {
  max: { w: 1280, h: 720, fps: 30, vbr: 3000000, abr: 128000, label: 'حداکثر (HD، پرمصرف)' },
  hd: { w: 1280, h: 720, fps: 30, vbr: 2000000, abr: 64000, label: 'بالا (HD)' },
  eco: { w: 640, h: 480, fps: 24, vbr: 700000, abr: 32000, label: 'صرفه‌جویی' },
};
const qLevel = () => { try { const v = localStorage.getItem('q'); return QP[v] ? v : 'hd'; } catch { return 'hd'; } };
const QUAL = () => QP[qLevel()];
const dnOn = () => { try { return localStorage.getItem('dn') !== '0'; } catch { return true; } };
function tuneSdp(sdp) {
  const m = sdp.match(/a=rtpmap:(\d+) opus\/48000\/2/); if (!m) return sdp;
  const pt = m[1], want = { minptime: '10', useinbandfec: '1', usedtx: '0', stereo: '0', 'sprop-stereo': '0', maxaveragebitrate: String(QUAL().abr), maxplaybackrate: '48000', cbr: '0' };
  const re = new RegExp('a=fmtp:' + pt + ' ([^\\r\\n]*)');
  const join = (o) => Object.entries(o).map(([k, v]) => (v === undefined ? k : k + '=' + v)).join(';');
  if (re.test(sdp)) return sdp.replace(re, (_, p) => { const o = {}; p.split(';').forEach((kv) => { const [k, v] = kv.split('='); if (k) o[k] = v; }); return 'a=fmtp:' + pt + ' ' + join({ ...o, ...want }); });
  return sdp.replace(m[0], m[0] + '\r\na=fmtp:' + pt + ' ' + join(want));
}
/* لایه‌های زمانی SVC (L1T3): با افت شبکه فقط فریم‌های لایهٔ بالا از دست می‌روند و تصویر پایه سالم می‌ماند */
const svcOn = () => { try { return localStorage.getItem('svc') === '1'; } catch { return false; } };
let _svcOK = null;
function svcCodecOK() {
  if (_svcOK !== null) return _svcOK;
  try { const pc = new RTCPeerConnection(); const t = pc.addTransceiver('video', { sendEncodings: [{ scalabilityMode: 'L1T3' }] }); _svcOK = (t.sender.getParameters().encodings || []).some((e) => e.scalabilityMode === 'L1T3'); pc.close(); } catch { _svcOK = false; }
  return _svcOK;
}
/* SVC فقط برای تماس‌گیرنده: روی طرف پاسخ‌دهنده addTransceiver یک m-line جدا می‌سازد که در answer نمی‌آید و تصویرش هرگز به مقابل نمی‌رسد */
function addTracksSvc(pc, stream, caller) {
  stream.getTracks().forEach((t) => {
    if (caller && t.kind === 'video' && svcOn() && svcCodecOK() && pc.addTransceiver) {
      try { pc.addTransceiver(t, { direction: 'sendrecv', streams: [stream], sendEncodings: [{ scalabilityMode: 'L1T3' }] }); window.__svc = 1; return; } catch (e) { console.warn('svc', e); }
    }
    pc.addTrack(t, stream);
  });
}
async function mkOffer(pc) { const o = await pc.createOffer(); o.sdp = tuneSdp(o.sdp); await pc.setLocalDescription(o); return pc.localDescription; }
async function mkAnswer(pc) { const o = await pc.createAnswer(); o.sdp = tuneSdp(o.sdp); await pc.setLocalDescription(o); return pc.localDescription; }
function prefCodecs(pc) {
  try {
    const caps = RTCRtpSender.getCapabilities('video'); if (!caps) return;
    const mobile = /Android|iPhone|iPad/i.test(navigator.userAgent), order = mobile ? ['video/vp8', 'video/h264', 'video/vp9', 'video/av1'] : ['video/vp9', 'video/vp8', 'video/h264', 'video/av1'];
    const rank = (c) => { const m = c.mimeType.toLowerCase(); let i = order.indexOf(m); if (i < 0) i = 9; if (m === 'video/h264' && c.sdpFmtpLine && !/profile-level-id=42/.test(c.sdpFmtpLine)) i += 0.5; return i; };
    const codecs = [...caps.codecs].sort((a, b) => rank(a) - rank(b));
    try { const ac = RTCRtpSender.getCapabilities('audio'); if (ac) { const red = ac.codecs.filter((c) => /audio\/red/i.test(c.mimeType)), rest = ac.codecs.filter((c) => !/audio\/red/i.test(c.mimeType)); if (red.length) pc.getTransceivers().forEach((t) => { if (t.sender && t.sender.track && t.sender.track.kind === 'audio' && t.setCodecPreferences) t.setCodecPreferences([...red, ...rest]); }); } } catch {}
    pc.getTransceivers().forEach((t) => { if (t.sender && t.sender.track && t.sender.track.kind === 'video' && t.setCodecPreferences) t.setCodecPreferences(codecs); });
  } catch {}
}
async function tuneSenders(pc, peers = 1) {
  const q = QUAL();
  for (const s of pc.getSenders()) {
    if (!s.track) continue;
    try {
      const p = s.getParameters(); if (!p.encodings || !p.encodings.length) p.encodings = [{}];
      const e = p.encodings[0]; e.priority = 'high'; e.networkPriority = 'high';
      if (s.track.kind === 'video') { e.maxBitrate = peers > 2 ? Math.min(q.vbr, 1200000) : q.vbr; e.maxFramerate = q.fps; p.degradationPreference = 'balanced'; s.track.contentHint = 'motion'; }
      else { e.maxBitrate = q.abr; s.track.contentHint = 'speech'; }
      await s.setParameters(p);
    } catch {}
  }
}
const micG = () => { try { const v = parseFloat(localStorage.getItem('micg')); return v > 0 ? v : 1.8; } catch { return 1.8; } };
/* بلندکردن و یکنواخت‌کردن صدای میکروفون: بهره + کمپرسور + محدودکننده (جلوگیری از اعوجاج) */
function micChain(ctx, from, to) {
  const g = ctx.createGain(); g.gain.value = micG();
  const gate = ctx.createGain(); gate.gain.value = 1; const an = ctx.createAnalyser(); an.fftSize = 512; from.connect(an); const buf = new Float32Array(512); let hold = 0, open = true;
  let nf = 0.01; const iv = setInterval(() => { if (ctx.state === 'closed') return clearInterval(iv); an.getFloatTimeDomainData(buf); let s = 0; for (let i = 0; i < 512; i++) s += buf[i] * buf[i]; const rms = Math.sqrt(s / 512);
    /* کف نویز را خودش یاد می‌گیرد: سریع پایین می‌آید، آهسته بالا می‌رود */
    if (rms < nf) nf = nf * 0.9 + rms * 0.1; else nf = Math.min(0.05, nf * 1.002 + rms * 0.0004);
    const thr = Math.max(0.004, Math.min(0.04, nf * 2.8));
    if (rms > thr) { hold = 12; } else if (hold > 0) hold--; const want = hold > 0; if (want !== open) { open = want; gate.gain.setTargetAtTime(want ? 1 : 0.06, ctx.currentTime, want ? 0.01 : 0.12); } }, 25);
  const c = ctx.createDynamicsCompressor(); c.threshold.value = -28; c.knee.value = 20; c.ratio.value = 3.5; c.attack.value = 0.004; c.release.value = 0.2;
  const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.05;
  from.connect(g); g.connect(c); c.connect(lim); lim.connect(gate); gate.connect(to); return g;
}
async function aiDenoise(st, tok, noDn) {
  const raw = st.getAudioTracks()[0]; if (!raw) return;
  const ctx = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' });
  try {
    await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 1500))]); if (ctx.state !== 'running') throw new Error('audio ctx suspended');
    const src = ctx.createMediaStreamSource(new MediaStream([raw])), dest = ctx.createMediaStreamDestination();
    if (noDn) micChain(ctx, src, dest);
    else {
      const ns = await import('/fx/ns/index.js');
      const bin = await ns.loadRnnoise({ url: '/fx/ns/rnnoise.wasm', simdUrl: '/fx/ns/rnnoise_simd.wasm' });
      await ctx.audioWorklet.addModule('/fx/ns/rnnoise/workletProcessor.js');
      const node = new ns.RnnoiseWorkletNode(ctx, { wasmBinary: bin, maxChannels: 1 });
      src.connect(node); micChain(ctx, node, dest);
    }
    if (tok && tok.dead) throw new Error('denoise timeout');
    const proc = dest.stream.getAudioTracks()[0]; proc.contentHint = 'speech';
    st.removeTrack(raw); st.addTrack(proc); st._dn = { ctx, raw };
  } catch (e) { try { ctx.close(); } catch {} if (!noDn) raw.applyConstraints({ noiseSuppression: true }).catch(() => {}); throw e; }
}
function stopDn(st) { if (st && st._dn) { try { st._dn.raw.stop(); } catch {} try { st._dn.ctx.close(); } catch {} st._dn = null; } }
async function getMedia(video) {
  const q = QUAL(), dn = dnOn();
  const gum = (c) => navigator.mediaDevices.getUserMedia(c);
  let st;
  try {
    st = await gum({
      audio: { echoCancellation: true, noiseSuppression: !dn, autoGainControl: true, channelCount: 1, sampleRate: 48000, voiceIsolation: !dn },
      video: video ? { facingMode: 'user', width: { ideal: q.w }, height: { ideal: q.h }, frameRate: { ideal: q.fps, max: 30 } } : false,
    });
  } catch (e1) {
    window.__mediaErr = (e1 && e1.name) + ': ' + (e1 && e1.message);
    if (e1 && e1.name === 'NotAllowedError') throw e1;
    try { st = await gum({ audio: true, video: video ? { facingMode: 'user' } : false }); }
    catch (e2) {
      window.__mediaErr += ' | ' + (e2 && e2.name);
      if (!video || (e2 && e2.name === 'NotAllowedError')) throw e2;
      st = await gum({ audio: true, video: false }); toast('دوربین کار نکرد؛ فقط صدا وصل شد — خطا: ' + (window.__mediaErr || '?'), 9000);
    }
  }
  const at = st.getAudioTracks()[0], vt = st.getVideoTracks()[0]; if (at) at.contentHint = 'speech'; if (vt) vt.contentHint = 'motion';
  { const tok = { dead: false }; await Promise.race([aiDenoise(st, tok, !dn), new Promise((_, rj) => setTimeout(() => { tok.dead = true; rj(new Error('denoise timeout')); }, 5000))]).catch((e) => console.warn('denoise', e)); }
  return st;
}
async function makePC() {
  let ice = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
  try { ice = await api('/api/ice'); } catch {}
  const pc = new RTCPeerConnection({ ...ice, ...icePol(), bundlePolicy: 'max-bundle', iceCandidatePoolSize: 2 });
  call.pc = pc;
  // سطر عیب‌یابی زیر صفحه تماس: نوع کاندیدهای محلی (h=host s=srflx r=relay)، تعداد کاندیدهای دریافتی، خطای TURN
  const dbg = { l: { host: 0, srflx: 0, relay: 0 }, r: 0, err: '' };
  call.dbg = dbg;
  const turnN = (ice.iceServers || []).flatMap((x) => [].concat(x.urls || [])).filter((u) => String(u).startsWith('turn')).length;
  pc.onicecandidateerror = (e) => { dbg.err = (e.errorCode || '') + ' ' + String(e.url || '').slice(0, 40); };
  const dt = setInterval(() => { const d = $('#callDbg'); if (!call || call.pc !== pc) { clearInterval(dt); if (d) d.textContent = ''; return; }
    if (d) d.textContent = `ice:${pc.iceConnectionState} sig:${pc.signalingState} local h${dbg.l.host} s${dbg.l.srflx} r${dbg.l.relay} remote ${dbg.r} turn-urls:${turnN}${dbg.err ? ' err:' + dbg.err : ''}`; }, 700);
  addTracksSvc(pc, call.stream, call.role === 'caller'); prefCodecs(pc);
  pc.onicecandidate = (e) => { if (e.candidate && call) { const t = e.candidate.type; if (t in dbg.l) dbg.l[t]++; } if (e.candidate && call) sendSignal(call.peer, { k: 'cand', id: call.id, c: e.candidate.toJSON() }).catch(() => {}); };
  pc.ontrack = (e) => { el.rv.srcObject = e.streams[0]; el.rv.play().catch(() => {}); };
  pc.onconnectionstatechange = () => {
    if (!call) return;
    if (pc.connectionState === 'connected') { onConnected(); tuneSenders(pc); startStats(pc); }
    const id = call.id, st = pc.connectionState;
    if (st === 'connected') { call.rst = 0; el.state.classList.remove('weak'); }
    if (st === 'failed' || st === 'disconnected') {
      if (call.t0) { restartCall('شبکه تغییر کرد؛ در حال اتصال دوباره…'); setTimeout(() => { if (call && call.id === id && call.pc === pc && pc.connectionState !== 'connected') endCall('ارتباط قطع شد', true); }, 25000); }
      else if (st === 'failed') {
        if (!call.preRetry && call.role === 'caller') { call.preRetry = 1; clog('ice-fail-retry', 'turn=' + turnN + ' r=' + dbg.l.relay); restartCall('در حال تلاش دوباره برای اتصال…'); setTimeout(() => { if (call && call.id === id && call.pc === pc && pc.connectionState !== 'connected') endCall(turnN ? 'اتصال برقرار نشد' : 'اتصال برقرار نشد (سرور رله TURN فعال نیست؛ بین دو شبکهٔ دیتا یا Wi-Fi مختلف معمولاً لازم است)', true); }, 15000); }
        else endCall(turnN ? 'اتصال برقرار نشد' : 'اتصال برقرار نشد (سرور رله TURN فعال نیست؛ بین دو شبکهٔ دیتا یا Wi-Fi مختلف معمولاً لازم است)', true);
      }
      else setTimeout(() => { if (call && call.id === id && pc.connectionState === 'disconnected') endCall('ارتباط قطع شد', true); }, 8000);
    }
  };
}
let statT = null;
/* تغییر شبکه (Wi-Fi ↔ دیتا) حین تماس یا حین اتصال: بدون انتظار برای قطع‌شدن، ICE را دوباره راه بینداز */
(() => {
  let last = '';
  const kick = () => { const c = call; if (!c || !c.pc || c.pc.connectionState === 'closed') return; clog('net-change', (navigator.connection && navigator.connection.type) || ''); if (c.t0 || c.role === 'caller') restartCall('شبکه تغییر کرد؛ در حال اتصال دوباره…'); };
  window.addEventListener('online', () => setTimeout(kick, 800));
  try { const cn = navigator.connection; if (cn) cn.addEventListener('change', () => { const k = (cn.type || '') + '|' + (cn.effectiveType || ''); if (k !== last) { last = k; setTimeout(kick, 1200); } }); } catch {}
})();
function startStats(pc) {
  clearInterval(statT); let prev = null, pl = 0, pr = 0; const q = $('#callQ');
  statT = setInterval(async () => {
    if (!call || call.pc !== pc) { clearInterval(statT); q.hidden = true; return; }
    try {
      const rep = await pc.getStats(); let vin, rtt, rel = false, lost = 0, recv = 0; const now = Date.now();
      rep.forEach((r) => { if (r.type === 'inbound-rtp' && r.kind === 'video') vin = r; if (r.type === 'inbound-rtp') { lost += r.packetsLost || 0; recv += r.packetsReceived || 0; } if (r.type === 'candidate-pair' && (r.nominated || r.state === 'succeeded') && r.currentRoundTripTime !== undefined) rtt = r.currentRoundTripTime; if (r.type === 'local-candidate' && r.candidateType === 'relay') rel = true; });
      const dl = lost - pl, dr = recv - pr; pl = lost; pr = recv; try { XT4.onStats({ rtt, lossRatio: dl + dr > 20 ? Math.max(0, dl) / (dl + dr) : 0 }); } catch {}
      const parts = [];
      if (vin && vin.frameWidth) { const kbps = prev ? Math.round(((vin.bytesReceived - prev.b) * 8) / (now - prev.t)) : 0; prev = { b: vin.bytesReceived, t: now }; parts.push(vin.frameHeight + 'p', Math.round(vin.framesPerSecond || 0) + ' fps', (kbps / 1000).toFixed(1) + ' Mbps'); }
      if (rtt !== undefined) parts.push('تأخیر ' + Math.round(rtt * 1000) + 'ms');
      if (recv > 50 && lost / (lost + recv) > 0.03) parts.push('⚠ افت بسته ' + Math.round((100 * lost) / (lost + recv)) + '%');
      parts.push(rel ? 'رله' : 'مستقیم');
      q.textContent = parts.join(' · '); q.hidden = false;
    } catch {}
  }, 2000);
}
function showCall(video, state) {
  el.call.hidden = false; el.call.className = (video ? 'video' : 'audio') + ' calling'; el.name.textContent = call.peer; el.state.textContent = state;
  paintAv($('#callAvatar'), call.peer); el.name.textContent = titleOf(call.peer); { const [a, b] = hueOf(call.peer); el.call.style.setProperty('--a', a); el.call.style.setProperty('--b', b); }
  el.lv.srcObject = call.stream; el.lv.hidden = !video;
  $('#cMute').className = ''; $('#cCam').className = ''; $('#cCam').hidden = !video;
}
function onConnected() {
  if (call.t0) return; uiPoke($('#call'), () => call && call.t0 && call.video);
  call.t0 = Date.now(); ring(false); el.call.classList.add('connected'); el.call.classList.remove('calling');
  tickTimer = setInterval(() => { const s = Math.floor((Date.now() - call.t0) / 1000); el.state.textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0') + (navigator.onLine === false ? ' · 📵 اینترنت قطع شد' : call.pc && call.pc.connectionState && call.pc.connectionState !== 'connected' ? (call.reconn ? ' · 🔄 اتصال دوباره…' : ' · ⚠️ اتصال ضعیف') : ''); }, 500);
  if (navigator.wakeLock) navigator.wakeLock.request('screen').then((w) => (wake = w)).catch(() => {});
}

/* ---------- پیام وضعیت تماس (مثل واتساپ): برقراری تماس → زنگ می‌خورد → در حال اتصال؛ و حالت بدون اینترنت ---------- */
const wsUp = () => !!(S.ws && S.ws.readyState === 1);
const netUp = () => navigator.onLine !== false && wsUp();
function callStatus() {
  if (!call || call.t0 || call.role !== 'caller') return;
  const ph = call.ph || 'calling';
  const stale = ph === 'calling' && call.offerTs && !call.ack && Date.now() - call.offerTs > 6000;
  el.state.textContent = !netUp() || stale ? '📵 اینترنت ندارید؛ منتظر اتصال…' : ph === 'ringing' ? '🔔 زنگ می‌خورد…' : ph === 'connecting' ? 'در حال اتصال…' : 'در حال برقراری تماس…';
}
async function waitNet(ms) { const t = Date.now(); while (!netUp() && Date.now() - t < ms) { callStatus(); await new Promise((r) => setTimeout(r, 400)); if (!call) return false; } return netUp(); }
setInterval(() => { try { callStatus(); } catch {} }, 1000);
window.addEventListener('offline', () => { callStatus(); }); window.addEventListener('online', () => { setTimeout(callStatus, 300); });

/* ---------- تماسی که بدون اینترنت گرفته شد: بعد از وصل‌شدن اینترنت به‌صورت پیام برای مخاطب می‌رود ---------- */
async function queueCallNote(peer, video) {
  const q = (await kvGet('callq').catch(() => null)) || []; q.push({ peer, video: !!video, ts: Date.now() }); await kvSet('callq', q.slice(-10));
}
async function flushCallNotes() {
  if (!wsUp()) return; let q; try { q = (await kvGet('callq')) || []; } catch { return; } if (!q.length) return;
  await kvSet('callq', []);
  for (const n of q) {
    try { const hh = new Date(n.ts).toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit' });
      await sendMessage(n.peer, { t: (n.video ? '📹 ' : '📞 ') + 'تلاش برای تماس ' + (n.video ? 'تصویری' : 'صوتی') + ' (ساعت ' + hh + ') — اینترنت من قطع بود؛ الان وصل شدم.' }, { noReply: true }); }
    catch { const r = (await kvGet('callq').catch(() => null)) || []; r.push(n); await kvSet('callq', r); }
  }
}
setInterval(() => { flushCallNotes().catch(() => {}); }, 4000);
window.addEventListener('online', () => setTimeout(() => flushCallNotes().catch(() => {}), 2500));
setInterval(() => { try { if (window.AndroidApp && AndroidApp.setInCall) { const v = !!call && $('#incoming').hidden; if (v !== window.__ic) { window.__ic = v; AndroidApp.setInCall(v); } } } catch {} }, 700);
async function startCall(video) {
  const peer = S.cur; if (!peer) return;
  if (call && !call.t0 && Date.now() - (call.born || 0) > 60000) { try { endCall('', false, true); } catch {} call = null; }
  if (call) return toast('یک تماس باز است');
  if (isGroup(peer)) return startGroupCall(video);
  if (g || pendingInv) return toast('تماس دیگری باز است');
  let p; try { p = await getPeer(peer); } catch (e) { return toast(e.message); }
  if (p.changed) return toast('اول کلید جدید مخاطب را بپذیرید');
  call = { peer, id: uid(), video, role: 'caller', cand: [], born: Date.now() }; clog('startCall', peer); toast('در حال آماده‌سازی تماس…');
  try { call.stream = await getMedia(video); } catch (e) { console.warn(e); call = null; return toast('دسترسی به میکروفون/دوربین داده نشد (' + ((e && e.name) || '?') + ')'); }
  showCall(video, 'در حال برقراری تماس…'); call.ph = 'calling'; callStatus(); ring(true, 'back');
  try {
    if (!netUp() && !(await waitNet(25000))) { try { endCall('اینترنت ندارید؛ تماس برقرار نشد', false, false); } catch {} return; }
    await makePC();
    await mkOffer(call.pc);
    call.offerTs = Date.now(); call.sent = wsUp();
    await sendSignal(peer, { k: 'offer', id: call.id, video, sdp: call.pc.localDescription.toJSON() });
  } catch (e) { console.error('startCall', e); toast('تماس برقرار نشد: ' + (e.message || e)); try { endCall('', false, true); } catch {} call = null; return; }
  const id = call.id; setTimeout(() => { if (call && call.id === id && !call.t0) endCall('پاسخی داده نشد', true, true); }, 45000);
}
async function acceptCall() {
  const c = call; if (!c || c.role !== 'callee') return;
  $('#incoming').hidden = true; ring(false);
  try { c.stream = await getMedia(c.video); } catch (e) { toast('دسترسی به میکروفون/دوربین داده نشد (' + ((e && e.name) || '?') + ')'); clog('callee-getMedia-fail', window.__mediaErr || String(e)); return endCall('', true, false, 'nomedia'); }
  showCall(c.video, 'در حال اتصال…');
  await makePC();
  await c.pc.setRemoteDescription(c.offer);
  for (const x of c.cand.splice(0)) await c.pc.addIceCandidate(x).catch(() => {});
  await mkAnswer(c.pc);
  await sendSignal(c.peer, { k: 'answer', id: c.id, sdp: c.pc.localDescription.toJSON() });
}
window.__nativeAnswer = () => { if (pendingInv) joinGroupCall(); else if (call && call.role === 'callee' && !call.pc) acceptCall(); else window.__wantAnswer = Date.now(); };
/* گزارش فنی تماس: آخرین رویدادها برای عیب‌یابی (☰ ← تنظیمات ← گزارش فنی تماس) */
const CLOG = (() => { try { return JSON.parse(localStorage.getItem('clog') || '[]'); } catch { return []; } })();
function clog(ev, extra) {
  const c = call; const st = c ? `[${c.role}${c.video ? '/video' : '/audio'} ${String(c.id).slice(0, 4)} ${c.peer} ph=${c.ph || ''} t0=${c.t0 ? 1 : 0} pc=${c.pc ? c.pc.connectionState + '/' + c.pc.iceConnectionState : '-'} age=${Math.round((Date.now() - (c.born || Date.now())) / 1000)}s]` : '[no-call]';
  CLOG.push(new Date().toTimeString().slice(0, 8) + ' ws=' + (S.ws ? S.ws.readyState : '-') + ' ' + st + ' ' + ev + (extra ? ' ' + extra : '')); if (CLOG.length > 80) CLOG.splice(0, CLOG.length - 80);
  try { localStorage.setItem('clog', JSON.stringify(CLOG)); } catch {}
}
window.clogText = () => 'build=' + (window.BUILD || '?') + ' js=53 ua=' + navigator.userAgent.slice(-60) + '\n' + CLOG.join('\n');
async function onSignal(d) {
  if (XT11.kidOn() && !XT11.kidOk(d.from)) return;
  let s; try { s = await decryptWithRetry(d.from, d); } catch (e) { toast('پیام تماس از ' + d.from + ' رمزگشایی نشد؛ شاید کلید عوض شده. هر دو از حساب خارج و دوباره وارد شوید'); return; }
  if (typeof s.k === 'string' && s.k[0] === 'g') return onGSignal(d, s);
  if (s.k === 'offer') {
    clog('offer-in', d.from + ' id=' + String(s.id).slice(0, 4) + (s.video ? ' video' : ' audio'));
    if (call && call.id === s.id) return; // همان زنگ دوباره رسیده
    /* تماس نیمه‌جان قبلی (مثلاً از همان مخاطب یا بدون اتصال و قدیمی) نباید زنگ جدید را «مشغول» کند */
    if (call && (call.peer === d.from || (!call.t0 && Date.now() - (call.born || 0) > 40000) || (call.pc && /closed|failed/.test(call.pc.connectionState)))) { clog('stale-call-dropped', 'for new offer'); try { endCall('', false, false, 'replaced'); } catch {} call = null; }
    if (call || g || pendingInv) { clog('busy-reject', 'call=' + !!call + ' g=' + !!g + ' inv=' + !!pendingInv); toast('تماس ورودی از ' + d.from + ' رد شد چون تماس قبلی هنوز باز است'); return sendSignal(d.from, { k: 'bye', id: s.id, why: 'busy' }).catch(() => {}); }
    call = { peer: d.from, id: s.id, video: !!s.video, role: 'callee', offer: s.sdp, cand: [] };
    contact(d.from); paintAv($('#inAvatar'), d.from); $('#inName').textContent = titleOf(d.from); $('#inKind').textContent = s.video ? 'تماس تصویری ورودی…' : 'تماس صوتی ورودی…';
    $('#incoming').hidden = false; ring(true); sendSignal(d.from, { k: 'ringing', id: s.id }).catch(() => {});
    if (window.__wantAnswer && Date.now() - window.__wantAnswer < 60000) { window.__wantAnswer = 0; acceptCall(); return; } // «پاسخ» از اعلان اندروید
    if (document.visibilityState !== 'visible') notify(d.from, { body: 'تماس ورودی 📞', tag: 'call', requireInteraction: true, vibrate: [300, 150, 300, 150, 300] });
    return;
  }
  if (!call || call.id !== s.id || call.peer !== d.from) return;
  if (s.k === 'ringing') { if (call.role === 'caller' && !call.t0 && call.ph !== 'connecting') { call.ph = 'ringing'; call.ack = true; callStatus(); } return; }
  if (s.k === 'vpause') { try { XT4.peerVideo(!!s.on); } catch {} return; }
  if (s.k === 'rreq') { if (call.role === 'caller') restartCall(); return; }
  if (s.k === 'roffer' && call.pc) { await call.pc.setRemoteDescription(s.sdp); await mkAnswer(call.pc); await sendSignal(d.from, { k: 'ranswer', id: call.id, sdp: call.pc.localDescription.toJSON() }); return; }
  if (s.k === 'ranswer' && call.pc) { await call.pc.setRemoteDescription(s.sdp).catch(() => {}); return; }
  if (s.k === 'answer' && call.pc) { call.ph = 'connecting'; callStatus(); await call.pc.setRemoteDescription(s.sdp); }
  else if (s.k === 'cand') { if (call.dbg) call.dbg.r++; if (call.pc && call.pc.remoteDescription) await call.pc.addIceCandidate(s.c).catch(() => {}); else call.cand.push(s.c); }
  else if (s.k === 'bye' && s.why === 'upgrade') { S.upg = { peer: d.from, ts: Date.now() }; endCall('تماس به تماس گروهی تبدیل می‌شود…', false); }
  else if (s.k === 'bye') { clog('bye-in', 'why=' + s.why); endCall(s.why === 'busy' ? 'مخاطب در تماس دیگری است' : s.why === 'reject' ? 'تماس رد شد' : s.why === 'nomedia' ? 'میکروفون/دوربین مخاطب اجازه نداشت' : 'تماس پایان یافت', false, false, 'r:' + (s.why || 'end')); }
}
function endCall(msg, notify = true, noAnswer = false, why) {
  const c = call; if (!c) return;
  clog('endCall', JSON.stringify({ msg, notify, noAnswer, why }) + ' ' + String(new Error().stack || '').split('\n').slice(2, 4).map((x) => x.trim().replace(/https?:\/\/[^/]+/, '')).join(' < '));
  if (c.role === 'caller' && !c.t0 && !c.sent && !isGroup(c.peer)) queueCallNote(c.peer, c.video); if (window.FX) FX.stop(); $('#fxPanel').hidden = true; try { XT3.onCallEnd(c); XT4.reset(c); } catch {} call = null;
  if (notify) sendSignal(c.peer, { k: 'bye', id: c.id, why: why || (c.role === 'callee' && !c.t0 && !c.pc ? 'reject' : 'end') }).catch(() => {});
  ring(false); clearInterval(tickTimer); if (wake) wake.release().catch(() => {}); wake = null;
  try { c.pc && c.pc.close(); } catch {}
  stopDn(c.stream); c.stream && c.stream.getTracks().forEach((t) => t.stop());
  el.rv.srcObject = null; el.lv.srcObject = null; el.call.hidden = true; $('#callQ').hidden = true; clearInterval(statT); el.call.classList.remove('connected', 'mini', 'hideui'); $('#incoming').hidden = true;
  const kind = c.video ? 'تماس تصویری' : 'تماس صوتی';
  const dir = c.role === 'caller' ? 'out' : 'in';
  let log = '';
  if (c.t0) {
    const s = Math.floor((Date.now() - c.t0) / 1000); log = `📞 ${kind} — ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    logCall({ peer: c.peer, dir, status: 'done', video: c.video, ts: c.t0, dur: s });
  } else if (c.role === 'callee') {
    // اگر خودم رد کرده‌ام ثبت می‌شود؛ اگر زنگ‌زننده قطع کرده، سرور «تماس از دست رفته» را جدا می‌فرستد
    if (notify) { log = `📵 ${kind} رد شد`; logCall({ peer: c.peer, dir, status: 'rejected', video: c.video, ts: Date.now() }); }
  } else {
    const rr = /^r:/.test(why || '') ? why.slice(2) : '';
    const status = rr === 'reject' ? 'rejected' : rr === 'busy' ? 'busy' : rr === 'nomedia' ? 'nomedia' : noAnswer ? 'noans' : msg === 'اتصال برقرار نشد' || msg === 'ارتباط قطع شد' ? 'failed' : 'cancel';
    log = `📵 ${kind} — ${noAnswer ? 'بی‌پاسخ' : status === 'cancel' ? 'لغو شد' : status === 'rejected' ? 'مخاطب رد کرد' : status === 'busy' ? 'مخاطب مشغول بود' : status === 'nomedia' ? 'میکروفون/دوربین مخاطب اجازه نداشت' : 'بدون اتصال'}`;
    if (c.role === 'caller' && c.sent && (noAnswer || /در دسترس نیست/.test(msg || '')) && !isGroup(c.peer)) setTimeout(() => XT3.afterMissed(c.peer, c.video), 700);
    logCall({ peer: c.peer, dir, status, video: c.video, ts: Date.now() });
  }
  if (log) pushMsg(c.peer, { id: '', me: false, sys: true, t: log, ts: Date.now() });
  if (msg) toast(msg);
}

/* ---------- ورود / خروج ---------- */
let mode = 'login';
function setMode(m) { mode = m; $('#tabLogin').className = m === 'login' ? 'on' : ''; $('#tabReg').className = m === 'reg' ? 'on' : ''; $('#fInvite').hidden = m !== 'reg'; $('#fInvite').required = m === 'reg'; $('#fGo').textContent = m === 'login' ? 'ورود' : 'ساخت حساب'; $('#fPass').autocomplete = m === 'login' ? 'current-password' : 'new-password'; $('#authErr').textContent = ''; }
$('#tabLogin').onclick = () => setMode('login'); $('#tabReg').onclick = () => setMode('reg');
$('#authForm').onsubmit = async (e) => {
  e.preventDefault(); $('#authErr').textContent = ''; $('#fGo').disabled = true;
  try {
    const username = $('#fUser').value.trim().toLowerCase();
    const prev = await kvGet('me'); if (prev && prev !== username) await kvWipe();
    await ensureKeys();
    const r = await api(mode === 'login' ? '/api/login' : '/api/register', { username, password: $('#fPass').value, invite: $('#fInvite').value.trim(), pubkey: JSON.stringify(S.pub) });
    S.token = r.token; S.me = r.username; await kvSet('me', S.me); await kvSet('token', S.token);
    $('#fPass').value = ''; await startApp();
  } catch (x) { $('#authErr').textContent = x.message; } finally { $('#fGo').disabled = false; }
};
async function startApp() {
  await ensureKeys(); S.contacts = (await kvGet('contacts')) || []; if (S.contacts.some((x) => x.name === 'b:clips')) { S.contacts = S.contacts.filter((x) => x.name !== 'b:clips'); await kvSet('contacts', S.contacts); await kvDel('chat:b:clips'); } S.calls = (await kvGet('calls')) || []; S.hide = !!(await kvGet('hidePres'));
  try { S.callq = 0; const q = await kvGet('outbox'); if (Array.isArray(q) && q.length) S.outbox.push(...q.filter((o) => o && o.type === 'msg')); } catch {}
  $('#auth').hidden = true; $('#app').hidden = false; $('#meName').textContent = S.me; loadProf(S.me, true); paintAv($('#meAv'), S.me); renderContacts(); connect(); XT.ensureBot(); XT2.init();
  if (window.AndroidApp) try { AndroidApp.setSession(S.token, S.me); } catch {}
  setupPush();
  api('/api/me').then((r) => { S.admin = !!(r && r.admin); }).catch(() => {});
}
async function logout(expired) {
  if (window.AndroidApp) try { AndroidApp.clearSession(); } catch {}
  await dropPush();
  S.token = null; await kvSet('token', null); if (S.ws) S.ws.close(); S.ws = null; S.cur = null; S.peers.clear(); S.chats.clear(); S.calls = []; showTab('chats');
  document.body.classList.remove('inroom'); $('#app').hidden = true; $('#room').hidden = true; $('#empty').hidden = false; $('#auth').hidden = false;
  if (expired === true) $('#authErr').textContent = 'نشست منقضی شد؛ دوباره وارد شوید';
}
$('#btnLogout').onclick = async () => { if (await ask('خروج از حساب', { msg: 'تاریخچه چت روی این دستگاه می‌ماند.', ok: 'خروج' })) logout(); };

/* ---------- رویدادهای رابط ---------- */
$('#addForm').onsubmit = async (e) => {
  e.preventDefault(); const n = $('#addName').value.trim().toLowerCase(); if (!n) return;
  if (n === S.me) return toast('این خودتان هستید');
  try { await getPeer(n); contact(n); await saveContacts(); $('#addName').value = ''; openChat(n); } catch (x) { toast(x.message); }
};
function syncSend() { const has = $('#msgIn').value.trim().length > 0; $('#btnSend').hidden = !has; $('#btnMic').hidden = has; }
$('#sendForm').onsubmit = async (e) => { e.preventDefault(); const v = $('#msgIn').value; XT2.clearDraft(); $('#msgIn').value = ''; $('#msgIn').style.height = ''; syncSend(); e.target.querySelector('#msgIn').style.height = '44px'; await sendText(v); };
$('#msgIn').onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && window.innerWidth > 760) { e.preventDefault(); $('#sendForm').requestSubmit(); } };
$('#msgIn').oninput = (e) => { sendTyping(); syncSend(); e.target.style.height = "44px"; e.target.style.height = Math.max(44, Math.min(120, e.target.scrollHeight)) + 'px'; };
$('#btnAttach').onclick = () => XT.attach();
$('#fileIn').onchange = async (e) => { const fs = [...e.target.files]; e.target.value = ''; const vo = window.__vo; window.__vo = false; for (const f of fs) await sendFile(f, vo ? { vo: 1 } : {}); };
$('#btnMic').onclick = startRec; $('#recCancel').onclick = () => stopRec(true); $('#recSend').onclick = () => stopRec(false);
$('#meAv').onclick = () => XT5.meTap(openProfile); $('#peerAv').onclick = $('#room .title').onclick = () => S.cur && openContactProfile(S.cur);
$('#cpClose').onclick = closeProf; $('#cprof').onclick = (e) => { if (e.target.id === 'cprof') closeProf(); };
$('#cpMsg').onclick = () => { const k = cpKey; closeProf(); if (k) openChat(k); };
$('#cpVoice').onclick = async () => { const k = cpKey; closeProf(); if (k) { await openChat(k); startCall(false); } };
$('#cpVideo').onclick = async () => { const k = cpKey; closeProf(); if (k) { await openChat(k); startCall(true); } };
$('#cpVerify').onclick = async () => { const k = cpKey; closeProf(); if (k) { await openChat(k); $('#btnVerify').click(); } }; $('#btnMore').onclick = roomMenu; $('#btnSettings').onclick = settingsMenu; $('#replyX').onclick = clearReply;
$('#restoreIn').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) restoreFromFile(f); };
let srT; $('#searchIn').oninput = () => { clearTimeout(srT); srT = setTimeout(doSearch, 250); }; $('#btnGroup').onclick = createGroup;
$('#tabChats').onclick = () => showTab('chats'); $('#tabCalls').onclick = () => showTab('calls');
$('#btnBack').onclick = () => { document.body.classList.remove('inroom'); S.cur = null; renderContacts(); };
$('#btnVoice').onclick = () => startCall(false); $('#btnVideo').onclick = () => startCall(true);
$('#cEnd').onclick = () => endCall('', true);
$('#cFlip').onclick = () => { if (call && call.video && call.stream) withFxOff(() => flipStream(call.stream, call.pc ? [call.pc] : [], el.lv)); };
$('#gFlip').onclick = () => { if (g && g.video && g.stream) withFxOff(() => flipStream(g.stream, Object.values(g.pcs).map((e) => e.pc), g.self.v)); };
$('#cFx').onclick = openFx; $('#gFx').onclick = openFx; $('#fxClose').onclick = () => ($('#fxPanel').hidden = true);
$('#cAdd').onclick = addToCall;
$('#cMin').onclick = () => el.call.classList.add('mini'); $('#gMin').onclick = () => $('#gcall').classList.add('mini');
$('#callBar').onclick = () => { el.call.classList.remove('mini'); $('#gcall').classList.remove('mini'); };
$('#call').addEventListener('click', () => uiPoke($('#call'), () => call && call.t0 && call.video));
$('#gcall').addEventListener('click', () => uiPoke($('#gcall'), () => g && g.t0 && g.video));
setInterval(() => {
  const act = call || g, mini = (call && el.call.classList.contains('mini')) || (g && $('#gcall').classList.contains('mini')), b = $('#callBar');
  b.hidden = !(act && mini); if (b.hidden) return;
  const t0 = act.t0, sec = t0 ? Math.floor((Date.now() - t0) / 1000) : 0;
  $('#callBarTxt').textContent = 'تماس با ' + (call ? titleOf(call.peer) : titleOf(g.key)) + ' — ' + (t0 ? String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0') : 'در حال اتصال…');
}, 1000);
$('#inYes').onclick = () => (pendingInv ? joinGroupCall() : acceptCall()); $('#inNo').onclick = () => (pendingInv ? declineInv() : endCall('', true));
$('#gEnd').onclick = () => endGroupCall('', true);
$('#gMute').onclick = (e) => { if (!g || !g.stream) return; const t = g.stream.getAudioTracks()[0]; t.enabled = !t.enabled; e.currentTarget.className = t.enabled ? '' : 'off'; };
$('#gCam').onclick = (e) => { if (!g || !g.stream) return; const t = g.stream.getVideoTracks()[0]; if (!t) return; t.enabled = !t.enabled; e.currentTarget.className = t.enabled ? '' : 'off'; };
$('#cMute').onclick = (e) => { if (!call) return; const t = call.stream.getAudioTracks()[0]; t.enabled = !t.enabled; e.currentTarget.className = t.enabled ? '' : 'off'; };
$('#cCam').onclick = (e) => { if (!call) return; const t = call.stream.getVideoTracks()[0]; if (!t) return; t.enabled = !t.enabled; e.currentTarget.className = t.enabled ? '' : 'off'; };
$('#btnVerify').onclick = async () => { try { const p = await getPeer(S.cur); $('#safety').textContent = await safetyNumber(p); $('#modal').hidden = false; } catch (x) { toast(x.message); } };
$('#modalClose').onclick = () => ($('#modal').hidden = true);
$('#btnAccept').onclick = async () => { const p = S.peers.get(S.cur); if (!p) return; await kvSet('peer:' + p.name, { fp: p.fp, jwk: p.jwk }); p.changed = false; $('#keyWarn').hidden = true; pushMsg(p.name, { id: '', me: false, sys: true, t: '🔑 کلید امنیتی جدید پذیرفته شد', ts: Date.now() }); };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.cur) { const c = contact(S.cur); if (c.unread) { c.unread = 0; saveContacts(); } markRead(S.cur); refreshPresence(); } });

let toastT; function toast(t, ms) { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (e.hidden = true), ms || 3500); }

/* ---------- پوسته (شب / روز / خودکار) ---------- */
function applyTheme(t) {
  const root = document.documentElement;
  if (t === 'dark' || t === 'light' || t === 'amoled') { root.dataset.theme = t; try { localStorage.setItem('theme', t); } catch {} }
  else { delete root.dataset.theme; try { localStorage.removeItem('theme'); } catch {} }
  const bg = getComputedStyle(root).getPropertyValue('--bg').trim(), light = t === 'light' || (t !== 'dark' && t !== 'amoled' && matchMedia('(prefers-color-scheme: light)').matches);
  const mt = document.querySelector('meta[name=theme-color]'); if (mt) mt.content = bg;
  if (window.AndroidApp && AndroidApp.setBars) try { AndroidApp.setBars(bg, !light); } catch {}
}
const ACCENTS = {
  teal: ['فیروزه‌ای', null],
  blue: ['آبی', { '--acc': '#4da3ff', '--acc-ink': '#04182c', '--me': '#1f6fd1', '--me2': '#1a5cb0', '--tick': '#a9d0ff', '--me-txt': '#ffffff' }],
  purple: ['بنفش', { '--acc': '#a98bff', '--acc-ink': '#1a0f3a', '--me': '#6b49d6', '--me2': '#5a3bb8', '--tick': '#d6c9ff', '--me-txt': '#ffffff' }],
  pink: ['صورتی', { '--acc': '#ff7eb6', '--acc-ink': '#3a0a1f', '--me': '#c2306f', '--me2': '#a8285f', '--tick': '#ffc4dd', '--me-txt': '#ffffff' }],
  orange: ['نارنجی', { '--acc': '#ffa04d', '--acc-ink': '#2e1700', '--me': '#c2641a', '--me2': '#a85414', '--tick': '#ffd2a3', '--me-txt': '#ffffff' }],
  green: ['سبز', { '--acc': '#5fd47a', '--acc-ink': '#06230f', '--me': '#2a8a43', '--me2': '#237539', '--tick': '#b4efc3', '--me-txt': '#ffffff' }],
};
const curAccent = () => { try { const v = localStorage.getItem('acc'); return ACCENTS[v] ? v : 'teal'; } catch { return 'teal'; } };
function applyAccent(id) {
  const root = document.documentElement, all = Object.values(ACCENTS).filter((x) => x[1]).flatMap((x) => Object.keys(x[1]));
  [...new Set(all)].forEach((k) => root.style.removeProperty(k));
  const def = (ACCENTS[id] || ACCENTS.teal)[1]; if (def) Object.entries(def).forEach(([k, v]) => root.style.setProperty(k, v));
  try { if (id === 'teal') localStorage.removeItem('acc'); else localStorage.setItem('acc', id); } catch {}
}
const THEME_NAMES = { auto: 'خودکار (طبق گوشی)', dark: 'شب', amoled: 'شب مطلق (AMOLED)', light: 'روز' };
const curTheme = () => { try { return localStorage.getItem('theme') || 'auto'; } catch { return 'auto'; } };
try { matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { if (curTheme() === 'auto') applyTheme('auto'); }); } catch {}

/* ---------- شروع ---------- */
document.addEventListener('visibilitychange', () => { if (document.hidden && !call && !g && typeof rec !== 'undefined' && !rec && ringCtx) { try { ringCtx.close(); } catch {} ringCtx = null; } });
/* ---------- منوی هوش مصنوعی ---------- */
const AI = { hist: [], busy: false, on: null };
async function aiLoad() { try { AI.hist = (await kvGet('aiHist')) || []; } catch { AI.hist = []; } }
function aiSave() { kvSet('aiHist', AI.hist.slice(-40)).catch(() => {}); }
function aiRender(txt, host) {
  // نمایش امن: فقط بلوک کد (```) و کد درون‌خطی (`) و **پررنگ** را می‌سازد؛ همه چیز دیگر متن ساده است
  host.textContent = ''; const parts = txt.split(/```/);
  parts.forEach((p, i) => {
    if (i % 2) { const pre = document.createElement('pre'), c = document.createElement('code'); c.textContent = p.replace(/^[a-zA-Z0-9+#_-]*\n/, '').replace(/\n$/, ''); pre.appendChild(c); host.appendChild(pre); return; }
    p.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/).forEach((t) => {
      if (!t) return;
      if (t.length > 2 && t[0] === '`') { const c = document.createElement('code'); c.textContent = t.slice(1, -1); host.appendChild(c); }
      else if (t.length > 4 && t.startsWith('**')) { const b = document.createElement('b'); b.textContent = t.slice(2, -2); host.appendChild(b); }
      else host.appendChild(document.createTextNode(t));
    });
  });
}
function aiBubble(role, text) {
  const box = $('#aiMsgs'), d = document.createElement('div'); d.className = 'aim ' + (role === 'user' ? 'u' : role === 'err' ? 'err' : 'a'); d.dir = 'auto';
  if (role === 'assistant') { const body = document.createElement('div'); aiRender(text, body); d.appendChild(body); const cp = document.createElement('button'); cp.className = 'cp'; cp.textContent = 'کپی'; cp.onclick = () => { navigator.clipboard.writeText(text).then(() => toast('کپی شد')).catch(() => {}); }; d.appendChild(cp); }
  else d.textContent = text;
  box.appendChild(d); box.scrollTop = box.scrollHeight; return d;
}
function aiPaint() {
  const box = $('#aiMsgs'); box.textContent = '';
  if (!AI.hist.length) {
    const e = document.createElement('div'); e.className = 'aiempty'; e.textContent = 'سلام! هر سؤالی دارید بپرسید: توضیح یک موضوع، ترجمه، نوشتن متن، برنامه‌نویسی، آشپزی و…';
    ['یک نامه اداری کوتاه به زبان اسپانیایی برایم بنویس', 'تفاوت رمزنگاری متقارن و نامتقارن را ساده توضیح بده', 'یک برنامه غذایی ساده برای یک هفته پیشنهاد بده'].forEach((q) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = q; b.onclick = () => { $('#aiIn').value = q; aiAsk(); }; e.appendChild(b); });
    box.appendChild(e); return;
  }
  AI.hist.forEach((m) => aiBubble(m.role, m.content));
}
async function openAI() {
  $('#ai').hidden = false; await aiLoad(); aiPaint(); $('#aiIn').focus();
  if (AI.on === null) { try { AI.on = (await api('/api/ai/status')).on; } catch { AI.on = null; } }
  if (AI.on === false) aiBubble('err', 'هوش مصنوعی هنوز روی سرور فعال نشده است. مدیر باید کلید API را در برنامه «کلید» وارد کند.');
}
async function aiAsk() {
  const inp = $('#aiIn'), q = inp.value.trim(); if (!q || AI.busy) return;
  AI.busy = true; inp.value = ''; inp.style.height = ''; if (!AI.hist.length) $('#aiMsgs').textContent = '';
  AI.hist.push({ role: 'user', content: q }); aiBubble('user', q);
  const w = aiBubble('assistant', ''); w.firstChild.className = 'aidots'; w.firstChild.innerHTML = '<span></span><span></span><span></span>'; w.lastChild.hidden = true;
  try {
    const msgs = AI.hist.slice(-20).map((x) => ({ ...x })); if (XT2.tutorOn() && msgs.length) msgs[0].content = XT2.TUTOR + msgs[0].content;
    const r = await api('/api/ai', { messages: msgs });
    AI.hist.push({ role: 'assistant', content: r.reply }); w.remove(); aiBubble('assistant', r.reply); aiSave();
  } catch (e) {
    w.remove(); AI.hist.pop(); aiBubble('err', e.message || 'خطا'); inp.value = q;
  } finally { AI.busy = false; }
}
$('#btnMenu').onclick = () => XT.mainMenu(); $('#tabTV').onclick = () => XT.openTV(); $('#tabAI').onclick = openAI; $('#aiBack').onclick = () => { $('#ai').hidden = true; };
$('#aiClear').onclick = () => { if (AI.hist.length && !confirm('گفتگوی هوش مصنوعی پاک شود؟')) return; AI.hist = []; aiSave(); aiPaint(); };
$('#aiForm').onsubmit = (e) => { e.preventDefault(); aiAsk(); };
$('#aiIn').addEventListener('input', (e) => { e.target.style.height = 'auto'; e.target.style.height = Math.min(140, e.target.scrollHeight) + 'px'; });
$('#aiIn').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !/Android|iPhone|iPad/i.test(navigator.userAgent)) { e.preventDefault(); aiAsk(); } });

applyTheme(curTheme()); applyAccent(curAccent());
(async () => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  if (!window.crypto || !crypto.subtle) { $('#authErr').textContent = 'این برنامه فقط روی HTTPS کار می‌کند'; return; }
  const token = await kvGet('token'), me = await kvGet('me');
  if (token && me) {
    S.token = token; S.me = me;
    try { await api('/api/me'); await startApp(); } catch (x) { if (x.status === 401) { S.token = null; } else { try { await startApp(); } catch (y) { console.error('startApp', y); } } }
  }
  if (window.bootDone) bootDone();
  if (!idbOk) { try { toast('⚠️ حافظهٔ مرورگر در دسترس نیست؛ از Safari (نه نمای داخلی برنامه‌ها) و بدون حالت خصوصی باز کن وگرنه با بستن صفحه خارج می‌شوی'); } catch {} }
  if (window.AndroidApp && AndroidApp.uiReady) try { AndroidApp.uiReady(); } catch {}
})();
{ const lb = $('#langBtn'); if (lb) lb.onclick = () => setLang(EN ? 'fa' : 'en'); }

$('#replyStk').onclick = () => XT.openStk();


/* ---------- مینی‌پلیر سراسری زیر هدر (مثل واتساپ): با خروج از گفتگو قطع نمی‌شود ---------- */
const GP = { au: null, bars: [], key: '' };
function gpMake(host) {
  const b = document.createElement('div'); b.className = 'gplay'; b.hidden = true;
  const pp = document.createElement('button'); pp.type = 'button'; pp.className = 'gpp'; pp.textContent = '⏸';
  const t = document.createElement('div'); t.className = 'gpt'; const nm = document.createElement('b'); const sm = document.createElement('small'); t.append(nm, sm);
  const pg = document.createElement('i'); pg.className = 'gpg'; t.append(pg);
  const sp = document.createElement('button'); sp.type = 'button'; sp.className = 'gps'; sp.textContent = '1×';
  const x = document.createElement('button'); x.type = 'button'; x.className = 'gpx'; x.textContent = '✕'; x.title = 'توقف';
  b.append(pp, t, sp, x); host.after(b);
  pp.onclick = (e) => { e.stopPropagation(); const a = GP.au; if (a) (a.paused ? a.play().catch(() => {}) : a.pause()); };
  sp.onclick = (e) => { e.stopPropagation(); const a = GP.au; if (!a) return; const n = { 1: 1.5, 1.5: 2, 2: 1 }[a.playbackRate] || 1; a.playbackRate = n; gpPaint(); };
  x.onclick = (e) => { e.stopPropagation(); gpStop(); };
  t.onclick = () => { if (GP.key && typeof openChat === 'function') openChat(GP.key); };
  return { b, pp, nm, sm, pg, sp };
}
function gpStop() { const a = GP.au; GP.au = null; if (a) { try { a.pause(); a.currentTime = 0; } catch {} } gpPaint(); }
window.gpToggle = () => { const a = GP.au; if (a) (a.paused ? a.play().catch(() => {}) : a.pause()); };
window.gpStop = () => gpStop();
let gpLast = '';
function gpNative() { try { if (!window.AndroidApp || !AndroidApp.setPlaying) return; const a = GP.au; const k = a ? (a._nm || 'در حال پخش') + '|' + a.paused : ''; if (k === gpLast) return; gpLast = k; if (a) AndroidApp.setPlaying(a._nm || 'در حال پخش', a.paused); else AndroidApp.setPlaying('', false); } catch {} }
function gpPaint() {
  gpNative();
  const a = GP.au; const fm = (s) => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  GP.bars.forEach((o, i) => {
    const show = !!a && !(i === 1 && a.isConnected && !$('#room').hidden);
    o.b.hidden = !show; if (!a) return;
    o.pp.textContent = a.paused ? '▶' : '⏸'; o.nm.textContent = '🎵 ' + (a._nm || 'در حال پخش'); o.sm.textContent = (GP.key ? titleOf(GP.key) + ' · ' : '') + fm(a.currentTime) + ' / ' + fm(a.duration); o.sp.textContent = (a.playbackRate || 1) + '×';
    o.pg.style.width = (a.duration ? a.currentTime / a.duration * 100 : 0) + '%';
  });
}
document.addEventListener('play', (e) => {
  const a = e.target; if (!a || a.tagName !== 'AUDIO' || a.id === 'ringA' || a.closest('#xpg')) return;
  if (!GP.bars.length) { const hs = [document.querySelector('#side>header'), document.querySelector('#room>header')].filter(Boolean); GP.bars = hs.map(gpMake); }
  GP.au = a; GP.key = (typeof S !== 'undefined' && S.cur) || GP.key; gpPaint();
}, true);
['pause', 'timeupdate', 'ratechange', 'loadedmetadata'].forEach((ev) => document.addEventListener(ev, (e) => { if (e.target === GP.au) gpPaint(); }, true));
document.addEventListener('ended', (e) => { if (e.target === GP.au) { GP.au = null; gpPaint(); } }, true);
