"""More web actions: AI texts, smart search, price hints, analytics, commissions per deal, visits, public links,
broadcast to matching clients, printable documents (contract / monthly report), restore from backup, 2FA (TOTP)."""
import base64
import hashlib
import hmac
import html as _html
import os
import re
import secrets
import sqlite3
import struct
import tempfile
import time
from datetime import datetime, timedelta
from pathlib import Path

from .util import ascii_digits, fa, money, now, days_since
from . import webapi as w

SLOW = {"ad_text", "message_text", "transcribe"}


def _e(x):
    return _html.escape(str(x if x is not None else ""))


# ---------------- TOTP (RFC 6238) ----------------
def totp_now(secret_b32, t=None, step=30, digits=6):
    key = base64.b32decode(secret_b32.upper() + "=" * (-len(secret_b32) % 8))
    n = int((t if t is not None else time.time()) // step)
    h = hmac.new(key, struct.pack(">Q", n), hashlib.sha1).digest()
    o = h[-1] & 15
    return str((struct.unpack(">I", h[o:o + 4])[0] & 0x7FFFFFFF) % 10 ** digits).zfill(digits)


def totp_ok(secret_b32, code):
    code = re.sub(r"\D", "", ascii_digits(str(code or "")))
    if len(code) != 6 or not secret_b32:
        return False
    t = time.time()
    return any(hmac.compare_digest(totp_now(secret_b32, t + k * 30), code) for k in (-1, 0, 1))


# ---------------- natural-language property search ----------------
UNITS = {"میلیارد": 10 ** 9, "میلیون": 10 ** 6, "هزار": 10 ** 3}


def parse_query(db, text):
    t = ascii_digits(text or "").replace("٫", ".").replace("،", " ").replace(",", "")
    f = {"kind": "", "min_price": 0, "max_price": 0, "min_m2": 0, "max_m2": 0, "area": "", "words": []}
    if re.search(r"اجاره|رهن", t):
        f["kind"] = "rent"
    elif re.search(r"مشارکت|شریک", t):
        f["kind"] = "join"
    elif re.search(r"ساخت|پیمان", t):
        f["kind"] = "build"
    elif re.search(r"فروش|خرید|بخرم|می‌خرم", t):
        f["kind"] = "sale"
    for m in re.finditer(r"(زیر|کمتر از|حداکثر|تا|بالای|بیشتر از|حداقل|از)?\s*(\d+(?:\.\d+)?)\s*(میلیارد|میلیون|هزار)", t):
        v = int(float(m.group(2)) * UNITS[m.group(3)])
        pre = m.group(1) or ""
        if pre in ("بالای", "بیشتر از", "حداقل", "از"):
            f["min_price"] = v
        else:
            f["max_price"] = v
    for m in re.finditer(r"(حداقل|بالای|بیشتر از|حداکثر|زیر|کمتر از)?\s*(\d+(?:\.\d+)?)\s*(?:متر|متری)\b", t):
        v, pre = float(m.group(2)), m.group(1) or ""
        if pre in ("حداقل", "بالای", "بیشتر از"):
            f["min_m2"] = v
        elif pre in ("حداکثر", "زیر", "کمتر از"):
            f["max_m2"] = v
        else:
            f["min_m2"], f["max_m2"] = v * 0.85, v * 1.15
    m = re.search(r"منطقه\s*(\d+)", t)
    if m:
        f["area"] = "منطقه " + m.group(1)
    areas = {(r["area"] or "").strip() for r in db.q("SELECT DISTINCT area FROM properties")}
    for a in sorted((a for a in areas if a), key=len, reverse=True):
        if a in text:
            f["area"] = a
            break
    return f


def nl_search(state, role, names, text):
    db = state.db
    f = parse_query(db, text)
    out = []
    for p in db.q("SELECT * FROM properties WHERE status='active' ORDER BY updated_at DESC"):
        if not w.can(role, names, p["agent"]):
            continue
        if f["kind"] and p["kind"] != f["kind"]:
            continue
        pr, m2 = p["price"] or 0, p["m2"] or 0
        if f["max_price"] and (not pr or pr > f["max_price"]):
            continue
        if f["min_price"] and pr < f["min_price"]:
            continue
        if f["max_m2"] and (not m2 or m2 > f["max_m2"]):
            continue
        if f["min_m2"] and m2 < f["min_m2"]:
            continue
        if f["area"] and f["area"] not in (p["area"] or "") and f["area"] not in (p["address"] or ""):
            continue
        out.append({k: p[k] for k in p.keys()})
    return {"filters": f, "properties": out[:60]}


# ---------------- price suggestion ----------------
def price_suggest(state, role, names, pid):
    db = state.db
    p = w._need(w._row(db, "SELECT * FROM properties WHERE id=?", pid))
    if not w.can(role, names, p["agent"]):
        raise PermissionError("این ملک برای تو نیست")
    if not p["m2"]:
        return {"ok": False, "msg": "برای پیشنهاد قیمت، متراژ ملک را وارد کن"}
    comps = []
    for q in db.q("SELECT * FROM properties WHERE id<>? AND kind=? AND m2>0 AND price>0", pid, p["kind"]):
        if abs(q["m2"] - p["m2"]) / p["m2"] <= 0.3:
            same = bool(p["area"]) and (q["area"] or "") == p["area"]
            comps.append((same, q["price"] / q["m2"], q))
    same_area = [c for c in comps if c[0]]
    use = same_area if len(same_area) >= 2 else comps
    if len(use) < 2:
        return {"ok": False, "msg": "ملک مشابه کافی برای مقایسه ثبت نشده (حداقل ۲ مورد)"}
    pm = sorted(c[1] for c in use)
    med = pm[len(pm) // 2]
    lo, hi = pm[max(0, len(pm) // 4)], pm[min(len(pm) - 1, (3 * len(pm)) // 4)]
    return {"ok": True, "count": len(use), "same_area": use is same_area, "per_m2": int(med),
            "low": int(lo * p["m2"]), "mid": int(med * p["m2"]), "high": int(hi * p["m2"]), "current": p["price"] or 0}


# ---------------- analytics ----------------
def analytics(state, role, names):
    db = state.db
    deals = [d for d in db.q("SELECT * FROM deals") if w.can(role, names, d["agent"])]
    clients = [c for c in db.q("SELECT * FROM clients") if w.can(role, names, c["agent"])]
    props = [p for p in db.q("SELECT * FROM properties WHERE status='active'") if w.can(role, names, p["agent"])]
    funnel = [sum(1 for d in deals if d["stage"] >= i) for i in range(4)]
    conv = [round(100 * funnel[i + 1] / funnel[i]) if funnel[i] else 0 for i in range(3)]
    ag = {}
    for d in deals:
        a = (d["agent"] or "بدون مشاور")
        r = ag.setdefault(a, {"agent": a, "deals": 0, "contracts": 0, "value": 0})
        r["deals"] += 1
        if d["stage"] == 3:
            r["contracts"] += 1
            r["value"] += d["value"] or 0
    areas = {}
    for p in props:
        a = p["area"] or "نامشخص"
        r = areas.setdefault(a, {"area": a, "count": 0, "sum_pm": 0, "n_pm": 0})
        r["count"] += 1
        if p["m2"] and p["price"] and p["kind"] == "sale":
            r["sum_pm"] += p["price"] / p["m2"]
            r["n_pm"] += 1
    area_rows = sorted(({"area": r["area"], "count": r["count"], "avg_pm": int(r["sum_pm"] / r["n_pm"]) if r["n_pm"] else 0} for r in areas.values()),
                       key=lambda r: -r["count"])[:10]
    kinds = {}
    for p in props:
        kinds[p["kind"]] = kinds.get(p["kind"], 0) + 1
    ckinds = {}
    for c in clients:
        ckinds[c["kind"]] = ckinds.get(c["kind"], 0) + 1
    return {"funnel": funnel, "conv": conv, "agents": sorted(ag.values(), key=lambda r: -r["value"]), "areas": area_rows,
            "prop_kinds": kinds, "client_kinds": ckinds, "clients": len(clients), "props": len(props), "deals": len(deals)}


# ---------------- commissions ----------------
def comm_settings(db):
    return {"rate": float(db.get("comm_rate", 1.0) or 1.0), "agent_share": float(db.get("comm_agent_share", 50) or 50)}


def comm_report(state, month=""):
    db = state.db
    cs = comm_settings(db)
    rows, per = [], {}
    for d in db.q("SELECT * FROM deals WHERE stage=3 ORDER BY stage_since DESC"):
        ym = (d["stage_since"] or "")[:7]
        if month and ym != month:
            continue
        com = int((d["value"] or 0) * cs["rate"] / 100)
        part = int(com * cs["agent_share"] / 100)
        part2 = int(part * (d["split2"] or 0) / 100) if d["agent2"] else 0
        part -= part2
        if part2:
            q2 = per.setdefault(d["agent2"], {"agent": d["agent2"], "n": 0, "commission": 0, "agent_part": 0})
            q2["n"] += 1
            q2["agent_part"] += part2
        rows.append({"id": d["id"], "title": d["title"], "agent": d["agent"] or "—", "agent2": d["agent2"] or "", "value": d["value"] or 0, "commission": com, "agent_part": part, "part2": part2, "agency_part": com - part - part2, "ym": ym})
        p = per.setdefault(d["agent"] or "—", {"agent": d["agent"] or "—", "n": 0, "commission": 0, "agent_part": 0})
        p["n"] += 1
        p["commission"] += com
        p["agent_part"] += part
    return {"settings": cs, "rows": rows, "per_agent": sorted(per.values(), key=lambda r: -r["commission"]),
            "total": sum(r["commission"] for r in rows), "agency_total": sum(r["agency_part"] for r in rows)}


# ---------------- documents ----------------
CSS = """@font-face{font-family:V;src:url(%s/font.ttf)}@font-face{font-family:V;font-weight:700;src:url(%s/font-bold.ttf)}
body{font-family:V,Tahoma,sans-serif;direction:rtl;margin:0;padding:22px;color:#14212B;line-height:1.9}h1{font-size:22px;text-align:center;margin:0 0 4px}
h2{font-size:16px;border-bottom:2px solid #0f5c4d;padding-bottom:3px;margin-top:22px}table{width:100%%;border-collapse:collapse;margin:8px 0}
td,th{border:1px solid #bbb;padding:5px 8px;text-align:right;font-size:14px}th{background:#eef3f2}.c{text-align:center}.m{color:#556}.sig{display:flex;gap:40px;margin-top:50px}
.sig div{flex:1;border-top:1px solid #333;text-align:center;padding-top:6px}.note{font-size:12px;color:#a33;margin-top:24px}
button.pr{position:fixed;top:8px;left:8px;padding:8px 14px;font:inherit}@media print{button.pr{display:none}body{padding:0}}"""


def _page(title, body, origin):
    return (f'<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>{_e(title)}</title><style>{CSS % (origin, origin)}</style></head>'
            f'<body><button class="pr" onclick="print()">چاپ / ذخیره PDF</button>{body}</body></html>')


def contract_html(db, d, origin):
    kind = d.get("kind", "sale")
    agency = db.get("agency_name") or "بنگاه املاک"
    today = fa(time.strftime("%Y/%m/%d"))

    def row(k, v):
        return f"<tr><th style='width:30%'>{_e(k)}</th><td>{_e(v) or '—'}</td></tr>"
    price = money(int(w._i(d, "price"))) if d.get("price") else "—"
    body = f"<h1>{'قرارداد اجاره (پیش‌نویس)' if kind == 'rent' else 'مبایعه‌نامه (پیش‌نویس)'}</h1><div class='c m'>{_e(agency)} · تاریخ تنظیم: {today}</div>"
    if kind == "rent":
        body += "<h2>طرفین</h2><table>" + row("موجر (مالک)", d.get("seller")) + row("کد ملی موجر", d.get("seller_id")) + row("شمارهٔ تماس موجر", d.get("seller_phone")) \
            + row("مستأجر", d.get("buyer")) + row("کد ملی مستأجر", d.get("buyer_id")) + row("شمارهٔ تماس مستأجر", d.get("buyer_phone")) + "</table>"
        body += "<h2>مشخصات ملک</h2><table>" + row("نشانی", d.get("address")) + row("پلاک ثبتی", d.get("plate")) + row("متراژ", d.get("m2")) + "</table>"
        body += "<h2>شرایط مالی و مدت</h2><table>" + row("مبلغ رهن (ودیعه)", price) + row("اجارهٔ ماهانه", money(int(w._i(d, "rent"))) if d.get("rent") else "—") \
            + row("مدت اجاره", (d.get("months") or "") + " ماه") + row("تاریخ تحویل", d.get("handover")) + "</table>"
        clauses = ["مستأجر موظف است ملک را سالم نگه دارد و هزینهٔ مصرف آب، برق، گاز و شارژ در مدت اجاره با او است.",
                   "تعمیرات جزئی با مستأجر و تعمیرات اساسی و ساختمانی با موجر است.",
                   "واگذاری ملک به غیر یا تغییر کاربری بدون اجازهٔ کتبی موجر ممنوع است.",
                   "در پایان مدت، مستأجر ملک را تخلیه و تحویل می‌دهد و موجر مبلغ رهن را هم‌زمان با تحویل پس می‌دهد."]
    else:
        body += "<h2>طرفین</h2><table>" + row("فروشنده", d.get("seller")) + row("کد ملی فروشنده", d.get("seller_id")) + row("شمارهٔ تماس فروشنده", d.get("seller_phone")) \
            + row("خریدار", d.get("buyer")) + row("کد ملی خریدار", d.get("buyer_id")) + row("شمارهٔ تماس خریدار", d.get("buyer_phone")) + "</table>"
        body += "<h2>مشخصات ملک</h2><table>" + row("نشانی", d.get("address")) + row("پلاک ثبتی", d.get("plate")) + row("متراژ", d.get("m2")) + "</table>"
        body += "<h2>شرایط مالی</h2><table>" + row("قیمت کل", price) + row("مبلغ بیعانه", money(int(w._i(d, "deposit"))) if d.get("deposit") else "—") \
            + row("تاریخ تنظیم سند رسمی", d.get("handover")) + "</table>"
        clauses = ["فروشنده تأیید می‌کند ملک در رهن، بازداشت و توقیف نیست و مالک قانونی آن است.",
                   "در صورت انصراف خریدار، بیعانه به فروشنده تعلق می‌گیرد و در صورت انصراف فروشنده، دو برابر بیعانه به خریدار پرداخت می‌شود.",
                   "هزینه‌های نقل‌وانتقال و مالیات طبق قانون میان طرفین تقسیم می‌شود مگر توافق دیگری نوشته شود.",
                   "ملک تا زمان تحویل در اختیار فروشنده است و بدهی‌های آب، برق، گاز و شارژ تا روز تحویل با او است."]
    extra = (d.get("terms") or "").strip()
    body += "<h2>شرایط</h2><ol>" + "".join(f"<li>{_e(c)}</li>" for c in clauses) + (f"<li>{_e(extra)}</li>" if extra else "") + "</ol>"
    body += "<div class='sig'><div>امضای " + ("موجر" if kind == "rent" else "فروشنده") + "</div><div>امضای " + ("مستأجر" if kind == "rent" else "خریدار") + "</div><div>مهر و امضای بنگاه</div></div>"
    body += "<div class='note'>این برگه فقط پیش‌نویس کمکی است و جایگزین قرارداد رسمی نیست. برای اعتبار قانونی، قرارداد را در سامانهٔ کد رهگیری یا دفتر اسناد رسمی تنظیم کنید و متن را با مشاور حقوقی بررسی کنید.</div>"
    return _page("پیش‌نویس قرارداد", body, origin)


def report_html(state, month, origin):
    db = state.db
    month = month or time.strftime("%Y-%m")
    an = analytics(state, "admin", set())
    cr = comm_report(state, month)
    newc = db.one("SELECT COUNT(*) c FROM clients WHERE created LIKE ?", month + "%")["c"]
    newp = db.one("SELECT COUNT(*) c FROM properties WHERE created_at LIKE ?", month + "%")["c"]
    late = sum(1 for f in db.followups(include_done=False) if datetime.fromisoformat(f["due"]) < now())
    agency = db.get("agency_name") or "بنگاه املاک"
    body = f"<h1>گزارش ماهانه {_e(agency)}</h1><div class='c m'>ماه {fa(month)}</div>"
    body += f"<h2>خلاصه</h2><table><tr><th>مشتری جدید</th><td>{fa(newc)}</td><th>ملک جدید</th><td>{fa(newp)}</td></tr><tr><th>قرارداد این ماه</th><td>{fa(len(cr['rows']))}</td><th>پیگیری عقب‌افتاده</th><td>{fa(late)}</td></tr></table>"
    body += f"<h2>قیف فروش (همهٔ معامله‌ها)</h2><table><tr>{''.join(f'<th>{n}</th>' for n in ('سرنخ','بازدید','مذاکره','قرارداد'))}</tr><tr>{''.join(f'<td>{fa(v)}</td>' for v in an['funnel'])}</tr></table>"
    body += "<h2>قراردادهای ماه و کمیسیون</h2><table><tr><th>معامله</th><th>مشاور</th><th>ارزش</th><th>کمیسیون</th><th>سهم مشاور</th></tr>"
    body += "".join(f"<tr><td>{_e(r['title'])}</td><td>{_e(r['agent'])}</td><td>{money(r['value'])}</td><td>{money(r['commission'])}</td><td>{money(r['agent_part'])}</td></tr>" for r in cr["rows"]) or "<tr><td colspan=5 class='c'>قراردادی ثبت نشده</td></tr>"
    body += f"</table><p>جمع کمیسیون: <b>{money(cr['total'])}</b> · سهم بنگاه: <b>{money(cr['agency_total'])}</b></p>"
    body += "<h2>عملکرد مشاورها</h2><table><tr><th>مشاور</th><th>معامله</th><th>قرارداد</th><th>ارزش قراردادها</th></tr>" + "".join(
        f"<tr><td>{_e(a['agent'])}</td><td>{fa(a['deals'])}</td><td>{fa(a['contracts'])}</td><td>{money(a['value'])}</td></tr>" for a in an["agents"]) + "</table>"
    body += "<h2>مناطق</h2><table><tr><th>منطقه</th><th>ملک فعال</th><th>میانگین هر متر (فروش)</th></tr>" + "".join(
        f"<tr><td>{_e(a['area'])}</td><td>{fa(a['count'])}</td><td>{money(a['avg_pm']) if a['avg_pm'] else '—'}</td></tr>" for a in an["areas"]) + "</table>"
    return _page("گزارش ماهانه", body, origin)


# ---------------- public property page ----------------
def public_page(state, token, origin):
    from . import webapi6
    return webapi6.public_page(state, token, origin)


def _public_page_old(state, token, origin):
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
    from .db import KINDS
    mapimg = f'<div class="c"><b>📍 موقعیت روی نقشه</b><img src="/pm/{token}" style="width:100%;border-radius:12px;margin-top:8px"></div>' if has_map else ""
    imgs = "".join(f'<img src="/pp/{token}/{i}" onerror="this.remove()">' for i in ph[:8])
    bits = [KINDS.get(p["kind"], ""), p["area"] or "", f"{fa(int(p['m2']))} متر" if p["m2"] else "", f"طبقه {p['floor']}" if p["floor"] and p["floor"] != "-" else ""]
    body = (f'<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<title>{_e(p["title"])}</title><style>@font-face{{font-family:V;src:url(/font.ttf)}}body{{font-family:V,Tahoma;margin:0;background:#f4f6f7;color:#14212B}}'
            f'.w{{max-width:560px;margin:auto;padding:14px}}.g{{display:flex;gap:8px;overflow-x:auto}}.g img{{height:220px;border-radius:12px}}'
            f'.c{{background:#fff;border-radius:14px;padding:14px;margin-top:12px;box-shadow:0 1px 4px #0001}}a.b{{display:block;text-align:center;background:#0f5c4d;color:#fff;padding:14px;border-radius:12px;text-decoration:none;margin-top:12px}}</style></head>'
            f'<body><div class="w"><div class="g">{imgs}</div><div class="c"><h2 style="margin:0">{_e(p["title"])}</h2><p>{_e(" · ".join(b for b in bits if b))}</p>'
            f'<p style="font-size:20px"><b>{money(p["price"])}</b></p><div style="color:#667">{_e(agency)}</div></div>' + mapimg
            + (f'<a class="b" href="tel:{_e(phone)}">📞 تماس با ما: {_e(phone)}</a>' if phone else "") + '</div></body></html>')
    return body


def public_photo(state, token, fid):
    with state.lock:
        lk = w._row(state.db, "SELECT * FROM pub_links WHERE token=?", token)
        f = w._row(state.db, "SELECT * FROM property_files WHERE id=? AND kind='image'", fid)
        if not lk or not f or f["property_id"] != lk["property_id"]:
            return None
    path = Path(f["path"])
    return path if path.is_file() else None


# ---------------- restore ----------------
def _hub():
    from .cloud import HubApi
    tok, repo = os.environ.get("HF_TOKEN", ""), os.environ.get("HF_DATASET", "")
    if not tok or not repo:
        raise ValueError("پشتیبان‌گیری ابری روشن نیست (توکن Hugging Face تنظیم نشده)")
    return HubApi(tok), repo


def backups_list():
    api, repo = _hub()
    return {"backups": sorted((p for p, _s in (api.list_files(repo) or []) if p.startswith("backups/kelid-")), reverse=True)}


def backup_restore(state, path):
    if not re.fullmatch(r"backups/kelid-\d{4}-\d{2}-\d{2}\.db", path):
        raise ValueError("نام پشتیبان درست نیست")
    api, repo = _hub()
    import urllib.parse
    r = api._open(f"{api.base}/datasets/{repo}/resolve/main/{urllib.parse.quote(path)}")
    data = r.read()
    tmp = Path(tempfile.mkdtemp()) / "restore.db"
    tmp.write_bytes(data)
    src = sqlite3.connect(tmp)
    try:
        if src.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
            raise ValueError("فایل پشتیبان سالم نیست")
        tabs = {x[0] for x in src.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if not {"clients", "properties", "deals"} <= tabs:
            raise ValueError("این فایل دیتابیس کلید نیست")
        # safety copy of the current data first
        keep = Path(state.db.path).parent / "pre-restore"
        keep.mkdir(exist_ok=True)
        cur = sqlite3.connect(keep / f"before-{time.strftime('%Y%m%d-%H%M%S')}.db")
        state.db.con.backup(cur)
        cur.close()
        src.close()
        con = state.db.con
        con.commit()
        con.execute("ATTACH DATABASE ? AS bk", (str(tmp),))
        try:
            live = [r[0] for r in con.execute("SELECT name FROM main.sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")]
            old = {r[0] for r in con.execute("SELECT name FROM bk.sqlite_master WHERE type='table'")}
            con.execute("BEGIN")
            try:
                for t in live:
                    if t not in old:
                        continue
                    lc = [r[1] for r in con.execute(f'PRAGMA main.table_info("{t}")')]
                    oc = {r[1] for r in con.execute(f'PRAGMA bk.table_info("{t}")')}
                    cols = ",".join(f'"{c}"' for c in lc if c in oc)
                    con.execute(f'DELETE FROM main."{t}"')
                    con.execute(f'INSERT INTO main."{t}"({cols}) SELECT {cols} FROM bk."{t}"')
                con.execute("COMMIT")
            except Exception:
                con.execute("ROLLBACK")
                raise
        finally:
            con.execute("DETACH DATABASE bk")
    finally:
        src.close()
        tmp.unlink(missing_ok=True)
        try:
            tmp.parent.rmdir()
        except OSError:
            pass
    state.db._migrate_cols()
    return {"ok": True}


# ---------------- weekly summary / visits (db only: also used by the bot) ----------------
def week_summary(db):
    wk = (now() - timedelta(days=7)).isoformat()
    nc = db.one("SELECT COUNT(*) c FROM clients WHERE created>=?", wk)["c"]
    npr = db.one("SELECT COUNT(*) c FROM properties WHERE created_at>=?", wk)["c"]
    ct = [d for d in db.q("SELECT * FROM deals WHERE stage=3 AND stage_since>=?", wk)]
    stuck = [d for d in db.q("SELECT * FROM deals WHERE stage<3") if days_since(d["stage_since"]) > 7]
    late = [f for f in db.followups(include_done=False) if datetime.fromisoformat(f["due"]) < now()]
    stale = [p for p in db.q("SELECT * FROM properties WHERE status='active'") if days_since(p["updated_at"]) > 14]
    cs = comm_settings(db)
    com = sum(int((d["value"] or 0) * cs["rate"] / 100) for d in ct)
    lines = ["📊 خلاصهٔ هفته", f"• مشتری جدید: {fa(nc)}   • ملک جدید: {fa(npr)}", f"• قرارداد این هفته: {fa(len(ct))}" + (f" (کمیسیون ≈ {money(com)})" if ct else "")]
    if late:
        lines.append(f"⚠️ پیگیری عقب‌افتاده: {fa(len(late))}")
    if stuck:
        lines.append(f"⏳ معامله‌های راکد: {fa(len(stuck))} — " + "، ".join(d["title"] for d in stuck[:3]))
    if stale:
        lines.append(f"🏠 ملک‌های نیازمند تأیید: {fa(len(stale))}")
    hot = [c for c in db.q("SELECT * FROM clients ORDER BY id DESC LIMIT 30")]
    try:
        from .match import props_for_client
        best = []
        for c in hot:
            r = props_for_client(db, c, 1)
            if r and r[0][0] >= 70:
                best.append(f"{c['name']} ← {r[0][2]['title']} ({fa(r[0][0])}٪)")
        if best:
            lines.append("🎯 تطبیق‌های قوی: " + "؛ ".join(best[:4]))
    except Exception:  # noqa: BLE001
        pass
    return "\n".join(lines)


def visits_text(db, names=None, day=None):
    day = day or now().date().isoformat()
    out = []
    for v in db.q("SELECT * FROM visits WHERE done=0 AND at LIKE ? ORDER BY at", day + "%"):
        if names is not None and not w.can("agent", names, v["agent"]):
            continue
        p = db.one("SELECT title, address FROM properties WHERE id=?", v["property_id"]) if v["property_id"] else None
        c = db.one("SELECT name, phone FROM clients WHERE id=?", v["client_id"]) if v["client_id"] else None
        out.append(f"🕘 {v['at'][11:16]} · {c['name'] if c else '—'} ← {p['title'] if p else '—'}" + (f" ({p['address']})" if p and p["address"] else ""))
    return ("🗓 بازدیدهای امروز:\n" + "\n".join(out)) if out else ""


# ---------------- dispatcher ----------------
def act(state, user, role, names, action, d):
    db = state.db
    adm = role == "admin"

    def prop(pid):
        p = w._need(w._row(db, "SELECT * FROM properties WHERE id=?", pid))
        if not w.can(role, names, p["agent"]):
            raise PermissionError("این ملک برای تو نیست")
        return p

    if action == "agency_get":
        return {"name": db.get("agency_name") or "", "phone": db.get("agency_phone") or "", "wa_cc": db.get("wa_cc") or "98"}
    if action == "agency_set":
        if not adm:
            raise PermissionError("فقط مدیر")
        db.put("agency_name", w._s(d, "name", 80)); db.put("agency_phone", w._s(d, "phone", 30)); db.put("wa_cc", re.sub(r"\D", "", w._s(d, "wa_cc", 4)) or "98")
        return {"ok": True}
    if action == "nl_search":
        return nl_search(state, role, names, w._s(d, "text", 300))
    if action == "price_suggest":
        return price_suggest(state, role, names, w._i(d, "property_id"))
    if action == "analytics":
        return analytics(state, role, names)
    if action == "comm_settings":
        if not adm:
            raise PermissionError("فقط مدیر")
        if "rate" in d:
            r, s = float(d.get("rate") or 0), float(d.get("agent_share") or 0)
            if not (0 <= r <= 10 and 0 <= s <= 100):
                raise ValueError("درصد نامعتبر است")
            db.put("comm_rate", r); db.put("comm_agent_share", s)
        return comm_settings(db)
    if action == "comm_report":
        if not adm:
            raise PermissionError("فقط مدیر")
        return comm_report(state, w._s(d, "month", 7))
    if action == "week_summary":
        if not adm:
            raise PermissionError("فقط مدیر")
        return {"text": week_summary(db)}

    # visits
    if action == "visit_list":
        rows = []
        for v in db.q("SELECT * FROM visits WHERE done=0 OR at>=? ORDER BY at", (now() - timedelta(days=1)).isoformat()):
            if not w.can(role, names, v["agent"]):
                continue
            p = w._row(db, "SELECT title,address FROM properties WHERE id=?", v["property_id"]) if v["property_id"] else None
            c = w._row(db, "SELECT name,phone FROM clients WHERE id=?", v["client_id"]) if v["client_id"] else None
            rows.append({**{k: v[k] for k in v.keys()}, "property": p, "client": c})
        return {"visits": rows}
    if action in ("visit_add", "visit_update"):
        at = w._s(d, "at", 20).replace(" ", "T")
        try:
            datetime.fromisoformat(at)
        except ValueError:
            raise ValueError("تاریخ و ساعت درست نیست")
        pid, cid = w._i(d, "property_id") or None, w._i(d, "client_id") or None
        if pid:
            prop(pid)
        if cid:
            c = w._need(w._row(db, "SELECT agent FROM clients WHERE id=?", cid))
            if not w.can(role, names, c["agent"]):
                raise PermissionError("این مشتری برای تو نیست")
        if action == "visit_add":
            vid = db.x("INSERT INTO visits(property_id,client_id,at,note,agent,done) VALUES(?,?,?,?,?,0)", pid, cid, at, w._s(d, "note", 300), user)
            return {"id": vid}
        v = w._need(w._row(db, "SELECT * FROM visits WHERE id=?", w._i(d, "id")))
        if not w.can(role, names, v["agent"]):
            raise PermissionError("این بازدید برای تو نیست")
        db.x("UPDATE visits SET property_id=?,client_id=?,at=?,note=? WHERE id=?", pid, cid, at, w._s(d, "note", 300), v["id"])
        return {"ok": True}
    if action in ("visit_done", "visit_delete"):
        v = w._need(w._row(db, "SELECT * FROM visits WHERE id=?", w._i(d, "id")))
        if not w.can(role, names, v["agent"]):
            raise PermissionError("این بازدید برای تو نیست")
        if action == "visit_done":
            db.x("UPDATE visits SET done=1-done WHERE id=?", v["id"])
        else:
            db.x("DELETE FROM visits WHERE id=?", v["id"])
        return {"ok": True}

    # public links / broadcast
    if action == "share_link":
        p = prop(w._i(d, "property_id"))
        r = w._row(db, "SELECT token FROM pub_links WHERE property_id=?", p["id"])
        tok = r["token"] if r else secrets.token_urlsafe(9)
        if not r:
            db.x("INSERT INTO pub_links(token,property_id,created) VALUES(?,?,?)", tok, p["id"], now().isoformat())
        return {"token": tok}
    if action == "share_unlink":
        prop(w._i(d, "property_id"))
        db.x("DELETE FROM pub_links WHERE property_id=?", w._i(d, "property_id"))
        return {"ok": True}
    if action == "broadcast":
        from . import match
        p = prop(w._i(d, "property_id"))
        out = []
        for sc, _why, c in match.clients_for_property(db, p, 25):
            cc = w._row(db, "SELECT * FROM clients WHERE id=?", c["id"])
            if sc >= 50 and cc and cc["phone"] and w.can(role, names, cc.get("agent")):
                out.append({"id": cc["id"], "name": cc["name"], "phone": cc["phone"], "score": sc})
        return {"clients": out}

    # documents
    if action == "contract_html":
        return {"html": contract_html(db, d, w._s(d, "origin", 200))}
    if action == "report_html":
        if not adm:
            raise PermissionError("فقط مدیر")
        return {"html": report_html(state, w._s(d, "month", 7), w._s(d, "origin", 200))}

    # backups / restore
    if action == "backups_list":
        if not adm:
            raise PermissionError("فقط مدیر")
        return backups_list()
    if action == "backup_restore":
        if not adm:
            raise PermissionError("فقط مدیر")
        if w._s(d, "confirm") != "بازگردانی":
            raise ValueError("برای تأیید، کلمهٔ «بازگردانی» را بنویس")
        return backup_restore(state, w._s(d, "path", 80))

    # 2FA
    if action == "totp_status":
        r = db.con.execute("SELECT totp_on FROM users WHERE name=?", (user,)).fetchone()
        return {"on": bool(r and r["totp_on"])}
    if action == "totp_setup":
        sec = base64.b32encode(secrets.token_bytes(10)).decode().rstrip("=")
        db.con.execute("UPDATE users SET totp_secret=?, totp_on=0 WHERE name=?", (sec, user))
        db.con.commit()
        return {"secret": sec, "uri": f"otpauth://totp/Kelid:{user}?secret={sec}&issuer=Kelid"}
    if action == "totp_enable":
        r = db.con.execute("SELECT totp_secret FROM users WHERE name=?", (user,)).fetchone()
        if not r or not totp_ok(r["totp_secret"], d.get("code")):
            raise ValueError("کد درست نیست")
        db.con.execute("UPDATE users SET totp_on=1 WHERE name=?", (user,))
        db.con.commit()
        return {"ok": True}
    if action == "totp_disable":
        r = db.con.execute("SELECT totp_secret FROM users WHERE name=?", (user,)).fetchone()
        if not r or not totp_ok(r["totp_secret"], d.get("code")):
            raise ValueError("کد درست نیست")
        db.con.execute("UPDATE users SET totp_on=0, totp_secret='' WHERE name=?", (user,))
        db.con.commit()
        return {"ok": True}
    if action == "totp_reset":
        if not adm:
            raise PermissionError("فقط مدیر")
        db.con.execute("UPDATE users SET totp_on=0, totp_secret='' WHERE name=?", (w._s(d, "name", 40),))
        db.con.commit()
        return {"ok": True}
    from . import webapi3
    return webapi3.act(state, user, role, names, action, d)


def act_slow(state, user, role, action, d):
    """AI actions: data is read under the lock, the (slow) network call happens outside it."""
    from .ai import AI, AIError, ad_offline, message_offline
    with state.lock:
        names = w.names_of(state, user)
        db = state.db
        if action == "ad_text":
            p = w._need(w._row(db, "SELECT * FROM properties WHERE id=?", w._i(d, "property_id")))
            if not w.can(role, names, p["agent"]):
                raise PermissionError("این ملک برای تو نیست")
            ai = AI(db)
        elif action == "message_text":
            c = w._need(w._row(db, "SELECT * FROM clients WHERE id=?", w._i(d, "client_id")))
            if not w.can(role, names, c.get("agent")):
                raise PermissionError("این مشتری برای تو نیست")
            from .match import props_for_client
            props = [dict(x[2]) for x in props_for_client(db, c, 3)]
            ai = AI(db)
        else:
            ai = AI(db)
    if action == "ad_text":
        text, used = ai.write_ad(p)
        return {"text": text, "ai": used}
    if action == "message_text":
        text, used = ai.write_message(c, props)
        return {"text": text, "ai": used}
    raw = str(d.get("data", ""))
    raw = raw.split(",", 1)[1] if raw.startswith("data:") else raw
    data = base64.b64decode(raw)
    if len(data) > 8_000_000:
        raise ValueError("فایل صوتی بزرگ است")
    try:
        return {"text": ai.transcribe(data, w._s(d, "mime", 40) or "audio/mp4")}
    except AIError as e:
        raise ValueError("تبدیل صدا به متن ممکن نشد: " + str(e))
