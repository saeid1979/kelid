"""Match alerts: when a new property or client appears (anywhere), tell the owner on Telegram who/what fits."""
from .db import KINDS
from .match import clients_for_property, props_for_client
from .util import fa, money

MIN_SCORE = 50
MAX_PER_ROUND = 5


def _skips(db):
    return {int(x) for x in (db.get("tg_match_skip") or "").split(",") if x.strip().lstrip("-").isdigit()}


def skip(db, kind, id_):
    """Remember ids already announced in a Telegram reply, so they are not announced twice."""
    key = "tg_match_skip"
    s = _skips(db) | {int(id_) if kind == "p" else -int(id_)}
    db.put(key, ",".join(str(i) for i in sorted(s)[-200:]))


def new_matches(db):
    """Returns messages for properties / clients added since the last call. First call only sets the starting point."""
    pmax = (db.one("SELECT MAX(id) m FROM properties") or {"m": 0})["m"] or 0
    cmax = (db.one("SELECT MAX(id) m FROM clients") or {"m": 0})["m"] or 0
    pl, cl = db.get("tg_match_p"), db.get("tg_match_c")
    if pl is None or cl is None:
        db.put("tg_match_p", pmax); db.put("tg_match_c", cmax)
        return []
    pl, cl = int(pl), int(cl)
    skips = _skips(db)
    out = []
    for p in db.q("SELECT * FROM properties WHERE id>? AND status='active' ORDER BY id", pl):
        if p["id"] in skips:
            continue
        hits = [(sc, c) for sc, _, c in clients_for_property(db, p, 4) if sc >= MIN_SCORE]
        if hits:
            out.append(f"🆕 ملک تازه: {p['title']}\n{KINDS[p['kind']]} · {fa(int(p['m2'] or 0))} متر · {money(p['price'])}\n"
                       "🎯 مناسب برای: " + "، ".join(f"{c['name']} ({fa(sc)}٪)" for sc, c in hits))
    for c in db.q("SELECT * FROM clients WHERE id>? ORDER BY id", cl):
        if -c["id"] in skips:
            continue
        hits = [(sc, p) for sc, _, p in props_for_client(db, c, 3) if sc >= MIN_SCORE]
        if hits:
            out.append(f"🆕 مشتری تازه: {c['name']} · بودجه {money(c['budget'])}\n"
                       "🏠 ملک‌های مناسب: " + "، ".join(f"{p['title']} ({fa(sc)}٪)" for sc, p in hits))
    db.put("tg_match_p", pmax); db.put("tg_match_c", cmax)
    return out[:MAX_PER_ROUND]
