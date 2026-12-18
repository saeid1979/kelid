"""Telegram link: reminders and drafts are sent to the owner's own Telegram chat via his own bot."""
import json
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta

from .ai import AIError
import threading
import time

from .util import now, jalali_long, fa, money, days_since, ascii_digits, normalize_text
from .db import KINDS, CLIENT_KINDS, STAGES
from .match import props_for_client, clients_for_property


class Telegram:
    def __init__(self, db):
        self.db = db
        self.reload()

    def reload(self):
        """Read settings on the UI thread only."""
        self._token = (self.db.get("tg_token") or "").strip()
        self._chat = (self.db.get("tg_chat") or "").strip()

    @property
    def token(self):
        return self._token

    @property
    def chat(self):
        return self._chat

    def ready(self):
        return bool(self._token and self._chat)

    def _call(self, method, params=None, token=None):
        token = token or self._token
        if not token:
            raise AIError("توکن بات ثبت نشده است")
        data = urllib.parse.urlencode(params or {}).encode("utf-8")
        req = urllib.request.Request(f"https://api.telegram.org/bot{token}/{method}", data=data,
                                     headers={"User-Agent": "kelid/1.0"})
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                out = json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            if e.code in (401, 404):
                raise AIError("توکن بات درست نیست")
            raise AIError(f"خطای تلگرام ({e.code})")
        except Exception as e:  # noqa: BLE001
            raise AIError(f"اتصال به تلگرام برقرار نشد: {e}")
        if not out.get("ok"):
            raise AIError(out.get("description", "خطای تلگرام"))
        return out["result"]

    def send(self, text, chat=None):
        if not (chat or self._chat):
            raise AIError("شناسهٔ گفتگو ثبت نشده است؛ اول به بات یک پیام بده و «پیدا کردن خودکار» را بزن")
        text = text.strip() or "—"
        for i in range(0, len(text), 4000):
            self._call("sendMessage", {"chat_id": chat or self._chat, "text": text[i:i + 4000]})
        return True

    def download(self, file_id):
        """Returns (bytes, remote_path) of a file sent to the bot."""
        info = self._call("getFile", {"file_id": file_id})
        url = f"https://api.telegram.org/file/bot{self._token}/{info['file_path']}"
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "kelid/1.0"}), timeout=60) as r:
            return r.read(), info["file_path"]

    def send_document(self, path, caption="", chat=None):
        import uuid, mimetypes
        from pathlib import Path
        path = Path(path)
        b = uuid.uuid4().hex
        parts = [("chat_id", chat or self._chat), ("caption", caption)]
        body = b"".join(f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in parts)
        body += (f'--{b}\r\nContent-Disposition: form-data; name="document"; filename="{path.name}"\r\n'
                 f'Content-Type: {mimetypes.guess_type(path.name)[0] or "application/octet-stream"}\r\n\r\n').encode()
        body += path.read_bytes() + f"\r\n--{b}--\r\n".encode()
        req = urllib.request.Request(f"https://api.telegram.org/bot{self._token}/sendDocument", data=body,
                                     headers={"Content-Type": f"multipart/form-data; boundary={b}", "User-Agent": "kelid/1.0"})
        try:
            with urllib.request.urlopen(req, timeout=90) as r:
                return json.loads(r.read().decode())["ok"]
        except Exception as e:  # noqa: BLE001
            raise AIError(f"ارسال فایل نشد: {e}")

    def send_photo(self, data, caption="", chat=None):
        import uuid
        b = uuid.uuid4().hex
        parts = [("chat_id", chat or self._chat), ("caption", caption[:1000])]
        body = b"".join(f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in parts)
        body += (f'--{b}\r\nContent-Disposition: form-data; name="photo"; filename="post.jpg"\r\n'
                 f'Content-Type: image/jpeg\r\n\r\n').encode() + data + f"\r\n--{b}--\r\n".encode()
        req = urllib.request.Request(f"https://api.telegram.org/bot{self._token}/sendPhoto", data=body,
                                     headers={"Content-Type": f"multipart/form-data; boundary={b}", "User-Agent": "kelid/1.0"})
        try:
            with urllib.request.urlopen(req, timeout=90) as r:
                return json.loads(r.read().decode())["ok"]
        except Exception as e:  # noqa: BLE001
            raise AIError(f"ارسال تصویر نشد: {e}")

    def updates(self, offset, timeout=25):
        return self._call("getUpdates", {"offset": offset, "timeout": timeout, "allowed_updates": json.dumps(["message"])})

    def find_chat(self, token=None):
        """Latest chat that wrote to the bot."""
        res = self._call("getUpdates", {"limit": 20}, token=token)
        for u in reversed(res):
            m = u.get("message") or u.get("edited_message") or {}
            if m.get("chat", {}).get("id"):
                c = m["chat"]
                return str(c["id"]), (c.get("first_name") or c.get("title") or "")
        raise AIError("پیامی پیدا نشد. در تلگرام به بات خودت یک پیام (مثلاً /start) بفرست و دوباره تلاش کن")



def _priority(db, limit=3):
    """Open follow-ups ordered by how close the client's deal is to a contract, then by lateness."""
    best = {}
    for d in db.q("SELECT client_id, MAX(stage) s FROM deals GROUP BY client_id"):
        best[d["client_id"]] = d["s"]
    t = now()
    rows = []
    for f in db.followups(include_done=False):
        due = datetime.fromisoformat(f["due"])
        if due.date() <= t.date():
            rows.append((best.get(f["client_id"], -1), (t.date() - due.date()).days, f))
    rows.sort(key=lambda r: (-r[0], -r[1]))
    return [r[2] for r in rows[:limit]]


def build_digest(db, since=None):
    """Morning briefing: priorities, today's and overdue follow-ups, new listings that fit a client."""
    t = now()
    late, today = [], []
    for f in db.followups(include_done=False):
        due = datetime.fromisoformat(f["due"])
        if due.date() < t.date():
            late.append(f)
        elif due.date() == t.date():
            today.append(f)
    since = since or (t.replace(hour=0, minute=0, second=0, microsecond=0).isoformat())
    fresh = []
    for p in db.properties():
        if p["created_at"] and p["created_at"] >= since:
            for sc, why, c in clients_for_property(db, p, 2):
                if sc >= 50:
                    fresh.append((sc, p, c))
    if not (late or today or fresh):
        return None
    out = [f"☀️ کلید · {jalali_long(t)}"]
    pr = _priority(db)
    if pr:
        out.append("\n🎯 اول به این‌ها زنگ بزن:")
        out += [f"• {f['client']}: {f['text']}" for f in pr]
    if late:
        out.append(f"\n⚠️ عقب‌افتاده ({fa(len(late))}):")
        out += [f"• {f['client']}: {f['text']} (#{f['id']})" for f in late]
    if today:
        out.append(f"\n📞 امروز ({fa(len(today))}):")
        out += [f"• {f['client']}: {f['text']} (#{f['id']})" for f in today]
    if fresh:
        out.append("\n🏠 ملک تازه که به مشتری می‌خورد:")
        out += [f"• {p['title']} ← {c['name']} ({fa(sc)}٪)" for sc, p, c in fresh[:6]]
        out.append("برای نوشتن پیام: /پیام نام‌مشتری")
    out.append("\nراهنما: /کمک")
    return "\n".join(out)


# ---------------- two-way bot ----------------
HELP = ("دستورها (با یا بدون /):\n"
        "• امروز — پیگیری‌های امروز و عقب‌افتاده\n"
        "• مشتری حسین — پروندهٔ مشتری\n"
        "• ملک نخل — جستجوی ملک\n"
        "• پیگیری حسین فردا تماس برای بازدید — ثبت پیگیری (امروز/فردا/پس‌فردا یا تعداد روز)\n"
        "• انجام 12 — انجام‌شدن پیگیری شمارهٔ ۱۲\n"
        "• پیشنهاد — ملک‌های مناسب هر مشتری\n"
        "• پیام حسین — پیش‌نویس پیام برای مشتری\n"
        "• پیام صوتی بفرست: «فردا به آقای رضایی زنگ بزنم» — فهمیده و بعد از تأیید تو اجرا می‌شود\n"
        "• عکس یا PDF آگهی را بفرست — ملک خودکار ثبت می‌شود\n"
        "• جمله‌های معمولی هم می‌فهمم، بدون نیاز به هوش مصنوعی: «کارهای امروز چیه؟»، «فردا به حسین زنگ بزنم»، "
        "متن آگهی (متراژ + قیمت) → ثبت ملک\n"
        "• بعد از هر تماس: «با حسین صحبت کردم، بودجه‌اش ۱۴ میلیارد شد، پس‌فردا بازدید» — یادداشت و پیگیری خودکار\n"
        "• خریداران — فهرست مشتریانی که می‌خواهند بخرند (مستاجران هم همین‌طور)\n"
        "• پست 5 — تصویر JPG آمادهٔ پست (مشخصات روی عکس) + متن تبلیغاتی ملک ۵، برای سایت و شبکه‌های اجتماعی\n"
        "• کارت 5 — کارت معرفی PDF ملک شمارهٔ ۵ (با عکس‌ها). عکس بفرست با کپشن «عکس ملک 5» تا به آن اضافه شود\n"
        "• گزارش — خلاصهٔ ۳۰ روز اخیر\n"
        "• ثبت ملک فروش آپارتمان ۹۰ متر منطقه ۳ بلوار نخل ۸ میلیارد — ثبت ملک از متن\n"
        "• ثبت مشتری حسین مرادی 09121234567 خرید ۱۰ میلیارد نخل — ثبت مشتری")
DAYS = {"امروز": 0, "فردا": 1, "پس‌فردا": 2, "پسفردا": 2}


def _find_clients(db, name):
    n = normalize_text(name)
    return [c for c in db.clients() if n and n in normalize_text(c["name"])]


def _pick(db, name):
    found = _find_clients(db, name)
    if not found:
        return None, f"مشتری‌ای با «{name}» پیدا نشد."
    if len(found) > 1:
        return None, "چند مشتری پیدا شد؛ دقیق‌تر بنویس:\n" + "\n".join("• " + c["name"] for c in found[:8])
    return found[0], None


def save_listing(db, d, fallback_title="", photo=None):
    if not (d["m2"] or d["price"] or d["address"]):
        return "اطلاعات کافی پیدا نکردم؛ متراژ، قیمت یا آدرس باید در آگهی باشد."
    dup = db.find_duplicates(d["address"], d["m2"], d["floor"], d["plate"])
    if not dup and d["m2"] and d["price"]:  # same size and price, wording of the address may differ
        dup = [r for r in db.q("SELECT * FROM properties WHERE status='active' AND kind=?", d["kind"])
               if int(r["m2"] or 0) == int(d["m2"]) and r["price"] == d["price"]]
    if dup:
        r = dup[0]
        return f"⚠️ این ملک احتمالاً قبلاً ثبت شده (#{r['id']}): {r['title']}\nدوباره ثبت نشد."
    pid = db.add_property(d["title"] or fallback_title[:40] or "ملک جدید", d["kind"], d["area"], d["m2"], d["price"],
                          d["agent"], d["address"], d["floor"], d["plate"])
    from .alerts import skip
    skip(db, "p", pid)
    if photo:
        try:
            from . import files
            files.add_bytes(db, pid, photo)
        except Exception:  # noqa: BLE001
            pass
    hits = [c["name"] for sc, _, c in clients_for_property(db, db.one("SELECT * FROM properties WHERE id=?", pid), 3) if sc >= 50]
    out = f"✅ ملک ثبت شد (#{pid}): {d['title']}\n{KINDS[d['kind']]} · {fa(int(d['m2']))} متر · {money(d['price'])}"
    return out + ("\n🎯 مناسب: " + "، ".join(hits) if hits else "")


def call_log(db, ai, text):
    """After a phone call: «با حسین صحبت کردم، ۱۴ میلیارد بودجه داره، پس‌فردا بازدید» ->
    note on the client, budget updated if said, follow-up created if a time was mentioned."""
    from .nlu import _client_in, _day
    hit = _client_in(db, text)
    if not hit:
        return "نام مشتری را در جمله نیافتم. مثلاً: تماس حسین ۱۴ میلیارد بودجه داره، پس‌فردا بازدید"
    c = hit[0]
    summary, budget, days, ftext = text.strip(), 0, None, ""
    if ai and ai.online():
        try:
            system = ("جملهٔ یک بنگاه‌دار دربارهٔ تماسش با مشتری است. فقط یک JSON بده با کلیدها: summary (خلاصهٔ کوتاه فارسی از نتیجهٔ تماس), "
                      "budget (بودجهٔ جدید به تومان اگر گفته شد وگرنه 0؛ «۱۴ میلیارد» یعنی 14000000000), followup_days (چند روز دیگر باید پیگیری شود؛ "
                      "امروز 0، فردا 1، پس‌فردا 2؛ اگر زمانی نگفت -1), followup_text (متن کوتاه پیگیری یا خالی). چیزی از خودت اضافه نکن.")
            data = json.loads(ai.chat(system, text, json_mode=True, temperature=0))
            summary = str(data.get("summary") or summary).strip()
            budget = int(float(data.get("budget") or 0))
            fd = int(float(data.get("followup_days", -1)))
            days = fd if fd >= 0 else None
            ftext = str(data.get("followup_text") or "").strip()
        except Exception:  # noqa: BLE001
            pass
    if days is None and not (ai and ai.online()):
        w, canon = _day(text)
        if w:
            days = {"امروز": 0, "فردا": 1, "پس‌فردا": 2}.get(canon) if not canon.isdigit() else int(canon)
        from .ai import parse_listing_offline
        budget = parse_listing_offline(text)["price"] or 0
    stamp = jalali_long(now())
    note = ((c["note"] or "") + f"\n📞 {stamp}: {summary}").strip()
    db.x("UPDATE clients SET note=? WHERE id=?", note, c["id"])
    out = [f"✅ ثبت شد برای {c['name']}", f"📝 {summary}"]
    if budget and budget != c["budget"]:
        db.x("UPDATE clients SET budget=? WHERE id=?", budget, c["id"])
        out.append(f"💰 بودجه به‌روز شد: {money(budget)}")
    if days is not None:
        fid = db.add_followup(c["id"], ftext or "پیگیری بعد از تماس", days)
        out.append(f"⏰ پیگیری (#{fid}): {ftext or 'پیگیری بعد از تماس'} — {jalali_long(now() + timedelta(days=days))}")
    return "\n".join(out)


def send_post(db, tg, ai, pid):
    """«پست 5» -> social-media picture (JPG) + caption of property 5."""
    if not tg:
        return "فرستادن تصویر فقط از خود ربات ممکن است."
    if not db.one("SELECT id FROM properties WHERE id=?", pid):
        return f"ملکی با شمارهٔ {fa(pid)} نیست."
    from . import post
    tg.send_photo(post.jpg_bytes(post.post_image(db, pid)), "")
    tg.send(post.caption(db, ai, pid))
    return "🖼️ تصویر پست و متن آماده فرستاده شد. می‌توانی هر دو را در سایت یا شبکه‌های اجتماعی بگذاری."


def send_card(db, tg, pid):
    """«کارت 5» -> PDF presentation card of property 5, sent to the chat."""
    import tempfile
    from pathlib import Path
    if not tg:
        return "فرستادن کارت فقط از خود ربات ممکن است."
    p = db.one("SELECT * FROM properties WHERE id=?", pid)
    if not p:
        return f"ملکی با شمارهٔ {fa(pid)} نیست."
    from .reports import property_card_pdf
    out = Path(tempfile.mkdtemp()) / f"ملک {pid}.pdf"
    property_card_pdf(db, pid, out)
    tg.send_document(out, caption=p["title"])
    try:
        out.unlink(); out.parent.rmdir()
    except OSError:
        pass
    return "📄 کارت معرفی فرستاده شد. عکس بیشتر اضافه کنی، عکس را با کپشن «عکس ملک " + fa(pid) + "» بفرست."


def summary_text(db, days=30):
    from .reports import month_stats
    m = month_stats(db, days)
    return (f"📊 گزارش {fa(days)} روز اخیر\n"
            f"• ملک تازه: {fa(m['props'])}\n• مشتری تازه: {fa(m['clients'])}\n• معامله‌های دارای حرکت: {fa(m['deals'])}\n"
            f"• به قرارداد رسیده: {fa(m['contracts'])} ({money(m['contract_value'])})\n"
            f"• پیگیری انجام‌شده: {fa(m['fu_done'])} · عقب‌افتاده: {fa(m['fu_late'])}\n"
            "گزارش PDF با نمودار را از داخل برنامه (داشبورد) بگیر.")


def handle_command(db, text, ai=None):
    """Turns an incoming Telegram text into a reply. Pure function over the database, easy to test."""
    t = ascii_digits(text.strip()).lstrip("/").strip()
    t = t.replace("_", " ")
    if not t:
        return HELP
    cmd, _, rest = t.partition(" ")
    cmd, rest = cmd.lower().split("@")[0], rest.strip()
    if cmd in ("start", "کمک", "help", "راهنما"):
        return "سلام! من دستیار «کلید» هستم.\n\n" + HELP
    if cmd == "ثبت":
        what, _, body = rest.partition(" ")
        body = body.strip()
        if what == "ملک" and body:
            d = ai.parse_listing(body)[0] if ai else __import__("kelid.ai", fromlist=["x"]).parse_listing_offline(body)
            if not (d["m2"] or d["price"] or d["address"]):
                return "اطلاعات کافی پیدا نکردم؛ متراژ، قیمت یا آدرس را بنویس."
            return save_listing(db, d, body)
        if what == "مشتری" and body:
            import re
            m = re.search(r"0?9\d{9}", body)
            phone = m.group(0) if m else ""
            name = (body[:m.start()] if m else " ".join(body.split()[:2])).strip()
            from .ai import parse_listing_offline
            d = parse_listing_offline(body)
            kind = "rent" if d["kind"] == "rent" else "sale"
            if not name:
                return "نام را اول بنویس: ثبت مشتری حسین مرادی 0912..."
            if _find_clients(db, name):
                return "مشتری‌ای با این نام از قبل هست؛ با «مشتری " + name + "» ببین."
            cid = db.add_client(name, phone, kind, d["price"], body)
            from .alerts import skip
            skip(db, "c", cid)
            out = f"✅ مشتری ثبت شد (#{cid}): {name} · {phone or 'بدون تلفن'} · بودجه {money(d['price'])}"
            hits = [f"{p['title']} ({fa(sc)}٪)" for sc, _, p in props_for_client(db, db.one("SELECT * FROM clients WHERE id=?", cid), 3) if sc >= 50]
            return out + ("\n🏠 ملک‌های مناسب: " + "، ".join(hits) if hits else "")
        return "این‌طوری بنویس: ثبت ملک ... یا ثبت مشتری ..."
    if cmd in ("خریداران", "خریدارها", "خریدار", "مستاجران", "مستأجران", "سازندگان"):
        kind = {"مستاجران": "rent", "مستأجران": "rent"}.get(cmd, "sale")
        rows = [c for c in db.clients(rest) if c["kind"] == kind]
        if not rows:
            return "کسی در این فهرست نیست."
        title = "🛒 خریداران" if kind == "sale" else "🔑 مستأجران"
        lines = [f"{title} ({fa(len(rows))} نفر)"]
        for c in rows[:25]:
            best = props_for_client(db, c, 1)
            fit = f" — 🎯 {best[0][2]['title']}" if best and best[0][0] >= 50 else ""
            lines.append(f"• {c['name']} · بودجه {money(c['budget'])}{fit}")
        return "\n".join(lines)
    if cmd == "تماس":
        if not rest:
            return "بنویس: تماس حسین ۱۴ میلیارد بودجه داره، پس‌فردا بازدید"
        return call_log(db, ai, rest)
    if cmd in ("گزارش", "report"):
        return summary_text(db)
    if cmd in ("امروز", "today"):
        return build_digest(db) or "برای امروز پیگیری عقب‌افتاده یا امروزی نداری 🎉"
    if cmd in ("مشتری", "client"):
        if not rest:
            return "نام مشتری را بنویس: مشتری حسین"
        c, err = _pick(db, rest)
        if err:
            return err
        out = [f"👤 {c['name']}", f"📞 {c['phone'] or '—'} · {CLIENT_KINDS[c['kind']]} · بودجه {money(c['budget'])}"]
        if c["note"]:
            out.append(c["note"])
        for f in db.followups(c["id"], include_done=False):
            out.append(f"⏰ {f['text']} — {jalali_long(datetime.fromisoformat(f['due']))} (#{f['id']})")
        for d in db.deals_of_client(c["id"]):
            out.append(f"🤝 {d['title']} — {STAGES[d['stage']]}")
        for sc, why, p in props_for_client(db, c, 3):
            out.append(f"🏠 {p['title']} ({fa(sc)}٪)")
        return "\n".join(out)
    if cmd in ("ملک", "property"):
        rows = db.properties(rest)[:6]
        if not rows:
            return "ملکی پیدا نشد."
        return "\n".join(f"🏠 {p['title']} — {KINDS[p['kind']]} — {money(p['price'])} — {fa(days_since(p['updated_at']))} روز پیش به‌روز" for p in rows)
    if cmd in ("پیگیری", "followup"):
        toks = rest.split()
        idx = next((i for i, w in enumerate(toks) if w in DAYS or w.isdigit()), None)
        if idx is None or idx == 0 or idx == len(toks) - 1:
            return "این‌طوری بنویس: پیگیری حسین فردا تماس برای بازدید"
        name, days, what = " ".join(toks[:idx]), DAYS.get(toks[idx], None), " ".join(toks[idx + 1:])
        if days is None:
            days = int(toks[idx])
        c, err = _pick(db, name)
        if err:
            return err
        fid = db.add_followup(c["id"], what, days)
        return f"✅ ثبت شد (#{fid}): {c['name']} — {what} — {jalali_long(now() + timedelta(days=days))}"
    if cmd in ("انجام", "done"):
        if not rest.isdigit():
            return "شمارهٔ پیگیری را بنویس: انجام 12"
        f = db.one("SELECT f.*, c.name client FROM followups f JOIN clients c ON c.id=f.client_id WHERE f.id=?", int(rest))
        if not f:
            return "پیگیری‌ای با این شماره نیست."
        if f["done"]:
            return "این پیگیری از قبل انجام‌شده بود."
        db.toggle_followup(f["id"])
        return f"✅ انجام شد: {f['client']} — {f['text']}"
    if cmd in ("پیشنهاد", "suggest"):
        lines = []
        for c in db.clients():
            for sc, why, p in props_for_client(db, c, 1):
                if sc >= 50:
                    lines.append(f"• {c['name']} ← {p['title']} ({fa(sc)}٪)")
        return "\n".join(lines[:12]) or "فعلاً تطبیق قوی‌ای پیدا نشد."
    if cmd in ("پیام", "message"):
        if not rest:
            return "نام مشتری را بنویس: پیام حسین"
        c, err = _pick(db, rest)
        if err:
            return err
        props = [p for _, _, p in props_for_client(db, c, 3)]
        if ai:
            try:
                return ai.write_message(c, props)[0]
            except Exception:  # noqa: BLE001
                pass
        from .ai import message_offline
        return message_offline(c, props)
    return "متوجه نشدم 🤔\n\n" + HELP


WRITE_CMDS = ("ثبت", "پیگیری", "انجام", "تماس")


def smart_text(db, ai, text, pending, tg=None):
    """Free-form text -> reply. Real commands run directly; everyday sentences are understood by rules first,
    then by the AI if one is set up. Changes made from a guessed command wait for a yes (except pasted ads)."""
    from .nlu import rule_command, normalize_command, KNOWN
    import re
    mp = re.match(r"^/?(?:پست|تصویر پست|محتوا)\s*(?:ملک)?\s*#?\s*(\d+)\s*$", ascii_digits(text.strip()))
    if mp:
        try:
            return send_post(db, tg, ai, int(mp.group(1)))
        except ImportError:
            return "ساخت تصویر روی این دستگاه ممکن نیست (کتابخانهٔ گرافیکی ندارد). از برنامهٔ ویندوزی بگیر."
    m = re.match(r"^/?(?:کارت|کارت معرفی)\s*(?:ملک)?\s*#?\s*(\d+)\s*$", ascii_digits(text.strip()))
    if m:
        try:
            return send_card(db, tg, int(m.group(1)))
        except ImportError:
            return "ساخت کارت PDF روی این دستگاه ممکن نیست (کتابخانهٔ گرافیکی ندارد). از برنامهٔ ویندوزی بگیر."
    first = ascii_digits(text.strip()).lstrip("/").split(" ")[0].split("@")[0].lower()
    if first in KNOWN or not text.strip():
        fixed = normalize_command(text) if text.strip() else text
        if fixed.startswith("ثبت مشتری") and not text.strip().lstrip("/").startswith("ثبت"):
            pending["cmd"] = fixed
            return f"📝 این را اجرا کنم؟\n{fixed}\n\nبنویس «بله» یا «خیر»."
        return handle_command(db, fixed, ai)
    cmd = rule_command(db, text)
    via_ai = False
    if not cmd and ai and ai.online():
        try:
            guess = ai.to_command(text, jalali_long(now()))
            if guess and guess.lower() != "none":
                cmd, via_ai = guess, True
        except Exception:  # noqa: BLE001
            pass
    if not cmd:
        return handle_command(db, text, ai)
    head = ascii_digits(cmd).lstrip("/").split(" ")[0]
    if head in WRITE_CMDS and not cmd.startswith("ثبت ملک"):
        pending["cmd"] = cmd
        return f"📝 این را اجرا کنم؟\n{cmd}\n\nبنویس «بله» یا «خیر»."
    return handle_command(db, cmd, ai)


def handle_voice(db, tg, ai, m, pending):
    """Voice note -> text -> command. Commands that change data wait for a yes."""
    if not ai or not ai.online():
        return "برای پیام صوتی، کلید هوش مصنوعی باید تنظیم باشد."
    v = m.get("voice") or m.get("audio")
    data, _ = tg.download(v["file_id"])
    mime = v.get("mime_type") or "audio/ogg"
    both = ai.voice_to_command(data, mime, jalali_long(now()))  # one request instead of two
    if both:
        text, cmd = both
    else:
        text = ai.transcribe(data, mime)
        cmd = ai.to_command(text, jalali_long(now())) if text else ""
    if not text:
        return "چیزی از پیام صوتی نفهمیدم؛ دوباره بگو."
    head = f"🎙️ «{text}»"
    if cmd.lower() == "none" or not cmd:
        return head + "\n\nدستوری از آن نفهمیدم. با نوشتن «کمک» دستورها را ببین."
    first = ascii_digits(cmd).lstrip("/").split(" ")[0]
    if first in WRITE_CMDS:
        pending["cmd"] = cmd
        return f"{head}\n\n📝 این را اجرا کنم؟\n{cmd}\n\nبنویس «بله» یا «خیر»."
    return head + "\n\n" + handle_command(db, cmd, ai)


def handle_file(db, tg, ai, m):
    """Photo / PDF of an ad sent to the bot -> new property."""
    import tempfile, os
    from pathlib import Path
    if m.get("photo"):
        sizes = m["photo"]  # Telegram sends several sizes; ~1280px is enough and much faster than the biggest
        pick = next((x for x in sizes if x.get("width", 0) >= 1000), sizes[-1])
        fid, name = pick["file_id"], "ad.jpg"
    else:
        doc = m["document"]
        name = doc.get("file_name") or "ad"
        if not name.lower().endswith((".pdf", ".jpg", ".jpeg", ".png", ".webp")):
            return "فقط عکس یا PDF آگهی را می‌توانم بخوانم."
        fid = doc["file_id"]
    data, _ = tg.download(fid)
    cap = (m.get("caption") or "").strip()
    import re
    att = re.match(r"^(?:عکس|تصویر|فایل)\s*(?:ملک)?\s*#?\s*(\d+)$", ascii_digits(cap))
    is_img = name.lower().endswith((".jpg", ".jpeg", ".png", ".webp"))
    if att:  # «عکس ملک 5» as the caption: just attach the picture to that property
        pid = int(att.group(1))
        prop = db.one("SELECT title FROM properties WHERE id=?", pid)
        if not prop:
            return f"ملکی با شمارهٔ {fa(pid)} نیست."
        from . import files
        if is_img:
            files.add_bytes(db, pid, data, name)
        else:
            tmpf = Path(tempfile.mkdtemp()) / Path(name).name
            tmpf.write_bytes(data); files.add_path(db, pid, tmpf)
        return f"📎 به «{prop['title']}» اضافه شد. کارت معرفی: «کارت {fa(pid)}»"
    if not ai:
        return "هوش مصنوعی فعال نیست. برای ثبت از عکس، سرویس هوش مصنوعی را در تنظیمات وصل کن."
    tmp = Path(tempfile.mkdtemp()) / Path(name).name
    tmp.write_bytes(data)
    try:
        d, _used = ai.parse_file(tmp)
    finally:
        try:
            tmp.unlink(); tmp.parent.rmdir()
        except OSError:
            pass
    return save_listing(db, d, cap, photo=data if is_img else None)


class BotListener:
    """Long-polls Telegram in a background thread and answers the owner. Uses its own database connection."""

    def __init__(self, tg, db_path, ai=None):
        self.tg, self.db_path, self.ai = tg, db_path, ai
        self._stop = threading.Event()
        self._thread = None

    @property
    def running(self):
        return self._thread is not None and self._thread.is_alive()

    def start(self):
        if self.running or not self.tg.ready():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._run, daemon=True)
        self._thread.start()

    def stop(self):
        self._stop.set()

    def _run(self):
        from .db import DB
        db = DB(self.db_path)
        owner = self.tg.chat
        offset = int(db.get("tg_offset") or 0)
        first = offset == 0
        pending = {}
        last_err, ok_once = None, False
        print(f"[kelid-bot] polling started (owner chat id {owner})", flush=True)
        while not self._stop.is_set():
            try:
                ups = self.tg.updates(offset, 0 if first else 25)
                if not ok_once:
                    ok_once = True
                    print("[kelid-bot] connected to Telegram", flush=True)
                last_err = None
            except Exception as e:  # noqa: BLE001
                msg = str(e).replace(self.tg.token, "***") if self.tg.token else str(e)
                if msg != last_err:
                    print(f"[kelid-bot] Telegram error: {msg[:200]}", flush=True)
                    last_err = msg
                self._stop.wait(15)
                continue
            for u in ups:
                offset = u["update_id"] + 1
                if first:
                    continue  # never replay old messages the first time
                m = u.get("message") or {}
                import re as _re0
                is_link = bool(m.get("text") and _re0.fullmatch(r"\s*/link\s+\d{6}\s*", m["text"], _re0.I))
                cid = str(m.get("chat", {}).get("id"))
                linked = None
                try:
                    linked = db.con.execute("SELECT name, role FROM users WHERE tg_chat=?", (cid,)).fetchone() if cid != "None" else None
                except Exception:  # noqa: BLE001
                    pass
                admin_chat = cid == owner or bool(linked and linked["role"] == "admin")
                if m.get("text") and (is_link or not admin_chat):
                    try:  # a colleague (linked or not) or a stranger: limited replies
                        from . import team
                        if linked and not is_link:
                            reply = team.linked_reply(db, linked["name"], m["text"])
                        else:
                            reply = team.try_link(db, m["text"], m["chat"]["id"])
                        self.tg.send(reply, chat=cid)
                    except Exception as e:  # noqa: BLE001
                        print("[kelid-bot] link error:", e, flush=True)
                    continue
                if not admin_chat:
                    print(f"[kelid-bot] ignored a message from chat {m.get('chat', {}).get('id')} (owner is {owner})", flush=True)
                    continue
                print("[kelid-bot] message received", flush=True)
                try:
                    if m.get("photo") or m.get("document") or m.get("voice") or m.get("audio"):
                        try:
                            self.tg.send("⏳ در حال بررسی…", chat=cid)
                        except Exception:  # noqa: BLE001
                            pass
                    if m.get("photo") or m.get("document"):
                        reply = handle_file(db, self.tg, self.ai, m)
                    elif m.get("voice") or m.get("audio"):
                        reply = handle_voice(db, self.tg, self.ai, m, pending)
                    elif m.get("text") and pending.get("cmd") and m["text"].strip() in ("بله", "آره", "اجرا", "باشه", "بلی"):
                        reply = handle_command(db, pending.pop("cmd"), self.ai)
                    elif m.get("text") and pending.get("cmd") and m["text"].strip() in ("خیر", "نه", "لغو"):
                        pending.clear(); reply = "لغو شد."
                    elif m.get("text"):
                        reply = smart_text(db, self.ai, m["text"], pending, self.tg)
                    else:
                        continue
                except Exception as e:  # noqa: BLE001
                    reply = f"خطا: {e}"
                try:
                    self.tg.send(reply, chat=cid)
                except Exception:  # noqa: BLE001
                    pass
                try:  # a property was just registered -> also send its ready-made post picture
                    import re as _re
                    mm = _re.search(r"ملک ثبت شد \(#(\d+)\)", reply or "")
                    if mm and (db.get("auto_post") or "1") == "1":
                        send_post(db, self.tg, self.ai, int(mm.group(1)))
                except Exception:  # noqa: BLE001
                    pass
            db.put("tg_offset", offset)
            first = False
