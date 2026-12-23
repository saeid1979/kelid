/* ext10: دکمهٔ «📥 دانلود» کنار لینک‌های یوتیوب/تیک‌تاک/اینستاگرام/تلگرام — لینک را با یک لمس برای اپ «جاوید دانلودر» می‌فرستد (استفادهٔ شخصی، دستی) */
const XT10 = (() => {
  const PKG = 'com.javid.downloader';
  const RX = /https?:\/\/(?:[\w-]+\.)*(?:youtube\.com|youtu\.be|tiktok\.com|instagram\.com|t\.me|telegram\.me)\/[^\s<>"')]+/gi;
  const links = (t) => [...new Set(String(t || '').match(RX) || [])].slice(0, 3);
  async function send(url) {
    try {
      if (window.AndroidApp && AndroidApp.shareTo) {
        if (AndroidApp.hasApp && !AndroidApp.hasApp(PKG)) return toast('اپ جاوید دانلودر روی این گوشی نصب نیست');
        if (AndroidApp.shareTo(PKG, url)) return toast('لینک برای جاوید دانلودر فرستاده شد');
      }
    } catch {}
    try { if (navigator.share) { await navigator.share({ text: url }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); toast('لینک کپی شد؛ در جاوید دانلودر بچسبان'); } catch { toast(url); }
  }
  function btn(m) {
    const ls = links(m.t); if (!ls.length || m.sys) return null;
    const w = document.createElement('div'); w.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin-top:4px';
    ls.forEach((u) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = '📥 دانلود'; b.title = u; b.style.cssText = 'font:inherit;font-size:13px;padding:4px 10px;border-radius:14px;border:1px solid #8886;background:transparent;color:inherit'; b.onclick = (e) => { e.stopPropagation(); send(u); }; w.append(b); });
    return w;
  }
  return { btn, send };
})();
