"""Permissioned actions for the web / phone UI (edit, delete, photos, projects, Telegram link, audit).

Admins can do everything. An agent works only on what is assigned to him (clients / properties / deals whose
`agent` is his user name or one of his aliases) and on unassigned items; he can never touch users, settings,
raw SQL, payments or commissions."""
import base64
import json
import random
import re
import time
from pathlib import Path

from .db import default_path

MAX_PHOTO = 4_000_000


def names_of(state, user):
    r = state.db.con.execute("SELECT alias FROM users WHERE name=?", (user,)).fetchone()
    al = [a.strip() for a in re.split(r"[,،\n]", (r["alias"] if r and r["alias"] else "")) if a.strip()]
    return {user, *al}


def can(role, names, agent):
    return role in ("admin", "viewer") or not (agent or "").strip() or agent.strip() in names


def _row(db, sql, *a):
    r = db.con.execute(sql, a).fetchone()
    return {k: r[k] for k in r.keys()} if r else None


def _need(row, msg="پیدا نشد"):
    if not row:
        raise ValueError(msg)
    return row


def _s(d, k, n=300):
    return str(d.get(k, "") or "").strip()[:n]


def _i(d, k):
    try:
        return int(float(str(d.get(k, 0) or 0).replace(",", "")))
    except ValueError:
        raise ValueError("عدد نامعتبر است")


def _f(d, k):
    try:
        return float(str(d.get(k, 0) or 0).replace(",", ""))
    except ValueError:
        raise ValueError("عدد نامعتبر است")


def _geo(d, k):
    try:
        v = float(d.get(k))
        return v if -180 <= v <= 180 else None
    except (TypeError, ValueError):
        return None


def files_dir():
    d = default_path().parent / "files"
    d.mkdir(parents=True, exist_ok=True)
    return d


def act(state, user, role, action, d):
    db, names = state.db, names_of(state, user)
    adm = role == "admin"

    def only_admin():
        if not adm:
            raise PermissionError("فقط مدیر")

    # ------------ clients ------------
    if action == "client_get":
        c = _need(_row(db, "SELECT * FROM clients WHERE id=?", _i(d, "id")))
        if not can(role, names, c.get("agent")):
            raise PermissionError("این مشتری برای تو نیست")
        return c
    if action in ("client_update", "client_delete", "client_call"):
        cid = _i(d, "id")
        c = _need(_row(db, "SELECT * FROM clients WHERE id=?", cid))
        if not can(role, names, c.get("agent")):
            raise PermissionError("این مشتری برای تو نیست")
        if action == "client_delete":
            db.x("DELETE FROM followups WHERE client_id=?", cid)
            db.x("DELETE FROM clients WHERE id=?", cid)
            return {"ok": True}
        if action == "client_call":
            text = _s(d, "text", 600)
            if not text:
                raise ValueError("متن تماس را بنویس")
            stamp = time.strftime("%Y-%m-%d")
            note = ((c["note"] + "\n") if c["note"] else "") + f"تماس {stamp} ({user}): {text}"
            db.x("UPDATE clients SET note=? WHERE id=?", note, cid)
            days = _i(d, "days")
            if days > 0:
                db.add_followup(cid, "پیگیری: " + text[:40], days)
            return {"ok": True}
        name = _s(d, "name", 120)
        if not name:
            raise ValueError("نام را بنویس")
        agent = _s(d, "agent", 80) if adm and "agent" in d else c.get("agent")
        db.x("UPDATE clients SET name=?,phone=?,kind=?,budget=?,note=?,agent=? WHERE id=?",
             name, _s(d, "phone", 40), _s(d, "kind", 10) or "sale", _i(d, "budget"), _s(d, "note", 4000), agent, cid)
        return {"ok": True}
    if action == "client_add":
        name = _s(d, "name", 120)
        if not name:
            raise ValueError("نام را بنویس")
        agent = (_s(d, "agent", 80) if adm and d.get("agent") else user)
        cid = db.add_client(name, _s(d, "phone", 40), _s(d, "kind", 10) or "sale", _i(d, "budget"), _s(d, "note", 4000))
        db.x("UPDATE clients SET agent=? WHERE id=?", agent, cid)
        return {"id": cid}

    # ------------ properties ------------
    if action in ("property_add", "property_update"):
        title = _s(d, "title", 200)
        if not title:
            raise ValueError("عنوان را بنویس")
        addr, m2, fl, plate = _s(d, "address", 300), _f(d, "m2"), _s(d, "floor", 20), _s(d, "plate", 60)
        agent = _s(d, "agent", 80) if adm and d.get("agent") is not None else user
        if action == "property_add":
            pid = db.add_property(title, _s(d, "kind", 10) or "sale", _s(d, "area", 120), m2, _i(d, "price"), agent, addr, fl, plate)
            db.x("UPDATE properties SET owner_name=?, owner_phone=?, lat=?, lng=? WHERE id=?", _s(d, "owner_name", 120), _s(d, "owner_phone", 40), _geo(d, "lat"), _geo(d, "lng"), pid)
            return {"id": pid}
        pid = _i(d, "id")
        p = _need(_row(db, "SELECT * FROM properties WHERE id=?", pid))
        if not can(role, names, p["agent"]):
            raise PermissionError("این ملک برای تو نیست")
        if not adm:
            agent = p["agent"]
        db.x("UPDATE properties SET title=?,kind=?,area=?,m2=?,price=?,agent=?,address=?,floor=?,plate=?,dup_key=?,updated_at=?,owner_name=?,owner_phone=?,lat=?,lng=? WHERE id=?",
             title, _s(d, "kind", 10) or "sale", _s(d, "area", 120), m2, _i(d, "price"), agent, addr, fl, plate,
             db.dup_key(addr, m2, fl, plate), time.strftime("%Y-%m-%dT%H:%M:%S"), _s(d, "owner_name", 120), _s(d, "owner_phone", 40),
             _geo(d, "lat") if d.get("lat") not in (None, "") else p.get("lat"), _geo(d, "lng") if d.get("lng") not in (None, "") else p.get("lng"), pid)
        return {"ok": True}

    # ------------ deals ------------
    if action in ("deal_add", "deal_update", "deal_delete"):
        if action == "deal_add":
            title = _s(d, "title", 200)
            if not title:
                raise ValueError("عنوان را بنویس")
            agent = _s(d, "agent", 80) if adm and d.get("agent") else user
            did = db.add_deal(title, _s(d, "kind", 10) or "sale", _i(d, "value"), _s(d, "client", 120), agent)
            return {"id": did}
        did = _i(d, "id")
        dl = _need(_row(db, "SELECT * FROM deals WHERE id=?", did))
        if not can(role, names, dl["agent"]):
            raise PermissionError("این معامله برای تو نیست")
        if action == "deal_delete":
            db.x("DELETE FROM deals WHERE id=?", did)
            return {"ok": True}
        title = _s(d, "title", 200)
        if not title:
            raise ValueError("عنوان را بنویس")
        agent = _s(d, "agent", 80) if adm and "agent" in d else dl["agent"]
        db.x("UPDATE deals SET title=?,kind=?,value=?,client=?,agent=? WHERE id=?",
             title, _s(d, "kind", 10) or "sale", _i(d, "value"), _s(d, "client", 120), agent, did)
        return {"ok": True}

    # ------------ photos ------------
    if action in ("photo_list", "photo_add", "photo_del"):
        if action == "photo_del":
            f = _need(_row(db, "SELECT * FROM property_files WHERE id=?", _i(d, "id")))
            pid = f["property_id"]
        else:
            pid = _i(d, "property_id")
        p = _need(_row(db, "SELECT * FROM properties WHERE id=?", pid))
        if not can(role, names, p["agent"]):
            raise PermissionError("این ملک برای تو نیست")
        if action == "photo_list":
            return {"files": [{"id": r["id"], "name": r["name"], "kind": r["kind"]} for r in db.pfiles(pid)], "owner_name": p.get("owner_name") or "", "owner_phone": p.get("owner_phone") or ""}
        if action == "photo_del":
            db.del_pfile(f["id"])
            return {"ok": True}
        raw = str(d.get("data", ""))
        raw = raw.split(",", 1)[1] if raw.startswith("data:") else raw
        try:
            data = base64.b64decode(raw, validate=False)
        except Exception:  # noqa: BLE001
            raise ValueError("عکس نامعتبر است")
        if len(data) > MAX_PHOTO:
            raise ValueError("عکس بزرگ است")
        if not (data[:3] == b"\xff\xd8\xff" or data[:8] == b"\x89PNG\r\n\x1a\n" or data[:4] == b"RIFF"):
            raise ValueError("فقط عکس JPEG یا PNG")
        ext = ".png" if data[:4] == b"\x89PNG" else (".webp" if data[:4] == b"RIFF" else ".jpg")
        folder = files_dir() / str(pid)
        folder.mkdir(parents=True, exist_ok=True)
        path = folder / f"{int(time.time() * 1000)}_{random.randrange(10**6)}{ext}"
        path.write_bytes(data)
        kind = "doc" if _s(d, "kind") == "doc" else "image"
        fid = db.add_pfile(pid, ("doc" if kind == "doc" else "photo") + ext, path, kind)
        db.x("UPDATE properties SET updated_at=? WHERE id=?", time.strftime("%Y-%m-%dT%H:%M:%S"), pid)
        return {"id": fid}

    # ------------ projects (admin writes, agents read what is safe) ------------
    if action == "project_list":
        out = []
        for p in db.q("SELECT * FROM projects ORDER BY id"):
            n = db.one("SELECT COUNT(*) c, SUM(status='sold') s, SUM(status='reserved') r FROM units WHERE project_id=?", p["id"])
            out.append({**{k: p[k] for k in p.keys()}, "units": n["c"], "sold": n["s"] or 0, "reserved": n["r"] or 0})
        return {"projects": out}
    if action == "project_get":
        pid = _i(d, "id")
        p = _need(_row(db, "SELECT * FROM projects WHERE id=?", pid))
        res = {"project": p,
               "phases": [dict(r) for r in db.phases(pid)],
               "units": [dict(r) for r in db.units(pid)],
               "docs": [dict(r) for r in db.docs(pid)]}
        res["payments"] = [dict(r) for r in db.payments(pid)] if adm else []
        return res
    if action.startswith(("project_", "phase_", "unit_", "payment_", "doc_", "commission")):
        only_admin()
        if action == "project_add":
            name = _s(d, "name", 160)
            if not name:
                raise ValueError("نام پروژه را بنویس")
            return {"id": db.add_project(name, _s(d, "area", 120), _i(d, "floors"), _i(d, "total_value"), _s(d, "kind", 10) or "join")}
        if action == "project_update":
            db.x("UPDATE projects SET name=?,area=?,floors=?,total_value=?,kind=?,progress=? WHERE id=?", _s(d, "name", 160), _s(d, "area", 120),
                 _i(d, "floors"), _i(d, "total_value"), _s(d, "kind", 10) or "join", max(0, min(100, _i(d, "progress"))), _i(d, "id"))
            return {"ok": True}
        if action == "project_delete":
            pid = _i(d, "id")
            for t in ("phases", "units", "payments", "docs"):
                db.x(f"DELETE FROM {t} WHERE project_id=?", pid)
            db.x("DELETE FROM projects WHERE id=?", pid)
            return {"ok": True}
        if action == "phase_cycle":
            r = _need(_row(db, "SELECT state FROM phases WHERE id=?", _i(d, "id")))
            db.x("UPDATE phases SET state=? WHERE id=?", (r["state"] + 1) % 3, _i(d, "id"))
            return {"ok": True}
        if action == "phase_update":
            db.x("UPDATE phases SET name=?,note=? WHERE id=?", _s(d, "name", 100), _s(d, "note", 200), _i(d, "id"))
            return {"ok": True}
        if action == "unit_save":
            vals = (_s(d, "code", 40), _i(d, "floor"), _f(d, "m2"), _s(d, "status", 12) if _s(d, "status") in ("free", "reserved", "sold") else "free",
                    _i(d, "price"), _s(d, "holder", 120))
            if not vals[0]:
                raise ValueError("کد واحد را بنویس")
            if d.get("id"):
                db.x("UPDATE units SET code=?,floor=?,m2=?,status=?,price=?,holder=? WHERE id=?", *vals, _i(d, "id"))
            else:
                db.x("INSERT INTO units(project_id,code,floor,m2,status,price,holder) VALUES(?,?,?,?,?,?,?)", _i(d, "project_id"), *vals)
            return {"ok": True}
        if action == "unit_delete":
            db.x("DELETE FROM units WHERE id=?", _i(d, "id"))
            return {"ok": True}
        if action == "payment_save":
            st = _i(d, "state")
            if st not in (0, 1, 2):
                st = 2
            if not _s(d, "label"):
                raise ValueError("عنوان پرداخت را بنویس")
            if d.get("id"):
                db.x("UPDATE payments SET label=?,amount=?,state=? WHERE id=?", _s(d, "label", 120), _i(d, "amount"), st, _i(d, "id"))
            else:
                db.x("INSERT INTO payments(project_id,label,amount,state) VALUES(?,?,?,?)", _i(d, "project_id"), _s(d, "label", 120), _i(d, "amount"), st)
            return {"ok": True}
        if action == "payment_delete":
            db.x("DELETE FROM payments WHERE id=?", _i(d, "id"))
            return {"ok": True}
        if action == "doc_save":
            if not _s(d, "title"):
                raise ValueError("عنوان مدرک را بنویس")
            if d.get("id"):
                db.x("UPDATE docs SET title=?,note=?,ok=? WHERE id=?", _s(d, "title", 120), _s(d, "note", 200), 1 if d.get("ok") else 0, _i(d, "id"))
            else:
                db.x("INSERT INTO docs(project_id,title,ok,note) VALUES(?,?,?,?)", _i(d, "project_id"), _s(d, "title", 120), 1 if d.get("ok") else 0, _s(d, "note", 200))
            return {"ok": True}
        if action == "doc_toggle":
            db.x("UPDATE docs SET ok=1-ok WHERE id=?", _i(d, "id"))
            return {"ok": True}
        if action == "doc_delete":
            db.x("DELETE FROM docs WHERE id=?", _i(d, "id"))
            return {"ok": True}
        if action == "commissions_get":
            return {"rows": [dict(r) for r in db.q("SELECT * FROM commissions ORDER BY ym")], "target": int(db.get("commission_target", 900_000_000))}
        if action == "commission_save":
            ym = _s(d, "ym", 7)
            if not re.fullmatch(r"\d{4}-\d{2}", ym):
                raise ValueError("ماه را به شکل 2026-12 بنویس")
            db.x("INSERT INTO commissions(ym,label,amount) VALUES(?,?,?) ON CONFLICT(ym) DO UPDATE SET label=excluded.label, amount=excluded.amount",
                 ym, _s(d, "label", 40) or ym, _i(d, "amount"))
            return {"ok": True}
        if action == "commission_delete":
            db.x("DELETE FROM commissions WHERE ym=?", _s(d, "ym", 7))
            return {"ok": True}
        if action == "commission_target":
            db.put("commission_target", _i(d, "target"))
            return {"ok": True}
        raise ValueError("دستور نامعتبر")

    # ------------ Telegram link for colleagues ------------
    if action == "tg_code":
        code = str(random.randrange(100000, 999999))
        db.put("tglink_" + code, f"{user}|{int(time.time()) + 600}")
        return {"code": code, "bot": (db.get("tg_bot_name") or "")}
    if action == "tg_status":
        r = db.con.execute("SELECT tg_chat FROM users WHERE name=?", (user,)).fetchone()
        return {"linked": bool(r and r["tg_chat"])}
    if action == "tg_unlink":
        db.con.execute("UPDATE users SET tg_chat='' WHERE name=?", (user,))
        db.con.commit()
        return {"ok": True}

    # ------------ admin extras ------------
    if action == "audit":
        only_admin()
        rows = db.con.execute("SELECT at,user,method,args FROM audit ORDER BY id DESC LIMIT ?", (min(_i(d, "limit") or 100, 500),)).fetchall()
        return {"rows": [dict(r) for r in rows]}
    if action == "set_alias":
        only_admin()
        db.con.execute("UPDATE users SET alias=? WHERE name=?", (_s(d, "alias", 300), _s(d, "name", 40)))
        db.con.commit()
        return {"ok": True}
    from . import webapi2
    return webapi2.act(state, user, role, names, action, d)


# --------- scoped dashboard numbers for agents ---------
def agent_alerts(state, user):
    from .util import days_since
    from .db import STAGES, STALE_LISTING_DAYS, STUCK_DEAL_DAYS
    from datetime import datetime
    from .util import now
    db, names = state.db, names_of(state, user)
    out = []
    for r in db.q("SELECT * FROM properties WHERE status='active'"):
        if can("agent", names, r["agent"]) and days_since(r["updated_at"]) > STALE_LISTING_DAYS:
            out.append(("warn", f"آگهی «{r['title']}» {days_since(r['updated_at'])} روز به‌روز نشده", "قیمت و وضعیت را تأیید کنید"))
    for r in db.q("SELECT * FROM deals WHERE stage<3"):
        if can("agent", names, r["agent"]) and days_since(r["stage_since"]) > STUCK_DEAL_DAYS:
            out.append(("warn", f"معامله «{r['title']}» {days_since(r['stage_since'])} روز در «{STAGES[r['stage']]}» مانده", r["client"] or ""))
    for r in db.followups(include_done=False):
        c = _row(db, "SELECT agent FROM clients WHERE id=?", r["client_id"])
        if c and can("agent", names, c["agent"]) and datetime.fromisoformat(r["due"]) < now():
            out.append(("warn", f"پیگیری عقب‌افتاده: {r['text']}", r["client"]))
    return out


def agent_stats(state, user):
    from .util import ago
    db, names = state.db, names_of(state, user)
    props = [p for p in db.q("SELECT * FROM properties WHERE status='active'") if can("agent", names, p["agent"])]
    deals = [x for x in db.q("SELECT * FROM deals") if can("agent", names, x["agent"])]
    week = ago(7)
    return {"active": len(props), "new_week": sum(1 for p in props if (p["created_at"] or "") >= week),
            "contracts": sum(1 for x in deals if x["stage"] == 3), "viewings": sum(1 for x in deals if x["stage"] == 1),
            "commissions": [], "commission_now": 0, "commission_target": 0,
            "funnel": [sum(1 for x in deals if x["stage"] >= i) for i in range(4)]}
