"""Background mode: `Kelid.exe --bot` runs only the Telegram bot (no window), forever.
It answers messages and sends the morning digest. A heartbeat file tells the normal app not to start a second bot."""
import os
import sys
import time
from pathlib import Path

HEART = Path.home() / ".kelid" / "bot.alive"
STOP = Path.home() / ".kelid" / "bot.stop"
STALE = 75  # seconds without a heartbeat -> considered dead


def running():
    """True when a background bot (another process) is alive."""
    try:
        t, pid = HEART.read_text().split()
        return time.time() - float(t) < STALE and int(pid) != os.getpid()
    except Exception:  # noqa: BLE001
        return False


def _beat():
    HEART.parent.mkdir(exist_ok=True)
    HEART.write_text(f"{time.time()} {os.getpid()}")


def run_bot():
    from .db import DB, default_path
    from .ai import AI
    from .telegram import Telegram, BotListener, build_digest
    from .util import now
    if running():
        return 0
    try:  # PDF cards need Qt's font system, but no window
        from PySide6.QtGui import QGuiApplication
        from .app import load_fonts
        global _qapp
        _qapp = QGuiApplication.instance() or QGuiApplication([])
        load_fonts()
    except Exception:  # noqa: BLE001
        pass
    STOP.unlink(missing_ok=True)
    db = DB(default_path())
    tg, ai = Telegram(db), AI(db)
    print(f"[kelid-bot] token {'set (bot id ' + tg.token.split(':')[0] + ')' if tg.token else 'MISSING'}, owner chat {tg.chat or 'MISSING'}", flush=True)
    if not tg.ready():
        print("[kelid-bot] the data has no bot token/owner chat: upload the current kelid.db from Windows to the dataset", flush=True)
    bot = None
    last_cfg = None
    try:
        while not STOP.exists():
            _beat()
            db.con.commit()
            tg.reload(); ai.reload()
            cfg = (tg.token, tg.chat)
            if cfg != last_cfg or bot is None or not bot.running:
                if bot:
                    bot.stop()
                    time.sleep(1)
                bot = BotListener(tg, db.path, ai)
                bot.start()
                last_cfg = cfg
            try:
                from .alerts import new_matches
                if tg.ready() and (db.get("tg_alerts") or "1") == "1":
                    for msg in new_matches(db):
                        tg.send(msg)
            except Exception:  # noqa: BLE001
                pass
            try:
                t = now()
                if tg.ready() and (db.get("tg_daily") or "1") == "1" and t.hour >= 8 and db.get("tg_last_digest") != t.date().isoformat():
                    text = build_digest(db, db.get("tg_last_digest_at"))
                    db.put("tg_last_digest", t.date().isoformat())
                    db.put("tg_last_digest_at", t.isoformat())
                    if text:
                        tg.send(text)
            except Exception:  # noqa: BLE001
                pass
            try:
                from . import team
                if tg.ready():
                    team.send_digests(db, tg)
                    team.send_weekly_and_visits(db, tg)
            except Exception:  # noqa: BLE001
                pass
            try:
                from . import webapi5
                webapi5.morning_push(db)
                from . import webapi6
                webapi6.owner_weekly(db)
                if tg.ready():
                    webapi5.flush_tg(db, tg)
            except Exception:  # noqa: BLE001
                pass
            time.sleep(20)
    finally:
        if bot:
            bot.stop()
        try:
            HEART.unlink()
        except OSError:
            pass
    return 0
