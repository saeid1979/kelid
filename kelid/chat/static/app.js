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
const idb = new Promise((res, rej) => {
  const r = indexedDB.open('priv-chat', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
async function kvGet(k) { const db = await idb; return new Promise((res, rej) => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); }
async function kvSet(k, v) { const db = await idb; return new Promise((res, rej) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); }); }
async function kvWipe() { const db = await idb; return new Promise((res) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').clear(); t.oncomplete = res; }); }

const S = { me: null, token: null, priv: null, pub: null, ws: null, wsTry: 0, peers: new Map(), contacts: [], cur: null, chats: new Map(), outbox: [], calls: [] };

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
async function api(path, body) {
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
const logical = (id) => String(id).split(':')[0];
const fmtTime = (ts) => new Date(ts).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });
const fmtDate = (ts) => new Date(ts).toLocaleDateString('fa-IR', { month: 'short', day: 'numeric' }) + ' ' + fmtTime(ts);
const fmtSize = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
const sumOf = (m) => (m.f ? (m.f.kind === 'image' ? '📷 عکس' : m.f.kind === 'voice' ? '🎤 پیام صوتی' : '📎 ' + m.f.name) : m.t || '');
async function kvDel(k) { const db = await idb; return new Promise((res) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').delete(k); t.oncomplete = res; t.onerror = res; }); }
async function loadChat(name) { if (!S.chats.has(name)) S.chats.set(name, (await kvGet('chat:' + name)) || []); return S.chats.get(name); }
async function saveContacts() { await kvSet('contacts', S.contacts); renderContacts(); }
function contact(name) { let c = S.contacts.find((x) => x.name === name); if (!c) { c = { name, last: '', ts: Date.now(), unread: 0 }; S.contacts.push(c); } return c; }
const findC = (k) => S.contacts.find((x) => x.name === k);
const titleOf = (k) => (isGroup(k) ? (findC(k) || {}).title || 'گروه' : k);
const recipients = (k) => (isGroup(k) ? ((findC(k) || {}).members || []).filter((m) => m !== S.me) : [k]);

function renderContacts() {
  const ul = $('#contacts'); ul.textContent = '';
  [...S.contacts].sort((a, b) => b.ts - a.ts).forEach((c) => {
    const li = document.createElement('li'); if (c.name === S.cur) li.className = 'on';
    const av = document.createElement('div'); av.className = 'av'; av.textContent = c.group ? '👥' : c.name[0];
    const ci = document.createElement('div'); ci.className = 'ci';
    const b = document.createElement('b'); b.textContent = c.group ? c.title : c.name; if (!c.group) b.style.direction = 'ltr';
    const s = document.createElement('small'); s.textContent = c.last || 'بدون پیام';
    ci.append(b, s); li.append(av, ci);
    if (c.unread) { const u = document.createElement('span'); u.className = 'badge'; u.textContent = c.unread; li.append(u); }
    li.onclick = () => openChat(c.name);
    ul.append(li);
  });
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
async function saveBlob(blob, name) {
  if (window.AndroidApp && AndroidApp.saveFile) {
    try { AndroidApp.saveFile(name, blob.type || 'application/octet-stream', toB64(await blob.arrayBuffer())); return; } catch (e) { toast('ذخیره ناموفق: ' + e.message); return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
}
function mediaEl(m) {
  const f = m.f, box = document.createElement('div'); box.className = 'media ' + f.kind;
  const ph = document.createElement('div'); ph.className = 'ph';
  ph.textContent = f.kind === 'image' ? '🖼️ در حال بارگیری…' : f.kind === 'voice' ? '🎤 در حال بارگیری…' : '📎 ' + f.name + ' (' + fmtSize(f.size) + ') — برای ذخیره لمس کن';
  box.append(ph);
  const fail = () => { ph.textContent = '⚠️ فایل در دسترس نیست (منقضی شده یا حذف شده)'; };
  if (f.kind === 'file') {
    ph.style.cursor = 'pointer';
    ph.onclick = async () => { try { ph.textContent = '… در حال بارگیری'; const b = await loadFile(m); await saveBlob(b, f.name); ph.textContent = '📎 ' + f.name + ' ✓ ذخیره شد'; } catch { fail(); } };
    return box;
  }
  loadFile(m).then((b) => {
    const url = URL.createObjectURL(b); ph.remove();
    if (f.kind === 'image') { const img = document.createElement('img'); img.src = url; img.onclick = () => openViewer(url, b, f.name); box.append(img); }
    else { const a = document.createElement('audio'); a.controls = true; a.src = url; a.preload = 'metadata'; box.append(a); }
  }).catch(fail);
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
function msgEl(m) {
  const d = document.createElement('div');
  d.className = 'msg ' + (m.sys ? 'sys' : m.me ? 'me' : 'peer'); d.dataset.id = m.id || '';
  if (isGroup(S.cur) && !m.me && !m.sys && m.from) { const w = document.createElement('b'); w.className = 'who'; w.textContent = m.from; d.append(w); }
  if (m.f) d.append(mediaEl(m));
  if (m.t) { const t = document.createElement('span'); t.dir = 'auto'; t.textContent = m.t; d.append(t); }
  if (!m.sys) {
    const meta = document.createElement('span'); meta.className = 'meta'; meta.textContent = fmtTime(m.ts);
    if (m.me) { const tk = document.createElement('span'); tk.className = 'tk' + (m.st === 3 ? ' read' : ''); tk.textContent = '  ' + ['⏳', '✓', '✓✓', '✓✓'][m.st || 0]; meta.append(tk); }
    d.append(meta);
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
  arr.push(m); if (arr.length > 2000) arr.splice(0, arr.length - 2000);
  await kvSet('chat:' + name, arr);
  const c = contact(name); c.last = (m.me ? '✓ ' : isGroup(name) && m.from ? m.from + ': ' : '') + sumOf(m).slice(0, 40); c.ts = m.ts;
  const seen = S.cur === name && document.visibilityState === 'visible';
  if (!m.me && !m.sys && !seen) c.unread++;
  await saveContacts();
  if (S.cur === name) { const box = $('#msgs'); box.append(msgEl(m)); box.scrollTop = box.scrollHeight; }
  return true;
}
async function setStatus(id, st) {
  id = logical(id);
  for (const [name, arr] of S.chats) {
    const m = arr.find((x) => x.id === id && x.me);
    if (m && (m.st || 0) < st) { m.st = st; await kvSet('chat:' + name, arr); if (S.cur === name) renderMsgs(); return; }
  }
}
function renderMsgs() { const box = $('#msgs'); box.textContent = ''; (S.chats.get(S.cur) || []).forEach((m) => box.append(msgEl(m))); box.scrollTop = box.scrollHeight; }
async function removeMsgs(key, ids) {
  const arr = await loadChat(key), set = new Set(ids);
  const keep = arr.filter((m) => !set.has(m.id));
  if (keep.length === arr.length) return;
  arr.length = 0; arr.push(...keep); await kvSet('chat:' + key, arr);
  for (const id of set) kvDel('blob:' + id);
  if (S.cur === key) renderMsgs(); updateLast(key); await saveContacts();
}

async function openChat(name) {
  S.cur = name; document.body.classList.add('inroom');
  const g = isGroup(name), c = findC(name);
  $('#empty').hidden = true; $('#room').hidden = false; $('#peerName').textContent = titleOf(name);
  $('#peerStat').textContent = g ? (c ? c.members.join('، ') : '') : '🔒 رمزنگاری سرتاسری';
  $('#btnVoice').hidden = $('#btnVideo').hidden = $('#btnVerify').hidden = g; $('#keyWarn').hidden = true;
  $('#sendForm').hidden = !!(c && c.left);
  await loadChat(name); renderMsgs();
  if (c) { c.unread = 0; await saveContacts(); }
  if (!g) { try { const p = await getPeer(name); $('#keyWarn').hidden = !p.changed; } catch (e) { toast(e.message); } }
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
  const m = { id, me: true, t: body.t || '', ts, st: 0 }; if (body.f) m.f = body.f;
  if (opts.blob) await kvSet('blob:' + id, opts.blob);
  await pushMsg(key, m);
  for (const p of peers) wsSend({ type: 'msg', to: p.name, id: isGroup(key) ? id + ':' + p.name : id, ...(await encryptFor(p, full)) });
}
async function sendCtl(to, body) {
  try { const p = await getPeer(to); if (p.changed) return; wsSend({ type: 'msg', to, id: uid(), ctl: true, ...(await encryptFor(p, body)) }); } catch {}
}
const sendText = (text) => (S.cur && text.trim() ? sendMessage(S.cur, { t: text }) : null);
async function sendFile(file, opts = {}) {
  const key = opts.key || S.cur; if (!key) return;
  const c = findC(key); if (c && c.left) return toast('از این گروه خارج شده‌اید');
  let blob = file, name = file.name || 'file', mime = file.type || 'application/octet-stream';
  const kind = opts.kind || (mime.startsWith('image/') ? 'image' : 'file');
  if (kind === 'image' && mime !== 'image/gif') { try { blob = await shrinkImage(file); mime = 'image/jpeg'; name = name.replace(/\.[^.]+$/, '') + '.jpg'; } catch {} }
  if (blob.size > 20 * 1048576) return toast('حداکثر حجم فایل ۲۰ مگابایت است');
  const to = recipients(key); if (!to.length) return;
  toast('در حال ارسال…');
  try {
    const raw = crypto.getRandomValues(new Uint8Array(32)), iv = crypto.getRandomValues(new Uint8Array(12));
    const ak = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, ak, await blob.arrayBuffer()));
    const body = new Uint8Array(12 + ct.length); body.set(iv); body.set(ct, 12);
    const r = await fetch('/api/blob?to=' + encodeURIComponent(to.join(',')), { method: 'POST', headers: { Authorization: 'Bearer ' + S.token, 'Content-Type': 'application/octet-stream' }, body });
    const j = await r.json().catch(() => ({})); if (!r.ok) return toast(j.error || 'ارسال فایل ناموفق بود');
    await sendMessage(key, { t: '', f: { fid: j.id, key: toB64(raw), name, mime, size: blob.size, kind, dur: opts.dur || 0 } }, { blob });
  } catch (e) { toast('ارسال فایل ناموفق بود: ' + (e.message || '')); }
}

/* ----- خواندن‌شدن، حذف، گروه ----- */
async function markRead(key) {
  const arr = S.chats.get(key) || [], by = new Map();
  for (const m of arr) if (!m.me && !m.sys && m.id && !m.rd) { m.rd = true; const to = isGroup(key) ? m.from : key; if (to) { if (!by.has(to)) by.set(to, []); by.get(to).push(m.id); } }
  if (!by.size) return;
  await kvSet('chat:' + key, arr);
  for (const [to, ids] of by) sendCtl(to, { k: 'read', ids: ids.slice(-100) });
}
async function onControl(d, b) {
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
    c.title = String(b.name || 'گروه').slice(0, 40); c.members = members; c.admin = admin; c.left = false;
    await saveContacts(); pushMsg(gk, { id: '', me: false, sys: true, t: isNew ? '👥 گروه «' + c.title + '» ساخته شد' : '👥 اعضای گروه به‌روز شد', ts: Date.now() });
    if (S.cur === gk) openChat(gk);
  } else if (b.k === 'gleave') {
    const gk = 'g:' + String(b.gid || ''), c = findC(gk);
    if (c && c.members.includes(d.from)) { c.members = c.members.filter((x) => x !== d.from); await saveContacts(); pushMsg(gk, { id: '', me: false, sys: true, t: d.from + ' از گروه خارج شد', ts: Date.now() }); if (S.cur === gk) $('#peerStat').textContent = c.members.join('، '); }
  }
}
function broadcastGroup(c) { c.members.filter((m) => m !== S.me).forEach((m) => sendCtl(m, { k: 'ginfo', gid: c.name.slice(2), name: c.title, members: c.members, admin: c.admin })); }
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
  $('#sheetTitle').textContent = title; const box = $('#sheetBtns'); box.textContent = '';
  items.forEach((it) => { const b = document.createElement('button'); b.textContent = it.label; if (it.danger) b.className = 'danger'; b.onclick = () => { $('#sheet').hidden = true; it.fn(); }; box.append(b); });
  const x = document.createElement('button'); x.textContent = 'بستن'; x.onclick = () => ($('#sheet').hidden = true); box.append(x);
  $('#sheet').hidden = false;
}
function msgMenu(m) {
  const key = S.cur, items = [];
  if (m.t) items.push({ label: '📋 کپی متن', fn: () => { (navigator.clipboard ? navigator.clipboard.writeText(m.t) : Promise.reject()).then(() => toast('کپی شد'), () => toast('کپی ممکن نشد')); } });
  if (m.f) items.push({ label: '💾 ذخیره فایل', fn: async () => { try { await saveBlob(await loadFile(m), m.f.name); } catch { toast('فایل در دسترس نیست'); } } });
  items.push({ label: '🗑️ حذف برای من', fn: () => removeMsgs(key, [m.id]) });
  if (m.me) items.push({ label: '🗑️ حذف برای همه', danger: true, fn: async () => {
    if (!(await ask('حذف برای همه', { msg: 'این پیام از دستگاه گیرنده‌ها هم پاک می‌شود.', ok: 'حذف' }))) return;
    await removeMsgs(key, [m.id]); recipients(key).forEach((r) => sendCtl(r, { k: 'del', ids: [m.id], ...(isGroup(key) ? { g: key.slice(2) } : {}) }));
  } });
  openSheet(m.f ? (m.f.kind === 'image' ? 'عکس' : m.f.kind === 'voice' ? 'پیام صوتی' : m.f.name) : 'پیام', items);
}
async function exportChat(key) {
  const arr = await loadChat(key), kinds = { image: 'عکس', voice: 'پیام صوتی', file: 'فایل' };
  const lines = arr.map((m) => `[${new Date(m.ts).toLocaleString('fa-IR')}] ${m.sys ? '—' : m.me ? S.me : m.from || key}: ${m.f ? '[' + kinds[m.f.kind] + ': ' + m.f.name + ']' + (m.t ? ' ' : '') : ''}${m.t || ''}`);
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
      c.members.push(u); await saveContacts(); broadcastGroup(c); $('#peerStat').textContent = c.members.join('، ');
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
  openSheet(titleOf(key), items);
}
function ask(title, o = {}) {
  return new Promise((res) => {
    $('#askTitle').textContent = title; $('#askMsg').textContent = o.msg || ''; $('#askMsg').hidden = !o.msg;
    const i = $('#askIn'); i.hidden = !o.input; i.value = ''; i.placeholder = o.placeholder || ''; $('#askYes').textContent = o.ok || 'تأیید'; $('#ask').hidden = false;
    if (o.input) i.focus();
    const done = (v) => { $('#ask').hidden = true; $('#askYes').onclick = $('#askNo').onclick = null; res(v); };
    $('#askYes').onclick = () => done(o.input ? i.value.trim() : true); $('#askNo').onclick = () => done(o.input ? null : false);
  });
}

/* ----- تاریخچه تماس‌ها ----- */
async function logCall(e) { S.calls.unshift(e); S.calls = S.calls.slice(0, 200); await kvSet('calls', S.calls); renderCalls(); }
function renderCalls() {
  const ul = $('#callsList'); ul.textContent = '';
  if (!S.calls.length) { const li = document.createElement('li'); li.className = 'none'; li.textContent = 'هنوز تماسی نیست'; ul.append(li); return; }
  const st = { done: '', noans: 'بی‌پاسخ', missed: 'تماس از دست رفته', rejected: 'رد شد', failed: 'برقرار نشد', cancel: 'لغو شد' };
  S.calls.forEach((e) => {
    const li = document.createElement('li'); const bad = e.status !== 'done';
    const ic = document.createElement('div'); ic.className = 'av'; ic.textContent = e.peer[0];
    const ci = document.createElement('div'); ci.className = 'ci';
    const b = document.createElement('b'); b.textContent = e.peer; b.style.direction = 'ltr'; if (e.status === 'missed') b.style.color = 'var(--red)';
    const s = document.createElement('small'); s.textContent = (e.dir === 'in' ? '↙ ' : '↗ ') + (e.video ? '🎥 ' : '📞 ') + fmtDate(e.ts) + (e.dur ? ' · ' + Math.floor(e.dur / 60) + ':' + String(e.dur % 60).padStart(2, '0') : '') + (bad && st[e.status] ? ' · ' + st[e.status] : '');
    ci.append(b, s);
    const v = document.createElement('button'); v.className = 'icon'; v.textContent = '📞'; v.onclick = (ev) => { ev.stopPropagation(); openChat(e.peer).then(() => startCall(false)); };
    const w = document.createElement('button'); w.className = 'icon'; w.textContent = '🎥'; w.onclick = (ev) => { ev.stopPropagation(); openChat(e.peer).then(() => startCall(true)); };
    li.append(ic, ci, v, w); li.onclick = () => openChat(e.peer); ul.append(li);
  });
}
function showTab(t) {
  const calls = t === 'calls'; $('#tabChats').className = calls ? '' : 'on'; $('#tabCalls').className = calls ? 'on' : '';
  $('#contacts').hidden = calls; $('#addForm').hidden = calls; $('#btnGroup').hidden = calls; $('#callsList').hidden = !calls; if (calls) renderCalls();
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
  try { const reg = await navigator.serviceWorker.ready; await reg.showNotification(title, { icon: '/icon-192.png', badge: '/icon-192.png', ...opts }); } catch { try { new Notification(title, opts); } catch {} }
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
function setConn(ok) { const e = document.querySelector('.me small'); if (e) e.textContent = '🔒 رمزنگاری سرتاسری · ' + (ok ? '🟢 متصل' : '🔴 قطع'); }
function wsSend(o) { if (S.ws && S.ws.readyState === 1) { S.ws.send(JSON.stringify(o)); return true; } if (o.type === 'msg') S.outbox.push(o); return false; }
function connect() {
  if (!S.token) return;
  const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
  S.ws = ws;
  ws.onopen = () => ws.send(JSON.stringify({ type: 'auth', token: S.token }));
  ws.onmessage = (e) => onWs(JSON.parse(e.data)).catch((x) => console.warn(x));
  ws.onclose = () => { setConn(false); if (S.ws !== ws || !S.token) return; setTimeout(connect, Math.min(15000, 1000 * 2 ** S.wsTry++)); $('#peerStat').textContent = 'در حال اتصال مجدد…'; };
}
async function onWs(d) {
  switch (d.type) {
    case 'ready': setConn(true); S.wsTry = 0; { const q = S.outbox.splice(0); q.forEach((o) => wsSend(o)); } if (S.cur) $('#peerStat').textContent = '🔒 رمزنگاری سرتاسری'; break;
    case 'auth_failed': logout(true); break;
    case 'sent': setStatus(d.id, 1); break;
    case 'delivered': setStatus(d.id, 2); break;
    case 'missed': {
      wsSend({ type: 'ack', id: d.id });
      if (S.calls.some((x) => x.mid === d.id)) break;
      await logCall({ mid: d.id, peer: d.from, dir: 'in', status: 'missed', video: false, ts: Math.round(d.ts * 1000) });
      await pushMsg(d.from, { id: '', me: false, sys: true, t: '📵 تماس بی‌پاسخ', ts: Math.round(d.ts * 1000) });
      break;
    }
    case 'no_such_user': toast('کاربر پیدا نشد'); break;
    case 'ringing': if (call && call.peer === d.to) el.state.textContent = 'در حال زنگ زدن…'; break;
    case 'unavailable': if (call && call.peer === d.to) endCall('کاربر آنلاین نیست', true); break;
    case 'msg': await onMsg(d); break;
    case 'signal': await onSignal(d); break;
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
  const f = body.f;
  if (f && typeof f === 'object') m.f = { fid: String(f.fid || ''), key: String(f.key || ''), name: String(f.name || 'file').slice(0, 120), mime: String(f.mime || ''), size: +f.size || 0, kind: ['image', 'voice', 'file'].includes(f.kind) ? f.kind : 'file', dur: +f.dur || 0 };
  const fresh = await pushMsg(key, m);
  wsSend({ type: 'ack', id: d.id });
  if (!fresh) return;
  if (m.f && m.f.kind !== 'file') loadFile(m).catch(() => {});
  if (document.visibilityState !== 'visible') notify(titleOf(key), { body: 'پیام جدید 🔒', tag: 'msg-' + key });
  else if (S.cur === key) markRead(key);
}

/* ---------- تماس صوتی/تصویری (WebRTC) ---------- */
let call = null, ringTimer = null, ringCtx = null, wake = null, tickTimer = null;
const el = { call: $('#call'), rv: $('#remoteV'), lv: $('#localV'), state: $('#callState'), name: $('#callName') };

function ring(on) {
  clearInterval(ringTimer); ringTimer = null;
  if (!on) { if (navigator.vibrate) navigator.vibrate(0); if (window.AndroidApp) try { AndroidApp.stopRing(); } catch {} return; }
  const beep = () => { try { ringCtx = ringCtx || new AudioContext(); const o = ringCtx.createOscillator(), g = ringCtx.createGain(); o.frequency.value = 440; g.gain.value = 0.08; o.connect(g); g.connect(ringCtx.destination); o.start(); o.stop(ringCtx.currentTime + 0.6); if (navigator.vibrate) navigator.vibrate(500); } catch {} };
  beep(); ringTimer = setInterval(beep, 2000);
}
async function sendSignal(peerName, obj) { const p = await getPeer(peerName); wsSend({ type: 'signal', to: peerName, kind: obj.k, ...(await encryptFor(p, obj)) }); }
async function getMedia(video) {
  return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: video ? { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 } } : false });
}
async function makePC() {
  let ice = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
  try { ice = await api('/api/ice'); } catch {}
  const pc = new RTCPeerConnection(ice);
  call.pc = pc;
  // سطر عیب‌یابی زیر صفحه تماس: نوع کاندیدهای محلی (h=host s=srflx r=relay)، تعداد کاندیدهای دریافتی، خطای TURN
  const dbg = { l: { host: 0, srflx: 0, relay: 0 }, r: 0, err: '' };
  call.dbg = dbg;
  const turnN = (ice.iceServers || []).flatMap((x) => [].concat(x.urls || [])).filter((u) => String(u).startsWith('turn')).length;
  pc.onicecandidateerror = (e) => { dbg.err = (e.errorCode || '') + ' ' + String(e.url || '').slice(0, 40); };
  const dt = setInterval(() => { const d = $('#callDbg'); if (!call || call.pc !== pc) { clearInterval(dt); if (d) d.textContent = ''; return; }
    if (d) d.textContent = `ice:${pc.iceConnectionState} sig:${pc.signalingState} local h${dbg.l.host} s${dbg.l.srflx} r${dbg.l.relay} remote ${dbg.r} turn-urls:${turnN}${dbg.err ? ' err:' + dbg.err : ''}`; }, 700);
  call.stream.getTracks().forEach((t) => pc.addTrack(t, call.stream));
  pc.onicecandidate = (e) => { if (e.candidate && call) { const t = e.candidate.type; if (t in dbg.l) dbg.l[t]++; } if (e.candidate && call) sendSignal(call.peer, { k: 'cand', id: call.id, c: e.candidate.toJSON() }).catch(() => {}); };
  pc.ontrack = (e) => { el.rv.srcObject = e.streams[0]; el.rv.play().catch(() => {}); };
  pc.onconnectionstatechange = () => {
    if (!call) return;
    if (pc.connectionState === 'connected') onConnected();
    if (pc.connectionState === 'failed') endCall('اتصال برقرار نشد', true);
    if (pc.connectionState === 'disconnected') { const id = call.id; setTimeout(() => { if (call && call.id === id && pc.connectionState === 'disconnected') endCall('ارتباط قطع شد', true); }, 8000); }
  };
}
function showCall(video, state) {
  el.call.hidden = false; el.call.className = video ? 'video' : 'audio'; el.name.textContent = call.peer; el.state.textContent = state;
  el.lv.srcObject = call.stream; el.lv.hidden = !video;
  $('#cMute').className = ''; $('#cCam').className = ''; $('#cCam').hidden = !video;
}
function onConnected() {
  if (call.t0) return; call.t0 = Date.now(); ring(false); el.call.classList.add('connected');
  tickTimer = setInterval(() => { const s = Math.floor((Date.now() - call.t0) / 1000); el.state.textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }, 500);
  if (navigator.wakeLock) navigator.wakeLock.request('screen').then((w) => (wake = w)).catch(() => {});
}
async function startCall(video) {
  const peer = S.cur; if (!peer || call) return;
  let p; try { p = await getPeer(peer); } catch (e) { return toast(e.message); }
  if (p.changed) return toast('اول کلید جدید مخاطب را بپذیرید');
  call = { peer, id: uid(), video, role: 'caller', cand: [] };
  try { call.stream = await getMedia(video); } catch { call = null; return toast('دسترسی به میکروفون/دوربین داده نشد'); }
  showCall(video, 'در حال تماس…'); ring(true);
  await makePC();
  const offer = await call.pc.createOffer(); await call.pc.setLocalDescription(offer);
  await sendSignal(peer, { k: 'offer', id: call.id, video, sdp: call.pc.localDescription.toJSON() });
  const id = call.id; setTimeout(() => { if (call && call.id === id && !call.t0) endCall('پاسخی داده نشد', true, true); }, 45000);
}
async function acceptCall() {
  const c = call; if (!c || c.role !== 'callee') return;
  $('#incoming').hidden = true; ring(false);
  try { c.stream = await getMedia(c.video); } catch { toast('دسترسی به میکروفون/دوربین داده نشد'); return endCall('', true); }
  showCall(c.video, 'در حال اتصال…');
  await makePC();
  await c.pc.setRemoteDescription(c.offer);
  for (const x of c.cand.splice(0)) await c.pc.addIceCandidate(x).catch(() => {});
  const ans = await c.pc.createAnswer(); await c.pc.setLocalDescription(ans);
  await sendSignal(c.peer, { k: 'answer', id: c.id, sdp: c.pc.localDescription.toJSON() });
}
window.__nativeAnswer = () => { if (call && call.role === 'callee' && !call.pc) acceptCall(); else window.__wantAnswer = Date.now(); };
async function onSignal(d) {
  let s; try { s = await decryptWithRetry(d.from, d); } catch (e) { toast('پیام تماس از ' + d.from + ' رمزگشایی نشد؛ شاید کلید عوض شده. هر دو از حساب خارج و دوباره وارد شوید'); return; }
  if (s.k === 'offer') {
    if (call && call.id === s.id) return; // همان زنگ دوباره رسیده
    if (call) { toast('تماس ورودی از ' + d.from + ' رد شد چون تماس قبلی هنوز باز است'); return sendSignal(d.from, { k: 'bye', id: s.id, why: 'busy' }).catch(() => {}); }
    call = { peer: d.from, id: s.id, video: !!s.video, role: 'callee', offer: s.sdp, cand: [] };
    contact(d.from); $('#inName').textContent = d.from; $('#inKind').textContent = s.video ? 'تماس تصویری ورودی…' : 'تماس صوتی ورودی…';
    $('#incoming').hidden = false; ring(true);
    if (window.__wantAnswer && Date.now() - window.__wantAnswer < 60000) { window.__wantAnswer = 0; acceptCall(); return; } // «پاسخ» از اعلان اندروید
    if (document.visibilityState !== 'visible') notify(d.from, { body: 'تماس ورودی 📞', tag: 'call', requireInteraction: true, vibrate: [300, 150, 300, 150, 300] });
    return;
  }
  if (!call || call.id !== s.id || call.peer !== d.from) return;
  if (s.k === 'answer' && call.pc) await call.pc.setRemoteDescription(s.sdp);
  else if (s.k === 'cand') { if (call.dbg) call.dbg.r++; if (call.pc && call.pc.remoteDescription) await call.pc.addIceCandidate(s.c).catch(() => {}); else call.cand.push(s.c); }
  else if (s.k === 'bye') endCall(s.why === 'busy' ? 'مخاطب در تماس دیگری است' : s.why === 'reject' ? 'تماس رد شد' : 'تماس پایان یافت', false);
}
function endCall(msg, notify = true, noAnswer = false) {
  const c = call; if (!c) return; call = null;
  if (notify) sendSignal(c.peer, { k: 'bye', id: c.id, why: c.role === 'callee' && !c.t0 && !c.pc ? 'reject' : 'end' }).catch(() => {});
  ring(false); clearInterval(tickTimer); if (wake) wake.release().catch(() => {}); wake = null;
  try { c.pc && c.pc.close(); } catch {}
  c.stream && c.stream.getTracks().forEach((t) => t.stop());
  el.rv.srcObject = null; el.lv.srcObject = null; el.call.hidden = true; el.call.classList.remove('connected'); $('#incoming').hidden = true;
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
    const status = noAnswer ? 'noans' : msg === 'اتصال برقرار نشد' || msg === 'ارتباط قطع شد' ? 'failed' : 'cancel';
    log = `📵 ${kind} — ${noAnswer ? 'بی‌پاسخ' : status === 'cancel' ? 'لغو شد' : 'بدون اتصال'}`;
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
  await ensureKeys(); S.contacts = (await kvGet('contacts')) || []; S.calls = (await kvGet('calls')) || [];
  $('#auth').hidden = true; $('#app').hidden = false; $('#meName').textContent = S.me; renderContacts(); connect();
  if (window.AndroidApp) try { AndroidApp.setSession(S.token, S.me); } catch {}
  setupPush();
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
$('#sendForm').onsubmit = async (e) => { e.preventDefault(); const v = $('#msgIn').value; $('#msgIn').value = ''; $('#msgIn').style.height = ''; await sendText(v); };
$('#msgIn').onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && window.innerWidth > 760) { e.preventDefault(); $('#sendForm').requestSubmit(); } };
$('#msgIn').oninput = (e) => { e.target.style.height = 'auto'; e.target.style.height = Math.min(120, e.target.scrollHeight) + 'px'; };
$('#btnAttach').onclick = () => $('#fileIn').click();
$('#fileIn').onchange = async (e) => { const fs = [...e.target.files]; e.target.value = ''; for (const f of fs) await sendFile(f); };
$('#btnMic').onclick = startRec; $('#recCancel').onclick = () => stopRec(true); $('#recSend').onclick = () => stopRec(false);
$('#btnMore').onclick = roomMenu; $('#btnGroup').onclick = createGroup;
$('#tabChats').onclick = () => showTab('chats'); $('#tabCalls').onclick = () => showTab('calls');
$('#btnBack').onclick = () => { document.body.classList.remove('inroom'); S.cur = null; renderContacts(); };
$('#btnVoice').onclick = () => startCall(false); $('#btnVideo').onclick = () => startCall(true);
$('#cEnd').onclick = () => endCall('', true);
$('#inYes').onclick = acceptCall; $('#inNo').onclick = () => endCall('', true);
$('#cMute').onclick = (e) => { if (!call) return; const t = call.stream.getAudioTracks()[0]; t.enabled = !t.enabled; e.currentTarget.className = t.enabled ? '' : 'off'; };
$('#cCam').onclick = (e) => { if (!call) return; const t = call.stream.getVideoTracks()[0]; if (!t) return; t.enabled = !t.enabled; e.currentTarget.className = t.enabled ? '' : 'off'; };
$('#btnVerify').onclick = async () => { try { const p = await getPeer(S.cur); $('#safety').textContent = await safetyNumber(p); $('#modal').hidden = false; } catch (x) { toast(x.message); } };
$('#modalClose').onclick = () => ($('#modal').hidden = true);
$('#btnAccept').onclick = async () => { const p = S.peers.get(S.cur); if (!p) return; await kvSet('peer:' + p.name, { fp: p.fp, jwk: p.jwk }); p.changed = false; $('#keyWarn').hidden = true; pushMsg(p.name, { id: '', me: false, sys: true, t: '🔑 کلید امنیتی جدید پذیرفته شد', ts: Date.now() }); };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.cur) { const c = contact(S.cur); if (c.unread) { c.unread = 0; saveContacts(); } markRead(S.cur); } });

let toastT; function toast(t) { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (e.hidden = true), 3500); }

/* ---------- شروع ---------- */
(async () => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  if (!window.crypto || !crypto.subtle) { $('#authErr').textContent = 'این برنامه فقط روی HTTPS کار می‌کند'; return; }
  const token = await kvGet('token'), me = await kvGet('me');
  if (token && me) {
    S.token = token; S.me = me;
    try { await api('/api/me'); await startApp(); } catch (x) { if (x.status === 401) { S.token = null; } else { await startApp(); } }
  }
})();
