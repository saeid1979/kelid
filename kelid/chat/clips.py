"""کلیپ‌های خنده‌دار: سرور هر چند ساعت از یوتیوب (بدون کلید و بدون دانلود) کلیپ‌های کمدی/کارتونی/فیلم
به چهار زبان فارسی، ترکی استانبولی، آذری و انگلیسی پیدا می‌کند و فهرست می‌سازد؛ برنامه آن‌ها را با پخش‌کنندهٔ خود یوتیوب نشان می‌دهد.
فقط stdlib. هر منبع جدا و با خطای مستقل اجرا می‌شود تا خرابی یکی بقیه را نگیرد."""
import asyncio
import json
import os
import random
import re
import time
import urllib.parse
import urllib.request
from xml.etree import ElementTree as ET

HDR = {
    "User-Agent": "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36",
    "Accept-Language": "en-US,en;q=0.8",
    # صفحهٔ رضایت کوکی اروپا را رد می‌کند
    "Cookie": "CONSENT=YES+cb; SOCS=CAI",
}

# (نوع، مقدار، زبان، دسته)   نوع: q = جست‌وجو، h = نام کانال (@handle)
SOURCES = [
    ("q", "کلیپ خنده دار", "fa", "clip"),
    ("q", "کمدی طنز ایرانی", "fa", "clip"),
    ("q", "انیمیشن کارتون خنده دار فارسی", "fa", "cartoon"),
    ("q", "فیلم کمدی ایرانی صحنه خنده دار", "fa", "movie"),
    ("q", "komik videolar", "tr", "clip"),
    ("q", "komedi filmi en komik sahneler", "tr", "movie"),
    ("q", "çizgi film komik sahneler", "tr", "cartoon"),
    ("q", "gülməli videolar", "az", "clip"),
    ("q", "komediya Azərbaycan", "az", "clip"),
    ("q", "gülməli cizgi filmi azərbaycanca", "az", "cartoon"),
    ("q", "funny clips compilation", "en", "clip"),
    ("q", "stand up comedy best moments", "en", "clip"),
    ("q", "funny cartoon clips", "en", "cartoon"),
    ("q", "best comedy movie scenes", "en", "movie"),
    ("h", "MrBean", "en", "clip"),
    ("h", "JustForLaughsGags", "en", "clip"),
    ("h", "tomandjerry", "en", "cartoon"),
]
LANGS = ("fa", "tr", "az", "en")
CATS = ("clip", "cartoon", "movie")
MAX_KEEP = 600
status = {}      # برای عیب‌یابی: منبع -> (زمان، تعداد یا خطا)
_chan_cache = {}  # handle -> UC...


def init(db):
    db.executescript(
        """
CREATE TABLE IF NOT EXISTS clips(
  vid TEXT PRIMARY KEY, title TEXT, chan TEXT, lang TEXT, cat TEXT, ts REAL, secs INTEGER DEFAULT 0);
CREATE INDEX IF NOT EXISTS clips_ts ON clips(ts);
"""
    )
    db.commit()


def _get(url, timeout=20):
    req = urllib.request.Request(url, headers=HDR)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read(3_000_000).decode("utf-8", "replace")


# ------------------------------------------------------------------ تجزیه
def parse_feed(xml):
    """فید رسمی کانال: [(vid, title, chan, secs)]"""
    out = []
    ns = {"a": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015"}
    root = ET.fromstring(xml)
    chan = (root.findtext("a:title", "", ns) or "")[:60]
    for e in root.findall("a:entry", ns)[:15]:
        vid = e.findtext("yt:videoId", "", ns)
        title = e.findtext("a:title", "", ns)
        if re.fullmatch(r"[\w-]{11}", vid or "") and title:
            out.append((vid, title[:120], chan, 0))
    return out


def _walk(o, key, acc):
    if isinstance(o, dict):
        if key in o:
            acc.append(o[key])
        for v in o.values():
            _walk(v, key, acc)
    elif isinstance(o, list):
        for v in o:
            _walk(v, key, acc)


def _dur(txt):
    try:
        p = [int(x) for x in str(txt).split(":")]
    except ValueError:
        return 0
    s = 0
    for x in p:
        s = s * 60 + x
    return s


def parse_search(html):
    """صفحهٔ نتایج جست‌وجوی یوتیوب (ytInitialData): [(vid, title, chan, secs)]"""
    m = re.search(r"ytInitialData\s*=\s*(\{.*?\});\s*</script>", html, re.S)
    if not m:
        return []
    data = json.loads(m.group(1))
    items = []
    _walk(data, "videoRenderer", items)
    out = []
    for v in items:
        vid = v.get("videoId", "")
        if not re.fullmatch(r"[\w-]{11}", vid):
            continue
        try:
            title = "".join(r.get("text", "") for r in v["title"]["runs"])[:120]
        except (KeyError, TypeError):
            continue
        try:
            chan = v["ownerText"]["runs"][0]["text"][:60]
        except (KeyError, TypeError, IndexError):
            chan = ""
        secs = _dur(v.get("lengthText", {}).get("simpleText", "")) if isinstance(v.get("lengthText"), dict) else 0
        if secs == 0:        # زنده یا بدون مدت؛ رد
            continue
        out.append((vid, title, chan, secs))
    return out


def resolve_handle(handle):
    if handle in _chan_cache:
        return _chan_cache[handle]
    html = _get("https://www.youtube.com/@" + urllib.parse.quote(handle))
    m = re.search(r'"channelId":"(UC[\w-]{22})"', html) or re.search(r"channel_id=(UC[\w-]{22})", html)
    if not m:
        raise ValueError("کانال پیدا نشد")
    _chan_cache[handle] = m.group(1)
    return m.group(1)


def fetch_source(src):
    kind, val, lang, cat = src
    if os.environ.get("CLIPS_FAKE"):   # فقط برای آزمایش
        base = abs(hash(val)) % 10**6
        return [("T%06d%04d" % (base, i), "%s %d" % (val, i), "کانال آزمایشی", 60) for i in range(6)]
    if kind == "h":
        cid = resolve_handle(val)
        return parse_feed(_get("https://www.youtube.com/feeds/videos.xml?channel_id=" + cid))
    # فقط ویدیو، کوتاه‌تر از ۲۰ دقیقه (برای فیلم تا ۶۰ دقیقه)
    sp = "EgIQAQ%253D%253D"
    items = parse_search(_get("https://www.youtube.com/results?search_query=" + urllib.parse.quote(val) + "&sp=" + sp))
    lim = 3600 if cat == "movie" else 1200
    return [i for i in items if 5 <= i[3] <= lim]


# ------------------------------------------------------------------ ذخیره و انتخاب
BAD = re.compile(r"(?i)\b(18\+|xxx|porn|nsfw)\b|سکس|برهنه")


def refresh_sync(db, only=None, pause=1.5):
    """همهٔ منابع را (با فاصله) می‌خواند و کلیپ‌های تازه را ذخیره می‌کند. تعداد تازه‌ها را برمی‌گرداند."""
    new = 0
    srcs = SOURCES if only is None else only
    for src in srcs:
        key = src[0] + ":" + src[1]
        try:
            items = fetch_source(src)
            n = 0
            for vid, title, chan, secs in items:
                if BAD.search(title):
                    continue
                cur = db.execute(
                    "INSERT OR IGNORE INTO clips(vid,title,chan,lang,cat,ts,secs) VALUES(?,?,?,?,?,?,?)",
                    (vid, title, chan, src[2], src[3], time.time() - random.random() * 600, secs),
                )
                n += cur.rowcount
            db.commit()
            new += n
            status[key] = (time.time(), "ok %d/%d" % (n, len(items)))
        except Exception as e:  # noqa: BLE001
            status[key] = (time.time(), "خطا: %s %s" % (type(e).__name__, str(e)[:60]))
        time.sleep(pause)
    db.execute("DELETE FROM clips WHERE vid NOT IN (SELECT vid FROM clips ORDER BY ts DESC LIMIT ?)", (MAX_KEEP,))
    db.commit()
    return new


def pick(db, langs=None, after=0.0, before=0.0, n=8):
    """چند کلیپ را ترکیبی از زبان‌ها و دسته‌ها برمی‌گرداند.
    after: فقط تازه‌تر از این زمان؛ before: قدیمی‌تر (برای «بیشتر»)."""
    langs = [l for l in (langs or LANGS) if l in LANGS] or list(LANGS)
    q, a = "SELECT vid,title,chan,lang,cat,ts,secs FROM clips WHERE lang IN (%s)" % ",".join("?" * len(langs)), list(langs)
    if after:
        q += " AND ts>?"
        a.append(after)
    if before:
        q += " AND ts<?"
        a.append(before)
    q += " ORDER BY ts DESC LIMIT 200"
    rows = db.execute(q, a).fetchall()
    # از هر زبان به‌نوبت یکی بردار تا فهرست متنوع باشد
    buckets = {l: [r for r in rows if r[3] == l] for l in langs}
    out = []
    while len(out) < n and any(buckets.values()):
        for l in langs:
            if buckets[l] and len(out) < n:
                out.append(buckets[l].pop(0))
    return [dict(vid=r[0], title=r[1], chan=r[2], lang=r[3], cat=r[4], ts=r[5]) for r in sorted(out, key=lambda r: -r[5])]


def report():
    lines = []
    for k, (t, s) in status.items():
        lines.append("%s — %s (%d دقیقه پیش)" % (k, s, (time.time() - t) / 60))
    return lines


async def loop(db):
    await asyncio.sleep(20)
    while True:
        try:
            await asyncio.to_thread(refresh_sync, db)
        except Exception as e:  # noqa: BLE001
            print("[clips] error %s: %s" % (type(e).__name__, e), flush=True)
        await asyncio.sleep(3 * 3600)
