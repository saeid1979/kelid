"""Batch 3 of the web actions: scoring, reminders, dues, expenses, tags, checklists, notes, search, CSV, health, AI helpers.
Every function respects the agent/admin scoping of webapi.can()."""
import csv
import hashlib
import io
import os
import re
import secrets
import sqlite3
import time
from datetime import datetime, timedelta

from .util import ascii_digits, fa, money, now, days_since
from . import webapi as w
from .db import KINDS, CLIENT_KINDS

START = time.time()
SLOW = {"call_summary", "ask", "translate_ad"}

DEFAULT_TPL = [
    ("خوش‌آمد", "سلام {name} عزیز، {agent} از {agency}. ممنون که با ما در تماس بودید؛ برای پیدا کردن ملک مناسب در خدمتم."),
    ("پیگیری", "سلام {name} عزیز، {agent} از {agency}. ملک جدیدی مطابق نیاز شما داریم؛ اگر مایلید مشخصاتش را برایتان بفرستم."),
    ("تشکر پس از معامله", "{name} عزیز، از اعتماد شما سپاسگزارم. اگر خودتان یا آشنایانتان به ملک نیاز داشتید، در خدمتم. — {agent}، {agency}"),
    ("تبریک تولد", "{name} عزیز، تولدتان مبارک! امیدوارم سالی پر از موفقیت داشته باشید. — {agent}، {agency}"),
]
DEFAULT_STEPS = {
    "sale": ["دریافت مدارک مالک و خریدار", "استعلام سند و ثبت", "توافق نهایی قیمت", "تنظیم قولنامه / مبایعه‌نامه", "دریافت بیعانه", "اخذ استعلام‌های لازم", "تعویض پلاک / انتقال سند", "تحویل ملک و تسویه کمیسیون"],
    "rent": ["دریافت مدارک مالک و مستأجر", "توافق ودیعه و اجاره", "تنظیم قرارداد اجاره", "دریافت ودیعه", "تحویل ملک و کلید", "تسویه کمیسیون"],
}
DEFAULT_STEPS["build"] = DEFAULT_STEPS["join"] = ["دریافت مدارک زمین", "توافق شرایط", "تنظیم قرارداد", "پروانه و نقشه", "شروع کار", "تسویه کمیسیون"]
EXP_CATS = ["تبلیغات", "اجارهٔ دفتر", "حقوق", "قبوض", "رفت‌وآمد", "سایر"]


def g2j(gy, gm, gd):
    gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
    gy2 = gy + 1 if gm > 2 else gy
    days = 355666 + 365 * gy + (gy2 + 3) // 4 - (gy2 + 99) // 100 + (gy2 + 399) // 400 + gd + gdm[gm - 1]
    jy = -1595 + 33 * (days // 12053)
    days %= 12053
    jy += 4 * (days // 1461)
    days %= 1461
    if days > 365:
        jy += (days - 1) // 365
        days = (days - 1) % 365
    if days < 186:
        jm, jd = 1 + days // 31, 1 + days % 31
    else:
        jm, jd = 7 + (days - 186) // 30, 1 + (days - 186) % 30
    return jy, jm, jd


def jmd(d):
    j = g2j(d.year, d.month, d.day)
    return "%02d-%02d" % (j[1], j[2])


def norm_md(s):
    s = ascii_digits(str(s or "")).strip()
    m = re.fullmatch(r"(?:\d{2,4}[/\-.])?(\d{1,2})[/\-.](\d{1,2})", s)
    if not m:
        return ""
    a, b = int(m.group(1)), int(m.group(2))
    return "%02d-%02d" % (a, b) if 1 <= a <= 12 and 1 <= b <= 31 else ""


# ---------- scoped readers ----------
def _clients(state, role, names):
    return [dict(r) for r in state.db.q("SELECT * FROM clients") if w.can(role, names, r["agent"])]


def _props(state, role, names, where="1=1"):
    return [dict(r) for r in state.db.q(f"SELECT * FROM properties WHERE {where}") if w.can(role, names, r["agent"])]


def _deals(state, role, names):
    return [dict(r) for r in state.db.q("SELECT * FROM deals") if w.can(role, names, r["agent"])]


def last_contact_days(c):
    note = c.get("note") or ""
    ds = re.findall(r"تماس (\d{4}-\d{2}-\d{2})", note)
    try:
        if ds:
            return (now().date() - datetime.fromisoformat(max(ds)).date()).days
        return days_since(c.get("created"))
    except Exception:  # noqa: BLE001
        return 999


def score_client(state, c):
    if c.get("blocked"):
        return 0, "مسدود", 999
    db = state.db
    from .match import props_for_client
    s = 0
    if (c.get("budget") or 0) > 0:
        s += 15
    if c.get("phone"):
        s += 5
    try:
        s += 10 * len(props_for_client(db, c, 3))
    except Exception:  # noqa: BLE001
        pass
    lc = last_contact_days(c)
    s += 25 if lc <= 3 else 15 if lc <= 10 else 5 if lc <= 30 else 0
    if db.one("SELECT 1 FROM followups WHERE client_id=? AND done=0", c["id"]):
        s += 10
    if db.one("SELECT 1 FROM deals WHERE (client_id=? OR client=?) AND stage<3", c["id"], c["name"]):
        s += 15
    s = min(100, s)
    return s, ("داغ" if s >= 65 else "گرم" if s >= 35 else "سرد"), lc


def client_scores(state, role, names):
    out = []
    for c in _clients(state, role, names):
        s, lab, lc = score_client(state, c)
        out.append({"id": c["id"], "name": c["name"], "phone": c["phone"], "kind": c["kind"], "budget": c["budget"], "score": s, "label": lab,
                    "last_days": lc, "blocked": c.get("blocked") or 0})
    out.sort(key=lambda r: -r["score"])
    return out


def smart_followups(state, role, names):
    db = state.db
    out = []
    for r in client_scores(state, role, names):
        if r["blocked"] or r["last_days"] < 7 or r["label"] == "سرد" and r["last_days"] < 30:
            continue
        if db.one("SELECT 1 FROM followups WHERE client_id=? AND done=0 AND due>=?", r["id"], now().isoformat()):
            continue
        out.append(r)
    return out[:30]


# ---------- alerts shared by the app, bell and Telegram ----------
def occasions(state, role, names):
    db = state.db
    today = now().date()
    md = jmd(today)
    out = []
    for c in _clients(state, role, names):
        if c.get("birthday") == md and not c.get("blocked"):
            out.append({"type": "birthday", "client_id": c["id"], "name": c["name"], "phone": c["phone"], "text": "تولد " + c["name"]})
    for d in _deals(state, role, names):
        if d["stage"] != 3 or not d.get("stage_since"):
            continue
        n = days_since(d["stage_since"])
        if n in (3, 365):
            cl = w._row(db, "SELECT id,name,phone FROM clients WHERE id=? OR name=?", d.get("client_id") or 0, d.get("client") or "")
            out.append({"type": "thanks" if n == 3 else "anniv", "client_id": cl and cl["id"], "name": d.get("client") or "", "phone": cl and cl["phone"],
                        "text": ("تشکر پس از معامله «%s»" if n == 3 else "سالگرد معامله «%s»") % d["title"]})
    return out


def alert_lines(state, role, names):
    db = state.db
    today = now().date().isoformat()
    soon = (now().date() + timedelta(days=3)).isoformat()
    lines = []
    for r in db.q("SELECT * FROM dues WHERE done=0 AND due<=? ORDER BY due", soon):
        if w.can(role, names, r["agent"]):
            lab = "عقب‌افتاده" if r["due"] < today else "امروز" if r["due"] == today else "به‌زودی"
            lines.append(f"💳 سررسید ({lab}): {r['title']} — {money(r['amount'])} ({r['due']})")
    lim = (now().date() + timedelta(days=14)).isoformat()
    for p in _props(state, role, names, f"status='active' AND expires<>'' AND expires<='{lim}'"):
        lines.append(f"⏰ انقضای وکالت/انحصار: {p['title']} ({p['expires']})")
    for o in occasions(state, role, names):
        lines.append("🎉 " + o["text"])
    try:
        from . import webapi4
        lines += webapi4.extra_alerts(state, role, names)
    except Exception:  # noqa: BLE001
        pass
    return lines


# ---------- market / quality ----------
def market(state, role, names):
    areas = {}
    for p in _props(state, role, names, "m2>0 AND price>0"):
        k = (p["area"] or "—", p["kind"])
        a = areas.setdefault(k, {"area": k[0], "kind": k[1], "n": 0, "sum": 0.0, "series": {}})
        ppm = p["price"] / p["m2"]
        a["n"] += 1
        a["sum"] += ppm
        ym = (p.get("created_at") or "")[:7]
        a["series"].setdefault(ym, []).append(ppm)
    rows = []
    for a in areas.values():
        ser = [{"ym": ym, "avg": int(sum(v) / len(v))} for ym, v in sorted(a["series"].items()) if ym]
        rows.append({"area": a["area"], "kind": a["kind"], "n": a["n"], "avg_m2": int(a["sum"] / a["n"]), "series": ser[-6:]})
    rows.sort(key=lambda r: (-r["n"], r["area"]))
    return {"rows": rows}


def dup_check(state, d):
    db = state.db
    ph = re.sub(r"\D", "", ascii_digits(w._s(d, "owner_phone", 30)))[-10:]
    addr = w._s(d, "address", 200)
    own = w._i(d, "id")
    out = []
    for p in db.q("SELECT id,title,address,owner_phone,agent FROM properties WHERE id<>?", own):
        pp = re.sub(r"\D", "", ascii_digits(p["owner_phone"] or ""))[-10:]
        if (ph and len(ph) >= 7 and pp == ph) or (addr and len(addr) > 5 and (p["address"] or "").strip() == addr):
            out.append({"id": p["id"], "title": p["title"], "address": p["address"]})
    return {"dups": out[:5]}


def dup_scan(state, role, names):
    groups = {}
    for p in _props(state, role, names):
        pp = re.sub(r"\D", "", ascii_digits(p.get("owner_phone") or ""))[-10:]
        for key in ((("t", pp),) if len(pp) >= 7 else ()) + ((("a", (p.get("address") or "").strip()),) if len(p.get("address") or "") > 5 else ()):
            groups.setdefault(key, []).append({"id": p["id"], "title": p["title"]})
    return {"groups": [g for g in groups.values() if len(g) > 1]}


def record_price(db, pid, price):
    if not pid or not price:
        return
    last = db.one("SELECT price FROM price_hist WHERE property_id=? ORDER BY id DESC LIMIT 1", pid)
    if not last or last["price"] != price:
        db.x("INSERT INTO price_hist(property_id,price,at) VALUES(?,?,?)", pid, price, now().isoformat())


def after(state, action, d, out):
    """Called by State.act after an action (inside the lock)."""
    if action in ("property_add", "property_update"):
        pid = (out or {}).get("id") if isinstance(out, dict) else None
        pid = pid or d.get("id")
        try:
            pid = int(pid)
        except (TypeError, ValueError):
            return
        r = state.db.one("SELECT price FROM properties WHERE id=?", pid)
        if r:
            record_price(state.db, pid, r["price"])


# ---------- finance ----------
def finance_report(state, month):
    from .webapi2 import comm_report
    cr = comm_report(state, month)
    exp = [dict(r) for r in state.db.q("SELECT * FROM expenses WHERE day LIKE ? ORDER BY day DESC", (month or "") + "%")]
    by = {}
    for e in exp:
        by[e["cat"]] = by.get(e["cat"], 0) + (e["amount"] or 0)
    total_exp = sum(by.values())
    return {"month": month, "income": cr["agency_total"], "gross": cr["total"], "expenses": exp, "by_cat": by, "total_exp": total_exp, "profit": cr["agency_total"] - total_exp}


def leaderboard(state, month):
    from .webapi2 import comm_report
    cr = comm_report(state, month)
    out = []
    for p in cr["per_agent"]:
        g = int(float(state.db.get("goal_" + p["agent"]) or 0))
        out.append({**p, "goal": g, "pct": int(100 * p["commission"] / g) if g else None})
    for u in state.db.q("SELECT name FROM users"):
        if not any(o["agent"] == u["name"] for o in out):
            g = int(float(state.db.get("goal_" + u["name"]) or 0))
            out.append({"agent": u["name"], "n": 0, "commission": 0, "agent_part": 0, "goal": g, "pct": 0 if g else None})
    return {"rows": out, "month": month}


def receipt_html(state, d, origin):
    from .webapi2 import _page, _e, comm_settings
    db = state.db
    dl = w._need(w._row(db, "SELECT * FROM deals WHERE id=?", w._i(d, "deal_id")))
    cs = comm_settings(db)
    com = int((dl["value"] or 0) * cs["rate"] / 100)
    agency = db.get("agency_name") or "بنگاه املاک"
    body = (f"<h1>رسید کمیسیون</h1><p class='c m'>{_e(agency)} — {fa(time.strftime('%Y/%m/%d'))}</p>"
            f"<table><tr><th>معامله</th><td>{_e(dl['title'])}</td></tr><tr><th>مشتری</th><td>{_e(dl.get('client') or '—')}</td></tr>"
            f"<tr><th>مشاور</th><td>{_e(dl.get('agent') or '—')}</td></tr><tr><th>مبلغ معامله</th><td>{money(dl['value'] or 0)}</td></tr>"
            f"<tr><th>درصد کمیسیون</th><td>{fa(cs['rate'])}٪</td></tr><tr><th>مبلغ کمیسیون</th><td><b>{money(com)}</b></td></tr></table>"
            f"<p>مبلغ فوق بابت حق‌الزحمهٔ مشاورهٔ املاک دریافت شد.</p><div class='sig'><div>مهر و امضای بنگاه</div><div>امضای پرداخت‌کننده</div></div>")
    return _page("رسید کمیسیون", body, origin)


# ---------- search / export / import ----------
def gsearch(state, role, names, q):
    q = q.strip()
    if len(q) < 2:
        return {"clients": [], "properties": [], "deals": []}
    qq = re.sub(r"\D", "", ascii_digits(q)) if re.search(r"\d", ascii_digits(q)) else ""
    low = ascii_digits(q).lower()

    def hit(*vals):
        return any(low in ascii_digits(str(v or "")).lower() for v in vals)
    cl = [c for c in _clients(state, role, names) if hit(c["name"], c["note"]) or (qq and qq in re.sub(r"\D", "", ascii_digits(c["phone"] or "")))][:15]
    pr = [p for p in _props(state, role, names) if hit(p["title"], p["area"], p["address"], p.get("tags"), p.get("owner_name")) or (qq and qq in re.sub(r"\D", "", ascii_digits(p.get("owner_phone") or "")))][:15]
    de = [x for x in _deals(state, role, names) if hit(x["title"], x["client"])][:15]
    return {"clients": [{"id": c["id"], "name": c["name"], "phone": c["phone"]} for c in cl],
            "properties": [{"id": p["id"], "title": p["title"], "area": p["area"], "price": p["price"]} for p in pr],
            "deals": [{"id": x["id"], "title": x["title"], "stage": x["stage"]} for x in de]}


def _csv(rows, cols):
    f = io.StringIO()
    wr = csv.writer(f)
    wr.writerow([c[1] for c in cols])
    for r in rows:
        wr.writerow([r.get(c[0], "") if r.get(c[0], "") is not None else "" for c in cols])
    return "\ufeff" + f.getvalue()


def export_csv(state, role, names, what):
    if what == "clients":
        rows = _clients(state, role, names)
        return _csv(rows, [("name", "نام"), ("phone", "تلفن"), ("kind", "نوع"), ("budget", "بودجه"), ("agent", "مشاور"), ("birthday", "تولد"), ("note", "یادداشت")])
    if what == "properties":
        rows = _props(state, role, names)
        return _csv(rows, [("title", "عنوان"), ("kind", "نوع"), ("area", "منطقه"), ("m2", "متراژ"), ("price", "قیمت"), ("agent", "مشاور"), ("address", "آدرس"),
                           ("owner_name", "مالک"), ("owner_phone", "تلفن مالک"), ("tags", "برچسب"), ("status", "وضعیت")])
    if what == "deals":
        rows = _deals(state, role, names)
        return _csv(rows, [("title", "عنوان"), ("kind", "نوع"), ("stage", "مرحله"), ("value", "مبلغ"), ("client", "مشتری"), ("agent", "مشاور")])
    raise ValueError("نوع خروجی نامعتبر است")


def _rd(row, *keys):
    for k in keys:
        if k in row and str(row[k]).strip():
            return str(row[k]).strip()
    return ""


def import_csv(state, what, text):
    text = text.lstrip("\ufeff")
    rows = list(csv.DictReader(io.StringIO(text)))
    if not rows:
        raise ValueError("فایل خالی است")
    if len(rows) > 2000:
        raise ValueError("حداکثر ۲۰۰۰ ردیف در هر بار")
    db = state.db
    n = skipped = 0
    rev_k = {v: k for k, v in KINDS.items()}
    rev_c = {v: k for k, v in CLIENT_KINDS.items()}
    for r in rows:
        r = {str(k).strip(): v for k, v in r.items() if k}
        if what == "clients":
            name = _rd(r, "نام", "name")
            if not name:
                skipped += 1
                continue
            phone = _rd(r, "تلفن", "phone", "موبایل")
            digits = re.sub(r"\D", "", ascii_digits(phone))[-10:]
            if digits and db.one("SELECT 1 FROM clients WHERE REPLACE(REPLACE(phone,' ',''),'-','') LIKE ?", "%" + digits):
                skipped += 1
                continue
            kind = _rd(r, "نوع", "kind")
            kind = kind if kind in CLIENT_KINDS else rev_c.get(kind, "sale")
            try:
                bud = int(float(ascii_digits(_rd(r, "بودجه", "budget") or "0").replace(",", "")))
            except ValueError:
                bud = 0
            cid = db.add_client(name, phone, kind, bud, _rd(r, "یادداشت", "note"))
            ag = _rd(r, "مشاور", "agent")
            if ag:
                db.x("UPDATE clients SET agent=? WHERE id=?", ag, cid)
            n += 1
        elif what == "properties":
            title = _rd(r, "عنوان", "title")
            if not title:
                skipped += 1
                continue
            kind = _rd(r, "نوع", "kind")
            kind = kind if kind in KINDS else rev_k.get(kind, "sale")
            try:
                m2 = float(ascii_digits(_rd(r, "متراژ", "m2") or "0"))
                price = int(float(ascii_digits(_rd(r, "قیمت", "price") or "0").replace(",", "")))
            except ValueError:
                m2, price = 0, 0
            pid = db.add_property(title, kind, _rd(r, "منطقه", "area"), m2, price, _rd(r, "مشاور", "agent"), _rd(r, "آدرس", "address"), "", "")
            db.x("UPDATE properties SET owner_name=?, owner_phone=?, tags=? WHERE id=?", _rd(r, "مالک", "owner_name"), _rd(r, "تلفن مالک", "owner_phone"), _rd(r, "برچسب", "tags"), pid)
            record_price(db, pid, price)
            n += 1
        else:
            raise ValueError("نوع ورود نامعتبر است")
    return {"added": n, "skipped": skipped}


# ---------- health ----------
def health(state):
    db = state.db
    try:
        q = db.con.execute("PRAGMA quick_check").fetchone()[0]
    except Exception as e:  # noqa: BLE001
        q = "خراب: " + str(e)[:60]
    counts = {}
    for t in ("clients", "properties", "deals", "visits", "users"):
        try:
            counts[t] = db.one(f"SELECT COUNT(*) c FROM {t}")["c"]
        except Exception:  # noqa: BLE001
            counts[t] = 0
    last_backup = ""
    try:
        from .webapi2 import _hub
        api, repo = _hub()
        bl = sorted(p for p, _ in (api.list_files(repo) or []) if p.startswith("backups/kelid-"))
        last_backup = bl[-1][-13:-3] if bl else ""
    except Exception:  # noqa: BLE001
        last_backup = "؟"
    size = os.path.getsize(db.path) if os.path.exists(db.path) else 0
    return {"integrity": q, "size_kb": size // 1024, "counts": counts, "last_backup": last_backup, "uptime_h": int((time.time() - START) / 3600),
            "sessions": len(state.sessions)}


def health_line(state):
    h = health(state)
    return f"🩺 سلامت: دیتابیس {h['integrity']} · {fa(h['size_kb'])}KB · آخرین پشتیبان {h['last_backup'] or '—'} · مشتری {fa(h['counts']['clients'])} · ملک {fa(h['counts']['properties'])}"


# ---------- sessions ----------
def _sid(tok):
    return hashlib.sha1(tok.encode()).hexdigest()[:10]


def sessions_list(state, user, role):
    meta = getattr(state, "smeta", {})
    out = []
    for tok, (nm, rl, exp) in list(state.sessions.items()):
        if role != "admin" and nm != user:
            continue
        m = meta.get(tok, {})
        out.append({"id": _sid(tok), "user": nm, "ip": m.get("ip", ""), "ua": m.get("ua", "")[:80], "at": m.get("at", ""), "expires": int(exp)})
    return {"sessions": out}


def session_kill(state, user, role, sid):
    for tok, (nm, rl, exp) in list(state.sessions.items()):
        if _sid(tok) == sid and (role == "admin" or nm == user):
            state.sessions.pop(tok, None)
            return {"ok": True}
    raise ValueError("پیدا نشد")


# ---------- public intake form ----------
INTAKE_HTML = """<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>%(t)s</title><style>@font-face{font-family:V;src:url(/font.ttf)}body{font-family:V,Tahoma,sans-serif;background:#F2F5F7;margin:0;padding:18px;color:#14212B}
.b{max-width:460px;margin:auto;background:#fff;border-radius:16px;padding:18px}h1{font-size:20px;margin:0 0 6px}input,select,textarea{width:100%%;box-sizing:border-box;font:inherit;padding:10px;margin:6px 0 12px;border:1px solid #ccd;border-radius:10px}
button{width:100%%;background:#0B6B63;color:#fff;border:0;border-radius:12px;padding:12px;font:inherit;font-size:16px}.m{color:#5B6B78;font-size:13px}</style></head><body><div class="b">
<h1>%(t)s</h1><p class="m">لطفاً نیاز خود را بنویسید؛ مشاور ما به‌زودی تماس می‌گیرد.</p>
<form id="f"><label>نام و نام خانوادگی</label><input name="name" required><label>شمارهٔ تماس</label><input name="phone" type="tel" required>
<label>به‌دنبال چه هستید؟</label><select name="kind"><option value="sale">خرید</option><option value="rent">اجاره (مستأجر)</option><option value="build">ساخت</option><option value="join">مشارکت</option></select>
<label>بودجه (تومان)</label><input name="budget" inputmode="numeric"><label>منطقه و توضیحات</label><textarea name="note" rows="3"></textarea>
<input name="website" style="display:none" tabindex="-1" autocomplete="off"><button>ارسال</button></form><p id="ok" class="m" style="display:none;font-size:16px;color:#0B6B63">ثبت شد ✓ ممنون! به‌زودی تماس می‌گیریم.</p></div>
<script>document.getElementById('f').onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));
const r=await fetch(location.pathname,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)});
if(r.ok){e.target.style.display='none';document.getElementById('ok').style.display='block'}else{alert((await r.json()).error||'خطا')}}</script></body></html>"""


def intake_page(state, token):
    if not token or token != (state.db.get("intake_token") or "-"):
        return None
    return INTAKE_HTML % {"t": _esc(state.db.get("agency_name") or "ثبت نیاز ملک")}


def _esc(s):
    import html
    return html.escape(str(s))


def intake_submit(state, token, d, ip):
    if not token or token != (state.db.get("intake_token") or "-"):
        raise ValueError("این فرم فعال نیست")
    if str(d.get("website", "")).strip():
        return {"ok": True}  # honeypot
    hits = getattr(state, "intake_hits", None)
    if hits is None:
        hits = state.intake_hits = {}
    recent = [t for t in hits.get(ip, []) if time.time() - t < 3600]
    if len(recent) >= 6:
        raise ValueError("تعداد ارسال زیاد است؛ بعداً دوباره امتحان کن")
    hits[ip] = recent + [time.time()]
    name, phone = w._s(d, "name", 80), w._s(d, "phone", 30)
    if not name or len(re.sub(r"\D", "", ascii_digits(phone))) < 7:
        raise ValueError("نام و شمارهٔ تماس را درست بنویس")
    kind = w._s(d, "kind", 10)
    kind = kind if kind in CLIENT_KINDS else "sale"
    try:
        bud = int(float(ascii_digits(w._s(d, "budget", 20) or "0").replace(",", "")))
    except ValueError:
        bud = 0
    with state.lock:
        cid = state.db.add_client(name, phone, kind, bud, w._s(d, "note", 500))
        state.db.x("UPDATE clients SET src='form' WHERE id=?", cid)
        state.db.add_followup(cid, "تماس اولیه (فرم آنلاین)", 0)
        state.db.con.execute("INSERT INTO audit(at,user,method,args) VALUES(datetime('now'),?,?,?)", ("فرم عمومی", "intake", name[:40]))
        state.db.con.commit()
        from .webapi5 import push
        push(state.db, "", "🆕 مشتری جدید از فرم", f"{name} — {phone}")
    return {"ok": True}


# ---------- AI helpers (network outside the lock) ----------
def ask_context(state, role, names):
    db = state.db
    lines = [f"امروز: {time.strftime('%Y-%m-%d')}"]
    cs = client_scores(state, role, names)
    lines.append(f"مشتریان: {len(cs)} (داغ {sum(1 for c in cs if c['label'] == 'داغ')})")
    lines.append("مشتریان بدون تماس بیش از ۷ روز: " + "، ".join(f"{c['name']} ({c['last_days']} روز)" for c in smart_followups(state, role, names)[:12]))
    st = [x for x in _deals(state, role, names) if x["stage"] < 3]
    lines.append("معامله‌های در جریان: " + "، ".join(f"{x['title']} (مرحله {x['stage']}، {days_since(x['stage_since'])} روز)" for x in st[:15]))
    lines.append("ملک‌های فعال: " + str(len(_props(state, role, names, "status='active'"))))
    lines += alert_lines(state, role, names)[:10]
    return "\n".join(lines)


def rule_answer(state, role, names, q):
    qn = ascii_digits(q)
    if re.search(r"رها|پیگیری|تماس|عقب", qn):
        r = smart_followups(state, role, names)
        return "مشتریانی که باید زنگ بزنی:\n" + ("\n".join(f"• {c['name']} — {c['last_days']} روز بدون تماس ({c['label']})" for c in r[:12]) or "همه‌چیز به‌روز است 🎉")
    if re.search(r"معامله|راکد", qn):
        st = [x for x in _deals(state, role, names) if x["stage"] < 3]
        return "معامله‌های در جریان:\n" + ("\n".join(f"• {x['title']} — {days_since(x['stage_since'])} روز در این مرحله" for x in st[:12]) or "نداری")
    if re.search(r"سررسید|چک|قسط|انقضا", qn):
        return "\n".join(alert_lines(state, role, names)) or "موردی نیست."
    return None


def act_slow(state, user, role, action, d):
    from .ai import AI, AIError
    with state.lock:
        names = w.names_of(state, user)
        ai = AI(state.db)
        if action == "ask":
            q = w._s(d, "text", 400)
            if not q:
                raise ValueError("سؤال را بنویس")
            if not ai.key:
                a = rule_answer(state, role, names, q)
                return {"text": a or "برای پاسخ به سؤال آزاد، کلید هوش مصنوعی را در تنظیمات ثبت کن. سؤال‌های پیگیری، معامله و سررسید بدون آن هم جواب داده می‌شوند.", "ai": False}
            ctx = ask_context(state, role, names)
        elif action == "call_summary":
            txt = w._s(d, "text", 4000)
            if not txt:
                raise ValueError("متن تماس را بنویس")
        else:
            p = w._need(w._row(state.db, "SELECT * FROM properties WHERE id=?", w._i(d, "property_id")))
            if not w.can(role, names, p["agent"]):
                raise PermissionError("این ملک برای تو نیست")
    try:
        if action == "ask":
            return {"text": ai._chat("تو دستیار یک بنگاه املاک هستی. فقط با تکیه بر داده‌های زیر، کوتاه و به فارسی پاسخ بده. اگر داده کافی نیست بگو.", f"داده‌ها:\n{ctx}\n\nسؤال: {q}"), "ai": True}
        if action == "call_summary":
            if not ai.key:
                return {"text": txt[:220] + ("…" if len(txt) > 220 else ""), "days": 3, "ai": False}
            out = ai._chat("متن تماس با مشتری املاک را در حداکثر ۳ خط خلاصه کن (نیاز، بودجه، منطقه، قدم بعدی). در خط آخر فقط بنویس «پیگیری: N روز» (N عدد).", txt)
            m = re.search(r"پیگیری:?\s*([\d۰-۹]+)", out)
            return {"text": re.sub(r"\n?پیگیری:?.*$", "", out).strip(), "days": int(ascii_digits(m.group(1))) if m else 3, "ai": True}
        lang = {"en": "انگلیسی", "tr": "ترکی استانبولی", "ar": "عربی"}.get(w._s(d, "lang", 3), "انگلیسی")
        if not ai.key:
            raise ValueError("برای ترجمه کلید هوش مصنوعی لازم است")
        info = f"{p['title']} | {KINDS.get(p['kind'], '')} | منطقه {p['area']} | {p['m2']} متر | قیمت {money(p['price'] or 0)} | {p['address'] or ''} | {p.get('tags') or ''}"
        return {"text": ai._chat(f"یک آگهی کوتاه و جذاب املاک به زبان {lang} بنویس. فقط متن آگهی.", info), "ai": True}
    except AIError as e:
        raise ValueError(str(e))


# ---------- dispatcher ----------
def act(state, user, role, names, action, d):
    db = state.db
    adm = role == "admin"

    def cl(cid):
        c = w._need(w._row(db, "SELECT * FROM clients WHERE id=?", cid))
        if not w.can(role, names, c.get("agent")):
            raise PermissionError("این مشتری برای تو نیست")
        return c

    def prop(pid):
        p = w._need(w._row(db, "SELECT * FROM properties WHERE id=?", pid))
        if not w.can(role, names, p["agent"]):
            raise PermissionError("این ملک برای تو نیست")
        return p

    def deal(did):
        x = w._need(w._row(db, "SELECT * FROM deals WHERE id=?", did))
        if not w.can(role, names, x["agent"]):
            raise PermissionError("این معامله برای تو نیست")
        return x

    def need_admin():
        if not adm:
            raise PermissionError("فقط مدیر")

    # clients
    if action == "client_scores":
        return {"rows": client_scores(state, role, names)}
    if action == "smart_followups":
        return {"rows": smart_followups(state, role, names)}
    if action == "client_block":
        cl(w._i(d, "id"))
        db.x("UPDATE clients SET blocked=?, block_note=? WHERE id=?", 1 if d.get("on") else 0, w._s(d, "note", 200), w._i(d, "id"))
        return {"ok": True}
    if action == "client_meta":
        c = cl(w._i(d, "id"))
        db.x("UPDATE clients SET birthday=? WHERE id=?", norm_md(d.get("birthday")), c["id"])
        return {"ok": True, "birthday": norm_md(d.get("birthday"))}
    if action == "client_info":
        c = cl(w._i(d, "id"))
        s, lab, lc = score_client(state, c)
        return {"score": s, "label": lab, "last_days": lc, "blocked": c.get("blocked") or 0, "block_note": c.get("block_note") or "", "birthday": c.get("birthday") or "", "src": c.get("src") or ""}
    if action == "occasions":
        return {"rows": occasions(state, role, names)}
    if action == "intake_link":
        need_admin()
        if w._s(d, "origin", 200).startswith("http"):
            db.put("public_url", w._s(d, "origin", 200))
        if d.get("off"):
            db.put("intake_token", "")
            return {"token": ""}
        tok = db.get("intake_token") or ""
        if not tok or d.get("renew"):
            tok = secrets.token_urlsafe(9)
            db.put("intake_token", tok)
        return {"token": tok}

    # properties
    if action == "market":
        return market(state, role, names)
    if action == "dup_check":
        return dup_check(state, d)
    if action == "dup_scan":
        return dup_scan(state, role, names)
    if action == "prop_meta":
        p = prop(w._i(d, "id"))
        tags = ",".join(dict.fromkeys(t.strip() for t in re.split(r"[,،\n]", w._s(d, "tags", 200)) if t.strip()))
        ex = w._s(d, "expires", 10)
        if ex:
            try:
                datetime.fromisoformat(ex)
            except ValueError:
                raise ValueError("تاریخ انقضا را به شکل 2026-12-31 بنویس")
        db.x("UPDATE properties SET tags=?, expires=? WHERE id=?", tags, ex, p["id"])
        return {"ok": True}
    if action == "prop_meta_get":
        p = prop(w._i(d, "id"))
        return {"tags": p.get("tags") or "", "expires": p.get("expires") or ""}
    if action == "tag_list":
        cnt = {}
        for p in _props(state, role, names):
            for t in (p.get("tags") or "").split(","):
                if t.strip():
                    cnt[t.strip()] = cnt.get(t.strip(), 0) + 1
        return {"tags": sorted(cnt.items(), key=lambda kv: -kv[1])}
    if action == "props_by_tag":
        tg = w._s(d, "tag", 40)
        return {"rows": [{"id": p["id"], "title": p["title"], "area": p["area"], "price": p["price"], "kind": p["kind"]}
                         for p in _props(state, role, names) if tg in [t.strip() for t in (p.get("tags") or "").split(",")]]}
    if action == "compare":
        ids = [int(x) for x in (d.get("ids") or [])][:4]
        rows = [prop(i) for i in ids]
        return {"rows": [{k: p.get(k) for k in ("id", "title", "kind", "area", "m2", "price", "floor", "address", "plate", "tags", "agent")} for p in rows]}
    if action == "price_hist_get":
        p = prop(w._i(d, "id"))
        return {"rows": [dict(r) for r in db.q("SELECT price,at FROM price_hist WHERE property_id=? ORDER BY id", p["id"])]}

    # deal checklist + notes
    if action == "deal_steps_get":
        x = deal(w._i(d, "deal_id"))
        if not db.one("SELECT 1 FROM deal_steps WHERE deal_id=?", x["id"]):
            for i, lab in enumerate(DEFAULT_STEPS.get(x["kind"], DEFAULT_STEPS["sale"])):
                db.con.execute("INSERT INTO deal_steps(deal_id,ord,label,done) VALUES(?,?,?,0)", (x["id"], i, lab))
            db.con.commit()
        rows = [dict(r) for r in db.q("SELECT * FROM deal_steps WHERE deal_id=? ORDER BY ord,id", x["id"])]
        return {"rows": rows, "pct": int(100 * sum(r["done"] for r in rows) / len(rows)) if rows else 0, "deal": {"id": x["id"], "title": x["title"], "stage": x["stage"]}}
    if action in ("deal_step_toggle", "deal_step_del"):
        r = w._need(w._row(db, "SELECT * FROM deal_steps WHERE id=?", w._i(d, "id")))
        deal(r["deal_id"])
        if action == "deal_step_del":
            db.x("DELETE FROM deal_steps WHERE id=?", r["id"])
        else:
            db.x("UPDATE deal_steps SET done=1-done WHERE id=?", r["id"])
        return {"ok": True}
    if action == "deal_step_add":
        x = deal(w._i(d, "deal_id"))
        lab = w._s(d, "label", 120)
        if not lab:
            raise ValueError("عنوان مرحله را بنویس")
        mx = db.one("SELECT COALESCE(MAX(ord),0)+1 m FROM deal_steps WHERE deal_id=?", x["id"])["m"]
        db.x("INSERT INTO deal_steps(deal_id,ord,label,done) VALUES(?,?,?,0)", x["id"], mx, lab)
        return {"ok": True}
    if action == "deal_progress":
        out = {}
        for x in _deals(state, role, names):
            r = db.one("SELECT COUNT(*) n, COALESCE(SUM(done),0) s FROM deal_steps WHERE deal_id=?", x["id"])
            out[x["id"]] = int(100 * r["s"] / r["n"]) if r["n"] else None
        return {"pct": out}
    if action in ("note_list", "note_add"):
        ref = w._s(d, "ref", 30)
        if ref.startswith("deal:"):
            deal(int(ref[5:]))
        elif ref != "team":
            raise ValueError("نامعتبر")
        if action == "note_add":
            t = w._s(d, "text", 800)
            if not t:
                raise ValueError("متن را بنویس")
            db.x("INSERT INTO notes(ref,user,text,at) VALUES(?,?,?,?)", ref, user, t, now().isoformat())
            return {"ok": True}
        after_id = w._i(d, "after")
        rows = [dict(r) for r in db.q("SELECT * FROM notes WHERE ref=? AND id>? ORDER BY id DESC LIMIT 80", ref, after_id)]
        return {"rows": rows[::-1]}

    # dues
    if action == "due_list":
        return {"rows": [dict(r) for r in db.q("SELECT * FROM dues ORDER BY done, due") if w.can(role, names, r["agent"])]}
    if action == "due_add":
        due = w._s(d, "due", 10)
        try:
            datetime.fromisoformat(due)
        except ValueError:
            raise ValueError("تاریخ سررسید را درست بنویس")
        t = w._s(d, "title", 120)
        if not t:
            raise ValueError("عنوان را بنویس")
        ag = w._s(d, "agent", 80) if adm and d.get("agent") else user
        db.x("INSERT INTO dues(kind,title,amount,due,done,agent) VALUES(?,?,?,?,0,?)", w._s(d, "kind", 20) or "other", t, w._i(d, "amount"), due, ag)
        return {"ok": True}
    if action in ("due_done", "due_delete"):
        r = w._need(w._row(db, "SELECT * FROM dues WHERE id=?", w._i(d, "id")))
        if not w.can(role, names, r["agent"]):
            raise PermissionError("برای تو نیست")
        if action == "due_delete":
            db.x("DELETE FROM dues WHERE id=?", r["id"])
        else:
            db.x("UPDATE dues SET done=1-done WHERE id=?", r["id"])
        return {"ok": True}

    # money (admin)
    if action == "expense_list":
        need_admin()
        return {"rows": [dict(r) for r in db.q("SELECT * FROM expenses ORDER BY day DESC, id DESC LIMIT 200")], "cats": EXP_CATS}
    if action == "expense_add":
        need_admin()
        day = w._s(d, "day", 10) or time.strftime("%Y-%m-%d")
        try:
            datetime.fromisoformat(day)
        except ValueError:
            raise ValueError("تاریخ درست نیست")
        if w._i(d, "amount") <= 0:
            raise ValueError("مبلغ را بنویس")
        db.x("INSERT INTO expenses(day,cat,amount,note,user) VALUES(?,?,?,?,?)", day, w._s(d, "cat", 30) or "سایر", w._i(d, "amount"), w._s(d, "note", 200), user)
        return {"ok": True}
    if action == "expense_delete":
        need_admin()
        db.x("DELETE FROM expenses WHERE id=?", w._i(d, "id"))
        return {"ok": True}
    if action == "finance_report":
        need_admin()
        return finance_report(state, w._s(d, "month", 7) or time.strftime("%Y-%m"))
    if action == "receipt_html":
        need_admin()
        return {"html": receipt_html(state, d, w._s(d, "origin", 200))}
    if action == "goal_set":
        need_admin()
        db.put("goal_" + w._s(d, "name", 40), max(0, w._i(d, "amount")))
        return {"ok": True}
    if action == "leaderboard":
        return leaderboard(state, w._s(d, "month", 7) or time.strftime("%Y-%m"))

    # templates
    if action == "tpl_list":
        if not db.one("SELECT 1 FROM templates"):
            for n, b in DEFAULT_TPL:
                db.con.execute("INSERT INTO templates(name,body) VALUES(?,?)", (n, b))
            db.con.commit()
        return {"rows": [dict(r) for r in db.q("SELECT * FROM templates ORDER BY id")], "agency": db.get("agency_name") or ""}
    if action == "tpl_save":
        need_admin()
        nm, bd = w._s(d, "name", 40), w._s(d, "body", 800)
        if not nm or not bd:
            raise ValueError("نام و متن قالب را بنویس")
        if d.get("id"):
            db.x("UPDATE templates SET name=?, body=? WHERE id=?", nm, bd, w._i(d, "id"))
        else:
            db.x("INSERT INTO templates(name,body) VALUES(?,?)", nm, bd)
        return {"ok": True}
    if action == "tpl_delete":
        need_admin()
        db.x("DELETE FROM templates WHERE id=?", w._i(d, "id"))
        return {"ok": True}

    # notifications / search / export / import / health / sessions
    if action == "notif":
        items = []
        for f in db.followups(include_done=False):
            c = db.one("SELECT agent FROM clients WHERE id=?", f["client_id"])
            if c and w.can(role, names, c["agent"]) and datetime.fromisoformat(f["due"]).date() <= now().date():
                items.append(f"📞 پیگیری {f['client']}: {f['text']}")
        for v in db.q("SELECT * FROM visits WHERE done=0 AND at>=? AND at<=?", now().isoformat(), (now() + timedelta(hours=3)).isoformat()):
            if w.can(role, names, v["agent"]):
                items.append("📅 بازدید نزدیک: " + (v["at"] or "")[11:16])
        items += alert_lines(state, role, names)
        return {"count": len(items), "items": items[:12]}
    if action == "gsearch":
        return gsearch(state, role, names, w._s(d, "q", 60))
    if action == "export_csv":
        return {"csv": export_csv(state, role, names, w._s(d, "what", 12)), "name": w._s(d, "what", 12)}
    if action == "import_csv":
        need_admin()
        return import_csv(state, w._s(d, "what", 12), str(d.get("text", ""))[:3_000_000])
    if action == "health":
        need_admin()
        return health(state)
    if action == "sessions_list":
        return sessions_list(state, user, role)
    if action == "session_kill":
        return session_kill(state, user, role, w._s(d, "id", 12))
    from . import webapi4
    return webapi4.act(state, user, role, names, action, d)
