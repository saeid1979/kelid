/* ext11: بستهٔ خانواده — آلبوم مشترک، کپسول زمان، تقویم خانواده، حالت کودک، مترجم داخل چت.
   همگام‌سازی‌ها با پیام‌های کنترلی رمزنگاری‌شده (k:'alb' و k:'cal') است؛ سرور چیزی نمی‌بیند. */
const XT11 = (() => {
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const N = (n) => Number(n).toLocaleString(LOC());
  const uid10 = () => [...crypto.getRandomValues(new Uint8Array(6))].map((x) => x.toString(36).padStart(2, '0')).join('').slice(0, 10);
  const fa = (ts, o) => { try { return new Intl.DateTimeFormat('fa-IR-u-ca-persian', o || { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(ts)); } catch { return new Date(ts).toLocaleDateString(); } };
  const faT = (ts) => new Date(ts).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });
  const DAY = 864e5;

  const st = document.createElement('style');
  st.textContent = '#fmv{position:fixed;inset:0;z-index:40;background:linear-gradient(165deg,#10242e,#1d3b4a 60%,#2b2a4a);color:#fff;display:flex;flex-direction:column}#fmv[hidden]{display:none}' +
    '#fmv .fh{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid #fff2}#fmv .fh b{flex:1;font-size:17px}' +
    '#fmv .fb{flex:1;overflow-y:auto;padding:12px 14px;-webkit-overflow-scrolling:touch}' +
    '#fmv button,#fmv select,#fmv input,#fmv textarea{font:inherit;color:inherit}#fmv .bt{padding:8px 14px;border-radius:16px;border:1px solid #fff4;background:#fff1;cursor:pointer}' +
    '#fmv .bt.pri{background:#1f9d8b;border-color:#1f9d8b}#fmv input,#fmv textarea,#fmv select{width:100%;box-sizing:border-box;padding:9px 11px;border-radius:10px;border:1px solid #fff4;background:#0006;margin:4px 0 10px}' +
    '#fmv .chips{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}#fmv .chips .bt.on{background:#1f9d8b}' +
    '#fmv .mo{margin:14px 0 6px;opacity:.75;font-size:13px}#fmv .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:6px}' +
    '#fmv .grid .cell{position:relative;border-radius:10px;overflow:hidden;background:#0005;min-height:96px}#fmv .grid .cell .media{max-width:100%;margin:0}#fmv .grid .cell small{position:absolute;bottom:2px;inset-inline-start:4px;font-size:10px;text-shadow:0 1px 3px #000}' +
    '#fmv .ev{display:flex;gap:10px;align-items:center;padding:10px;border-radius:12px;background:#fff1;margin-bottom:8px}#fmv .ev .d{min-width:54px;text-align:center;font-size:12px;opacity:.9}#fmv .ev .d b{display:block;font-size:20px}#fmv .ev .t{flex:1;line-height:1.5}#fmv .ev .t small{display:block;opacity:.7}' +
    '#fmv .row{display:flex;gap:8px;align-items:center;padding:9px 6px;border-bottom:1px solid #fff1}#fmv .row input[type=checkbox]{width:auto;margin:0}' +
    '.capsule{padding:10px 12px;border-radius:12px;border:1px dashed #8886;min-width:200px;text-align:center;line-height:1.7}.capsule b{display:block;font-size:15px}.capsule small{opacity:.75}' +
    'body.kid #btnGroup,body.kid #addForm,body.kid #storyBar,body.kid #tabAI,body.kid #tabTV,body.kid #btnMore{display:none!important}';
  document.head.append(st);

  /* ---------- پنل تمام‌صفحه ---------- */
  let ov = null, onCloseFn = null;
  function panel(title, buildFn, onClose) {
    if (!ov) { ov = el('div'); ov.id = 'fmv'; ov.hidden = true; document.body.append(ov); }
    ov.textContent = ''; onCloseFn = onClose || null;
    const h = el('div', 'fh'), x = el('button', 'bt', '✕'); x.type = 'button'; x.onclick = close; h.append(el('b', '', title), x);
    const b = el('div', 'fb'); ov.append(h, b); ov.hidden = false; buildFn(b); return b;
  }
  function close() { if (ov) { ov.hidden = true; ov.textContent = ''; } if (onCloseFn) { const f = onCloseFn; onCloseFn = null; f(); } }
  const bt = (t, fn, cls) => { const b = el('button', 'bt' + (cls ? ' ' + cls : ''), t); b.type = 'button'; b.onclick = fn; return b; };
  const lab = (t) => el('label', '', t);

  /* ====================================================== آلبوم ====================================================== */
  const isMedia = (m) => !!(m && m.f && !m.f.vo && m.f.kind !== 'sticker' && ['image', 'video'].includes(m.f.kind === 'file' ? mediaKind(m.f.name, m.f.mime).kind : m.f.kind));
  const albName = (s) => String(s || '').replace(/[\n\r]/g, ' ').trim().slice(0, 30);
  async function albumOpen(key, filter) {
    const arr = await loadChat(key), all = arr.filter(isMedia), names = [...new Set(all.map((m) => m.alb).filter(Boolean))];
    let cur = filter || '*';
    panel('📸 آلبوم ' + titleOf(key), (b) => {
      const chips = el('div', 'chips'), grid = el('div');
      const draw = () => {
        chips.textContent = ''; grid.textContent = '';
        [['*', 'همه (' + N(all.length) + ')'], ...names.map((n) => [n, '📁 ' + n + ' (' + N(all.filter((m) => m.alb === n).length) + ')']), ['-', 'بدون پوشه']].forEach(([k, t]) => chips.append(bt(t, () => { cur = k; draw(); }, cur === k ? 'on' : '')));
        const list = all.filter((m) => cur === '*' || (cur === '-' ? !m.alb : m.alb === cur)).sort((a, c) => c.ts - a.ts);
        if (!list.length) { grid.append(el('p', '', all.length ? 'در این پوشه چیزی نیست.' : 'هنوز عکس یا ویدیویی در این گفتگو نیست. با نگه‌داشتن انگشت روی هر عکس یا ویدیو، «📸 افزودن به آلبوم» را بزن تا در پوشه‌ها مرتب شود.')); return; }
        let mo = '', g = null;
        list.forEach((m) => {
          const k = fa(m.ts, { year: 'numeric', month: 'long' });
          if (k !== mo || !g) { mo = k; grid.append(el('div', 'mo', k)); g = el('div', 'grid'); grid.append(g); }
          const cell = el('div', 'cell'); try { cell.append(mediaEl(m)); } catch { cell.append(el('div', '', '⚠️')); }
          cell.append(el('small', '', (m.from ? m.from : 'من') + (m.alb ? ' · ' + m.alb : '')));
          cell.oncontextmenu = (e) => { e.preventDefault(); albumPick(key, m, () => albumOpen(key, cur)); };
          let tm = 0; cell.addEventListener('touchstart', () => { tm = setTimeout(() => albumPick(key, m, () => albumOpen(key, cur)), 550); }, { passive: true });
          ['touchend', 'touchmove', 'touchcancel'].forEach((ev) => cell.addEventListener(ev, () => clearTimeout(tm), { passive: true }));
          g.append(cell);
        });
      };
      b.append(chips, grid); draw();
    });
  }
  async function albumSet(key, m, name, after) {
    name = albName(name); if (name) m.alb = name; else delete m.alb;
    await kvSet('chat:' + key, S.chats.get(key));
    const msg = { k: 'alb', ids: [m.id], a: name }; if (isGroup(key)) msg.g = key.slice(2);
    recipients(key).forEach((r) => sendCtl(r, msg));
    toast(name ? 'به آلبوم «' + name + '» اضافه شد' : 'از آلبوم برداشته شد'); if (after) after();
  }
  function albumPick(key, m, after) {
    const names = [...new Set((S.chats.get(key) || []).map((x) => x.alb).filter(Boolean))];
    const set = (name) => albumSet(key, m, name, after);
    openSheet('📸 آلبوم', [
      ...names.map((n) => ({ label: '📁 ' + n, fn: () => set(n) })),
      { label: '➕ پوشهٔ جدید…', fn: async () => { const n = await ask('نام پوشهٔ آلبوم', { input: true, placeholder: 'مثلاً سفر شمال' }); if (n) set(n); } },
      ...(m.alb ? [{ label: '❌ برداشتن از پوشه', fn: () => set('') }] : []),
    ]);
  }

  /* ====================================================== کپسول زمان ====================================================== */
  const locked = (m) => !!(m && m.cap && Date.now() < m.cap);
  function fillLocked(d, m) {
    const c = el('div', 'capsule'); c.append(el('b', '', '⏳ کپسول زمان'));
    c.append(el('span', '', m.me ? 'پیامی که فرستادی قفل است' : 'پیام ' + (m.from || 'مخاطب') + ' قفل است'));
    c.append(el('br'), el('small', '', 'باز می‌شود: ' + fa(m.cap) + ' ساعت ' + faT(m.cap)));
    d.append(c);
  }
  function capsuleNew() {
    const key = S.cur; if (!key || isBot(key) || isNotes(key)) return toast('کپسول زمان فقط در گفتگو با آدم‌ها یا گروه است');
    panel('⏳ کپسول زمان', (b) => {
      b.append(el('p', '', 'یک پیام می‌نویسی که تا تاریخ مشخص برای گیرنده قفل می‌ماند؛ مثلاً برای تولد، سالگرد یا یک سال بعد.'));
      const t = el('textarea'); t.rows = 5; t.placeholder = 'متن پیام…';
      const dt = el('input'); dt.type = 'datetime-local'; const min = new Date(Date.now() + 3600e3 + 6e4); const p2 = (n) => String(n).padStart(2, '0');
      dt.min = min.getFullYear() + '-' + p2(min.getMonth() + 1) + '-' + p2(min.getDate()) + 'T' + p2(min.getHours()) + ':' + p2(min.getMinutes()); dt.value = dt.min;
      const note = el('small', '', ''); const upd = () => { const v = +new Date(dt.value); note.textContent = isFinite(v) ? 'باز می‌شود: ' + fa(v) + ' ساعت ' + faT(v) : ''; }; dt.oninput = upd; upd();
      b.append(lab('متن'), t, lab('تاریخ و ساعت باز شدن'), dt, note, el('p', '', 'توجه: قفل روی خود برنامه‌ها اعمال می‌شود، نه رمزنگاری؛ برای هدیه و سورپرایز عالی است، نه برای رازهای واقعی.'));
      b.append(bt('🔒 قفل کن و بفرست', async () => {
        const v = +new Date(dt.value), txt = t.value.trim();
        if (!txt) return toast('متن را بنویس'); if (!isFinite(v) || v < Date.now() + 3600e3) return toast('تاریخ باید دست‌کم یک ساعت بعد باشد');
        if (v > Date.now() + 20 * 365 * DAY) return toast('حداکثر ۲۰ سال');
        close(); await sendMessage(key, { t: txt, cap: v }); toast('کپسول فرستاده شد');
      }, 'pri'));
    });
  }
  async function capScan() {
    for (const [key, arr] of S.chats) {
      let ch = false;
      for (const m of arr) if (m.cap && m.cap <= Date.now() && !m.capOpen) {
        m.capOpen = 1; ch = true;
        if (!m.me && document.visibilityState !== 'visible') notify('⏳ کپسول زمان', { body: 'یک کپسول زمان در «' + titleOf(key) + '» باز شد', tag: 'cap-' + m.id });
        if (S.cur === key && m.id) { const node = $('#msgs').querySelector('[data-id="' + CSS.escape(m.id) + '"]'); if (node) node.replaceWith(msgEl(m, arr[arr.indexOf(m) - 1] || null)); }
      }
      if (ch) await kvSet('chat:' + key, arr);
    }
  }

  /* ====================================================== تقویم ====================================================== */
  const calLoad = async (key) => (await kvGet('cal:' + key)) || [];
  const calSave = (key, l) => kvSet('cal:' + key, l);
  function nextOcc(ev, from) {
    from = from == null ? Date.now() : from; const d0 = new Date(ev.at);
    if (!ev.rep || ev.rep === 'none') return ev.at >= from - 3600e3 ? ev.at : 0;
    let d = new Date(ev.at);
    for (let i = 0; i < 1200 && +d < from - 3600e3; i++) {
      if (ev.rep === 'yearly') d = new Date(d.getFullYear() + 1, d0.getMonth(), d0.getDate(), d0.getHours(), d0.getMinutes());
      else if (ev.rep === 'monthly') d = new Date(d.getFullYear(), d.getMonth() + 1, d0.getDate(), d0.getHours(), d0.getMinutes());
      else d = new Date(+d + 7 * DAY);
    }
    return +d;
  }
  const relDay = (t) => { const a = new Date(), b = new Date(t); const n = Math.round((new Date(b.getFullYear(), b.getMonth(), b.getDate()) - new Date(a.getFullYear(), a.getMonth(), a.getDate())) / DAY); return n === 0 ? 'امروز' : n === 1 ? 'فردا' : n < 0 ? N(-n) + ' روز پیش' : N(n) + ' روز دیگر'; };
  const REP = { none: 'یک‌بار', yearly: 'هر سال (تولد، سالگرد)', monthly: 'هر ماه', weekly: 'هر هفته' };
  async function calOpen(key) {
    const list = (await calLoad(key)).map((e) => ({ e, t: nextOcc(e) })).filter((x) => x.t).sort((a, b) => a.t - b.t);
    panel('📅 تقویم ' + titleOf(key), (b) => {
      b.append(bt('➕ رویداد جدید', () => calForm(key), 'pri'));
      if (!list.length) b.append(el('p', '', 'هنوز رویدادی نیست. تولدها، قرارها و سالگردهای خانواده را اینجا بگذار؛ برای همهٔ اعضای این گفتگو دیده می‌شود.'));
      list.forEach(({ e, t }) => {
        const r = el('div', 'ev'), d = el('div', 'd'); d.append(el('b', '', fa(t, { day: 'numeric' })), document.createTextNode(fa(t, { month: 'long' })));
        const tt = el('div', 't', (e.rep === 'yearly' ? '🎂 ' : '📌 ') + e.t); tt.append(el('small', '', relDay(t) + (e.allDay ? '' : ' · ' + faT(t)) + ' · ' + REP[e.rep || 'none'] + (e.by && e.by !== S.me ? ' · ' + e.by : '')));
        r.append(d, tt);
        if (e.am) tt.append(el('small', '', '📨 پیام خودکار به ' + titleOf(e.am.to) + ': ' + e.am.text.slice(0, 40)));
        r.append(bt('🗑️ حذف', () => {
          const all = e.by === S.me || (findC(key) || {}).admin === S.me;
          openSheet('حذف «' + e.t + '»', [
            ...(all ? [{ label: '🗑️ حذف برای همه (و لغو پیام‌های خودکار)', fn: async () => { await calDel(key, e.id); calOpen(key); } }] : []),
            { label: '🙈 حذف فقط از تقویم من', fn: async () => { await calSave(key, (await calLoad(key)).filter((x) => x.id !== e.id)); await cancelSch(e); calOpen(key); } },
          ]);
        }));
        b.append(r);
      });
    });
  }
  function calForm(key) {
    panel('➕ رویداد جدید', (b) => {
      const t = el('input'); t.placeholder = 'مثلاً تولد مامان'; t.maxLength = 60;
      const d = el('input'); d.type = 'date'; d.value = new Date(Date.now() + DAY).toISOString().slice(0, 10);
      const tm = el('input'); tm.type = 'time'; tm.value = '18:00'; const all = el('input'); all.type = 'checkbox'; all.checked = true; const allL = el('label', 'row'); allL.append(all, el('span', '', 'همهٔ روز (بدون ساعت)'));
      const rep = el('select'); Object.entries(REP).forEach(([k, v]) => rep.append(new Option(v, k)));
      const rem = el('select'); [['0', 'همان روز (ساعت ۹ صبح)'], ['1', 'یک روز قبل و همان روز'], ['-1', 'بدون یادآوری']].forEach(([k, v]) => rem.append(new Option(v, k)));
      const note = el('small'); const upd = () => { const v = +new Date(d.value + 'T12:00'); note.textContent = isFinite(v) ? 'تاریخ شمسی: ' + fa(v) : ''; }; d.oninput = upd; upd();
      b.append(lab('عنوان'), t, lab('تاریخ'), d, note, allL, lab('ساعت'), tm, lab('تکرار'), rep, lab('یادآوری'), rem);
      const amOn = el('input'); amOn.type = 'checkbox'; const amL = el('label', 'row'); amL.append(amOn, el('span', '', '📨 در همان تاریخ و ساعت، خودکار یک پیام بفرست'));
      const amTo = el('select'); S.contacts.filter((c) => !isBot(c.name) && !c.left && (!c.channel || c.admin === S.me)).sort((a, b) => b.ts - a.ts).forEach((c) => amTo.append(new Option((c.group ? '👥 ' : '') + titleOf(c.name), c.name))); amTo.value = key;
      const amT = el('textarea'); amT.rows = 3; amT.placeholder = 'متن پیام؛ مثلاً تولدت مبارک! 🎂'; amT.maxLength = 1000;
      const amBox = el('div'); amBox.hidden = true; amBox.append(lab('به چه کسی؟'), amTo, lab('متن پیام'), amT, el('small', '', 'ساعت ارسال همان ساعت رویداد است (اگر «همهٔ روز» روشن باشد، ساعت ۹ صبح). برای ساعت دقیق، «همهٔ روز» را خاموش کن. پیام از سمت خودت می‌رود و در «⏰ زمان‌بندی‌ها» هم دیده و لغو می‌شود.'));
      amOn.onchange = () => { amBox.hidden = !amOn.checked; };
      b.append(amL, amBox);
      b.append(bt('💾 ذخیره و ارسال برای اعضا', async () => {
        const title = t.value.trim().slice(0, 60); if (!title) return toast('عنوان را بنویس'); if (!d.value) return toast('تاریخ را انتخاب کن');
        const at = +new Date(d.value + 'T' + (all.checked ? '09:00' : tm.value || '18:00')); if (!isFinite(at)) return toast('تاریخ نامعتبر');
        const ev = { id: uid10(), t: title, at, rep: rep.value, allDay: all.checked, rem: +rem.value, by: S.me };
        if (amOn.checked) { const tx = amT.value.trim(); if (!tx) return toast('متن پیام خودکار را بنویس'); if (!amTo.value) return toast('گیرنده را انتخاب کن'); ev.am = { to: amTo.value, text: tx.slice(0, 1000) }; }
        await calAdd(key, ev, true); calOpen(key);
      }, 'pri'));
    });
  }
  const cleanEv = (x, by) => {
    if (!x || typeof x !== 'object') return null; const at = +x.at, id = String(x.id || '').replace(/[^\w-]/g, '').slice(0, 20);
    if (!id || !isFinite(at) || at < 0 || at > Date.now() + 50 * 365 * DAY) return null;
    return { id, t: String(x.t || '').slice(0, 60), at, rep: ['none', 'yearly', 'monthly', 'weekly'].includes(x.rep) ? x.rep : 'none', allDay: !!x.allDay, rem: [-1, 0, 1].includes(+x.rem) ? +x.rem : 0, by };
  };
  async function calAdd(key, ev, send) {
    const l = await calLoad(key); const i = l.findIndex((x) => x.id === ev.id); if (i >= 0) l[i] = { ...l[i], ...ev }; else l.push(ev); await calSave(key, l);
    if (send) { const msg = { k: 'cal', op: 'add', ev: { id: ev.id, t: ev.t, at: ev.at, rep: ev.rep, allDay: ev.allDay, rem: ev.rem } }; if (isGroup(key)) msg.g = key.slice(2); recipients(key).forEach((r) => sendCtl(r, msg)); toast('رویداد ذخیره و برای اعضا فرستاده شد'); calPlan(); }
  }
  const schIds = (e) => Object.values(e.sch || {}).flat().filter((x) => typeof x === 'string');
  async function cancelSch(e) { const ids = schIds(e); if (!ids.length) return; try { if (typeof XT7 !== 'undefined' && XT7.cancelSched) await XT7.cancelSched(ids); else wsSend({ type: 'sched_del', ids }); } catch {} }
  async function calDel(key, id) {
    const old = (await calLoad(key)).find((x) => x.id === id); if (old && old.by === S.me) await cancelSch(old);
    await calSave(key, (await calLoad(key)).filter((x) => x.id !== id));
    const msg = { k: 'cal', op: 'del', id }; if (isGroup(key)) msg.g = key.slice(2); recipients(key).forEach((r) => sendCtl(r, msg));
  }
  /* یادآوری: روی خود دستگاه (وقتی برنامه باز است) + پیام زمان‌بندی‌شده از طرف سازندهٔ رویداد (حتی وقتی برنامه بسته است) */
  let planBusy = false;
  async function calPlan() {
    if (planBusy) return; planBusy = true;
    try {
      const fired = (await kvGet('calFired')) || {}; let chg = false; const now = Date.now();
      for (const c of S.contacts) {
        if (c.left || isBot(c.name)) continue; const l = await calLoad(c.name); if (!l.length) continue; let lchg = false;
        for (const e of l) {
          const t = nextOcc(e, now - 3 * 3600e3); if (!t) continue;
          const at = (ts) => { const d = new Date(ts); return +new Date(d.getFullYear(), d.getMonth(), d.getDate(), e.allDay ? 9 : d.getHours(), e.allDay ? 0 : d.getMinutes()); };
          const marks = e.rem < 0 ? [] : [[at(t), 'd']]; if (e.rem === 1) marks.push([at(t) - DAY, 'b']);
          for (const [when, kind] of marks) {
            const fk = e.id + '@' + t + kind;
            if (when <= now && when > now - 12 * 3600e3 && !fired[fk]) {
              fired[fk] = now; chg = true;
              const txt = kind === 'b' ? '📅 فردا: ' + e.t : '📅 امروز: ' + e.t + (e.allDay ? '' : ' — ساعت ' + faT(t));
              if (document.visibilityState !== 'visible') notify('📅 ' + titleOf(c.name), { body: txt, tag: 'cal-' + fk }); else toast(txt);
              pushMsg(c.name, { id: '', me: false, sys: true, t: txt, ts: now });
            }
            if (e.by === S.me && when > now + 60e3 && when < now + 80 * DAY && !(e.sch || {})[fk] && recipients(c.name).length) {
              try { const r = await sendMessage(c.name, { t: (kind === 'b' ? '📅 فردا: ' : '📅 امروز: ') + e.t + (kind === 'd' && !e.allDay ? ' — ساعت ' + faT(t) : '') }, { at: when, noReply: true }); e.sch = e.sch || {}; e.sch[fk] = (r && r.ids) || [1]; lchg = true; } catch {}
            }
          }
          if (e.am && e.by === S.me) {
            const ak = 'am@' + t, w = at(t);
            if (w > now + 30e3 && w < now + 80 * DAY && !(e.sch || {})[ak] && findC(e.am.to) && !findC(e.am.to).left) {
              try {
                const r = await sendMessage(e.am.to, { t: e.am.text }, { at: w, noReply: true });
                if (r && r.ids) { e.sch = e.sch || {}; e.sch[ak] = r.ids; lchg = true; if (typeof XT7 !== 'undefined' && XT7.addSched) await XT7.addSched({ id: r.id, ids: r.ids, key: e.am.to, title: titleOf(e.am.to), text: e.am.text, at: w, shown: false, ok: false }); }
              } catch {}
            }
          }
        }
        if (lchg) await calSave(c.name, l);
      }
      for (const k of Object.keys(fired)) if (fired[k] < now - 40 * DAY) { delete fired[k]; chg = true; }
      if (chg) await kvSet('calFired', fired);
    } finally { planBusy = false; }
  }

  /* ====================================================== حالت کودک ====================================================== */
  let KID = { on: false, allow: [] };
  async function kidLoad() { KID = (await kvGet('kid')) || { on: false, allow: [] }; document.body.classList.toggle('kid', !!KID.on); }
  const kidOn = () => !!KID.on;
  const kidOk = (name) => !KID.on || isNotes(name) || (KID.allow || []).includes(name);
  const sha = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('kid|' + s)))].map((x) => x.toString(16).padStart(2, '0')).join('');
  async function kidMenu() {
    if (KID.on) return kidExit();
    const list = S.contacts.filter((c) => !isBot(c.name) && !c.left);
    panel('👶 حالت کودک', (b) => {
      b.append(el('p', '', 'در این حالت فقط گفتگوهایی که تو انتخاب می‌کنی دیده می‌شوند. ساخت گروه، افزودن مخاطب، منو، هوش مصنوعی و تلویزیون بسته می‌شود. فقط با رمز والدین می‌شود خارج شد.'));
      if (!list.length) b.append(el('p', '', 'هنوز مخاطبی نداری.'));
      const boxes = list.map((c) => { const r = el('label', 'row'), cb = el('input'); cb.type = 'checkbox'; cb.value = c.name; r.append(cb, el('span', '', (c.group ? '👥 ' : '') + titleOf(c.name))); b.append(r); return cb; });
      const pin = el('input'); pin.type = 'password'; pin.inputMode = 'numeric'; pin.placeholder = 'رمز والدین (دست‌کم ۴ رقم)'; pin.autocomplete = 'off';
      b.append(el('div', 'mo', 'رمز خروج از حالت کودک'), pin);
      b.append(bt('✅ فعال کن', async () => {
        const allow = boxes.filter((x) => x.checked).map((x) => x.value); if (!allow.length) return toast('دست‌کم یک گفتگو را انتخاب کن');
        if (!/^\d{4,12}$/.test(pin.value)) return toast('رمز باید ۴ تا ۱۲ رقم باشد');
        KID = { on: true, allow, ph: await sha(pin.value) }; await kvSet('kid', KID); document.body.classList.add('kid'); close();
        if (S.cur && !kidOk(S.cur)) $('#btnBack').click(); renderContacts(); toast('حالت کودک روشن شد. رمز را فراموش نکن!');
      }, 'pri'));
    });
  }
  async function kidExit() {
    const p = await ask('خروج از حالت کودک', { input: true, password: true, placeholder: 'رمز والدین', ok: 'خروج' }); if (p == null) return;
    if ((await sha(p)) !== KID.ph) return toast('رمز درست نیست');
    KID = { on: false, allow: [] }; await kvSet('kid', KID); document.body.classList.remove('kid'); renderContacts(); toast('حالت کودک خاموش شد');
  }

  /* ====================================================== مترجم ====================================================== */
  const TL = [['Persian (Farsi)', 'فارسی'], ['Spanish', 'Español'], ['English', 'English']];
  const trQ = []; let trBusy = false, trHits = [];
  async function aiTr(text, lang) {
    const rs = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + S.token }, body: JSON.stringify({ messages: [{ role: 'user', content: 'Translate the following chat message into ' + lang + '. If it is already written in ' + lang + ', output exactly: ==\nOutput only the translation, nothing else.\n\n' + text.slice(0, 2500) }] }) });
    const r = await rs.json().catch(() => ({})); if (!rs.ok) throw new Error(r.error || 'خطا');
    return String(r.reply || '').trim();
  }
  function trMenu(key) {
    const c = findC(key); if (!c) return; const cur = c.autoTr;
    openSheet('🌐 ترجمهٔ خودکار پیام‌های دریافتی', [
      ...TL.map(([n, l]) => ({ label: (cur === n ? '✅ ' : '') + 'به ' + l, fn: async () => {
        if (cur !== n && !(await ask('ترجمهٔ خودکار', { msg: 'متن هر پیامی که در این گفتگو برسد برای ترجمه به سرویس هوش مصنوعی فرستاده می‌شود و رمزنگاری سرتاسری برای آن پیام‌ها کنار می‌رود. روشن شود؟', ok: 'روشن کن' }))) return;
        c.autoTr = n; await saveContacts(); toast('ترجمه به ' + l + ' روشن شد');
      } })),
      ...(cur ? [{ label: '⏹️ خاموش کردن ترجمهٔ خودکار', fn: async () => { delete c.autoTr; await saveContacts(); toast('خاموش شد'); } }] : []),
    ]);
  }
  function autoTr(key, m) {
    const c = findC(key); if (!c || !c.autoTr || m.me || m.sys || !m.t || m.t.length < 2 || m.cap) return;
    trQ.push({ key, m, lang: c.autoTr }); pump();
  }
  async function pump() {
    if (trBusy) return; trBusy = true;
    try {
      while (trQ.length) {
        const { key, m, lang } = trQ.shift(); const now = Date.now(); trHits = trHits.filter((t) => t > now - 60e3); if (trHits.length >= 12) continue; trHits.push(now);
        try {
          const t = await aiTr(m.t, lang); if (!t || t === '==' || t.replace(/\s/g, '') === m.t.replace(/\s/g, '')) continue;
          m.tl = { l: lang, t: t.slice(0, 4000) }; const arr = S.chats.get(key); if (arr) await kvSet('chat:' + key, arr);
          if (S.cur === key && m.id) { const node = $('#msgs').querySelector('[data-id="' + CSS.escape(m.id) + '"]'); if (node && arr) node.replaceWith(msgEl(m, arr[arr.indexOf(m) - 1] || null)); }
        } catch {}
      }
    } finally { trBusy = false; }
  }
  function draftTr() {
    const inp = $('#msgIn'); if (!S.cur) return;
    if (!inp.value.trim()) return toast('اول متن را در کادر پیام بنویس، بعد این را بزن');
    openSheet('🌐 ترجمهٔ متن نوشته‌شده به…', TL.map(([n, l]) => ({ label: l, fn: async () => {
      if (!(await window.aiGate(60000, 'متنی که نوشته‌ای برای ترجمه فرستاده می‌شود.'))) return; toast('در حال ترجمه…');
      try { const t = await aiTr(inp.value, n); if (!t || t === '==') return toast('نیازی به ترجمه نبود'); inp.value = t; syncSend(); inp.focus(); toast('ترجمه در کادر گذاشته شد؛ بخوان و بفرست'); } catch (e) { toast(e.message || 'ترجمه ناموفق بود'); }
    } })));
  }

  /* ====================================================== پیوندها به برنامه ====================================================== */
  function inFields(body, m) { const cp = +body.cap; if (cp > Date.now() && cp < Date.now() + 21 * 365 * DAY) m.cap = Math.round(cp); }
  function outFields(body, full, m) { const cp = +body.cap; if (cp > Date.now()) { m.cap = Math.round(cp); full.cap = m.cap; } }
  function menuItems(m, items) { if (isMedia(m)) items.splice(Math.max(0, items.length - 1), 0, { label: '📸 افزودن به آلبوم…', fn: () => albumPick(S.cur, m) }); }
  function roomItems(key) {
    if (isBot(key)) return [];
    return [
      { label: '📸 آلبوم مشترک این گفتگو', fn: () => albumOpen(key) },
      { label: '📅 تقویم این گفتگو', fn: () => calOpen(key) },
      { label: '🌐 ترجمهٔ خودکار پیام‌های دریافتی' + ((findC(key) || {}).autoTr ? ' ✅' : ''), fn: () => trMenu(key) },
    ];
  }
  function pickChat(title, fn) {
    const list = S.contacts.filter((c) => !isBot(c.name) && !c.left).sort((a, b) => b.ts - a.ts).slice(0, 40);
    if (!list.length) return toast('گفتگویی نیست');
    openSheet(title, list.map((c) => ({ label: (c.group ? '👥 ' : '') + titleOf(c.name), fn: () => fn(c.name) })));
  }
  const menuGroup = () => ([
    { head: '👨‍👩‍👧 خانواده', acc: true },
    { label: '📸 آلبوم مشترک (گفتگو را انتخاب کن)', fn: () => pickChat('آلبوم کدام گفتگو؟', albumOpen) },
    { label: '📅 تقویم خانواده (گفتگو را انتخاب کن)', fn: () => pickChat('تقویم کدام گفتگو؟', calOpen) },
    { label: '⏳ کپسول زمان', fn: () => { if (!S.cur) return toast('اول یک گفتگو را باز کن'); capsuleNew(); } },
    { label: '👶 حالت کودک', fn: kidMenu },
  ]);
  async function onCtl(d, b) {
    const key = b.g ? 'g:' + String(b.g) : d.from; if (b.g) { const c = findC(key); if (!c || !c.members.includes(d.from)) return; }
    if (b.k === 'alb') {
      const arr = await loadChat(key), ids = new Set((b.ids || []).slice(0, 50).map(String)); const a = albName(b.a);
      let ch = false; for (const m of arr) if (ids.has(m.id) && isMedia(m)) { if (a) m.alb = a; else delete m.alb; ch = true; }
      if (ch) await kvSet('chat:' + key, arr);
    } else if (b.k === 'cal') {
      if (!findC(key)) return;
      if (b.op === 'add') { const ev = cleanEv(b.ev, d.from); if (!ev || !ev.t) return; const l = await calLoad(key); const old = l.find((x) => x.id === ev.id); if (old && old.by !== d.from) return; await calAdd(key, ev, false); calPlan(); pushMsg(key, { id: '', me: false, sys: true, t: '📅 ' + d.from + ' رویداد «' + ev.t + '» را به تقویم اضافه کرد', ts: Date.now() }); }
      else if (b.op === 'del') { const l = await calLoad(key); const e = l.find((x) => x.id === String(b.id)); if (e && (e.by === d.from || (findC(key) || {}).admin === d.from)) await calSave(key, l.filter((x) => x.id !== e.id)); }
    }
  }

  /* راه‌اندازی */
  kidLoad(); setTimeout(() => { capScan(); calPlan(); }, 6000);
  setInterval(() => { capScan(); calPlan(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { capScan(); calPlan(); } });
  setTimeout(async () => { for (const c of S.contacts) { try { await loadChat(c.name); } catch {} } capScan(); }, 4000);

  return { inFields, outFields, menuItems, roomItems, menuGroup, onCtl, close, isOpen: () => !!ov && !ov.hidden, fillLocked, locked, capsuleNew, autoTr, draftTr, kidOn, kidOk, kidMenu, albumOpen, calOpen, _t: { calPlan, nextOcc, capScan, calLoad, calAdd, albumSet } };
})();
