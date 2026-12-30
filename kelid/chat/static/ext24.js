/* XT24: وضعیت دسترسی مخاطبان برای تماس — کدام گوشی‌ها الان زنگ می‌خورند و کدام‌ها نه، و چرا */
const XT24 = (() => {
  const ago = (ts, now) => { if (!ts) return 'نامشخص'; const s = Math.max(0, now - ts); if (s < 90) return 'همین الان'; if (s < 3600) return Math.round(s / 60) + ' دقیقه پیش'; if (s < 86400) return Math.round(s / 3600) + ' ساعت پیش'; return Math.round(s / 86400) + ' روز پیش'; };
  async function open() {
    const names = (S.contacts || []).filter((c) => !c.group && !String(c.name).startsWith('g:') && !/^(b:|bot|notes)/i.test(c.name)).map((c) => c.name);
    if (!names.length) { toast('مخاطبی نیست'); return; }
    toast('در حال بررسی…');
    let r; try { r = await api('/api/reach', { names }); } catch (e) { toast('بررسی ناموفق: ' + e.message); return; }
    const items = names.map((n) => {
      const x = (r.reach || {})[n] || {};
      let st, hint = '';
      if (x.svc) st = '🟢 آماده دریافت تماس (حتی اگر برنامه بسته باشد)';
      else if (x.page) { st = '🟡 برنامه باز است ولی سرویس پس‌زمینه وصل نیست'; hint = ' — نسخهٔ اپ را به‌روز کند'; }
      else if (x.push) st = '🟠 آفلاین، اما اعلان تماس دارد (با اعلان بیدار می‌شود)';
      else { st = '🔴 در دسترس نیست — آخرین اتصال: ' + ago(x.seen, r.now); hint = ''; }
      return { label: '👤 ' + n + ' — ' + st + hint, fn: () => { if (!x.svc && !x.push) tip(n, x, r.now); else toast(n + ': ' + st); } };
    });
    openSheet('📶 وضعیت دسترسی مخاطبان', items);
  }
  function tip(n, x, now) {
    openSheet('🔴 ' + n + ' الان زنگ نمی‌خورد', [
      { label: 'علت رایج: اندروید سرویس چت را در پس‌زمینه بسته است (سامسونگ: «برنامه‌های خوابیده»).', fn: () => {} },
      { label: '۱) روی گوشی او برنامهٔ چت را یک بار باز کند و منتظر بماند تا «🟢 متصل» شود.', fn: () => {} },
      { label: '۲) تنظیمات ← برنامه‌ها ← چت خصوصی ← باتری ← «بدون محدودیت» (Unrestricted).', fn: () => {} },
      { label: '۳) تنظیمات ← مراقبت از باتری/دستگاه ← باتری ← محدودیت‌های پس‌زمینه ← «برنامه‌های خوابیده» ← چت خصوصی را حذف کند و «خواب خودکار» را خاموش کند.', fn: () => {} },
      { label: '۴) از لیست برنامه‌های اخیر، برنامه را قفل 🔒 کند (روی آیکن بزند ← «نگه داشتن باز»).', fn: () => {} },
      { label: '۵) اگر هنوز نسخهٔ قدیمی دارد، اپ را به‌روز کند (آخرین نسخه خودش بیدار می‌ماند).', fn: () => {} },
    ]);
  }
  return { open };
})();
