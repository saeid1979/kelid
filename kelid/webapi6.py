# -*- coding: utf-8 -*-
"""Customer-facing extras (batch 8):
 - a nicer public property page (gallery, price per metre, loan calculator, WhatsApp/call bar, link preview image)
 - printable QR sign for the property board (/sign/<token>) - QR drawn on the server, works offline
 - owner report page (/o/<token>): views, visits, interest, advice - no client names or phones
 - link-open analytics (who opened a link, de-duplicated, bots ignored) + push to the agent
"""
from __future__ import annotations

import hashlib
import html as _html
import io
import re
import secrets
from datetime import datetime, timedelta

from . import webapi as w
from .db import KINDS
from .util import fa, money, now

BOTS = ("bot", "crawl", "spider", "preview", "facebookexternalhit", "whatsapp", "telegram", "curl", "python", "wget", "slack", "discord", "headless", "monitor", "uptime")


def _e(x):
    return _html.escape(str(x if x is not None else ""))


def _wa(phone):
    d = re.sub(r"\D", "", phone or "")
    if d.startswith("00"):
        d = d[2:]
    if d.startswith("0"):
        d = "98" + d[1:]
    return d


def qr_svg(url, dark="#0b3d34"):
    from .vendor import segno
    buf = io.BytesIO()
    segno.make(url, error="m").save(buf, kind="svg", xmldecl=False, nl=False, scale=10, border=1, dark=dark, light="#ffffff")
    return buf.getvalue().decode()


# ------------------------------------------------------------------ analytics
def _notify_once(db, key, agent, title, body):
    from .webapi5 import push
    k = f"{key}_{datetime.now().date().isoformat()}"
    if db.get(k):
        return
    db.put(k, "1")
    push(db, agent, title, body)


def track(state, kind, token, ip, ua):
    """Count one open of a public link (kind p=property, c=client page, o=owner page). Returns True if it was a new visit."""
    ua = (ua or "").lower()
    if not ua or any(b in ua for b in BOTS) or len(token) > 60:
        return False
    h = hashlib.sha256(f"{ip}|{ua}|kelid".encode()).hexdigest()[:12]
    with state.lock:
        db = state.db
        last = db.one("SELECT at FROM link_views WHERE kind=? AND token=? AND h=? ORDER BY id DESC LIMIT 1", kind, token, h)
        if last and (now() - datetime.fromisoformat(last["at"])).total_seconds() < 1800:
            return False
        db.x("INSERT INTO link_views(kind,token,h,at) VALUES(?,?,?,?)", kind, token, h, now().isoformat())
        db.x("DELETE FROM link_views WHERE id < (SELECT MAX(id)-20000 FROM link_views)")
        try:
            if kind == "c":
                r = db.one("SELECT c.name, c.agent FROM cpages g JOIN clients c ON c.id=g.client_id WHERE g.token=?", token)
                if r:
                    _notify_once(db, f"lv_c{token[:8]}", r["agent"], "👀 مشتری لینک را باز کرد", f"{r['name']} صفحهٔ ملک‌های پیشنهادی را دید. وقت خوبی برای تماس است.")
            elif kind == "o":
                r = db.one("SELECT p.title, p.agent FROM owner_tok o JOIN properties p ON p.id=o.property_id WHERE o.token=?", token)
                if r:
                    _notify_once(db, f"lv_o{token[:8]}", r["agent"], "📊 مالک گزارش را دید", f"گزارش «{r['title']}» توسط مالک باز شد.")
            elif kind == "p":
                n = db.one("SELECT COUNT(DISTINCT h) c FROM link_views WHERE kind='p' AND token=?", token)["c"]
                if n in (10, 25, 50, 100):
                    r = db.one("SELECT p.title, p.agent FROM pub_links l JOIN properties p ON p.id=l.property_id WHERE l.token=?", token)
                    if r:
                        from .webapi5 import push
                        push(db, r["agent"], "🔥 ملک داغ شد", f"«{r['title']}» به {fa(n)} بازدیدکنندهٔ متفاوت رسید.")
        except Exception:  # noqa: BLE001
            pass
    return True


def _views(db, kind, token, days=14):
    rows = db.q("SELECT h, at FROM link_views WHERE kind=? AND token=?", kind, token) if token else []
    today = datetime.now().date()
    per = {(today - timedelta(days=i)).isoformat(): 0 for i in range(days)}
    wk = 0
    for r in rows:
        dd = r["at"][:10]
        if dd in per:
            per[dd] += 1
        if dd >= (today - timedelta(days=6)).isoformat():
            wk += 1
    return {"total": len(rows), "uniq": len({r["h"] for r in rows}), "week": wk, "days": [per[k] for k in sorted(per)],
            "last": max((r["at"] for r in rows), default="")}


def _owner_token(db, pid, create=False):
    r = db.one("SELECT token FROM owner_tok WHERE property_id=?", pid)
    if r:
        return r["token"]
    if not create:
        return ""
    tok = secrets.token_urlsafe(10)
    db.x("INSERT INTO owner_tok(token,property_id,created) VALUES(?,?,?)", tok, pid, now().isoformat())
    return tok


def _stats(db, p):
    lk = db.one("SELECT token FROM pub_links WHERE property_id=?", p["id"])
    v = _views(db, "p", lk["token"] if lk else "")
    vis = db.q("SELECT * FROM visits WHERE property_id=? ORDER BY at DESC", p["id"])
    liked = db.one("SELECT COUNT(*) c FROM cp_items WHERE property_id=? AND vote=1", p["id"])["c"]
    disliked = db.one("SELECT COUNT(*) c FROM cp_items WHERE property_id=? AND vote=-1", p["id"])["c"]
    try:
        from . import match
        fit = len(match.clients_for_property(db, p, 50))
    except Exception:  # noqa: BLE001
        fit = 0
    try:
        days = max(0, (now() - datetime.fromisoformat(p["created_at"])).days)
    except Exception:  # noqa: BLE001
        days = 0
    hist = [{"price": r["price"], "at": r["at"][:10]} for r in db.q("SELECT price, at FROM price_hist WHERE property_id=? ORDER BY id", p["id"])]
    return {"views": v, "visits": len(vis), "visits_done": sum(1 for x in vis if x["done"]), "liked": liked, "disliked": disliked,
            "fit": fit, "days": days, "hist": hist, "pub": lk["token"] if lk else "", "owner": _owner_token(db, p["id"]), "vis_rows": vis[:6]}


def _advice(s, p):
    v = s["views"]
    out = []
    if s["days"] > 30 and s["visits"] == 0:
        out.append("ملک بیش از ۳۰ روز است که بازدیدی نداشته؛ بازنگری در قیمت یا عکس‌ها پیشنهاد می‌شود.")
    elif v["uniq"] >= 20 and s["visits"] == 0:
        out.append("خیلی‌ها آگهی را دیده‌اند ولی بازدیدی نگرفته‌ایم؛ احتمالاً قیمت یا عکس‌ها باید بهتر شوند.")
    elif s["visits"] and s["visits_done"] == 0:
        out.append("بازدیدها هماهنگ شده‌اند؛ بعد از بازدید بازخورد مشتری را می‌گیریم.")
    elif s["visits_done"] >= 3:
        out.append("بازدیدهای خوبی داشته‌ایم؛ زمان مناسبی برای مذاکره است.")
    if s["disliked"] > s["liked"] + 1:
        out.append("چند مشتری ملک را نپسندیده‌اند؛ دلیل‌ها را بررسی می‌کنیم.")
    if s["fit"] >= 3:
        out.append(f"{fa(s['fit'])} مشتری فعال با این ملک تطابق دارند و پیگیری می‌شوند.")
    if not out:
        out.append("ملک فعال است و در حال معرفی به مشتریان مناسب.")
    return out


# ------------------------------------------------------------------ pages
BASE_CSS = """@font-face{font-family:V;src:url(/font.ttf)}*{box-sizing:border-box}body{font-family:V,Tahoma;margin:0;background:#eef2f1;color:#14212B;-webkit-text-size-adjust:100%}
.w{max-width:560px;margin:auto;padding:0 0 96px}.c{background:#fff;border-radius:18px;padding:16px;margin:12px 12px 0;box-shadow:0 2px 10px #0a3d3414}
h1{font-size:21px;margin:0 0 6px}.chip{display:inline-block;background:#e6f2ef;color:#0f5c4d;border-radius:20px;padding:5px 12px;margin:3px 0 0 6px;font-size:13px}
.price{font-size:26px;font-weight:bold;color:#0f5c4d;margin-top:8px}.sub{color:#667;font-size:13px}"""


def public_page(state, token, origin=""):
    db = state.db
    with state.lock:
        lk = w._row(db, "SELECT * FROM pub_links WHERE token=?", token)
        if not lk:
            return None
        p = w._row(db, "SELECT * FROM properties WHERE id=?", lk["property_id"])
        if not p or p["status"] != "active":
            return None
        ph = [r["id"] for r in db.pfiles(p["id"]) if r["kind"] == "image"]
        agency, phone = db.get("agency_name") or "", db.get("agency_phone") or ""
        has_map = db.get(f"mappub_{p['id']}") == "1"
        uniq = _views(db, "p", token)["uniq"]
    kind = p["kind"]
    price = int(p["price"] or 0)
    tags = [t.strip() for t in re.split(r"[,،#\n]", p.get("tags") or "") if t.strip()][:8]
    chips = [x for x in (p["area"] or "", f"{fa(int(p['m2']))} متر" if p["m2"] else "", f"طبقه {p['floor']}" if p["floor"] and p["floor"] != "-" else "") if x] + tags
    gal = "".join(f'<img src="/pp/{token}/{i}" loading="{"eager" if n == 0 else "lazy"}" onerror="this.remove()" onclick="zoom(this.src)">' for n, i in enumerate(ph[:10]))
    per_m = f'<div class="sub">متری {money(price // int(p["m2"]))}</div>' if kind == "sale" and p["m2"] and price else ""
    proof = f'<div class="sub" style="margin-top:6px">👁 {fa(uniq)} نفر این آگهی را دیده‌اند</div>' if uniq >= 5 else ""
    calc = ""
    if kind == "sale" and price:
        calc = ('<div class="c"><b>🧮 ماشین‌حساب اقساط</b><div class="sub">عدد‌ها را جابه‌جا کنید تا قسط ماهانهٔ تقریبی را ببینید.</div>'
                '<label class="sub">پیش‌پرداخت: <b id="dv"></b></label><input type="range" id="dp" min="10" max="90" value="40" step="5">'
                '<label class="sub">سود سالانه: <b id="rv"></b></label><input type="range" id="rt" min="5" max="35" value="18" step="1">'
                '<label class="sub">مدت: <b id="yv"></b></label><input type="range" id="yr" min="1" max="25" value="10" step="1">'
                '<div class="res"><div><span class="sub">مبلغ وام</span><b id="ln"></b></div><div><span class="sub">قسط ماهانه</span><b id="pm"></b></div></div>'
                '<div class="sub">محاسبهٔ تخمینی است و جای شرایط واقعی بانک را نمی‌گیرد.</div></div>')
    mapimg = f'<div class="c"><b>📍 موقعیت روی نقشه</b><img src="/pm/{token}" style="width:100%;border-radius:12px;margin-top:8px"></div>' if has_map else ""
    title = p["title"]
    desc = f"{KINDS.get(kind, '')} · {money(price)}" + (f" · {int(p['m2'])} متر" if p["m2"] else "") + (f" · {p['area']}" if p["area"] else "")
    og = f'<meta property="og:title" content="{_e(title)}"><meta property="og:description" content="{_e(desc)}"><meta property="og:type" content="website">'
    if origin and ph:
        og += f'<meta property="og:image" content="{_e(origin)}/pp/{token}/{ph[0]}">'
    waurl = f"https://wa.me/{_wa(phone)}?text=" + __import__("urllib.parse").parse.quote(f"سلام، درباره «{title}» پرس‌وجو دارم.") if _wa(phone) else ""
    bar = ""
    if phone:
        bar = (f'<div class="bar"><a href="tel:{_e(phone)}" class="b1">📞 تماس</a>' + (f'<a href="{_e(waurl)}" class="b2">💬 واتس‌اپ</a>' if waurl else "")
               + '<button class="b3" onclick="sh()">↗ اشتراک</button></div>')
    css = BASE_CSS + (".g{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;gap:0;background:#0b3d34}.g img{width:100%;flex:0 0 100%;height:260px;object-fit:cover;scroll-snap-align:center}"
                      ".hero{position:relative}.badge{position:absolute;top:12px;right:12px;background:#e0a82e;color:#2b2000;border-radius:20px;padding:5px 14px;font-weight:bold;font-size:13px}.cnt{position:absolute;bottom:10px;left:10px;background:#0009;color:#fff;border-radius:14px;padding:3px 10px;font-size:12px}"
                      ".nophoto{height:150px;background:linear-gradient(135deg,#0f5c4d,#2b8a77);display:flex;align-items:center;justify-content:center;font-size:54px}"
                      "input[type=range]{width:100%;accent-color:#0f5c4d;margin:4px 0 10px}.res{display:flex;gap:10px;margin:6px 0}.res>div{flex:1;background:#e6f2ef;border-radius:12px;padding:10px;text-align:center}.res b{display:block;color:#0f5c4d;font-size:15px;margin-top:3px}"
                      ".bar{position:fixed;bottom:0;left:0;right:0;display:flex;gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:#fffffff2;box-shadow:0 -2px 12px #0002;max-width:560px;margin:auto}"
                      ".bar a,.bar button{flex:1;text-align:center;padding:13px 4px;border-radius:12px;text-decoration:none;color:#fff;border:0;font:inherit;font-size:15px}.b1{background:#0f5c4d}.b2{background:#1f9d55}.b3{background:#44546a}"
                      "#lb{display:none;position:fixed;inset:0;background:#000e;z-index:9;align-items:center;justify-content:center}#lb img{max-width:100%;max-height:100%}")
    js = ("const P=" + str(price) + ";const f=n=>Number(n).toLocaleString('fa-IR');"
          "function fm(t){if(t>=1e9)return f(+(t/1e9).toFixed(2))+' میلیارد تومان';if(t>=1e6)return f(Math.round(t/1e6))+' میلیون تومان';return f(Math.round(t))+' تومان'}"
          "function calc(){const d=document.getElementById('dp');if(!d)return;const dn=+d.value,rt=+document.getElementById('rt').value,yr=+document.getElementById('yr').value;"
          "const loan=P*(1-dn/100),r=rt/1200,n=yr*12,pm=r?loan*r/(1-Math.pow(1+r,-n)):loan/n;"
          "dv.textContent=f(dn)+'٪ ('+fm(P*dn/100)+')';rv.textContent=f(rt)+'٪';yv.textContent=f(yr)+' سال';ln.textContent=fm(loan);pm_.textContent=fm(pm)}"
          "const pm_=document.getElementById('pm');['dp','rt','yr'].forEach(i=>{const e=document.getElementById(i);if(e)e.oninput=calc});calc();"
          "const g=document.querySelector('.g'),ct=document.querySelector('.cnt');if(g&&ct){const N=g.children.length;g.onscroll=()=>{ct.textContent=f(Math.min(N,Math.round(Math.abs(g.scrollLeft)/g.clientWidth)+1))+'/'+f(N)}}"
          "function zoom(s){const l=document.getElementById('lb');l.firstChild.src=s;l.style.display='flex'}"
          "function sh(){const u=location.href,t=document.title;if(navigator.share)navigator.share({title:t,url:u}).catch(()=>{});else{navigator.clipboard&&navigator.clipboard.writeText(u);alert('لینک کپی شد')}}")
    hero = (f'<div class="hero"><div class="g">{gal}</div><span class="badge">{_e(KINDS.get(kind, ""))}</span>' + (f'<span class="cnt">{fa(1)}/{fa(min(len(ph), 10))}</span>' if len(ph) > 1 else "") + "</div>") if ph else \
        f'<div class="hero"><div class="nophoto">🏠</div><span class="badge">{_e(KINDS.get(kind, ""))}</span></div>'
    return (f'<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{_e(title)}</title>{og}<style>{css}</style></head>'
            f'<body><div class="w">{hero}<div class="c" style="margin-top:-18px;position:relative"><h1>{_e(title)}</h1>' + "".join(f'<span class="chip">{_e(c)}</span>' for c in chips)
            + f'<div class="price">{money(price)}</div>{per_m}{proof}<div class="sub" style="margin-top:8px">{_e(agency)}</div></div>{calc}{mapimg}'
            + f'<div class="sub" style="text-align:center;margin:16px">ساخته‌شده با «کلید»</div></div>{bar}<div id="lb" onclick="this.style.display=\'none\'"><img></div><script>{js}</script></body></html>')


def sign_page(state, token, origin):
    db = state.db
    with state.lock:
        lk = w._row(db, "SELECT * FROM pub_links WHERE token=?", token)
        if not lk:
            return None
        p = w._row(db, "SELECT * FROM properties WHERE id=?", lk["property_id"])
        if not p or p["status"] != "active":
            return None
        agency, phone = db.get("agency_name") or "", db.get("agency_phone") or ""
    url = f"{origin}/p/{token}"
    svg = qr_svg(url)
    kind = KINDS.get(p["kind"], "")
    bits = [x for x in (p["area"] or "", f"{fa(int(p['m2']))} متر" if p["m2"] else "", f"طبقه {p['floor']}" if p["floor"] and p["floor"] != "-" else "") if x]
    css = ("@page{size:A4;margin:0}@font-face{font-family:V;src:url(/font.ttf)}*{box-sizing:border-box}body{margin:0;font-family:V,Tahoma;background:#ddd}"
           ".pg{width:210mm;min-height:297mm;margin:auto;background:#fff;display:flex;flex-direction:column;align-items:center;text-align:center;overflow:hidden}"
           ".top{width:100%;background:#0f5c4d;color:#fff;padding:14mm 10mm 10mm}.top b{display:block;font-size:44pt;line-height:1.1;color:#f2c14e}.top span{font-size:16pt}"
           ".mid{padding:8mm 12mm 0}.mid h1{font-size:26pt;margin:0 0 4mm}.mid .d{font-size:16pt;color:#455}.mid .p{font-size:30pt;font-weight:bold;color:#0f5c4d;margin:5mm 0}"
           ".qr{width:112mm;padding:5mm;border:2mm solid #0f5c4d;border-radius:8mm;margin:4mm 0}.qr svg{width:100%;height:auto;display:block}"
           ".sc{font-size:17pt;color:#0f5c4d}.ph{font-size:34pt;font-weight:bold;direction:ltr;margin-top:3mm}.ag{font-size:16pt;color:#566;margin-top:2mm;padding-bottom:10mm}"
           ".btn{position:fixed;top:10px;left:10px;background:#0f5c4d;color:#fff;border:0;border-radius:10px;padding:12px 18px;font:inherit;font-size:16px}@media print{.btn{display:none}body{background:#fff}}")
    return (f'<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=0.4"><title>تابلوی QR - {_e(p["title"])}</title><style>{css}</style></head><body>'
            f'<button class="btn" onclick="print()">🖨 چاپ / ذخیره PDF</button><div class="pg"><div class="top"><b>{_e(kind)}</b><span>{_e(agency)}</span></div>'
            f'<div class="mid"><h1>{_e(p["title"])}</h1><div class="d">{_e(" · ".join(bits))}</div><div class="p">{money(int(p["price"] or 0))}</div></div>'
            f'<div class="qr">{svg}</div><div class="sc">📱 برای دیدن عکس‌ها، قیمت و نقشه، دوربین گوشی را روی کد بگیرید</div>'
            + (f'<div class="ph">{_e(phone)}</div>' if phone else "") + '<div class="ag"></div></div></body></html>')


def owner_page(state, token):
    db = state.db
    with state.lock:
        o = db.one("SELECT * FROM owner_tok WHERE token=?", token)
        if not o:
            return None
        p = w._row(db, "SELECT * FROM properties WHERE id=?", o["property_id"])
        if not p:
            return None
        s = _stats(db, p)
        agency, phone = db.get("agency_name") or "", db.get("agency_phone") or ""
    v = s["views"]
    mx = max(v["days"] + [1])
    bars = "".join(f'<rect x="{i * 22 + 2}" y="{70 - int(60 * n / mx)}" width="16" height="{max(2, int(60 * n / mx))}" rx="4" fill="{"#0f5c4d" if i == len(v["days"]) - 1 else "#7fb8ac"}"/>' for i, n in enumerate(v["days"]))
    kp = [("👁", v["week"], "بازدید لینک (۷ روز)"), ("👥", v["uniq"], "بازدیدکنندهٔ متفاوت"), ("📅", s["visits"], "بازدید حضوری"), ("❤️", s["liked"], "مشتری علاقه‌مند")]
    tiles = "".join(f'<div class="k"><div style="font-size:22px">{a}</div><b>{fa(b)}</b><span class="sub">{c}</span></div>' for a, b, c in kp)
    hist = "".join(f'<div class="sub">{_e(h["at"])} — {money(h["price"])}</div>' for h in s["hist"][-5:]) or '<div class="sub">تغییر قیمتی ثبت نشده.</div>'
    vis = "".join(f'<div class="sub">{"✅" if x["done"] else "🕒"} {_e(x["at"][:10])} — {"انجام شد" if x["done"] else "برنامه‌ریزی شده"}</div>' for x in s["vis_rows"]) or '<div class="sub">هنوز بازدیدی ثبت نشده.</div>'
    adv = "".join(f'<div style="margin:6px 0">💡 {_e(a)}</div>' for a in _advice(s, p))
    css = BASE_CSS + ".top{background:linear-gradient(135deg,#0f5c4d,#2b8a77);color:#fff;padding:22px 16px 34px}.top .sub{color:#d6efe9}.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}.k{background:#e6f2ef;border-radius:14px;padding:12px;text-align:center}.k b{display:block;font-size:24px;color:#0f5c4d}.a{display:block;text-align:center;background:#0f5c4d;color:#fff;padding:14px;border-radius:12px;text-decoration:none;margin:12px 12px 0}"
    return (f'<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>گزارش ملک</title><style>{css}</style></head><body><div class="w">'
            f'<div class="top"><div class="sub">گزارش ملک شما · {_e(agency)}</div><h1 style="margin-top:6px">{_e(p["title"])}</h1><div class="sub">{_e(KINDS.get(p["kind"], ""))} · {money(int(p["price"] or 0))} · {fa(s["days"])} روز در بازار</div></div>'
            f'<div class="c" style="margin-top:-18px"><div class="grid">{tiles}</div></div>'
            f'<div class="c"><b>📈 بازدید لینک آگهی در ۱۴ روز اخیر</b><svg viewBox="0 0 {len(v["days"]) * 22 + 2} 76" style="width:100%;margin-top:8px">{bars}</svg></div>'
            f'<div class="c"><b>توصیهٔ مشاور</b>{adv}</div><div class="c"><b>بازدیدها</b>{vis}</div><div class="c"><b>تاریخچهٔ قیمت</b>{hist}</div>'
            + (f'<a class="a" href="tel:{_e(phone)}">📞 تماس با مشاور: {_e(phone)}</a>' if phone else "")
            + '<div class="sub" style="text-align:center;margin:16px">این گزارش خودکار است و اسم و شمارهٔ مشتریان در آن نیامده است.</div></div></body></html>')


# ------------------------------------------------------------------ actions
def owner_weekly(db):
    """Saturdays after 10:00: remind each agent that owner reports are ready to send."""
    t = datetime.now()
    if t.weekday() != 5 or t.hour < 10 or db.get("ow_day") == t.date().isoformat():
        return
    db.put("ow_day", t.date().isoformat())
    from .webapi5 import push
    agents = {}
    for p in db.q("SELECT agent, owner_phone FROM properties WHERE status='active'"):
        if (p["owner_phone"] or "").strip():
            agents[p["agent"] or ""] = agents.get(p["agent"] or "", 0) + 1
    for ag, n in agents.items():
        push(db, ag, "📊 گزارش هفتگی مالک‌ها", f"برای {fa(n)} ملک می‌توانی گزارش بفرستی. داخل هر ملک «📊 گزارش مالک» را بزن.")


def act(state, user, role, names, action, d):
    db = state.db
    if action in ("link_stats_get", "owner_share", "owner_off"):
        p = w._need(w._row(db, "SELECT * FROM properties WHERE id=?", w._i(d, "property_id")))
        if not w.can(role, names, p["agent"]):
            raise PermissionError("این ملک برای تو نیست")
        if action == "link_stats_get":
            s = _stats(db, p)
            return {"views": s["views"], "visits": s["visits"], "liked": s["liked"], "fit": s["fit"], "owner": s["owner"], "pub": s["pub"], "days": s["days"]}
        if action == "owner_off":
            db.x("DELETE FROM owner_tok WHERE property_id=?", p["id"])
            return {"ok": True}
        tok = _owner_token(db, p["id"], create=True)
        s = _stats(db, p)
        origin = w._s(d, "origin", 200).rstrip("/")
        agency = db.get("agency_name") or "املاک"
        text = (f"سلام، گزارش این هفتهٔ ملک «{p['title']}» ({agency}):\n👁 {fa(s['views']['week'])} بازدید لینک در ۷ روز · 📅 {fa(s['visits'])} بازدید حضوری\n"
                f"جزئیات و نمودار: {origin}/o/{tok}")
        return {"token": tok, "phone": _wa(p.get("owner_phone") or ""), "text": text}
    raise ValueError("دستور نامعتبر")
