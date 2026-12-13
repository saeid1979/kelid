"""Client <-> property matching. Plain scoring, no AI needed, so it is fast and explainable."""
import re
from .util import ascii_digits, normalize_text, days_since, fa
from .db import STALE_LISTING_DAYS

STOP = set("برای یک دو سه با از در به که را این آن حوالی نزدیک مثلا مثل یا و تا متر متری آپارتمان واحد ملک".split())


def _words(s):
    return {w for w in re.split(r"[\s،,.:؛/\-]+", normalize_text(s or "")) if len(w) >= 3 and w not in STOP}


def _range(note):
    t = ascii_digits(note or "")
    m = re.search(r"(\d+)\s*(?:تا|-)\s*(\d+)\s*(?:متر|م)", t)
    if m:
        a, b = int(m.group(1)), int(m.group(2))
        return min(a, b), max(a, b)
    m = re.search(r"(\d+)\s*(?:متر|م)", t)
    if m:
        v = int(m.group(1))
        return v * 0.9, v * 1.1
    return None


def score(client, prop):
    """Return (score 0-100, reasons) or None when they cannot match at all."""
    if client["kind"] != prop["kind"]:
        return None
    pts, why = 25, ["نوع نیاز یکی است"]
    budget, price = client["budget"] or 0, prop["price"] or 0
    if budget and price:
        r = price / budget
        if r > 1.25:
            return None
        if r <= 1:
            pts += 35 if r >= 0.6 else 20
            why.append("در بودجه است")
        else:
            pts += 12
            why.append("کمی بالاتر از بودجه")
    rng = _range(client["note"])
    if rng and prop["m2"]:
        if rng[0] <= prop["m2"] <= rng[1]:
            pts += 20
            why.append("متراژ مطابق خواسته")
    hay = _words(prop["title"] + " " + (prop["area"] or "") + " " + (prop["address"] or ""))
    common = _words(client["note"]) & hay
    if common:
        pts += min(20, 10 * len(common))
        why.append("هم‌خوانی مکان/ویژگی: " + "، ".join(sorted(common)))
    if days_since(prop["updated_at"]) > STALE_LISTING_DAYS:
        pts -= 10
        why.append("آگهی کهنه است؛ قبل از معرفی تأیید کنید")
    return max(1, min(100, pts)), why


def props_for_client(db, client, limit=4):
    out = []
    for p in db.properties():
        s = score(client, p)
        if s:
            if s[0] > 25:  # type match alone is not a real match
                out.append((s[0], s[1], p))
    out.sort(key=lambda x: -x[0])
    return out[:limit]


def clients_for_property(db, prop, limit=5):
    out = []
    for c in db.clients():
        s = score(c, prop)
        if s and s[0] > 25:
            out.append((s[0], s[1], c))
    out.sort(key=lambda x: -x[0])
    return out[:limit]
