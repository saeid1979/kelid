// فقط پوسته برنامه کش می‌شود؛ هیچ داده‌ی API یا پیامی کش نمی‌شود.
const V = 'pc-v125', SHELL = ['/', '/app.js', '/i18n.js', '/ext12.js', '/ext13.js', '/ext15.js', '/ext16.js', '/ext17.js', '/three.min.js', '/ext18.js', '/ext19.js', '/ext20.js', '/ext21.js', '/ext22.js', '/ext23.js', '/ext24.js', '/xtq.js', '/polish.css', '/stories.js', '/kidgames.js', '/ext.js', '/ext2.js', '/ext3.js', '/ext3m.js', '/ext4.js', '/ext5.js', '/ext6.js', '/ext7.js', '/ext8.js', '/ext9d.js', '/ext9.js', '/ext10.js', '/ext11.js', '/style.css', '/manifest.json', '/icon-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.startsWith('/api') || u.pathname === '/ws' || u.pathname.startsWith('/p/')) return; // /p/ = پراکسی تلویزیون: باید مستقیم به WebView برسد (سرویس‌ورکر آن را دور می‌زد و 404 می‌شد)
  e.respondWith(fetch(e.request).then((r) => { const cp = r.clone(); caches.open(V).then((c) => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request)));
});

// Push: فقط نوع (تماس/پیام) و نام فرستنده می‌آید؛ متن پیام هرگز در Push نیست.
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch {}
  e.waitUntil((async () => {
    const wins = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (wins.some((w) => w.visibilityState === 'visible')) return; // اپ باز است و خودش نشان می‌دهد
    const call = d.t === 'call';
    await self.registration.showNotification(d.from || 'پیام‌رسان', {
      body: call ? 'تماس ورودی 📞 — برای پاسخ لمس کن' : 'پیام جدید 🔒',
      tag: call ? 'call' : 'msg-' + d.from, renotify: true, requireInteraction: call,
      vibrate: call ? [400, 200, 400, 200, 400, 200, 400] : [150],
      icon: '/icon-192.png', badge: '/icon-192.png', data: { from: d.from, t: d.t },
    });
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const wins = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (wins.length) return wins[0].focus();
    return clients.openWindow('/');
  })());
});
