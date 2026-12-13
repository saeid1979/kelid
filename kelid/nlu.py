"""Understands everyday Persian sentences without any AI.
rule_command(db, text) -> one canonical bot command line, or None if the sentence is not understood."""
import re

from .util import ascii_digits, normalize_text

KNOWN = ("start", "کمک", "help", "راهنما", "ثبت", "گزارش", "report", "امروز", "today", "مشتری", "client",
         "ملک", "property", "پیگیری", "followup", "انجام", "done", "پیشنهاد", "suggest", "پیام", "message", "تماس", "پست", "کارت", "خریداران", "خریدارها", "خریدار", "مستاجران", "مستأجران", "سازندگان")

DAY_WORDS = (("پس‌فردا", "پس‌فردا"), ("پسفردا", "پس‌فردا"), ("پس فردا", "پس‌فردا"), ("فردا", "فردا"), ("امروز", "امروز"))
FILLERS = r"(?:لطفا|لطفاً|یه|یک|را|رو|که|باید|بنویس|بذار|بزار|ثبت کن|بنداز|یادم|یاد‌آوری|یادآوری|تا|بعد)"


def _clean(text):
    t = ascii_digits(text or "").replace("ي", "ی").replace("ك", "ک").replace("‌", "‌")
    return re.sub(r"\s+", " ", t).strip()


def looks_like_ad(t):
    """A pasted ad: has an area in metres and a price/deal word."""
    has_m2 = re.search(r"\d+\s*(?:متر|م\b)", t)
    has_price = re.search(r"\d[\d٫\.]*\s*(?:میلیارد|میلیون|هزار)|قیمت|رهن|اجاره|فروش", t)
    return bool(has_m2 and has_price)


def _client_in(db, t):
    """Longest client name (full, then first/last word) that occurs in the sentence."""
    if db is None:
        return None
    nt = normalize_text(t)
    best = None
    for c in db.clients():
        full = c["name"].strip()
        cands = [full] + [w for w in full.split() if len(w) >= 3 and w not in ("آقای", "خانم", "دکتر", "مهندس", "حاج")]
        for cand in cands:
            n = normalize_text(cand)
            if n and n in nt and (best is None or len(n) > len(best[1])):
                best = (c, n, cand)
    return best


def _day(t):
    for w, canon in DAY_WORDS:
        if w in t:
            return w, canon
    m = re.search(r"(\d+)\s*روز\s*(?:دیگه|دیگر|بعد)", t)
    if m:
        return m.group(0), m.group(1)
    return None, None


def rule_command(db, text):
    t = _clean(text)
    if not t:
        return None
    first = t.lstrip("/").split(" ")[0].split("@")[0].lower()
    if first in KNOWN:
        return None  # already a real command
    if re.fullmatch(r"(سلام|درود|hi|hello|وقت بخیر|صبح بخیر)[ !.]*", t, re.I):
        return "start"

    if looks_like_ad(t) and not re.search(r"مشتری|خریدار|دنبال", t):
        return "ثبت ملک " + t

    m = re.fullmatch(r"(?:پیگیری\s*)?(?:شماره\s*)?(\d+)\s*(?:انجام شد|تموم شد|تمام شد|انجام)|(?:انجام شد|تموم شد)\s*(\d+)", t)
    if m:
        return "انجام " + (m.group(1) or m.group(2))

    if re.search(r"(لیست|فهرست|همه|کی[ا‌]?|کدوم).{0,12}(خریدار|مشتری.{0,6}خرید)|خریدارا|خریدارها", t):
        return "خریداران"
    if re.search(r"(لیست|فهرست|همه).{0,12}مستاجر|مستاجرا", t):
        return "مستاجران"
    if re.search(r"گزارش|آمار|وضعیت (?:کلی|این ماه|ماه)|خلاصه", t) and not _client_in(db, t):
        return "گزارش"
    if re.search(r"پیشنهاد|تطبیق|کدوم ملک.*کدوم مشتری|ملک.*مناسب", t) and not _client_in(db, t):
        return "پیشنهاد"
    if re.search(r"(کار|کارها|کارای|برنامه|پیگیری|پیگیری‌ها|پیگیری ها|تماس|تماس‌ها)\w*\s*(?:ی\s*)?امروز|امروز.*(چی|چه|کار|پیگیری|برنامه)|عقب.?افتاده", t):
        return "امروز"

    # new client: "مشتری جدید ..." or a phone number together with the word مشتری
    if re.search(r"مشتری\s*جدید|ثبت\s*مشتری|یه\s*مشتری|مشتری.*09\d{9}", t) and not t.startswith("ثبت"):
        body = re.sub(r"^(?:یه|یک)?\s*مشتری\s*(?:جدید)?\s*(?:ثبت کن)?[:،]?\s*", "", t)
        body = re.sub(r"\s*ثبت کن\s*$", "", body).strip()
        if body:
            return "ثبت مشتری " + body

    hit = _client_in(db, t)
    dword, dcanon = _day(t)

    # a call that already happened -> call log (note + follow-up)
    if hit and re.search(r"صحبت کردم|حرف زدم|زنگ زدم|تماس گرفتم|تلفنی|جلسه داشتم|دیدمش|ملاقات کردم|باهاش|باهاشون|بهش گفتم|گفت", t):
        return "تماس " + t

    # follow-up: "فردا به حسین زنگ بزن برای بازدید"
    if hit and dword and re.search(r"زنگ|تماس|پیگیری|یادم|یادآوری|پیام|جلسه|بازدید|ملاقات|کار|برو|ببین|هماهنگ", t):
        c, n, cand = hit
        rest = t.replace(dword, " ")
        rest = re.sub(re.escape(cand), " ", rest)
        rest = re.sub(r"(?<!\S)(?:به|با|از|آقای|خانم|دکتر|مهندس|حاج)(?!\S)", " ", rest)
        rest = re.sub(r"(?<!\S)" + FILLERS + r"(?!\S)", " ", rest)
        rest = re.sub(r"(?:زنگ|تماس)\s*(?:بزنم|بزنی|بزن|بگیرم|بگیری|بگیر)", "تماس", rest)
        rest = re.sub(r"(?<!\S)برای(?=\s*$)|^\s*برای(?!\S)", " ", rest)
        rest = re.sub(r"\s+", " ", rest).strip(" ،,.")
        return f"پیگیری {cand} {dcanon} {rest or 'تماس'}"

    if hit and re.search(r"پیام|متن|متنی|بنویس.*برا|برا.*بنویس", t):
        return "پیام " + hit[2]

    if hit and not dword:
        return "مشتری " + hit[2]

    m = re.search(r"(?:دنبال|جستجو|پیدا کن|نشون بده|نشان بده|لیست)\s*(?:ملک|آپارتمان|زمین|مغازه|ویلا)?\s*([^\s،,.]+)?", t)
    if re.search(r"ملک|آپارتمان|زمین|مغازه|ویلا|خونه|خانه", t) and re.search(r"پیدا|جستجو|نشون|نشان|لیست|دارم|داریم|هست", t):
        words = [w for w in re.split(r"[\s،,.؟?]+", t)
                 if w and not re.fullmatch(r"(?:ملک|ملکی|آپارتمان|زمین|مغازه|ویلا|خونه|خانه|پیدا|کن|کنم|نشون|نشان|بده|بدم|لیست|دارم|داریم|هست|در|توی|تو|یه|یک|برام|برای|من|رو|را|ها|های|\d+)", w)]
        if words:
            return "ملک " + words[-1]
    return None


def normalize_command(text):
    """Fixes sentences that start with a real command word but are phrased naturally.
    'مشتری جدید ...' -> 'ثبت مشتری ...', 'انجام شد 3' -> 'انجام 3', 'ملک نخل پیدا کن' -> 'ملک نخل'."""
    t = _clean(text).lstrip("/")
    w = t.split(" ")
    if not w:
        return text
    head, rest = w[0], " ".join(w[1:])
    if head == "مشتری" and rest.startswith("جدید"):
        return "ثبت مشتری " + rest[4:].strip()
    if head == "انجام":
        m = re.search(r"\d+", rest)
        if m:
            return "انجام " + m.group(0)
    if head in ("مشتری", "ملک"):
        rest = re.sub(r"(?:(?<=\s)|^)(?:رو|را|پیدا|کن|نشون|نشان|بده|بدم|ببین|پیداکن)(?=\s|$)", " ", rest)
        return head + " " + re.sub(r"\s+", " ", rest).strip()
    return text
