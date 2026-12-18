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
SLOW = {"backup_restore_latest", "geo_search", "prop_geo_find", "map_render", "map_city"}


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
                          "img": ph[0] if ph else 0, "vote": i["vote"], "visit": i["visit_at"], "lk": _ensure_link(db, p["id"]),
                          "map": 1 if db.get(f"mappub_{p['id']}") == "1" else 0})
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
+'<div class="r"><button class="'+(c.vote==1?'on':'')+'" onclick="vt('+c.pid+',1)">👍 می‌پسندم</button><button class="bad '+(c.vote==-1?'on':'')+'" onclick="vt('+c.pid+',-1)">👎 نمی‌پسندم</button><a class="m" href="/p/'+c.lk+'" target="_blank" style="align-self:center">جزئیات</a>'+(c.map?'<a class="m" href="/pm/'+c.lk+'" target="_blank" style="align-self:center">📍 نقشه</a>':'')+'</div>'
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
        pt = db.one("SELECT title FROM properties WHERE id=?", it["property_id"])
        if d.get("visit"):
            push(db, c["agent"] or "", "📅 درخواست بازدید", f"{c['name']} برای «{pt['title'] if pt else ''}» وقت خواست: {d.get('visit')}".replace("T", " "))
        elif d.get("vote"):
            push(db, c["agent"] or "", "👤 واکنش مشتری", f"{c['name']} «{pt['title'] if pt else ''}» را {VOTES.get(int(d['vote']), '')}")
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


# ------------------------------------------------------------ push (phone notification + Telegram)
def push(db, agent, title, body, app=0, own=1):
    try:
        db.x("INSERT INTO push_q(at,agent,title,body,app,tg,own) VALUES(?,?,?,?,?,0,?)", now().isoformat(), agent or "", title[:80], body[:400], app, own)
        db.x("DELETE FROM push_q WHERE id<(SELECT MAX(id)-500 FROM push_q)")
    except Exception:  # noqa: BLE001
        pass


def push_poll(state, since):
    """For the phone app only (checked with a secret header in the server). since<0 -> just report the newest id."""
    db = state.db
    with state.lock:
        last = db.one("SELECT COALESCE(MAX(id),0) m FROM push_q")["m"]
        if since < 0:
            return {"last": last, "rows": []}
        rows = [{"id": r["id"], "title": r["title"], "body": r["body"]} for r in db.q("SELECT * FROM push_q WHERE id>? AND app=0 ORDER BY id LIMIT 20", since)]
    return {"last": last, "rows": rows}


def flush_tg(db, tg):
    """Called by the bot loop: send waiting events to the agent's Telegram (if linked) and the owner."""
    from . import team
    rows = db.q("SELECT * FROM push_q WHERE tg=0 ORDER BY id LIMIT 20")
    for r in rows:
        db.x("UPDATE push_q SET tg=1 WHERE id=?", r["id"])
        chats = set()
        if r["agent"]:
            for u in db.q("SELECT name, tg_chat FROM users WHERE tg_chat IS NOT NULL AND tg_chat<>''"):
                if r["agent"] in team.names_for(db, u["name"]):
                    chats.add(str(u["tg_chat"]))
        if (r["own"] or not r["agent"]) and getattr(tg, "chat", ""):
            chats.add(str(tg.chat))
        for ch in chats:
            try:
                tg.send(f"{r['title']}\n{r['body']}", chat=ch)
            except Exception:  # noqa: BLE001
                pass


# ------------------------------------------------------------ follow-up agent
def _kind_label(k):
    return KINDS.get(k, "ملک")


def _draft(db, c, kind, topic, origin, role):
    from . import match
    fn = _first(c["name"])
    ag = db.get("agency_name") or ""
    if kind == "occasion":
        return f"سلام {fn} 🌿\n{topic}\nاز طرف {ag or 'ما'} برایتان آرزوی بهترین‌ها را داریم."
    best = None
    try:
        for sc, _why, p in match.props_for_client(db, c, 1):
            if sc >= 55:
                best = p
    except Exception:  # noqa: BLE001
        pass
    if best:
        link = ""
        if origin and role != "viewer":
            link = f"\nجزئیات و عکس‌ها: {origin}/p/{_ensure_link(db, best['id'])}"
        return (f"سلام {fn} 🌿\nچند وقت است خبری نشده. ملکی پیدا کردم که با نیازتان جور است:\n🏠 {best['title']}\n{_pdesc(best)}\n💰 "
                f"{money(best['price']) if best['price'] else 'توافقی'}{link}\nاگر مایل بودید برای بازدید هماهنگ کنیم.")
    if kind == "due" and topic:
        return f"سلام {fn} 🌿\nبرای پیگیری «{topic}» پیام می‌دهم. چه زمانی برای صحبت مناسب است؟"
    return (f"سلام {fn} 🌿\nهنوز دنبال {_kind_label(c['kind'])} هستید؟ اگر شرایط یا بودجه‌تان تغییر کرده بگویید تا گزینه‌های جدید را برایتان بفرستم.")


def followup_plan(state, role, names, origin="", limit=8):
    from . import webapi3 as w3
    db = state.db
    today = now().date()
    rows, seen = [], set()
    for f in db.followups(include_done=False):
        c = db.one("SELECT * FROM clients WHERE id=?", f["client_id"])
        if not c or c["blocked"] or not w.can(role, names, c["agent"]) or c["id"] in seen:
            continue
        try:
            late = (today - datetime.fromisoformat(f["due"]).date()).days
        except ValueError:
            continue
        if late < 0:
            continue
        seen.add(c["id"])
        rows.append((60 + min(late, 20), c, "due", f["id"], f"موعد پیگیری: {f['text']}", f["text"]))
    for o in w3.occasions(state, role, names):
        cid = o.get("client_id")
        c = db.one("SELECT * FROM clients WHERE id=?", cid) if cid else None
        if c and c["id"] not in seen and not c["blocked"]:
            seen.add(c["id"])
            rows.append((55, c, "occasion", 0, o["text"], o["text"]))
    for r in w3.smart_followups(state, role, names):
        if r["id"] in seen:
            continue
        c = db.one("SELECT * FROM clients WHERE id=?", r["id"])
        seen.add(r["id"])
        rows.append((30 + r["score"] // 4, c, "stale", 0, f"{fa(r['last_days'])} روز بدون تماس · {r['label']}", ""))
    rows.sort(key=lambda x: -x[0])
    out = []
    for pr, c, kind, fid, reason, topic in rows[:limit]:
        out.append({"cid": c["id"], "name": c["name"], "phone": c["phone"] or "", "kind": kind, "fid": fid, "reason": reason, "draft": _draft(db, c, kind, topic, origin, role)})
    return out


def morning_push(db, force=False):
    """Once a day after 09:00: tell the owner (and each linked colleague) how many follow-ups are ready."""
    t = datetime.now()
    if not force and (t.hour < 9 or db.get("fa_day") == t.date().isoformat()):
        return
    db.put("fa_day", t.date().isoformat())
    from types import SimpleNamespace
    from . import team
    st = SimpleNamespace(db=db, sessions={}, lock=None)
    n = len(followup_plan(st, "admin", set(), "", 30))
    if n:
        push(db, "", "🤖 پیگیری‌های امروز", f"{fa(n)} پیگیری با پیش‌نویس پیام آماده است. اپ را باز کن و «پیگیری امروز» را بزن.")
    for u in db.q("SELECT name, tg_chat FROM users WHERE tg_chat IS NOT NULL AND tg_chat<>'' AND role<>'viewer'"):
        k = len(followup_plan(st, "agent", team.names_for(db, u["name"]), "", 30))
        if k:
            push(db, u["name"], "🤖 پیگیری‌های امروز", f"{fa(k)} پیگیری برای تو آماده است. اپ را باز کن و «پیگیری امروز» را بزن.", app=1, own=0)


# ------------------------------------------------------------ restore newest healthy backup

# ------------------------------------------------------------ symbolic maps (OpenStreetMap)
def _cache_get(db, key):
    r = db.one("SELECT data FROM map_cache WHERE key=?", key)
    return json.loads(r["data"]) if r else None


def _cache_put(db, key, data):
    db.x("INSERT OR REPLACE INTO map_cache(key,data,at) VALUES(?,?,?)", key, json.dumps(data, ensure_ascii=False), now().isoformat())
    db.x("DELETE FROM map_cache WHERE key NOT IN (SELECT key FROM map_cache ORDER BY at DESC LIMIT 60)")


def _area_key(pid, radius):
    return f"p{pid}:{radius}"


def area_svg(state, pid, radius, approx):
    """Re-draw from the cache only (never goes to the network): used by public pages."""
    db = state.db
    p = db.one("SELECT * FROM properties WHERE id=?", pid)
    if not p or p["lat"] is None:
        return None
    data = _cache_get(db, _area_key(pid, radius))
    if not data:
        return None
    from . import geomap
    return geomap.render_area(data, p["lat"], p["lng"], radius, p["title"], p["area"] or "", approx=approx, seed=pid)


def public_map(state, token):
    from . import geomap  # noqa: F401
    with state.lock:
        lk = state.db.one("SELECT * FROM pub_links WHERE token=?", token)
        if not lk or state.db.get(f"mappub_{lk['property_id']}") != "1":
            return None
        pr = state.db.one("SELECT status FROM properties WHERE id=?", lk["property_id"])
        if not pr or pr["status"] != "active":
            return None
        r = area_svg(state, lk["property_id"], int(state.db.get(f"maprad_{lk['property_id']}") or 1000), True)
    return r[0] if r else None


def act_slow(state, user, role, action, d):
    import sqlite3 as _sq
    import tempfile
    from pathlib import Path
    from . import webapi2
    if action in ("geo_search", "prop_geo_find", "map_render", "map_city"):
        return _map_slow(state, user, role, action, d)
    if role != "admin":
        raise PermissionError("فقط مدیر")
    if w._s(d, "confirm") != "بازگردانی":
        raise ValueError("برای تأیید، کلمهٔ «بازگردانی» را بنویس")
    api, repo = webapi2._hub()
    names = sorted((p for p, _s in (api.list_files(repo) or []) if p.startswith("backups/kelid-")), reverse=True)
    if not names:
        raise ValueError("پشتیبانی پیدا نشد")
    import urllib.parse
    chosen = None
    tmpd = Path(tempfile.mkdtemp())
    for nm in names[:14]:
        try:
            f = tmpd / "b.db"
            r = api._open(f"{api.base}/datasets/{repo}/resolve/main/{urllib.parse.quote(nm)}")
            f.write_bytes(r.read())
            c = _sq.connect(f)
            try:
                ok = c.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
            finally:
                c.close()
            if ok:
                chosen = nm
                break
        except Exception:  # noqa: BLE001
            continue
    if not chosen:
        raise ValueError("هیچ پشتیبان سالمی پیدا نشد")
    with state.lock:
        res = webapi2.backup_restore(state, chosen)
    return {"restored": chosen, "result": res}


def _map_slow(state, user, role, action, d):
    from . import geomap
    names = w.names_of(state, user)
    db = state.db
    if role == "viewer":
        raise PermissionError("حساب «مشاهده‌گر» فقط اجازهٔ دیدن دارد")
    if action == "geo_search":
        q = w._s(d, "q", 120)
        if len(q) < 2:
            raise ValueError("نام شهر را بنویس")
        return {"rows": geomap.geocode(q)}
    if action == "prop_geo_find":
        with state.lock:
            p = w._need(w._row(db, "SELECT * FROM properties WHERE id=?", w._i(d, "property_id")))
            if not w.can(role, names, p["agent"]):
                raise PermissionError("این ملک برای تو نیست")
            city = db.get("city_name") or ""
            q = ", ".join(x for x in ((p["area"] or p["title"]), city) if x)
        rows = geomap.geocode(q, 1)
        if not rows:
            raise ValueError("این محله پیدا نشد؛ از «📍 ثبت موقعیت من» داخل خود ملک استفاده کن")
        with state.lock:
            db.x("UPDATE properties SET lat=?, lng=? WHERE id=?", rows[0]["lat"], rows[0]["lon"], p["id"])
        return {"lat": rows[0]["lat"], "lng": rows[0]["lon"], "name": rows[0]["name"]}
    if action == "map_render":
        radius = {500: 500, 1000: 1000, 2000: 2000}.get(w._i(d, "radius") or 1000, 1000)
        approx = bool(d.get("approx"))
        with state.lock:
            p = w._need(w._row(db, "SELECT * FROM properties WHERE id=?", w._i(d, "property_id")))
            if not w.can(role, names, p["agent"]):
                raise PermissionError("این ملک برای تو نیست")
            if p["lat"] is None or p["lng"] is None:
                raise ValueError("اول موقعیت ملک را ثبت کن")
            data = _cache_get(db, _area_key(p["id"], radius))
            lat, lng = p["lat"], p["lng"]
        cached = bool(data) and not d.get("refresh")
        if not cached:
            data = geomap.fetch_area(lat, lng, radius)
            with state.lock:
                _cache_put(db, _area_key(p["id"], radius), data)
        svg, pois = geomap.render_area(data, lat, lng, radius, p["title"], p["area"] or "", approx=approx, seed=p["id"])
        with state.lock:
            db.put(f"maprad_{p['id']}", str(radius))
            pub = db.get(f"mappub_{p['id']}") == "1"
            tok = db.one("SELECT token FROM pub_links WHERE property_id=?", p["id"])
        return {"svg": svg, "pois": [{"emoji": geomap.POI_KINDS[x["k"]][0], "label": geomap.POI_KINDS[x["k"]][1], "name": x["n"], "d": x["d"]} for x in pois],
                "cached": cached, "public": pub, "token": tok["token"] if tok else None}
    if action == "map_city":
        with state.lock:
            if role != "admin":
                raise PermissionError("فقط مدیر")
            lat, lon = db.get("city_lat"), db.get("city_lon")
            if not lat:
                raise ValueError("اول شهر را انتخاب کن")
            lat, lon = float(lat), float(lon)
            pins = []
            for i, p in enumerate([x for x in db.q("SELECT * FROM properties WHERE status='active' AND lat IS NOT NULL AND lng IS NOT NULL ORDER BY id")][:40], 1):
                pins.append({"n": i, "lat": p["lat"], "lon": p["lng"], "title": p["title"], "pid": p["id"]})
            data = _cache_get(db, "city")
        radius = 5000
        if not data or d.get("refresh"):
            data = geomap.fetch_city(lat, lon, radius)
            with state.lock:
                _cache_put(db, "city", data)
        svg = geomap.render_city(data, lat, lon, radius, pins, db.get("city_name") or "شهر")
        return {"svg": svg, "pins": [{"n": x["n"], "title": x["title"], "pid": x["pid"]} for x in pins]}
    raise ValueError("دستور نامعتبر")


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

    if action == "prop_geo_set":
        pid = w._i(d, "property_id")
        p = w._need(w._row(db, "SELECT * FROM properties WHERE id=?", pid))
        if not w.can(role, names, p["agent"]):
            raise PermissionError("این ملک برای تو نیست")
        la, lo = float(d["lat"]), float(d["lng"])
        if not (-90 <= la <= 90 and -180 <= lo <= 180):
            raise ValueError("مختصات درست نیست")
        db.x("UPDATE properties SET lat=?, lng=? WHERE id=?", la, lo, pid)
        return {"ok": True}
    if action == "city_get":
        return {"name": db.get("city_name") or "", "lat": db.get("city_lat") or "", "lon": db.get("city_lon") or ""}
    if action == "city_set":
        if role != "admin":
            raise PermissionError("فقط مدیر")
        db.put("city_name", w._s(d, "name", 80))
        db.put("city_lat", str(float(d["lat"])))
        db.put("city_lon", str(float(d["lon"])))
        db.x("DELETE FROM map_cache WHERE key='city'")
        return {"ok": True}
    if action == "map_public_set":
        pid = w._i(d, "property_id")
        p = w._need(w._row(db, "SELECT * FROM properties WHERE id=?", pid))
        if not w.can(role, names, p["agent"]):
            raise PermissionError("این ملک برای تو نیست")
        on = bool(d.get("on"))
        if on and not db.one("SELECT 1 FROM map_cache WHERE key LIKE ?", f"p{pid}:%"):
            raise ValueError("اول نقشهٔ ملک را یک بار بساز")
        db.put(f"mappub_{pid}", "1" if on else "0")
        return {"ok": True, "token": _ensure_link(db, pid) if on else None}
    if action == "followup_plan_list":
        return {"rows": followup_plan(state, role, names, origin)}
    if action in ("followup_sent", "followup_snooze"):
        c = client(w._i(d, "client_id"))
        fid = w._i(d, "fid") if d.get("fid") else 0
        if fid:
            fr = w._need(w._row(db, "SELECT * FROM followups WHERE id=? AND client_id=?", fid, c["id"]))
        if action == "followup_snooze":
            days = max(1, min(60, w._i(d, "days") or 3))
            if fid:
                db.x("UPDATE followups SET due=? WHERE client_id=? AND done=0 AND due<=?", (now() + timedelta(days=days)).isoformat(), c["id"], now().date().isoformat() + "T23:59:59")
            else:
                db.add_followup(c["id"], "پیگیری (به تعویق افتاد)", days)
            return {"ok": True}
        stamp = time.strftime("%Y-%m-%d")
        note = ((c["note"] + "\n") if c["note"] else "") + f"تماس {stamp} ({user}): پیام واتس‌اپ پیگیری ارسال شد"
        db.x("UPDATE clients SET note=? WHERE id=?", note, c["id"])
        if fid:
            db.x("UPDATE followups SET done=1 WHERE client_id=? AND done=0 AND due<=?", c["id"], now().date().isoformat() + "T23:59:59")
        if w._s(d, "kind") != "occasion":
            db.add_followup(c["id"], "پیگیری بعد از پیام", 7)
        return {"ok": True}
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
    from . import webapi6
    return webapi6.act(state, user, role, names, action, d)
