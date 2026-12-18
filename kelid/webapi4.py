"""Batch 4: change history + trash, daily plan, calendar, tasks, forecast, valuation, ad packs and ad parsing,
lead sources, visit reports, deal payments / documents / commission split, showcase page, extra contract drafts."""
import base64
import html as _html
import json
import random
import re
import secrets
import sqlite3
import tempfile
import time
from datetime import datetime, timedelta
from pathlib import Path

from .util import ascii_digits, fa, money, now, days_since
from . import webapi as w
from .db import KINDS, CLIENT_KINDS

SLOW = {"ad_parse"}
SOURCES = ["دیوار", "شیپور", "اینستاگرام", "معرفی", "مراجعه حضوری", "تلفن", "فرم آنلاین", "سایر"]
STATUSES = {"active": "فعال", "reserved": "رزرو شده", "negotiating": "در حال مذاکره", "sold": "فروش رفت", "archived": "بایگانی"}
TAGS_KW = {"پارکینگ": "پارکینگ", "انباری": "انباری", "آسانسور": "آسانسور", "بازسازی": "بازسازی‌شده", "نوساز": "نوساز", "سند": "سند تک‌برگ", "لوکس": "لوکس", "فوری": "فوری", "بالکن": "بالکن", "تراس": "تراس", "حیاط": "حیاط"}
PTYPES = ["آپارتمان", "ویلا", "مغازه", "زمین", "دفتر", "باغ", "پنت‌هاوس", "خانه", "سوئیت", "کلنگی"]
RES = {"like": "پسندید", "maybe": "مردد", "reject": "نپسندید", "noshow": "نیامد"}


def _e(x):
    return _html.escape(str(x or ""))


def _scoped(state, role, names, sql):
    return [dict(r) for r in state.db.q(sql) if w.can(role, names, r["agent"])]


# ---------------------------------------------------------------- history / trash
HIST = {"client_update": "clients", "client_delete": "clients", "property_update": "properties", "deal_update": "deals", "deal_delete": "deals"}


def before(state, user, action, d):
    tbl = HIST.get(action)
    if not tbl:
        return
    try:
        rid = int(d.get("id"))
    except (TypeError, ValueError):
        return
    db = state.db
    r = db.con.execute(f"SELECT * FROM {tbl} WHERE id=?", (rid,)).fetchone()
    if not r:
        return
    data = {"row": {k: r[k] for k in r.keys()}}
    if action == "client_delete":
        data["followups"] = [dict(x) for x in db.q("SELECT * FROM followups WHERE client_id=?", rid)]
    if action == "deal_delete":
        data["steps"] = [dict(x) for x in db.q("SELECT * FROM deal_steps WHERE deal_id=?", rid)]
        data["pays"] = [dict(x) for x in db.q("SELECT * FROM deal_pay WHERE deal_id=?", rid)]
    op = "delete" if action.endswith("delete") else "update"
    db.con.execute("INSERT INTO history(at,user,tbl,rid,op,data) VALUES(?,?,?,?,?,?)", (now().isoformat(), user, tbl, rid, op, json.dumps(data, ensure_ascii=False, default=str)))
    db.con.commit()


def _prune(db):
    db.con.execute("DELETE FROM history WHERE op='delete' AND at<?", ((now() - timedelta(days=30)).isoformat(),))
    db.con.execute("DELETE FROM history WHERE op='update' AND at<?", ((now() - timedelta(days=90)).isoformat(),))
    db.con.commit()


def _hrow(r):
    data = json.loads(r["data"])
    row = data["row"]
    return {"id": r["id"], "at": r["at"], "user": r["user"], "tbl": r["tbl"], "rid": r["rid"], "op": r["op"],
            "title": row.get("title") or row.get("name") or "", "agent": row.get("agent") or ""}


def history_list(state, role, names, d):
    _prune(state.db)
    tbl, rid = w._s(d, "tbl", 12), w._i(d, "rid")
    if tbl == "trash":
        q = state.db.q("SELECT * FROM history WHERE op='delete' ORDER BY id DESC LIMIT 100")
    else:
        q = state.db.q("SELECT * FROM history WHERE tbl=? AND rid=? ORDER BY id DESC LIMIT 30", tbl, rid)
    out = []
    for r in q:
        h = _hrow(r)
        if w.can(role, names, h["agent"]):
            out.append(h)
    return {"rows": out}


def history_restore(state, user, role, names, hid):
    db = state.db
    r = w._need(w._row(db, "SELECT * FROM history WHERE id=?", hid))
    data = json.loads(r["data"])
    row, tbl = data["row"], r["tbl"]
    if tbl not in ("clients", "properties", "deals"):
        raise ValueError("نامعتبر")
    if not w.can(role, names, row.get("agent")):
        raise PermissionError("این مورد برای تو نیست")
    cols = [c[1] for c in db.con.execute(f"PRAGMA table_info({tbl})")]
    row = {k: v for k, v in row.items() if k in cols}
    exists = db.con.execute(f"SELECT * FROM {tbl} WHERE id=?", (r["rid"],)).fetchone()
    if r["op"] == "delete":
        if exists:
            raise ValueError("این مورد دوباره وجود دارد")
        db.con.execute(f"INSERT INTO {tbl}({','.join(row)}) VALUES({','.join('?' * len(row))})", list(row.values()))
        for f in data.get("followups", []):
            db.con.execute("INSERT OR IGNORE INTO followups(id,client_id,text,due,done) VALUES(?,?,?,?,?)", (f["id"], f["client_id"], f["text"], f["due"], f["done"]))
        for s in data.get("steps", []):
            db.con.execute("INSERT OR IGNORE INTO deal_steps(id,deal_id,ord,label,done) VALUES(?,?,?,?,?)", (s["id"], s["deal_id"], s["ord"], s["label"], s["done"]))
        for p in data.get("pays", []):
            cs = [c[1] for c in db.con.execute("PRAGMA table_info(deal_pay)")]
            p = {k: v for k, v in p.items() if k in cs}
            db.con.execute(f"INSERT OR IGNORE INTO deal_pay({','.join(p)}) VALUES({','.join('?' * len(p))})", list(p.values()))
        db.con.execute("DELETE FROM history WHERE id=?", (hid,))
    else:
        if not exists:
            raise ValueError("رکورد حذف شده است؛ از سطل زباله بازیابی کن")
        cur = {k: exists[k] for k in exists.keys()}
        db.con.execute("INSERT INTO history(at,user,tbl,rid,op,data) VALUES(?,?,?,?,?,?)", (now().isoformat(), user, tbl, r["rid"], "update", json.dumps({"row": cur}, ensure_ascii=False, default=str)))
        sets = [k for k in row if k != "id"]
        db.con.execute(f"UPDATE {tbl} SET {','.join(k + '=?' for k in sets)} WHERE id=?", [row[k] for k in sets] + [r["rid"]])
    db.con.commit()
    return {"ok": True}


# ---------------------------------------------------------------- planning
def extra_alerts(state, role, names):
    db = state.db
    soon = (now().date() + timedelta(days=3)).isoformat()
    today = now().date().isoformat()
    out = []
    for r in db.q("SELECT p.*, d.title dt, d.agent da FROM deal_pay p JOIN deals d ON d.id=p.deal_id WHERE p.paid=0 AND p.due<>'' AND p.due<=?", soon):
        if w.can(role, names, r["da"]):
            out.append(f"💰 پرداخت معامله «{r['dt']}»: {r['label']} — {money(r['amount'])} ({r['due']})")
    for t in db.q("SELECT * FROM tasks WHERE done=0 AND due<>'' AND due<=?", today):
        if role == "admin" or t["assignee"] in names or t["by"] in names:
            out.append(f"✅ وظیفه: {t['title']} ({t['assignee']})")
    from . import webapi5
    out += webapi5.feedback_alerts(state, role, names)
    return out


def daily_plan(state, user, role, names):
    from . import webapi3 as w3
    db = state.db
    items = []
    for f in db.followups(include_done=False):
        c = db.one("SELECT id,agent,blocked FROM clients WHERE id=?", f["client_id"])
        if c and w.can(role, names, c["agent"]) and not c["blocked"]:
            late = (now().date() - datetime.fromisoformat(f["due"]).date()).days
            if late >= 0:
                items.append((50 + min(late, 20), "📞", f"زنگ به {f['client']}: {f['text']}", {"t": "client", "id": c["id"]}))
    for v in db.q("SELECT * FROM visits WHERE done=0 AND at LIKE ?", now().date().isoformat() + "%"):
        if w.can(role, names, v["agent"]):
            items.append((70, "📅", f"بازدید ساعت {(v['at'] or '')[11:16]}", {"t": "visits"}))
    today = now().date().isoformat()
    for r in db.q("SELECT * FROM dues WHERE done=0 AND due<=?", today):
        if w.can(role, names, r["agent"]):
            items.append((60, "💳", f"سررسید: {r['title']} ({money(r['amount'])})", {"t": "dues"}))
    for t in db.q("SELECT * FROM tasks WHERE done=0 AND due<>'' AND due<=?", today):
        if role == "admin" or t["assignee"] in names or t["by"] in names:
            items.append((55, "✅", f"وظیفه: {t['title']}", {"t": "tasks"}))
    for c in w3.client_scores(state, role, names):
        if c["label"] == "داغ" and c["last_days"] >= 3 and not c["blocked"]:
            items.append((45, "🔥", f"مشتری داغ بدون تماس: {c['name']} ({c['last_days']} روز)", {"t": "client", "id": c["id"]}))
    for x in w3._deals(state, role, names):
        if x["stage"] < 3 and days_since(x["stage_since"]) >= 10:
            items.append((40, "⚠️", f"معامله راکد: {x['title']} ({days_since(x['stage_since'])} روز)", {"t": "deal", "id": x["id"]}))
    lim = (now().date() + timedelta(days=7)).isoformat()
    for p in w3._props(state, role, names, f"status='active' AND expires<>'' AND expires<='{lim}'"):
        items.append((35, "⏰", f"انقضای وکالت: {p['title']} ({p['expires']})", {"t": "prop", "id": p["id"]}))
    for o in w3.occasions(state, role, names):
        items.append((20, "🎉", o["text"], {"t": "client", "id": o["client_id"]} if o.get("client_id") else {}))
    items.sort(key=lambda x: -x[0])
    return {"items": [{"icon": i, "text": t, "ref": r, "score": s} for s, i, t, r in items[:5]], "total": len(items)}


def calendar(state, role, names, days):
    db = state.db
    t0, t1 = now().date(), now().date() + timedelta(days=days)
    ev = []

    def add(day, time_, kind, text, ref=None):
        try:
            dd = datetime.fromisoformat(day[:10]).date()
        except ValueError:
            return
        if dd <= t1:
            ev.append({"date": dd.isoformat(), "time": time_, "type": kind, "text": text, "ref": ref or {}, "late": dd < t0})
    for v in db.q("SELECT * FROM visits WHERE done=0"):
        if w.can(role, names, v["agent"]):
            c = db.one("SELECT name FROM clients WHERE id=?", v["client_id"]) if v["client_id"] else None
            p = db.one("SELECT title FROM properties WHERE id=?", v["property_id"]) if v["property_id"] else None
            add(v["at"], (v["at"] or "")[11:16], "visit", "بازدید " + (c["name"] if c else "") + (" ← " + p["title"] if p else ""))
    for f in db.followups(include_done=False):
        c = db.one("SELECT id,agent FROM clients WHERE id=?", f["client_id"])
        if c and w.can(role, names, c["agent"]):
            add(f["due"], "", "followup", f"پیگیری {f['client']}: {f['text']}", {"t": "client", "id": c["id"]})
    for r in db.q("SELECT * FROM dues WHERE done=0"):
        if w.can(role, names, r["agent"]):
            add(r["due"], "", "due", f"سررسید {r['title']}")
    for r in db.q("SELECT p.*, d.title dt, d.agent da FROM deal_pay p JOIN deals d ON d.id=p.deal_id WHERE p.paid=0 AND p.due<>''"):
        if w.can(role, names, r["da"]):
            add(r["due"], "", "pay", f"پرداخت {r['label']} ({r['dt']})")
    for t in db.q("SELECT * FROM tasks WHERE done=0 AND due<>''"):
        if role == "admin" or t["assignee"] in names or t["by"] in names:
            add(t["due"], "", "task", "وظیفه: " + t["title"])
    from . import webapi3 as w3
    for p in w3._props(state, role, names, "status='active' AND expires<>''"):
        add(p["expires"], "", "expire", "پایان وکالت " + p["title"], {"t": "prop", "id": p["id"]})
    ev.sort(key=lambda e: (e["date"], e["time"] or "99"))
    return {"events": ev}


def forecast(state, role, names):
    from .webapi2 import comm_settings
    db = state.db
    cs = comm_settings(db)
    wts = {0: 0.1, 1: 0.25, 2: 0.5}
    rows, exp = [], 0
    from . import webapi3 as w3
    for x in w3._deals(state, role, names):
        if x["stage"] < 3:
            com = (x["value"] or 0) * cs["rate"] / 100
            e = int(com * wts.get(x["stage"], 0))
            exp += e
            rows.append({"id": x["id"], "title": x["title"], "stage": x["stage"], "commission": int(com), "expected": e})
    hist = {}
    for x in w3._deals(state, role, names):
        if x["stage"] == 3 and x.get("stage_since"):
            ym = x["stage_since"][:7]
            hist[ym] = hist.get(ym, 0) + int((x["value"] or 0) * cs["rate"] / 100)
    last = [hist[k] for k in sorted(hist)[-3:]]
    return {"rows": sorted(rows, key=lambda r: -r["expected"]), "expected": exp, "avg3": int(sum(last) / len(last)) if last else 0, "hist": [[k, hist[k]] for k in sorted(hist)[-6:]]}


def valuation(state, role, names, pid):
    db = state.db
    p = w._need(w._row(db, "SELECT * FROM properties WHERE id=?", pid))
    if not w.can(role, names, p["agent"]):
        raise PermissionError("این ملک برای تو نیست")
    m2 = p["m2"] or 0
    comps = [dict(r) for r in db.q("SELECT * FROM properties WHERE id<>? AND kind=? AND m2>0 AND price>0", pid, p["kind"])]
    pick = [c for c in comps if (c["area"] or "") == (p["area"] or "") and p["area"] and (not m2 or abs(c["m2"] - m2) <= 0.3 * m2)]
    scope = "هم‌منطقه و هم‌متراژ"
    if len(pick) < 3:
        pick = [c for c in comps if p["area"] and c["area"] == p["area"]]
        scope = "هم‌منطقه"
    if len(pick) < 3:
        pick = comps
        scope = "همهٔ ملک‌های هم‌نوع"
    ppm = sorted(c["price"] / c["m2"] for c in pick)
    if len(ppm) < 2 or not m2:
        return {"ok": False, "n": len(ppm), "msg": "ملک مشابه یا متراژ کافی نیست"}
    q = lambda f: ppm[min(len(ppm) - 1, int(f * (len(ppm) - 1) + 0.5))]
    return {"ok": True, "n": len(ppm), "scope": scope, "low": int(q(0.25) * m2), "mid": int(q(0.5) * m2), "high": int(q(0.75) * m2), "ppm": int(q(0.5)), "current": p["price"],
            "comps": [{"title": c["title"], "m2": c["m2"], "price": c["price"]} for c in pick[:5]]}


def data_gaps(state, role, names):
    db = state.db
    from . import webapi3 as w3
    props = []
    for p in w3._props(state, role, names, "status='active'"):
        miss = []
        if not db.pfile_count(p["id"]):
            miss.append("عکس")
        if not p["m2"]:
            miss.append("متراژ")
        if not p["price"]:
            miss.append("قیمت")
        if not (p.get("owner_phone") or "").strip():
            miss.append("تلفن مالک")
        if not (p.get("address") or "").strip():
            miss.append("آدرس")
        if miss:
            props.append({"id": p["id"], "title": p["title"], "missing": miss})
    cl = []
    for c in w3._clients(state, role, names):
        miss = [k for k, v in (("تلفن", c["phone"]), ("بودجه", c["budget"])) if not v]
        if miss:
            cl.append({"id": c["id"], "name": c["name"], "missing": miss})
    return {"props": props, "clients": cl}


# ---------------------------------------------------------------- ad texts
def ad_pack(p):
    k = KINDS.get(p["kind"], "")
    bits = [f"{fa(int(p['m2']))} متر" if p.get("m2") else "", f"طبقه {p['floor']}" if p.get("floor") and p["floor"] != "-" else "", (p.get("tags") or "").replace(",", "، ")]
    bits = [b for b in bits if b]
    price = money(p["price"]) if p.get("price") else "توافقی"
    loc = p.get("area") or ""
    title = f"{k} {p['title']}" + (f" - {loc}" if loc and loc not in p["title"] else "")
    detail = "\n".join(filter(None, [f"📍 {loc}" if loc else "", "📐 " + " · ".join(bits) if bits else "", f"💰 قیمت: {price}", f"🏠 {p['address']}" if p.get("address") else ""]))
    tags = " ".join("#" + x.replace(" ", "_") for x in [loc, k + "_ملک", "املاک", "مشاور_املاک"] if x)
    return {"divar": {"title": title[:70], "text": detail + "\n\nجهت بازدید و اطلاعات بیشتر تماس بگیرید."},
            "sheypoor": {"title": title[:60], "text": detail + "\n\nبازدید با هماهنگی قبلی."},
            "instagram": f"🔑 {title}\n\n{detail}\n\n📞 برای هماهنگی بازدید پیام بدهید.\n\n{tags}"}


def _num(s):
    return float(ascii_digits(s).replace(",", "").replace("٬", ""))


def _price_in(seg):
    seg = ascii_digits(seg).replace("٬", ",")
    tot = 0
    for num, unit in re.findall(r"(\d+(?:\.\d+)?)\s*(میلیارد|میلیون|هزار)", seg):
        tot += float(num) * {"میلیارد": 1e9, "میلیون": 1e6, "هزار": 1e3}[unit]
    if not tot:
        m = re.search(r"(\d{1,3}(?:,\d{3}){2,}|\d{7,})", seg)
        if m:
            tot = float(m.group(1).replace(",", "")) / (10 if "ریال" in seg else 1)
    return int(tot)


def parse_ad(text):
    t = ascii_digits(text or "")
    t = t.replace("٬", ",")
    out = {"title": "", "kind": "sale", "area": "", "m2": 0, "price": 0, "address": "", "floor": "", "owner_phone": "", "tags": "", "rent": 0}
    m = re.search(r"(\d+(?:\.\d+)?)\s*(?:متر|متری|م²|m2|مترمربع)", t)
    if m:
        out["m2"] = float(m.group(1))
    if re.search(r"اجاره|رهن|ودیعه", t) and not re.search(r"فروش|قیمت کل", t):
        out["kind"] = "rent"
    elif re.search(r"مشارکت", t):
        out["kind"] = "join"
    elif re.search(r"پیش\s?فروش|ساخت", t) and not re.search(r"فروش", t.replace("پیش فروش", "")):
        out["kind"] = "build"
    lines = [ln for ln in t.splitlines() if ln.strip()]
    price = 0
    for ln in lines:
        if re.search(r"هر\s*متر|متری\s*\d", ln):
            continue
        if out["kind"] == "rent":
            if re.search(r"ودیعه|رهن", ln) and not price:
                price = _price_in(ln)
            if re.search(r"اجاره", ln) and re.search(r"ماه", ln + " ماه"):
                out["rent"] = out["rent"] or _price_in(re.sub(r".*اجاره", "", ln))
        elif re.search(r"قیمت|فروش|مبلغ|تومان", ln) and not price:
            price = _price_in(ln)
    if not price and out["kind"] != "rent":
        for ln in lines:
            if not re.search(r"هر\s*متر", ln):
                price = _price_in(ln)
                if price >= 1_000_000:
                    break
    out["price"] = price
    m = re.search(r"(?:محله|منطقه|شهرک)\s+([^\n،,\-–—|:.]{2,24})", t)
    if m:
        out["area"] = m.group(1).strip()
    m = re.search(r"((?:خیابان|بلوار|کوچه|میدان)\s+[^\n،,|]{2,40})", t)
    if m:
        out["address"] = m.group(1).strip()
    if not out["area"] and out["address"]:
        out["area"] = out["address"]
    m = re.search(r"طبقه\s*(\d+|همکف|اول|دوم|سوم|چهارم|پنجم)", t)
    if m:
        out["floor"] = m.group(1)
    m = re.search(r"(?<!\d)(09\d{9})(?!\d)", t.replace(" ", "").replace("-", ""))
    if m:
        out["owner_phone"] = m.group(1)
    rooms = re.search(r"(\d)\s*خواب", t)
    ptype = next((x for x in PTYPES if x in t), "ملک")
    tags = [v for k, v in TAGS_KW.items() if k in t]
    out["tags"] = ",".join(tags)
    out["title"] = " ".join(filter(None, [ptype, f"{rooms.group(1)} خوابه" if rooms else "", f"{int(out['m2'])} متری" if out["m2"] else "", out["area"]]))[:80] or (lines[0][:60] if lines else "")
    if out["kind"] == "rent" and out["rent"]:
        out["title"] += f" (اجارهٔ ماهانه {money(int(out['rent']))})"
    return out


def ai_parse(ai, text):
    """Optional AI refinement; always returns the regex result when the AI is missing or fails."""
    base = parse_ad(text)
    if not ai.key:
        return base, False
    try:
        raw = ai._chat("از متن آگهی ملک این فیلدها را به‌صورت JSON برگردان: title, kind(sale|rent|join|build), area, m2(عدد), price(تومان، عدد صحیح؛ برای اجاره ودیعه), rent(اجارهٔ ماهانه تومان), address, floor, owner_phone, tags(با ویرگول). مقدار نامعلوم را خالی یا ۰ بگذار.", text[:3000], json_mode=True)
        j = json.loads(raw)
    except Exception:  # noqa: BLE001
        return base, False
    for k in ("title", "area", "address", "floor", "owner_phone", "tags"):
        if str(j.get(k) or "").strip():
            base[k] = str(j[k]).strip()[:200]
    for k in ("m2", "price", "rent"):
        try:
            v = float(ascii_digits(str(j.get(k) or 0)).replace(",", ""))
            if v > 0:
                base[k] = v if k == "m2" else int(v)
        except ValueError:
            pass
    if j.get("kind") in KINDS:
        base["kind"] = j["kind"]
    return base, True


def act_slow(state, user, role, action, d):
    from .ai import AI
    txt = w._s(d, "text", 4000)
    if not txt:
        raise ValueError("متن آگهی را بچسبان")
    with state.lock:
        ai = AI(state.db)
    out, used = ai_parse(ai, txt)
    return {"fields": out, "ai": used}


# ---------------------------------------------------------------- showcase
def _ensure_link(db, pid):
    r = db.one("SELECT token FROM pub_links WHERE property_id=?", pid)
    if r:
        return r["token"]
    tok = secrets.token_urlsafe(9)
    db.x("INSERT INTO pub_links(token,property_id,created) VALUES(?,?,?)", tok, pid, now().isoformat())
    return tok


def showcase_page(state):
    db = state.db
    with state.lock:
        if (db.get("showcase_on") or "0") != "1":
            return None
        rows = []
        for p in db.q("SELECT * FROM properties WHERE public=1 AND status='active' ORDER BY updated_at DESC LIMIT 200"):
            lk = db.one("SELECT token FROM pub_links WHERE property_id=?", p["id"])
            if not lk:
                continue
            ph = [r["id"] for r in db.pfiles(p["id"]) if r["kind"] == "image"]
            rows.append({"t": lk["token"], "title": p["title"], "kind": p["kind"], "area": p["area"] or "", "m2": int(p["m2"] or 0), "price": p["price"] or 0,
                         "pm": money(p["price"]) if p["price"] else "توافقی", "img": ph[0] if ph else 0})
        agency, phone = db.get("agency_name") or "املاک", re.sub(r"\D", "", db.get("agency_phone") or "")
    data = json.dumps(rows, ensure_ascii=True).replace("</", "<\\/")
    kinds = json.dumps(KINDS, ensure_ascii=False)
    return f"""<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{_e(agency)}</title>
<style>@font-face{{font-family:V;src:url(/font.ttf)}}body{{font-family:V,Tahoma;margin:0;background:#f4f6f7;color:#14212B}}header{{background:#0f5c4d;color:#fff;padding:18px;text-align:center}}
.w{{max-width:900px;margin:auto;padding:12px}}.f{{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}}.f input,.f select{{flex:1;min-width:120px;font:inherit;padding:9px;border:1px solid #ccd;border-radius:10px}}
.g{{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px}}a.c{{background:#fff;border-radius:14px;overflow:hidden;text-decoration:none;color:inherit;box-shadow:0 1px 4px #0001}}
.c img{{width:100%;height:170px;object-fit:cover;background:#dde}}.c div{{padding:10px}}.p{{color:#0f5c4d;font-weight:700}}.m{{color:#667;font-size:13px}}
a.b{{display:block;text-align:center;background:#0f5c4d;color:#fff;padding:12px;border-radius:12px;text-decoration:none;margin:12px 0}}</style></head><body>
<header><h2 style="margin:0">{_e(agency)}</h2><div class="m" style="color:#cfe">ملک‌های فعال</div></header><div class="w">
{('<a class="b" href="tel:' + phone + '">📞 تماس: ' + phone + '</a>') if phone else ''}
<div class="f"><input id="q" placeholder="جستجوی منطقه یا عنوان"><select id="k"><option value="">همهٔ انواع</option></select><input id="mx" inputmode="numeric" placeholder="سقف قیمت (تومان)"></div>
<div class="g" id="g"></div></div><script>const R={data},K={kinds};const k=document.getElementById('k');for(const x in K)k.add(new Option(K[x],x));
function draw(){{const q=document.getElementById('q').value.trim(),kk=k.value,mx=+document.getElementById('mx').value.replace(/[^\\d]/g,'')||0;
document.getElementById('g').innerHTML=R.filter(r=>(!q||(r.title+r.area).includes(q))&&(!kk||r.kind==kk)&&(!mx||r.price<=mx)).map(r=>'<a class="c" href="/p/'+r.t+'">'+(r.img?'<img loading="lazy" src="/pp/'+r.t+'/'+r.img+'">':'<img>')+'<div><b>'+r.title.replace(/</g,'&lt;')+'</b><div class="m">'+K[r.kind]+' · '+r.area.replace(/</g,'&lt;')+(r.m2?' · '+r.m2+' متر':'')+'</div><div class="p">'+r.pm+'</div></div></a>').join('')||'<p class="m">موردی پیدا نشد</p>'}}
['q','k','mx'].forEach(i=>document.getElementById(i).oninput=draw);draw();</script></body></html>"""


# ---------------------------------------------------------------- contract drafts
def doc_extra(state, d, origin):
    from .webapi2 import _page
    kind = w._s(d, "kind", 10)
    a, b, subj = w._s(d, "party1", 120), w._s(d, "party2", 120), w._s(d, "subject", 400)
    amt = money(w._i(d, "amount")) if d.get("amount") else "—"
    day = w._s(d, "date", 20) or fa(time.strftime("%Y/%m/%d"))
    notes = w._s(d, "notes", 800)
    agency = state.db.get("agency_name") or "بنگاه املاک"
    if kind == "vekalat":
        title, body = "پیش‌نویس وکالت‌نامهٔ ملکی", f"<p>اینجانب <b>{_e(a)}</b> (موکل) به <b>{_e(b)}</b> (وکیل) وکالت می‌دهم که دربارهٔ «{_e(subj)}» اقدام به معرفی، مذاکره، تنظیم و امضای قرارداد، دریافت و پرداخت وجوه (حداکثر تا مبلغ {amt}) و پیگیری امور اداری نماید. این وکالت از تاریخ {_e(day)} معتبر است.</p>"
    elif kind == "tahod":
        title, body = "پیش‌نویس تعهدنامه", f"<p>اینجانب <b>{_e(a)}</b> در برابر <b>{_e(b)}</b> متعهد می‌شوم که: {_e(subj)}. مبلغ مرتبط: {amt}. تاریخ: {_e(day)}.</p><p>در صورت تخلف، مسئولیت جبران خسارت بر عهدهٔ متعهد است.</p>"
    elif kind == "faskh":
        title, body = "پیش‌نویس توافق فسخ / اقالهٔ قرارداد", f"<p>طرفین، <b>{_e(a)}</b> و <b>{_e(b)}</b>، با توافق یکدیگر قرارداد موضوع «{_e(subj)}» را در تاریخ {_e(day)} اقاله/فسخ کردند. مبلغ قابل تسویه: {amt}. پس از تسویهٔ شرایط زیر، طرفین هیچ ادعایی نسبت به یکدیگر ندارند.</p>"
    else:
        raise ValueError("نوع سند نامعتبر است")
    body = (f"<h1>{title}</h1><p class='c m'>{_e(agency)} — {_e(day)}</p>{body}" + (f"<h2>توضیحات</h2><p>{_e(notes)}</p>" if notes else "")
            + "<div class='sig'><div>امضای طرف اول</div><div>امضای طرف دوم</div></div><p class='note'>این متن پیش‌نویس غیررسمی است و اعتبار قانونی ندارد؛ قبل از امضا باید وکیل یا دفتر اسناد رسمی آن را تأیید کند.</p>")
    return _page(title, body, origin)


# ---------------------------------------------------------------- dispatcher
def act(state, user, role, names, action, d):
    db = state.db
    adm = role == "admin"
    from . import webapi3 as w3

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

    if action == "history_list":
        return history_list(state, role, names, d)
    if action == "history_restore":
        return history_restore(state, user, role, names, w._i(d, "id"))
    if action == "daily_plan":
        return daily_plan(state, user, role, names)
    if action == "calendar":
        return calendar(state, role, names, min(60, max(1, w._i(d, "days") or 14)))
    if action == "forecast":
        return forecast(state, role, names)
    if action == "valuation":
        return valuation(state, role, names, w._i(d, "property_id"))
    if action == "data_gaps":
        return data_gaps(state, role, names)
    if action == "ad_pack":
        return ad_pack(prop(w._i(d, "property_id")))
    if action == "props_inactive":
        return {"rows": [{"id": p["id"], "title": p["title"], "status": p["status"], "area": p["area"], "price": p["price"]} for p in w3._props(state, role, names, "status<>'active'")], "labels": STATUSES}
    if action == "lock_touch":
        ref = w._s(d, "ref", 30)
        pres = getattr(state, "presence", None)
        if pres is None:
            pres = state.presence = {}
        o = pres.get(ref)
        pres[ref] = (user, time.time())
        return {"other": o[0] if o and o[0] != user and time.time() - o[1] < 90 else ""}

    # tasks
    if action == "task_list":
        rows = [dict(r) for r in db.q("SELECT * FROM tasks ORDER BY done, due='' , due, id DESC") if adm or r["assignee"] in names or r["by"] in names]
        return {"rows": rows, "users": [r["name"] for r in db.q("SELECT name FROM users")]}
    if action == "task_add":
        t = w._s(d, "title", 200)
        if not t:
            raise ValueError("عنوان را بنویس")
        due = w._s(d, "due", 10)
        if due:
            datetime.fromisoformat(due)
        asg = w._s(d, "assignee", 60) or user
        db.x("INSERT INTO tasks(title,assignee,by,due,done,note,created) VALUES(?,?,?,?,0,?,?)", t, asg, user, due, w._s(d, "note", 300), now().isoformat())
        return {"ok": True}
    if action in ("task_done", "task_delete"):
        r = w._need(w._row(db, "SELECT * FROM tasks WHERE id=?", w._i(d, "id")))
        if not (adm or r["assignee"] in names or r["by"] in names):
            raise PermissionError("این وظیفه برای تو نیست")
        if action == "task_delete":
            db.x("DELETE FROM tasks WHERE id=?", r["id"])
        else:
            db.x("UPDATE tasks SET done=1-done WHERE id=?", r["id"])
        return {"ok": True}

    # activity
    if action == "activity_report":
        days = 1 if w._s(d, "period", 6) == "today" else 7
        rows = {}
        LAB = {"client_call": "تماس", "visit_add": "بازدید ثبت‌شده", "visit_done": "بازدید انجام‌شده", "client_add": "مشتری جدید", "property_add": "ملک جدید", "deal_add": "معامله جدید"}
        for r in db.q("SELECT user, method, COUNT(*) n FROM audit WHERE at>=datetime('now', ?) AND method IN (%s) GROUP BY user, method" % ",".join("?" * len(LAB)), f"-{days} day", *LAB):
            if adm or r["user"] in names:
                rows.setdefault(r["user"], {})[LAB[r["method"]]] = r["n"]
        return {"rows": [{"user": u, "counts": c} for u, c in rows.items()], "labels": list(LAB.values())}

    # lead sources + referrals + visit reports
    if action == "client_source":
        c = w._need(w._row(db, "SELECT * FROM clients WHERE id=?", w._i(d, "id")))
        if not w.can(role, names, c.get("agent")):
            raise PermissionError("این مشتری برای تو نیست")
        db.x("UPDATE clients SET src=?, ref_by=? WHERE id=?", w._s(d, "src", 30), w._s(d, "ref_by", 80), c["id"])
        return {"ok": True}
    if action == "client_source_get":
        c = w._need(w._row(db, "SELECT src, ref_by, agent FROM clients WHERE id=?", w._i(d, "id")))
        return {"src": c["src"] or "", "ref_by": c["ref_by"] or "", "sources": SOURCES}
    if action == "sources_report":
        out, refs = {}, {}
        for c in w3._clients(state, role, names):
            k = c.get("src") or "نامشخص"
            o = out.setdefault(k, {"src": k, "clients": 0, "deals": 0, "closed": 0})
            o["clients"] += 1
            for dl in db.q("SELECT stage FROM deals WHERE client_id=?", c["id"]):
                o["deals"] += 1
                o["closed"] += 1 if dl["stage"] == 3 else 0
            if c.get("ref_by"):
                refs[c["ref_by"]] = refs.get(c["ref_by"], 0) + 1
        return {"rows": sorted(out.values(), key=lambda r: -r["clients"]), "refs": sorted(refs.items(), key=lambda kv: -kv[1])}
    if action == "visit_report":
        v = w._need(w._row(db, "SELECT * FROM visits WHERE id=?", w._i(d, "id")))
        if not w.can(role, names, v["agent"]):
            raise PermissionError("این بازدید برای تو نیست")
        res = w._s(d, "result", 10)
        if res not in RES:
            raise ValueError("نتیجه نامعتبر است")
        db.x("UPDATE visits SET result=?, feedback=?, done=1 WHERE id=?", res, w._s(d, "feedback", 400), v["id"])
        return {"ok": True}
    if action == "prop_feedback":
        p = prop(w._i(d, "property_id"))
        rows = []
        for v in db.q("SELECT * FROM visits WHERE property_id=? AND result<>'' ORDER BY at DESC", p["id"]):
            c = db.one("SELECT name FROM clients WHERE id=?", v["client_id"]) if v["client_id"] else None
            rows.append({"at": v["at"], "result": RES.get(v["result"], v["result"]), "feedback": v["feedback"], "client": c["name"] if c else ""})
        return {"rows": rows}

    # showcase
    if action == "prop_public":
        p = prop(w._i(d, "id"))
        on = 1 if d.get("on") else 0
        db.x("UPDATE properties SET public=? WHERE id=?", on, p["id"])
        return {"token": _ensure_link(db, p["id"]) if on else (w._row(db, "SELECT token FROM pub_links WHERE property_id=?", p["id"]) or {}).get("token", ""), "public": on}
    if action == "prop_public_get":
        p = prop(w._i(d, "id"))
        r = w._row(db, "SELECT token FROM pub_links WHERE property_id=?", p["id"])
        return {"public": p.get("public") or 0, "token": r["token"] if r else "", "showcase_on": (db.get("showcase_on") or "0") == "1"}
    if action == "showcase_set":
        if not adm:
            raise PermissionError("فقط مدیر")
        if "on" in d:
            db.put("showcase_on", "1" if d.get("on") else "0")
        return {"on": (db.get("showcase_on") or "0") == "1", "count": db.one("SELECT COUNT(*) c FROM properties WHERE public=1 AND status='active'")["c"]}

    # deal extras
    if action == "deal_split":
        if not adm:
            raise PermissionError("فقط مدیر")
        deal(w._i(d, "deal_id"))
        pct = max(0, min(100, w._i(d, "split2")))
        db.x("UPDATE deals SET agent2=?, split2=? WHERE id=?", w._s(d, "agent2", 60) if pct else "", pct, w._i(d, "deal_id"))
        return {"ok": True}
    if action == "deal_split_get":
        x = deal(w._i(d, "deal_id"))
        return {"agent2": x.get("agent2") or "", "split2": x.get("split2") or 0}
    if action == "deal_pay_list":
        x = deal(w._i(d, "deal_id"))
        rows = [dict(r) for r in db.q("SELECT * FROM deal_pay WHERE deal_id=? ORDER BY paid, due, id", x["id"])]
        return {"rows": rows, "paid": sum(r["amount"] for r in rows if r["paid"]), "due": sum(r["amount"] for r in rows if not r["paid"])}
    if action == "deal_pay_add":
        x = deal(w._i(d, "deal_id"))
        due = w._s(d, "due", 10)
        if due:
            datetime.fromisoformat(due)
        if w._i(d, "amount") <= 0:
            raise ValueError("مبلغ را بنویس")
        side = w._s(d, "side", 10)
        db.x("INSERT INTO deal_pay(deal_id,side,label,amount,due,paid) VALUES(?,?,?,?,?,0)", x["id"], side if side in ("buyer", "seller", "other") else "other", w._s(d, "label", 100) or "پرداخت", w._i(d, "amount"), due)
        return {"ok": True}
    if action in ("deal_pay_toggle", "deal_pay_del"):
        r = w._need(w._row(db, "SELECT * FROM deal_pay WHERE id=?", w._i(d, "id")))
        deal(r["deal_id"])
        if action == "deal_pay_del":
            db.x("DELETE FROM deal_pay WHERE id=?", r["id"])
        else:
            db.x("UPDATE deal_pay SET paid=1-paid WHERE id=?", r["id"])
        return {"ok": True}
    if action == "ddoc_list":
        x = deal(w._i(d, "deal_id"))
        return {"rows": [dict(r) for r in db.q("SELECT id,name,created FROM deal_docs WHERE deal_id=? ORDER BY id", x["id"])]}
    if action == "ddoc_add":
        from .webapi import files_dir
        x = deal(w._i(d, "deal_id"))
        raw = str(d.get("data", ""))
        raw = raw.split(",", 1)[1] if raw.startswith("data:") else raw
        try:
            data = base64.b64decode(raw)
        except Exception:  # noqa: BLE001
            raise ValueError("فایل نامعتبر است")
        if len(data) > w.MAX_PHOTO:
            raise ValueError("فایل بزرگ است")
        if data[:3] == b"\xff\xd8\xff":
            ext = ".jpg"
        elif data[:8] == b"\x89PNG\r\n\x1a\n":
            ext = ".png"
        elif data[:4] == b"RIFF":
            ext = ".webp"
        elif data[:4] == b"%PDF":
            ext = ".pdf"
        else:
            raise ValueError("فقط عکس یا PDF")
        folder = files_dir() / f"deal{x['id']}"
        folder.mkdir(parents=True, exist_ok=True)
        path = folder / f"{int(time.time() * 1000)}_{random.randrange(10**6)}{ext}"
        path.write_bytes(data)
        return {"id": db.x("INSERT INTO deal_docs(deal_id,name,path,created) VALUES(?,?,?,?)", x["id"], (w._s(d, "name", 80) or "سند") + ext, str(path), now().isoformat())}
    if action == "ddoc_del":
        r = w._need(w._row(db, "SELECT * FROM deal_docs WHERE id=?", w._i(d, "id")))
        deal(r["deal_id"])
        try:
            Path(r["path"]).unlink(missing_ok=True)
        except OSError:
            pass
        db.x("DELETE FROM deal_docs WHERE id=?", r["id"])
        return {"ok": True}
    if action == "contract_extra":
        return {"html": doc_extra(state, d, w._s(d, "origin", 200))}
    from . import webapi5
    return webapi5.act(state, user, role, names, action, d)


def backup_to_telegram(db, tg):
    day = now().date().isoformat()
    tmp = Path(tempfile.mkdtemp()) / f"kelid-{day}.db"
    dst = sqlite3.connect(tmp)
    with dst:
        db.con.backup(dst)
    dst.close()
    try:
        tg.send_document(tmp, caption="💾 پشتیبان هفتگی کلید (فایل دیتابیس)")
    finally:
        tmp.unlink(missing_ok=True)
        try:
            tmp.parent.rmdir()
        except OSError:
            pass


def public_reply(db):
    ag = db.get("agency_name") or "ما"
    ph = db.get("agency_phone") or ""
    base = (db.get("public_url") or "").rstrip("/")
    lines = [f"سلام! 👋 اینجا بنگاه {ag} است."]
    if ph:
        lines.append(f"📞 تلفن: {ph}")
    if base and (db.get("showcase_on") or "0") == "1":
        lines.append(f"🏠 ملک‌های فعال: {base}/v")
    tok = db.get("intake_token") or ""
    if base and tok:
        lines.append(f"📝 ثبت نیاز شما: {base}/f/{tok}")
    lines.append("برای اتصال حساب همکاران: «/link کد ۶رقمی».")
    return "\n".join(lines)
