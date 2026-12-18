"""Colleagues on Telegram: linking an account with a one-time code, and each agent's own morning digest.
Runs inside the bot process (own database connection)."""
import re
import time
from datetime import datetime

from .util import fa, now, days_since

HELP = ("این بات خصوصی «کلید» است.\nبرای دریافت یادآوری‌ها: در برنامه «بیشتر ← اتصال تلگرام» را بزن، کد را بگیر و اینجا بفرست:\n/link 123456")


def names_for(db, user):
    r = db.con.execute("SELECT alias FROM users WHERE name=?", (user,)).fetchone()
    al = [a.strip() for a in re.split(r"[,،\n]", (r["alias"] if r and r["alias"] else "")) if a.strip()]
    return {user, *al}


def try_link(db, text, chat_id):
    """Message from a chat that is not the owner. Returns the reply text."""
    m = re.fullmatch(r"\s*/?(?:link|start)?\s*(\d{6})\s*", text or "", re.I)
    if not m:
        try:
            from .webapi4 import public_reply
            if not db.get("tg_public_off"):
                return public_reply(db)
        except Exception:  # noqa: BLE001
            pass
        return HELP
    key = "tglink_" + m.group(1)
    v = db.get(key)
    if not v:
        return "کد درست نیست یا منقضی شده. در برنامه کد تازه بگیر."
    user, _, exp = v.partition("|")
    db.x("DELETE FROM settings WHERE k=?", key)
    if int(exp or 0) < time.time():
        return "کد منقضی شده. در برنامه کد تازه بگیر."
    db.con.execute("UPDATE users SET tg_chat=? WHERE name=?", (str(chat_id), user))
    db.con.commit()
    return f"✅ حساب «{user}» به تلگرام وصل شد. هر روز صبح پیگیری‌هایت را اینجا می‌فرستم."


AGENT_HELP = ("سلام! حساب تو وصل است ✅\n• «امروز» — پیگیری‌ها و کارهای امروزت\n"
              "هر روز صبح هم خلاصهٔ کارهایت و اعلان مشتری‌ها را همین‌جا می‌فرستم.")


def linked_reply(db, user, text):
    """A colleague whose chat is linked: only his own digest, never the owner's commands."""
    t = (text or "").strip()
    if t in ("امروز", "today", "/today", "پیگیری", "پیگیری‌ها", "کارهای امروز") or "امروز" in t:
        return digest_for(db, user) or "امروز کاری برایت ثبت نشده 🎉"
    return AGENT_HELP


def digest_for(db, user):
    names = names_for(db, user)

    def mine(a):
        return (a or "").strip() == "" or a.strip() in names
    lines = []
    due = []
    for f in db.followups(include_done=False):
        c = db.one("SELECT agent FROM clients WHERE id=?", f["client_id"])
        if c and mine(c["agent"]):
            d = datetime.fromisoformat(f["due"])
            if d.date() <= now().date():
                due.append((d, f))
    if due:
        lines.append("📞 پیگیری‌های امروز و عقب‌افتاده:")
        for d, f in sorted(due, key=lambda t: t[0])[:12]:
            late = (now().date() - d.date()).days
            lines.append(f"• {f['client']}: {f['text']}" + (f" ({fa(late)} روز تأخیر)" if late > 0 else ""))
    stuck = [x for x in db.q("SELECT * FROM deals WHERE stage<3") if mine(x["agent"]) and days_since(x["stage_since"]) > 7]
    if stuck:
        lines.append("\n⏳ معامله‌های راکد:")
        lines += [f"• {x['title']} ({fa(days_since(x['stage_since']))} روز)" for x in stuck[:6]]
    stale = [p for p in db.q("SELECT * FROM properties WHERE status='active'") if mine(p["agent"]) and days_since(p["updated_at"]) > 14]
    if stale:
        lines.append("\n🏠 ملک‌هایی که باید تأیید شوند:")
        lines += [f"• {p['title']}" for p in stale[:6]]
    try:
        from .webapi2 import visits_text
        vt = visits_text(db, names)
        if vt:
            lines.insert(0, vt + "\n")
    except Exception:  # noqa: BLE001
        pass
    try:
        from . import webapi3
        from types import SimpleNamespace
        st = SimpleNamespace(db=db)
        al = webapi3.alert_lines(st, "agent", names)
        if al:
            lines.append("\n" + "\n".join(al[:10]))
        sf = webapi3.smart_followups(st, "agent", names)
        if sf:
            lines.append("\n📵 مدتی است تماس نگرفته‌ای:\n" + "\n".join(f"• {c['name']} ({fa(c['last_days'])} روز)" for c in sf[:6]))
    except Exception:  # noqa: BLE001
        pass
    return ("☀️ صبح بخیر " + user + "\n" + "\n".join(lines)) if lines else ""


def send_digests(db, tg):
    """Once a day after 08:00 for every linked user (except the owner, who gets the full digest)."""
    t = now()
    if t.hour < 8:
        return
    for r in db.con.execute("SELECT name, tg_chat FROM users WHERE tg_chat IS NOT NULL AND tg_chat<>''").fetchall():
        key = "tg_ud_" + r["name"]
        if db.get(key) == t.date().isoformat() or str(r["tg_chat"]) == tg.chat:
            continue
        db.put(key, t.date().isoformat())
        text = digest_for(db, r["name"])
        if text:
            try:
                tg.send(text, chat=r["tg_chat"])
            except Exception:  # noqa: BLE001
                pass


def send_weekly_and_visits(db, tg):
    """Owner only: today's visits every morning, and the weekly summary on Saturday morning."""
    t = now()
    if t.hour < 8 or not tg.ready():
        return
    from .webapi2 import visits_text, week_summary
    if db.get("tg_visits_day") != t.date().isoformat():
        db.put("tg_visits_day", t.date().isoformat())
        txt = visits_text(db)
        if txt:
            tg.send(txt)
    if t.weekday() == 5 and t.hour >= 9 and db.get("tg_week_day") != t.date().isoformat():
        db.put("tg_week_day", t.date().isoformat())
        txt = week_summary(db)
        try:
            from . import webapi3
            from types import SimpleNamespace
            txt += "\n\n" + webapi3.health_line(SimpleNamespace(db=db, sessions={}))
        except Exception:  # noqa: BLE001
            pass
        tg.send(txt)
        try:
            from .webapi4 import backup_to_telegram
            backup_to_telegram(db, tg)
        except Exception:  # noqa: BLE001
            pass
