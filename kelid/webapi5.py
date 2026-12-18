"""Batch 5: match center (client<->property with reasons + ready WhatsApp text), personal client page /c/<token>
(like / dislike / visit request), deal progress page /d/<token> for the client."""
import html as _html
import json
import re
import secrets
import time
from datetime import datetime, timedelta

from .util import ascii_digits, fa, money, now
from . import webapi as w
from .db import KINDS, STAGES

VOTES = {1: "پسندید", -1: "نپسندید"}


def _e(x):
    return _html.escape(str(x or ""))


def _ensure_link(db, pid):
    r = db.one("SELECT token FROM pub_links WHERE property_id=?", pid)
    if r:
        return r["token"]
    tok = secrets.token_urlsafe(9)
    db.x("INSERT INTO pub_links(token,property_id,created) VALUES(?,?,?)", tok, pid, now().isoformat())
    return tok


def _first(name):
    return (name or "").strip().split(" ")[0] or "دوست عزیز"


def _pdesc(p):
    bits = [KINDS.get(p["kind"], ""), p["area"] or "", f"{fa(int(p['m2']))} متر" if p["m2"] else ""]
    return " · ".join(b for b in bits if b)


# ------------------------------------------------------------ match center
def match_pairs(state, role, names, origin="", limit=30):
    from . import match
    db = state.db
    skip = {(r["client_id"], r["property_id"]) for r in db.q("SELECT * FROM match_skip")}
    rejected = {(r["client_id"], r["property_id"]) for r in db.q("SELECT c.client_id, i.property_id FROM cp_items i JOIN cpages c ON c.token=i.token WHERE i.vote=-1")}
    visited = {(r["client_id"], r["property_id"]) for r in db.q("SELECT client_id, property_id FROM visits WHERE client_id IS NOT NULL AND property_id IS NOT NULL")}
    out = []
    for c in db.clients():
        if c["blocked"] or not w.can(role, names, c["agent"]):
            continue
        for sc, why, p in match.props_for_client(db, c, 3):
            if sc < 55 or (c["id"], p["id"]) in skip | rejected | visited:
                continue
            out.append({"cid": c["id"], "cname": c["name"], "phone": c["phone"] or "", "pid": p["id"], "ptitle": p["title"], "pdesc": _pdesc(p),
                        "price": money(p["price"]) if p["price"] else "توافقی", "score": sc, "why": why, "_p": p, "_c": c})
    out.sort(key=lambda x: -x["score"])
    out = out[:limit]
    for x in out:
        p, c = x.pop("_p"), x.pop("_c")
        link = ""
        if role != "viewer":
            link = f"{origin.rstrip('/')}/p/{_ensure_link(db, p['id'])}" if origin else ""
        x["msg"] = (f"سلام {_first(c['name'])} 🌿\nملکی پیدا کردم که با نیازتان جور است:\n🏠 {p['title']}\n{_pdesc(p)}\n💰 {x['price']}"
                    + (f"\nجزئیات و عکس‌ها: {link}" if link else "") + "\nاگر مایل بودید برای بازدید هماهنگ کنیم.")
    return out


# ------------------------------------------------------------ client page
def _cp_items(db, token):
    rows = []
    for i in db.q("SELECT * FROM cp_items WHERE token=? ORDER BY id", token):
        p = db.one("SELECT * FROM properties WHERE id=?", i["property_id"])
        if p:
            rows.append((i, p))
    return rows


def cpage_page(state, token, origin=""):
    db = state.db
    with state.lock:
        pg = db.one("SELECT * FROM cpages WHERE token=?", token)
        if not pg:
            return None
        c = db.one("SELECT * FROM clients WHERE id=?", pg["client_id"])
        if not c:
            return None
        agency, phone = db.get("agency_name") or "املاک", re.sub(r"\D", "", db.get("agency_phone") or "")
        cards = []
        for i, p in _cp_items(db, token):
            if p["status"] != "active":
                continue
            ph = [r["id"] for r in db.pfiles(p["id"]) if r["kind"] == "image"]
            cards.append({"pid": p["id"], "t": p["title"], "d": _pdesc(p), "pm": money(p["price"]) if p["price"] else "توافقی",
                          "img": ph[0] if ph else 0, "vote": i["vote"], "visit": i["visit_at"], "lk": _ensure_link(db, p["id"])})
    data = json.dumps({"cards": cards, "token": token}, ensure_ascii=True).replace("</", "<\\/")
    return f"""<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{_e(agency)}</title>
<style>@font-face{{font-family:V;src:url(/font.ttf)}}body{{font-family:V,Tahoma;margin:0;background:#f4f6f7;color:#14212B}}header{{background:#0f5c4d;color:#fff;padding:18px;text-align:center}}
.w{{max-width:640px;margin:auto;padding:12px}}.c{{background:#fff;border-radius:14px;overflow:hidden;margin-bottom:14px;box-shadow:0 1px 4px #0001}}.c img{{width:100%;height:200px;object-fit:cover;background:#dde}}
.c .b{{padding:12px}}.m{{color:#667;font-size:13px}}.p{{color:#0f5c4d;font-weight:700;font-size:18px}}button{{font:inherit;border:1px solid #ccd;background:#fff;border-radius:10px;padding:9px 14px;cursor:pointer}}
button.on{{background:#0f5c4d;color:#fff;border-color:#0f5c4d}}button.bad.on{{background:#b3261e;border-color:#b3261e}}.r{{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap}}input{{font:inherit;padding:8px;border:1px solid #ccd;border-radius:10px}}
a.t{{display:block;text-align:center;background:#0f5c4d;color:#fff;padding:12px;border-radius:12px;text-decoration:none;margin:10px 0}}.ok{{color:#0f5c4d;font-size:13px;margin-top:6px}}</style></head><body>
<header><h2 style="margin:0">{_e(agency)}</h2><div style="opacity:.85;font-size:14px">ملک‌های پیشنهادی برای {_e(_first(c['name']))}</div></header><div class="w">
{('<a class="t" href="tel:' + phone + '">📞 تماس با مشاور</a>') if phone else ''}<div id="g"></div></div>
<script>const D={data};
function esc(s){{return String(s).replace(/[&<>"]/g,c=>({{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}}[c]))}}
async function send(pid,body){{const r=await fetch('/c/'+D.token,{{method:'POST',headers:{{'Content-Type':'application/json'}},body:JSON.stringify(Object.assign({{pid}},body))}});const j=await r.json();if(!r.ok)throw new Error(j.error||'خطا');return j}}
function draw(){{document.getElementById('g').innerHTML=D.cards.map(c=>'<div class="c">'+(c.img?'<img loading="lazy" src="/cph/'+D.token+'/'+c.img+'">':'')+'<div class="b"><b>'+esc(c.t)+'</b><div class="m">'+esc(c.d)+'</div><div class="p">'+esc(c.pm)+'</div>'
+'<div class="r"><button class="'+(c.vote==1?'on':'')+'" onclick="vt('+c.pid+',1)">👍 می‌پسندم</button><button class="bad '+(c.vote==-1?'on':'')+'" onclick="vt('+c.pid+',-1)">👎 نمی‌پسندم</button><a class="m" href="/p/'+c.lk+'" target="_blank" style="align-self:center">جزئیات</a></div>'
+'<div class="r"><input type="datetime-local" id="v'+c.pid+'"><button onclick="vs('+c.pid+')">📅 درخواست بازدید</button></div><div class="ok" id="o'+c.pid+'">'+(c.visit?'درخواست بازدید شما ثبت شده: '+esc(c.visit.replace('T',' '))+' (منتظر تأیید مشاور)':'')+'</div></div></div>').join('')||'<p class="m">فعلاً ملکی نیست.</p>'}}
async function vt(pid,v){{const c=D.cards.find(x=>x.pid==pid);const nv=c.vote==v?0:v;try{{await send(pid,{{vote:nv}});c.vote=nv;draw()}}catch(e){{alert(e.message)}}}}
async function vs(pid){{const el=document.getElementById('v'+pid);if(!el.value){{alert('تاریخ و ساعت را انتخاب کنید');return}}try{{await send(pid,{{visit:el.value}});const c=D.cards.find(x=>x.pid==pid);c.visit=el.value;draw()}}catch(e){{alert(e.message)}}}}
draw();</script></body></html>"""


def cpage_photo(state, token, fid):
    from pathlib import Path
    with state.lock:
        f = w._row(state.db, "SELECT * FROM property_files WHERE id=? AND kind='image'", fid)
        ok = f and state.db.one("SELECT 1 FROM cp_items WHERE token=? AND property_id=?", token, f["property_id"])
    if not ok:
        return None
    path = Path(f["path"])
    return path if path.is_file() else None


def cpage_vote(state, token, d, ip):
    hits = getattr(state, "cp_hits", None)
    if hits is None:
        hits = state.cp_hits = {}
    recent = [t for t in hits.get(ip, []) if time.time() - t < 3600]
    if len(recent) >= 60:
        raise ValueError("تعداد درخواست زیاد است؛ کمی بعد دوباره امتحان کنید")
    hits[ip] = recent + [time.time()]
    db = state.db
    with state.lock:
        pg = w._need(w._row(db, "SELECT * FROM cpages WHERE token=?", token), "این صفحه فعال نیست")
        c = w._need(w._row(db, "SELECT * FROM clients WHERE id=?", pg["client_id"]))
        it = w._need(w._row(db, "SELECT * FROM cp_items WHERE token=? AND property_id=?", token, w._i(d, "pid")))
        if "vote" in d:
            v = w._i(d, "vote")
            if v not in (-1, 0, 1):
                raise ValueError("نامعتبر")
            db.x("UPDATE cp_items SET vote=?, seen=0, at=? WHERE id=?", v, now().isoformat(), it["id"])
        if d.get("visit"):
            at = w._s(d, "visit", 20).replace(" ", "T")[:16]
            try:
                dt = datetime.fromisoformat(at)
            except ValueError:
                raise ValueError("تاریخ و ساعت درست نیست")
            if dt < datetime.now() - timedelta(hours=1) or dt > datetime.now() + timedelta(days=90):
                raise ValueError("تاریخ بازدید باید در ۹۰ روز آینده باشد")
            note = "درخواست مشتری از صفحهٔ اختصاصی — منتظر تأیید"
            if it["visit_id"] and db.one("SELECT 1 FROM visits WHERE id=? AND done=0", it["visit_id"]):
                db.x("UPDATE visits SET at=? WHERE id=?", at, it["visit_id"])
                vid = it["visit_id"]
            else:
                vid = db.x("INSERT INTO visits(property_id,client_id,at,note,agent,done) VALUES(?,?,?,?,?,0)", it["property_id"], c["id"], at, note, c["agent"] or "")
            db.x("UPDATE cp_items SET visit_at=?, visit_id=?, seen=0, at=? WHERE id=?", at, vid, now().isoformat(), it["id"])
        db.con.execute("INSERT INTO audit(at,user,method,args) VALUES(datetime('now'),?,?,?)", ("صفحهٔ مشتری", "cpage", c["name"][:40]))
        db.con.commit()
    return {"ok": True}


def feedback_alerts(state, role, names):
    db = state.db
    out = []
    for r in db.q("SELECT i.*, c.name cn, c.agent ca, p.title pt FROM cp_items i JOIN cpages g ON g.token=i.token JOIN clients c ON c.id=g.client_id "
                  "JOIN properties p ON p.id=i.property_id WHERE i.seen=0 AND (i.vote<>0 OR i.visit_at<>'')"):
        if not w.can(role, names, r["ca"]):
            continue
        if r["visit_at"]:
            out.append(f"📅 {r['cn']} درخواست بازدید «{r['pt']}» را داد ({r['visit_at'].replace('T', ' ')})")
        if r["vote"]:
            out.append(f"👤 {r['cn']} «{r['pt']}» را {VOTES[r['vote']]}")
    return out


# ------------------------------------------------------------ deal page
def deal_page(state, token):
    db = state.db
    with state.lock:
        lk = db.one("SELECT * FROM deal_tok WHERE token=?", token)
        d = db.one("SELECT * FROM deals WHERE id=?", lk["deal_id"]) if lk else None
        if not d:
            return None
        steps = db.q("SELECT * FROM deal_steps WHERE deal_id=? ORDER BY ord,id", d["id"])
        pays = db.q("SELECT * FROM deal_pay WHERE deal_id=? ORDER BY due,id", d["id"])
        ndocs = db.one("SELECT COUNT(*) c FROM deal_docs WHERE deal_id=?", d["id"])["c"]
        agency, phone = db.get("agency_name") or "املاک", re.sub(r"\D", "", db.get("agency_phone") or "")
        agent = d["agent"] or ""
    st = d["stage"] if isinstance(d["stage"], int) else 0
    bar = "".join(f'<div class="s {"on" if i <= st else ""}"><i>{"✓" if i < st else fa(i + 1)}</i><span>{_e(n)}</span></div>' for i, n in enumerate(STAGES))
    chk = "".join(f'<li class="{"ok" if s["done"] else ""}">{"✅" if s["done"] else "⬜"} {_e(s["label"])}</li>' for s in steps) or '<li class="m">مرحله‌ای ثبت نشده</li>'
    pr = "".join(f'<tr><td>{_e(p["label"])}</td><td>{money(p["amount"])}</td><td>{_e(p["due"] or "—")}</td><td>{"✅ پرداخت شد" if p["paid"] else "⏳ در انتظار"}</td></tr>' for p in pays)
    done = sum(1 for s in steps if s["done"])
    pct = int(100 * done / len(steps)) if steps else int(100 * st / max(1, len(STAGES) - 1))
    return f"""<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>پیگیری معامله</title>
<style>@font-face{{font-family:V;src:url(/font.ttf)}}body{{font-family:V,Tahoma;margin:0;background:#f4f6f7;color:#14212B}}header{{background:#0f5c4d;color:#fff;padding:18px;text-align:center}}
.w{{max-width:640px;margin:auto;padding:12px}}.c{{background:#fff;border-radius:14px;padding:14px;margin-bottom:12px;box-shadow:0 1px 4px #0001}}.m{{color:#667;font-size:13px}}
.bar{{display:flex;justify-content:space-between;margin:10px 0}}.s{{flex:1;text-align:center;font-size:12px;color:#99a}}.s i{{display:block;margin:0 auto 4px;width:28px;height:28px;border-radius:50%;background:#dde;line-height:28px;font-style:normal}}
.s.on{{color:#0f5c4d;font-weight:700}}.s.on i{{background:#0f5c4d;color:#fff}}ul{{list-style:none;padding:0;margin:0}}li{{padding:6px 0;border-bottom:1px solid #eee}}li.ok{{color:#0f5c4d}}
table{{width:100%;border-collapse:collapse;font-size:14px}}td{{padding:6px 4px;border-bottom:1px solid #eee}}.pg{{height:10px;background:#dde;border-radius:6px;overflow:hidden}}.pg div{{height:100%;background:#0f5c4d;width:{pct}%}}
a.t{{display:block;text-align:center;background:#0f5c4d;color:#fff;padding:12px;border-radius:12px;text-decoration:none}}</style></head><body>
<header><h2 style="margin:0">{_e(agency)}</h2><div style="opacity:.85;font-size:14px">پیگیری وضعیت معامله</div></header><div class="w">
<div class="c"><b>{_e(d['title'])}</b><div class="m">مشاور: {_e(agent) or '—'}</div><div class="bar">{bar}</div><div class="pg"><div></div></div><div class="m" style="margin-top:4px">پیشرفت: {fa(pct)}٪</div></div>
<div class="c"><b>مراحل و مدارک</b><ul>{chk}</ul>{('<div class="m" style="margin-top:8px">📎 ' + fa(ndocs) + ' مدرک در پرونده ثبت شده است</div>') if ndocs else ''}</div>
{('<div class="c"><b>پرداخت‌ها</b><table>' + pr + '</table></div>') if pr else ''}
{('<a class="t" href="tel:' + phone + '">📞 تماس با مشاور</a>') if phone else ''}</div></body></html>"""


# ------------------------------------------------------------ dispatcher
def act(state, user, role, names, action, d):
    db = state.db
    origin = w._s(d, "origin", 200).rstrip("/")

    def client(cid):
        c = w._need(w._row(db, "SELECT * FROM clients WHERE id=?", cid))
        if not w.can(role, names, c["agent"]):
            raise PermissionError("این مشتری برای تو نیست")
        return c

    def deal(did):
        x = w._need(w._row(db, "SELECT * FROM deals WHERE id=?", did))
        if not w.can(role, names, x["agent"]):
            raise PermissionError("این معامله برای تو نیست")
        return x

    if action == "match_center_list":
        return {"rows": match_pairs(state, role, names, origin)}
    if action == "match_skip":
        client(w._i(d, "client_id"))
        db.x("INSERT OR IGNORE INTO match_skip(client_id,property_id) VALUES(?,?)", w._i(d, "client_id"), w._i(d, "property_id"))
        return {"ok": True}
    if action == "cpage_get":
        c = client(w._i(d, "client_id"))
        pg = w._row(db, "SELECT * FROM cpages WHERE client_id=?", c["id"])
        items = []
        if pg:
            for i, p in _cp_items(db, pg["token"]):
                items.append({"pid": p["id"], "title": p["title"], "vote": i["vote"], "visit_at": i["visit_at"], "unseen": 1 - i["seen"]})
        from . import match
        sug = [{"pid": p["id"], "title": p["title"], "score": sc} for sc, _w, p in match.props_for_client(db, c, 8)]
        return {"token": pg["token"] if pg else None, "items": items, "suggest": sug, "client": c["name"], "phone": c["phone"] or ""}
    if action == "cpage_create":
        c = client(w._i(d, "client_id"))
        ids = [int(x) for x in (d.get("property_ids") or [])][:20]
        if not ids:
            raise ValueError("حداقل یک ملک انتخاب کن")
        for pid in ids:
            p = w._need(w._row(db, "SELECT agent FROM properties WHERE id=?", pid))
            if not w.can(role, names, p["agent"]):
                raise PermissionError("یکی از ملک‌ها برای تو نیست")
        pg = w._row(db, "SELECT * FROM cpages WHERE client_id=?", c["id"])
        tok = pg["token"] if pg else secrets.token_urlsafe(9)
        if not pg:
            db.x("INSERT INTO cpages(token,client_id,created) VALUES(?,?,?)", tok, c["id"], now().isoformat())
        have = {r["property_id"] for r in db.q("SELECT property_id FROM cp_items WHERE token=?", tok)}
        for pid in ids:
            if pid not in have:
                db.x("INSERT INTO cp_items(token,property_id) VALUES(?,?)", tok, pid)
        for pid in have - set(ids):
            db.x("DELETE FROM cp_items WHERE token=? AND property_id=?", tok, pid)
        return {"token": tok, "url": f"{origin}/c/{tok}" if origin else f"/c/{tok}"}
    if action == "cpage_seen":
        c = client(w._i(d, "client_id"))
        pg = w._row(db, "SELECT token FROM cpages WHERE client_id=?", c["id"])
        if pg:
            db.x("UPDATE cp_items SET seen=1 WHERE token=?", pg["token"])
        return {"ok": True}
    if action == "cpage_off":
        c = client(w._i(d, "client_id"))
        pg = w._row(db, "SELECT token FROM cpages WHERE client_id=?", c["id"])
        if pg:
            db.x("DELETE FROM cp_items WHERE token=?", pg["token"])
            db.x("DELETE FROM cpages WHERE token=?", pg["token"])
        return {"ok": True}
    if action == "dealtrack_get":
        x = deal(w._i(d, "deal_id"))
        r = w._row(db, "SELECT token FROM deal_tok WHERE deal_id=?", x["id"])
        return {"token": r["token"] if r else None}
    if action == "dealtrack_link":
        x = deal(w._i(d, "deal_id"))
        r = w._row(db, "SELECT token FROM deal_tok WHERE deal_id=?", x["id"])
        tok = r["token"] if r else secrets.token_urlsafe(9)
        if not r:
            db.x("INSERT INTO deal_tok(token,deal_id,created) VALUES(?,?,?)", tok, x["id"], now().isoformat())
        return {"token": tok, "url": f"{origin}/d/{tok}" if origin else f"/d/{tok}"}
    if action == "dealtrack_off":
        x = deal(w._i(d, "deal_id"))
        db.x("DELETE FROM deal_tok WHERE deal_id=?", x["id"])
        return {"ok": True}
    raise ValueError("دستور نامعتبر")
