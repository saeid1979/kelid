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
    "نام شهر و تیم را می‌توانید فارسی یا انگلیسی بنویسید."
)


def _get(url, timeout=15):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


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


def handle_sync(db, user, text):
    """دستور کاربر را اجرا می‌کند (blocking؛ با to_thread صدا بزنید)."""
    cmd, arg = _split_cmd(text)
    if cmd in ("", "start", "help", "کمک"):
        return HELP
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
        rows = db.execute("SELECT kind,arg,extra FROM bot_sub WHERE user=?", (user,)).fetchall()
        if not rows:
            return "اشتراکی ندارید."
        out = []
        for k, a, x in rows:
            out.append("🌤️ هوای روزانه %s — %s" % (a, (json.loads(x) or {}).get("name", "")) if k == "wx" else "⚽ نتیجهٔ %s" % x)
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
