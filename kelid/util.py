"""Small helpers: Persian digits, Jalali dates, money formatting, text normalising."""
import re
from datetime import datetime, timedelta
from decimal import Decimal

FA = "۰۱۲۳۴۵۶۷۸۹"
_TO_ASCII = {ord(c): str(i) for i, c in enumerate(FA)}
_TO_ASCII.update({ord(c): str(i) for i, c in enumerate("٠١٢٣٤٥٦٧٨٩")})
MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"]
WEEKDAYS = ["دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه", "یک‌شنبه"]


def fa(value) -> str:
    """Western digits to Persian digits."""
    return str(value).translate({ord(str(i)): FA[i] for i in range(10)})


def ascii_digits(text: str) -> str:
    return str(text).translate(_TO_ASCII)


def parse_int(text: str) -> int:
    digits = re.sub(r"\D", "", ascii_digits(text))
    return int(digits) if digits else 0


def fa_number(n) -> str:
    return fa(f"{int(n):,}").replace(",", "٬")


def money(toman: int, unit: bool = True) -> str:
    """12_500_000_000 -> '۱۲٫۵ میلیارد تومان'."""
    v = Decimal(int(toman))
    if v >= 10**9:
        num, word = v / 10**9, "میلیارد"
    elif v >= 10**6:
        num, word = v / 10**6, "میلیون"
    else:
        return fa_number(v) + (" تومان" if unit else "")
    text = f"{num:.1f}".rstrip("0").rstrip(".")
    text = fa(text).replace(".", "٫")
    return f"{text} {word}" + (" تومان" if unit else "")


def g2j(gy: int, gm: int, gd: int):
    g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
    gy2 = gy + 1 if gm > 2 else gy
    days = 355666 + 365 * gy + (gy2 + 3) // 4 - (gy2 + 99) // 100 + (gy2 + 399) // 400 + gd + g_d_m[gm - 1]
    jy = -1595 + 33 * (days // 12053)
    days %= 12053
    jy += 4 * (days // 1461)
    days %= 1461
    if days > 365:
        jy += (days - 1) // 365
        days = (days - 1) % 365
    if days < 186:
        jm, jd = 1 + days // 31, 1 + days % 31
    else:
        jm, jd = 7 + (days - 186) // 30, 1 + (days - 186) % 30
    return jy, jm, jd


def jalali_long(dt: datetime) -> str:
    jy, jm, jd = g2j(dt.year, dt.month, dt.day)
    return f"{WEEKDAYS[dt.weekday()]} {fa(jd)} {MONTHS[jm - 1]} {fa(jy)}"


def jalali_month(dt: datetime) -> str:
    return MONTHS[g2j(dt.year, dt.month, dt.day)[1] - 1]


def now() -> datetime:
    return datetime.now().replace(microsecond=0)


def days_since(iso: str) -> int:
    return max(0, (now() - datetime.fromisoformat(iso)).days)


def ago(days: int) -> str:
    return (now() - timedelta(days=days)).isoformat()


def normalize_text(s: str) -> str:
    """Arabic ي/ك to Persian ی/ک, digits to ASCII, drop punctuation and spaces.
    Used for duplicate detection and for searching."""
    s = ascii_digits(s or "").replace("ي", "ی").replace("ك", "ک").replace("‌", "")
    s = re.sub(r"[\s\-_.,،:؛/\\()]+", "", s)
    return s.lower()
