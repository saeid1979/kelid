"""ربات‌های داخل چت: آب‌وهوا (Open-Meteo) و فوتبال (ESPN scoreboard). فقط کتابخانهٔ استاندارد.

این ربات‌ها سمت سرور اجرا می‌شوند، پس پیام‌هایشان (برخلاف چت بین آدم‌ها) رمزنگاری سرتاسری نیست.
هیچ کلیدی لازم ندارند.
"""
import asyncio
import json
import re
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

UA = {"User-Agent": "casadekebab-chat-bot/1.0"}
LEAGUES = [("esp.1", "لالیگا"), ("uefa.champions", "لیگ قهرمانان"), ("eng.1", "لیگ برتر انگلیس"),
           ("ger.1", "بوندسلیگا"), ("ita.1", "سری‌آ"), ("fra.1", "لوشامپیونه"), ("uefa.europa", "لیگ اروپا")]
FA_TEAMS = {"رئال": "real madrid", "رئال مادرید": "real madrid", "بارسلونا": "barcelona", "بارسا": "barcelona",
            "اتلتیکو": "atl", "منچستر یونایتد": "manchester united", "منچستر سیتی": "manchester city",
            "لیورپول": "liverpool", "آرسنال": "arsenal", "چلسی": "chelsea", "بایرن": "bayern", "یوونتوس": "juventus",
            "میلان": "milan", "اینتر": "inter", "پاری": "paris", "سویا": "sevilla", "والنسیا": "valencia",
            "سالامانکا": "salamanca"}
WMO = {0: "آفتابی ☀️", 1: "عمدتاً صاف 🌤️", 2: "نیمه‌ابری ⛅", 3: "ابری ☁️", 45: "مه 🌫️", 48: "مه یخی 🌫️",
       51: "نم‌نم باران 🌦️", 53: "نم‌نم باران 🌦️", 55: "نم‌نم شدید 🌦️", 61: "باران ضعیف 🌧️", 63: "باران 🌧️",
       65: "باران شدید 🌧️", 66: "باران یخ‌زده 🌧️", 67: "باران یخ‌زده 🌧️", 71: "برف ضعیف 🌨️", 73: "برف 🌨️",
       75: "برف سنگین ❄️", 77: "دانه‌برف ❄️", 80: "رگبار 🌦️", 81: "رگبار 🌦️", 82: "رگبار شدید ⛈️",
       85: "بارش برف 🌨️", 86: "بارش برف سنگین 🌨️", 95: "رعدوبرق ⛈️", 96: "رعدوبرق و تگرگ ⛈️", 99: "رعدوبرق و تگرگ ⛈️"}
HELP = (
    "سلام! من ربات چت هستم 🤖\n"
    "دستورها:\n"
    "• /weather سالامانکا — وضعیت هوا و پیش‌بینی سه روز\n"
    "• /weather daily 08:00 سالامانکا — هر روز همان ساعت برایم بفرست\n"
    "• /weather stop — قطع گزارش روزانه\n"
    "• /football — بازی‌های امروز لیگ‌های مهم\n"
    "• /football رئال مادرید — بازی‌های امروز و نتیجهٔ همان تیم\n"
    "• /follow بارسلونا — وقتی بازی این تیم تمام شد نتیجه را بفرست\n"
    "• /unfollow بارسلونا — قطع دنبال‌کردن\n"
    "• /subs — فهرست اشتراک‌هایم\n"
    "• /prayer مشهد — اوقات شرعی امروز (یا /prayer daily مشهد برای اذان هر روز)\n"
    "• /rate — نرخ ارز و ارز دیجیتال؛ /rate 100 EUR USD برای تبدیل\n"
    "• /split 120 4 — تقسیم هزینه؛ /split 120 علی زهرا مریم برای چند نفر مشخص\n"
    "• /remind add 08:00 قرص ویتامین — یادآور هر روز؛ /remind list و /remind del 1\n"
    "• /news on — خبر فوری از کانال‌های تلگرام (اردبیل و خبر فوری) به‌صورت خودکار؛ /news now آخرین خبرها؛ /news add نام_کانال؛ /news del نام_کانال؛ /news off\n"
    "نام شهر و تیم را می‌توانید فارسی یا انگلیسی بنویسید."
)


def _get(url, timeout=15):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


# ------------------------------------------------------------------ اخبار (کانال‌های عمومی تلگرام)
NEWS_DEFAULT = ["ardabil_az", "khabarfouri", "akhbare_fouri"]
_CH = re.compile(r"^[A-Za-z][A-Za-z0-9_]{3,31}$")


def _chan(arg):
    a = (arg or "").strip()
    a = re.sub(r"^https?://(?:www\.)?t\.me/(?:s/)?", "", a, flags=re.I).lstrip("@").split("/")[0].split("?")[0]
    return a if _CH.match(a) else ""


def parse_channel(html, ch):
    """پست‌های صفحهٔ عمومی t.me/s/<channel> → [{id, text, url}] از قدیم به جدید."""
    import html as H

    out = []
    parts = re.split(r'(?=<div class="tgme_widget_message_wrap)', html)
    for p in parts:
        m = re.search(r'data-post="([^"/]+)/(\d+)"', p)
        if not m or m.group(1).lower() != ch.lower():
            continue
        t = re.search(r'<div class="tgme_widget_message_text[^"]*"[^>]*>(.*?)</div>', p, re.S)
        txt = ""
        if t:
            txt = re.sub(r"<br\s*/?>", "\n", t.group(1))
            txt = H.unescape(re.sub(r"<[^>]+>", "", txt)).strip()
        photo = re.search(r"tgme_widget_message_photo_wrap[^>]*background-image:url\('([^']+)'\)", p)
        out.append({"id": int(m.group(2)), "text": txt, "photo": photo.group(1) if photo else "", "ch": m.group(1)})
    out.sort(key=lambda x: x["id"])
    return out


def fetch_channel(ch):
    req = urllib.request.Request("https://t.me/s/" + ch, headers={"User-Agent": "Mozilla/5.0 (Linux; Android 13) casadekebab-chat"})
    with urllib.request.urlopen(req, timeout=15) as r:
        return parse_channel(r.read().decode("utf-8", "replace"), ch)


def fmt_news(p):
    body = p["text"] or "📷 (عکس/ویدیو؛ برای دیدن لینک را باز کنید)"
    if len(body) > 900:
        body = body[:900].rstrip() + "…"
    return "📰 @%s\n%s\n🔗 https://t.me/%s/%d" % (p["ch"], body, p["ch"], p["id"])


def news_cmd(db, user, arg):
    parts = (arg or "").split(None, 1)
    sub, rest = (parts[0].lower() if parts else "now"), (parts[1] if len(parts) > 1 else "")
    rows = [r[0] for r in db.execute("SELECT arg FROM bot_sub WHERE user=? AND kind='nw' ORDER BY rowid", (user,)).fetchall()]
    if sub in ("on", "start", "روشن"):
        chans = [c for c in (_chan(x) for x in rest.split()) if c] or NEWS_DEFAULT
        for c in chans:
            db.execute("INSERT OR IGNORE INTO bot_sub(user,kind,arg,extra,last) VALUES(?,?,?,?,'')", (user, "nw", c, ""))
        db.commit()
        return "✅ اخبار فوری روشن شد (%s). هر چند دقیقه خبر تازه را اینجا می‌فرستم. برای خاموش‌کردن: /news off" % "، ".join("@" + c for c in chans)
    if sub in ("off", "stop", "خاموش"):
        db.execute("DELETE FROM bot_sub WHERE user=? AND kind='nw'", (user,))
        db.commit()
        return "اخبار خودکار خاموش شد."
    if sub in ("add", "افزودن"):
        c = _chan(rest)
        if not c:
            return "نام کانال عمومی را بنویسید؛ مثلاً: /news add khabarfouri"
        if len(rows) >= 6:
            return "حداکثر ۶ کانال می‌توانید داشته باشید؛ یکی را با /news del حذف کنید."
        db.execute("INSERT OR IGNORE INTO bot_sub(user,kind,arg,extra,last) VALUES(?,?,?,?,'')", (user, "nw", c, ""))
        db.commit()
        return "✅ @%s اضافه شد." % c
    if sub in ("del", "remove", "حذف"):
        c = _chan(rest)
        db.execute("DELETE FROM bot_sub WHERE user=? AND kind='nw' AND arg=?", (user, c))
        db.commit()
        return "حذف شد."
    if sub in ("list", "فهرست"):
        return ("کانال‌های خبری شما:\n" + "\n".join("• @" + c for c in rows)) if rows else "هنوز خاموش است؛ /news on"
    # now: آخرین خبرها
    chans = rows or NEWS_DEFAULT
    out = []
    for c in chans[:4]:
        try:
            ps = [p for p in fetch_channel(c) if p["text"]][-2:]
            out += [fmt_news(p) for p in ps]
        except Exception as e:
            out.append("⚠️ خواندن @%s ممکن نشد (%s)" % (c, type(e).__name__))
    return "\n\n".join(out) or "خبری پیدا نشد."


def init(db):
    db.executescript(
        """
CREATE TABLE IF NOT EXISTS bot_sub(
  user TEXT, kind TEXT, arg TEXT, extra TEXT, last TEXT DEFAULT '', PRIMARY KEY(user, kind, arg));
CREATE TABLE IF NOT EXISTS bot_seen(user TEXT, ev TEXT, PRIMARY KEY(user, ev));
CREATE TABLE IF NOT EXISTS bot_out(id INTEGER PRIMARY KEY AUTOINCREMENT, user TEXT, ts REAL, text TEXT);
"""
    )
    db.commit()


# ------------------------------------------------------------------ آب‌وهوا
def geocode(city):
    q = urllib.parse.quote(city)
    d = _get(f"https://geocoding-api.open-meteo.com/v1/search?name={q}&count=1&language=fa")
    r = (d.get("results") or [None])[0]
    if not r:
        return None
    return {"name": r.get("name") or city, "country": r.get("country") or "", "lat": r["latitude"], "lon": r["longitude"],
            "tz": r.get("timezone") or "UTC"}


def forecast(loc):
    url = ("https://api.open-meteo.com/v1/forecast?latitude=%s&longitude=%s"
           "&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,relative_humidity_2m"
           "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max"
           "&timezone=auto&forecast_days=3" % (loc["lat"], loc["lon"]))
    return _get(url)


def fmt_weather(loc, d):
    c = d.get("current") or {}
    t = lambda v: ("%+d" % round(v)).replace("+0", "0") if v is not None else "؟"
    lines = ["🌍 %s%s" % (loc["name"], ("، " + loc["country"]) if loc.get("country") else ""),
             "الان: %s°C (حس‌شده %s°) — %s" % (t(c.get("temperature_2m")), t(c.get("apparent_temperature")),
                                              WMO.get(c.get("weather_code"), "—")),
             "باد %s km/h · رطوبت %s٪" % (round(c.get("wind_speed_10m") or 0), round(c.get("relative_humidity_2m") or 0))]
    dd = d.get("daily") or {}
    names = ["امروز", "فردا", "پس‌فردا"]
    for i in range(min(3, len(dd.get("time") or []))):
        lines.append("%s: %s تا %s° — %s · بارش %s٪" % (
            names[i], t(dd["temperature_2m_min"][i]), t(dd["temperature_2m_max"][i]),
            WMO.get(dd["weather_code"][i], "—"), dd["precipitation_probability_max"][i] if dd.get("precipitation_probability_max") else "؟"))
    return "\n".join(lines)


def weather_now(city):
    loc = geocode(city)
    if not loc:
        return None, "شهری با این نام پیدا نشد. نام را انگلیسی یا دقیق‌تر بنویسید."
    return loc, fmt_weather(loc, forecast(loc))


# ------------------------------------------------------------------ فوتبال
def norm_team(s):
    s = s.strip().lower()
    return FA_TEAMS.get(s, s)


def fetch_board(league):
    return _get(f"https://site.api.espn.com/apis/site/v2/sports/soccer/{league}/scoreboard")


def parse_events(board, league_name):
    out = []
    for ev in board.get("events") or []:
        try:
            comp = ev["competitions"][0]
            home = next(c for c in comp["competitors"] if c["homeAway"] == "home")
            away = next(c for c in comp["competitors"] if c["homeAway"] == "away")
            st = ev["status"]["type"]
            out.append({"id": ev["id"], "league": league_name, "home": home["team"]["displayName"], "away": away["team"]["displayName"],
                        "hs": home.get("score", "0"), "as": away.get("score", "0"), "state": st.get("state"),
                        "clock": ev["status"].get("displayClock", ""), "date": ev.get("date", "")})
        except Exception:
            continue
    return out


def all_events():
    res = []
    for lg, name in LEAGUES:
        try:
            res += parse_events(fetch_board(lg), name)
        except Exception:
            pass
    return res


def fmt_event(e, tz="Europe/Madrid"):
    if e["state"] == "pre":
        try:
            t = datetime.strptime(e["date"], "%Y-%m-%dT%H:%MZ").replace(tzinfo=timezone.utc).astimezone(ZoneInfo(tz)).strftime("%H:%M")
        except Exception:
            t = "؟"
        return "🕒 %s  %s — %s" % (t, e["home"], e["away"])
    if e["state"] == "in":
        return "🔴 %s' %s %s–%s %s" % (e["clock"].replace("'", ""), e["home"], e["hs"], e["as"], e["away"])
    return "✅ %s %s–%s %s" % (e["home"], e["hs"], e["as"], e["away"])


def football(team=""):
    evs = all_events()
    if not evs:
        return "الان داده‌ای از بازی‌ها نگرفتم؛ کمی بعد دوباره امتحان کنید."
    if team:
        tm = norm_team(team)
        evs = [e for e in evs if tm in e["home"].lower() or tm in e["away"].lower()]
        if not evs:
            return "امروز بازی‌ای از «%s» در لیگ‌های پشتیبانی‌شده نیست." % team
    lines, cur = [], None
    for e in evs:
        if e["league"] != cur:
            cur = e["league"]
            lines.append("\n🏆 " + cur)
        lines.append(fmt_event(e))
    return "⚽ بازی‌های امروز" + ("" if not team else " — " + team) + "\n" + "\n".join(lines)


# ------------------------------------------------------------------ دستورها
def _split_cmd(text):
    t = text.strip()
    if not t.startswith("/"):
        return "", t
    parts = t[1:].split(None, 1)
    return parts[0].lower().split("@")[0], (parts[1].strip() if len(parts) > 1 else "")


# ------------------------------------------------------------------ اوقات شرعی
PRAYER_NAMES = [("Fajr", "اذان صبح"), ("Sunrise", "طلوع آفتاب"), ("Dhuhr", "اذان ظهر"), ("Sunset", "غروب"), ("Maghrib", "اذان مغرب"), ("Midnight", "نیمه‌شب شرعی")]


def prayer_times(loc):
    d = _get("https://api.aladhan.com/v1/timings?latitude=%s&longitude=%s&method=7" % (loc["lat"], loc["lon"]))
    t = (d.get("data") or {}).get("timings") or {}
    return [(fa, str(t[k]).split(" ")[0]) for k, fa in PRAYER_NAMES if k in t]


def fmt_prayer(loc, rows):
    return "🕌 اوقات شرعی %s (روش مؤسسه ژئوفیزیک تهران)\n" % loc["name"] + "\n".join("• %s: %s" % (n, v) for n, v in rows) + "\nساعت‌ها به وقت محلی شهر است."


# ------------------------------------------------------------------ ارز
FIAT = [("EUR", "یورو"), ("GBP", "پوند"), ("TRY", "لیر ترکیه"), ("AED", "درهم امارات"), ("CAD", "دلار کانادا"), ("IRR", "ریال (نرخ رسمی)")]


def rates_text():
    d = _get("https://open.er-api.com/v6/latest/USD")
    r = d.get("rates") or {}
    lines = ["💱 نرخ‌ها (۱ دلار آمریکا)"]
    for c, fa in FIAT:
        if c in r:
            lines.append("• %s: %s" % (fa, ("%.0f" % r[c]) if r[c] > 1000 else ("%.3f" % r[c])))
    try:
        cg = _get("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,tether&vs_currencies=usd")
        lines.append("₿ بیت‌کوین: %s$ · اتریوم: %s$" % (format(round(cg["bitcoin"]["usd"]), ","), format(round(cg["ethereum"]["usd"]), ",")))
    except Exception:
        pass
    lines.append("ℹ️ نرخ بازار آزاد ایران (دلار و طلا) در این منبع‌ها نیست.")
    return "\n".join(lines)


def convert_text(amount, a, b):
    d = _get("https://open.er-api.com/v6/latest/" + a)
    r = d.get("rates") or {}
    if b not in r:
        return "ارز «%s» را نمی‌شناسم. مثل USD یا EUR بنویسید." % b
    return "💱 %s %s = %s %s" % (format(amount, ",.2f").rstrip("0").rstrip("."), a, format(amount * r[b], ",.2f").rstrip("0").rstrip("."), b)


# ------------------------------------------------------------------ تقسیم هزینه
def split_text(arg):
    toks = arg.replace("،", " ").split()
    if not toks:
        return "مثال: /split 120 4  یا  /split 120 علی زهرا مریم"
    try:
        total = float(toks[0].replace(",", "").translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹", "0123456789")))
    except ValueError:
        return "مبلغ را عدد بنویسید؛ مثل: /split 120 4"
    rest = toks[1:]
    if len(rest) == 1 and rest[0].isdigit():
        n = int(rest[0])
        names = ["نفر %d" % (i + 1) for i in range(n)]
    else:
        names = rest
        n = len(names)
    if n < 2 or n > 50 or total <= 0:
        return "تعداد نفرات (۲ تا ۵۰) و مبلغ مثبت لازم است."
    each = total / n
    f = lambda v: format(v, ",.2f").rstrip("0").rstrip(".")
    return "🧾 جمع %s ÷ %d نفر = هر نفر %s" % (f(total), n, f(each)) + ("\n" + "\n".join("• %s: %s" % (x, f(each)) for x in names) if rest and not rest[0].isdigit() else "")


# ------------------------------------------------------------------ یادآور روزانه
def remind_cmd(db, user, arg, tz):
    parts = arg.split(None, 2)
    sub = parts[0].lower() if parts else "list"
    rows = db.execute("SELECT arg,extra FROM bot_sub WHERE user=? AND kind='rem' ORDER BY rowid", (user,)).fetchall()
    if sub in ("list", "فهرست"):
        return "⏰ یادآورهای روزانه:\n" + "\n".join("%d) %s — %s" % (i + 1, a.split("|", 1)[0], a.split("|", 1)[1]) for i, (a, x) in enumerate(rows)) if rows else "یادآوری ندارید. مثال: /remind add 08:00 قرص ویتامین"
    if sub in ("del", "حذف") and len(parts) > 1 and parts[1].isdigit() and 1 <= int(parts[1]) <= len(rows):
        db.execute("DELETE FROM bot_sub WHERE user=? AND kind='rem' AND arg=?", (user, rows[int(parts[1]) - 1][0]))
        db.commit()
        return "یادآور حذف شد."
    if sub == "once":
        m = re.match(r"^once\s+(\d{4}-\d{2}-\d{2})\s+(\d{1,2}):(\d{2})\s+(.+)$", arg, re.S)
        if not m or int(m.group(2)) > 23 or int(m.group(3)) > 59:
            return "مثال: /remind once 2026-12-25 17:30 متن"
        n1 = db.execute("SELECT COUNT(*) FROM bot_sub WHERE user=? AND kind='rem1'", (user,)).fetchone()[0]
        if n1 >= 30:
            return "حداکثر ۳۰ یادآور یک‌باره."
        try:
            ZoneInfo(tz)
        except Exception:
            tz = "UTC"
        text = m.group(4).strip()[:120].replace("|", " ")
        key = "%s %02d:%02d|%s" % (m.group(1), int(m.group(2)), int(m.group(3)), text)
        db.execute("INSERT OR REPLACE INTO bot_sub(user,kind,arg,extra,last) VALUES(?,?,?,?,'')", (user, "rem1", key, tz))
        db.commit()
        return "✅ یادآوری ثبت شد: %s ساعت %02d:%02d — %s" % (m.group(1), int(m.group(2)), int(m.group(3)), text)
    if sub in ("add", "افزودن") and len(parts) > 2:
        m = re.match(r"^(\d{1,2}):(\d{2})$", parts[1])
        if not m or int(m.group(1)) > 23 or int(m.group(2)) > 59:
            return "ساعت را مثل 08:00 بنویسید."
        if len(rows) >= 10:
            return "حداکثر ۱۰ یادآور."
        text = parts[2].strip()[:80].replace("|", " ")
        key = "%02d:%02d|%s" % (int(m.group(1)), int(m.group(2)), text)
        try:
            ZoneInfo(tz)
        except Exception:
            tz = "UTC"
        db.execute("INSERT OR REPLACE INTO bot_sub(user,kind,arg,extra,last) VALUES(?,?,?,?,'')", (user, "rem", key, tz))
        db.commit()
        return "✅ هر روز ساعت %02d:%02d یادآوری می‌کنم: %s" % (int(m.group(1)), int(m.group(2)), text)
    return "مثال: /remind add 08:00 قرص ویتامین — یا /remind list — یا /remind del 1"


def handle_sync(db, user, text, tz="UTC"):
    """دستور کاربر را اجرا می‌کند (blocking؛ با to_thread صدا بزنید)."""
    cmd, arg = _split_cmd(text)
    if cmd in ("", "start", "help", "کمک"):
        return HELP
    if cmd in ("prayer", "azan", "اذان", "نماز"):
        m = re.match(r"^daily\s+(.+)$", arg, re.I)
        if arg.lower() in ("stop", "off"):
            db.execute("DELETE FROM bot_sub WHERE user=? AND kind='pr'", (user,))
            db.commit()
            return "اذان روزانه قطع شد."
        city = m.group(1).strip() if m else arg
        if not city:
            return "نام شهر را بنویسید؛ مثلاً: /prayer مشهد"
        loc = geocode(city)
        if not loc:
            return "شهری با این نام پیدا نشد."
        if m:
            db.execute("DELETE FROM bot_sub WHERE user=? AND kind='pr'", (user,))
            db.execute("INSERT INTO bot_sub(user,kind,arg,extra) VALUES(?,?,?,?)", (user, "pr", "06:00", json.dumps(loc)))
            db.commit()
            return "✅ هر روز ساعت ۶ صبح (به وقت %s) اوقات شرعی را می‌فرستم." % loc["name"]
        return fmt_prayer(loc, prayer_times(loc))
    if cmd in ("rate", "arz", "ارز", "نرخ"):
        m = re.match(r"^([\d.,]+)\s+([A-Za-z]{3})\s+([A-Za-z]{3})$", arg.translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹", "0123456789")).strip())
        if m:
            return convert_text(float(m.group(1).replace(",", "")), m.group(2).upper(), m.group(3).upper())
        return rates_text()
    if cmd in ("split", "تقسیم"):
        return split_text(arg)
    if cmd in ("remind", "یادآور"):
        return remind_cmd(db, user, arg, tz)
    if cmd in ("weather", "hava", "هوا"):
        m = re.match(r"^daily\s+(\d{1,2}):(\d{2})\s+(.+)$", arg, re.I)
        if arg.lower() in ("stop", "off"):
            db.execute("DELETE FROM bot_sub WHERE user=? AND kind='wx'", (user,))
            db.commit()
            return "گزارش روزانهٔ هوا قطع شد."
        if m:
            hh, mm, city = int(m.group(1)), int(m.group(2)), m.group(3).strip()
            if hh > 23 or mm > 59:
                return "ساعت نامعتبر است. مثل 08:00 بنویسید."
            loc = geocode(city)
            if not loc:
                return "شهری با این نام پیدا نشد."
            db.execute("DELETE FROM bot_sub WHERE user=? AND kind='wx'", (user,))
            db.execute("INSERT INTO bot_sub(user,kind,arg,extra) VALUES(?,?,?,?)",
                       (user, "wx", "%02d:%02d" % (hh, mm), json.dumps(loc)))
            db.commit()
            return "✅ هر روز ساعت %02d:%02d (به وقت %s) هوای %s را می‌فرستم." % (hh, mm, loc["name"], loc["name"])
        if not arg:
            return "نام شهر را بنویسید؛ مثلاً: /weather سالامانکا"
        loc, msg = weather_now(arg)
        return msg
    if cmd in ("news", "اخبار", "خبر"):
        return news_cmd(db, user, arg)
    if cmd in ("football", "futbol", "فوتبال"):
        return football(arg)
    if cmd in ("follow", "دنبال"):
        if not arg:
            return "نام تیم را بنویسید؛ مثلاً: /follow بارسلونا"
        db.execute("INSERT OR REPLACE INTO bot_sub(user,kind,arg,extra) VALUES(?,?,?,?)", (user, "team", norm_team(arg), arg))
        db.commit()
        return "✅ وقتی بازی «%s» تمام شود نتیجه را می‌فرستم." % arg
    if cmd in ("unfollow", "حذف"):
        db.execute("DELETE FROM bot_sub WHERE user=? AND kind='team' AND arg=?", (user, norm_team(arg)))
        db.commit()
        return "تیم از فهرست دنبال‌شده‌ها حذف شد."
    if cmd in ("subs", "اشتراک"):
        rows = db.execute("SELECT kind,arg,extra FROM bot_sub WHERE user=? AND kind IN ('wx','pr','nw')", (user,)).fetchall()
        if not rows:
            return "اشتراکی ندارید."
        out = []
        for k, a, x in rows:
            out.append("🌤️ هوای روزانه %s — %s" % (a, (json.loads(x) or {}).get("name", "")) if k == "wx" else "🕌 اذان روزانه — %s" % (json.loads(x) or {}).get("name", "") if k == "pr" else "⏰ %s — %s" % tuple(a.split("|", 1)) if k == "rem" else "📰 اخبار @%s" % a if k == "nw" else "⚽ نتیجهٔ %s" % x)
        return "\n".join(out)
    return "این دستور را نمی‌شناسم. /help را بزنید."


# ------------------------------------------------------------------ زمان‌بند
async def scheduler(db, deliver):
    """هر ۶۰ ثانیه: گزارش هوای روزانه؛ هر ۵ دقیقه: نتیجهٔ بازی تیم‌های دنبال‌شده."""
    tick = 0
    while True:
        await asyncio.sleep(60)
        tick += 1
        try:
            now = datetime.now(timezone.utc)
            for user, hhmm, extra, last in db.execute("SELECT user,arg,extra,last FROM bot_sub WHERE kind='wx'").fetchall():
                loc = json.loads(extra)
                try:
                    local = now.astimezone(ZoneInfo(loc.get("tz") or "UTC"))
                except Exception:
                    local = now
                day = local.strftime("%Y-%m-%d")
                if local.strftime("%H:%M") >= hhmm and last != day and (local.hour * 60 + local.minute) - (int(hhmm[:2]) * 60 + int(hhmm[3:])) < 120:
                    db.execute("UPDATE bot_sub SET last=? WHERE user=? AND kind='wx'", (day, user))
                    db.commit()
                    try:
                        txt = await asyncio.to_thread(lambda: fmt_weather(loc, forecast(loc)))
                        await deliver(user, "☀️ گزارش صبح\n" + txt)
                    except Exception as e:
                        print(f"[bot] weather error {type(e).__name__}: {e}", flush=True)
            for user, key, tz, last in db.execute("SELECT user,arg,extra,last FROM bot_sub WHERE kind='rem'").fetchall():
                try:
                    local = now.astimezone(ZoneInfo(tz or "UTC"))
                except Exception:
                    local = now
                hhmm, text = key.split("|", 1)
                day = local.strftime("%Y-%m-%d")
                mins = local.hour * 60 + local.minute - (int(hhmm[:2]) * 60 + int(hhmm[3:]))
                if 0 <= mins < 120 and last != day:
                    db.execute("UPDATE bot_sub SET last=? WHERE user=? AND kind='rem' AND arg=?", (day, user, key))
                    db.commit()
                    await deliver(user, "⏰ یادآوری: " + text)
            for user, key, tz, last in db.execute("SELECT user,arg,extra,last FROM bot_sub WHERE kind='rem1'").fetchall():
                try:
                    local = now.astimezone(ZoneInfo(tz or "UTC"))
                except Exception:
                    local = now
                when, text = key.split("|", 1)
                if local.strftime("%Y-%m-%d %H:%M") >= when:
                    db.execute("DELETE FROM bot_sub WHERE user=? AND kind='rem1' AND arg=?", (user, key))
                    db.commit()
                    await deliver(user, "⏰ یادآوری: " + text)
            for user, hhmm, extra, last in db.execute("SELECT user,arg,extra,last FROM bot_sub WHERE kind='pr'").fetchall():
                loc = json.loads(extra)
                try:
                    local = now.astimezone(ZoneInfo(loc.get("tz") or "UTC"))
                except Exception:
                    local = now
                day = local.strftime("%Y-%m-%d")
                mins = local.hour * 60 + local.minute - (int(hhmm[:2]) * 60 + int(hhmm[3:]))
                if 0 <= mins < 120 and last != day:
                    db.execute("UPDATE bot_sub SET last=? WHERE user=? AND kind='pr'", (day, user))
                    db.commit()
                    try:
                        await deliver(user, await asyncio.to_thread(lambda: fmt_prayer(loc, prayer_times(loc))))
                    except Exception as e:
                        print(f"[bot] prayer error {type(e).__name__}: {e}", flush=True)
            if tick % 3 == 0:
                subs_n = db.execute("SELECT user,arg,last FROM bot_sub WHERE kind='nw'").fetchall()
                for ch in sorted({r[1] for r in subs_n}):
                    try:
                        posts = await asyncio.to_thread(fetch_channel, ch)
                    except Exception as e:
                        print(f"[bot] news {ch} error {type(e).__name__}: {e}", flush=True)
                        continue
                    if not posts:
                        continue
                    top = posts[-1]["id"]
                    for user, c2, last in subs_n:
                        if c2 != ch:
                            continue
                        if not last:  # اولین بار: فقط نقطهٔ شروع را ثبت کن
                            db.execute("UPDATE bot_sub SET last=? WHERE user=? AND kind='nw' AND arg=?", (str(top), user, ch))
                            db.commit()
                            continue
                        new = [p for p in posts if p["id"] > int(last) and (p["text"] or p["photo"])][-5:]
                        for p in new:
                            await deliver(user, fmt_news(p))
                        if top > int(last):
                            db.execute("UPDATE bot_sub SET last=? WHERE user=? AND kind='nw' AND arg=?", (str(top), user, ch))
                            db.commit()
            if tick % 5 == 0:
                subs = db.execute("SELECT user,arg,extra FROM bot_sub WHERE kind='team'").fetchall()
                if subs:
                    evs = await asyncio.to_thread(all_events)
                    for e in evs:
                        if e["state"] != "post":
                            continue
                        for user, tm, label in subs:
                            if tm in e["home"].lower() or tm in e["away"].lower():
                                if db.execute("SELECT 1 FROM bot_seen WHERE user=? AND ev=?", (user, e["id"])).fetchone():
                                    continue
                                db.execute("INSERT OR IGNORE INTO bot_seen VALUES(?,?)", (user, e["id"]))
                                db.commit()
                                await deliver(user, "⚽ نتیجهٔ نهایی (%s)\n%s" % (e["league"], fmt_event(e)))
        except Exception as e:
            print(f"[bot] scheduler error {type(e).__name__}: {e}", flush=True)
