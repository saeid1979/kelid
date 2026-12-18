"""Team server: one shared database, logins, roles and an audit log.

Run:  python -m kelid.server --port 8765            (first run prints the admin password)
      python -m kelid.server adduser <name> <admin|agent>
      python -m kelid.server passwd <name>
      python -m kelid.server users
Use HTTPS (--cert/--key), a VPN (Tailscale/WireGuard) or a reverse proxy; never expose plain HTTP to the internet.
"""
import argparse
import getpass
import hashlib
import hmac
import json
import os
import re
import secrets
import socket
import sqlite3
import ssl
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from .db import DB, default_path
from . import io_tools

READ = {"q", "one", "get", "properties", "deals", "stats", "alerts", "clients", "followups", "project", "phases",
        "units", "payments", "docs", "find_duplicates", "deals_of_client", "commissions"}
SECRET_KEYS = {"ai_key", "ai_base", "ai_model", "tg_token", "tg_chat", "tg_daily"}
SESSION_HOURS = 12
READ_ACT = {"audit", "project_list", "tg_code", "analytics", "nl_search", "price_suggest", "comm_report", "week_summary", "agency_get",
            "contract_html", "report_html", "broadcast", "photo_list", "comm_settings", "totp_setup",
            "client_scores", "smart_followups", "client_info", "occasions", "market", "dup_check", "dup_scan", "compare", "tag_list", "props_by_tag",
            "deal_progress", "notif", "gsearch", "export_csv", "health", "finance_report", "receipt_html", "leaderboard", "sessions_list", "prop_meta_get", "price_hist_get",
            "ask", "call_summary", "translate_ad", "history_restore_x", "daily_plan", "calendar", "forecast", "valuation", "data_gaps", "ad_pack",
            "props_inactive", "lock_touch", "activity_report", "sources_report", "prop_feedback", "prop_public_get", "showcase_set", "contract_extra", "ad_parse", "client_source_get", "deal_split_get"}
# what an agent may call through /rpc (everything else: admin only). Lists are filtered to his own / unassigned items.
AGENT_RPC = {"properties", "deals", "clients", "followups", "deals_of_client", "stats", "alerts", "find_duplicates", "dup_key",
             "project", "phases", "units", "docs", "add_followup", "toggle_followup", "move_deal", "confirm_property", "set_property_status"}

USERS_SQL = """CREATE TABLE IF NOT EXISTS users(name TEXT PRIMARY KEY, salt TEXT, hash TEXT, role TEXT, created TEXT);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, at TEXT, user TEXT, method TEXT, args TEXT);"""


def _hash(pw, salt):
    return hashlib.pbkdf2_hmac("sha256", pw.encode(), bytes.fromhex(salt), 200_000).hex()


def _ser(o):
    if isinstance(o, sqlite3.Row):
        return {k: o[k] for k in o.keys()}
    if isinstance(o, (list, tuple)):
        return [_ser(x) for x in o]
    if isinstance(o, dict):
        return {k: _ser(v) for k, v in o.items()}
    return o


class State:
    def __init__(self, path, demo=False):
        self.db = DB(path, seed=demo)
        self.db.con.close()
        self.db.con = sqlite3.connect(self.db.path, check_same_thread=False, timeout=15)
        self.db.con.row_factory = sqlite3.Row
        self.db.con.executescript(USERS_SQL)
        cols = {r[1] for r in self.db.con.execute("PRAGMA table_info(users)")}
        for c in ("alias", "tg_chat", "totp_secret"):
            if c not in cols:
                self.db.con.execute(f"ALTER TABLE users ADD COLUMN {c} TEXT DEFAULT ''")
        if "totp_on" not in cols:
            self.db.con.execute("ALTER TABLE users ADD COLUMN totp_on INTEGER DEFAULT 0")
        self.db.con.commit()
        self.lock = threading.Lock()
        self.sessions = {}  # token -> (name, role, expires)
        self.fails = {}  # ip -> (count, first_time)

    # users
    def add_user(self, name, pw, role):
        salt = secrets.token_hex(16)
        with self.lock:
            self.db.con.execute("INSERT INTO users(name,salt,hash,role,created) VALUES(?,?,?,?,datetime('now')) "
                                "ON CONFLICT(name) DO UPDATE SET salt=excluded.salt, hash=excluded.hash, role=excluded.role",
                                (name, salt, _hash(pw, salt), role))
            self.db.con.commit()

    def users(self):
        return [dict(r) for r in self.db.con.execute("SELECT name, role, created, alias, (tg_chat<>'' AND tg_chat IS NOT NULL) AS tg FROM users")]

    def login(self, name, pw, ip, code=None, ua=""):
        c, t0 = self.fails.get(ip, (0, time.time()))
        if time.time() - t0 > 600:
            c, t0 = 0, time.time()
        if c >= 8:
            return None, "تلاش‌های ناموفق زیاد بود؛ چند دقیقه صبر کن"
        with self.lock:
            r = self.db.con.execute("SELECT * FROM users WHERE name=?", (name,)).fetchone()
        ok = r and hmac.compare_digest(_hash(pw, r["salt"]), r["hash"])
        if not ok:
            self.fails[ip] = (c + 1, t0)
            return None, "نام کاربری یا رمز درست نیست"
        if r["totp_on"]:
            from .webapi2 import totp_ok
            if not code:
                return {"need_code": True}, None
            if not totp_ok(r["totp_secret"], code):
                self.fails[ip] = (c + 1, t0)
                return None, "کد دومرحله‌ای درست نیست"
        self.fails.pop(ip, None)
        tok = secrets.token_urlsafe(32)
        self.sessions[tok] = (r["name"], r["role"], time.time() + SESSION_HOURS * 3600)
        if not hasattr(self, "smeta"):
            self.smeta = {}
        self.smeta[tok] = {"ip": ip, "ua": ua, "at": time.strftime("%Y-%m-%d %H:%M")}
        return {"token": tok, "name": r["name"], "role": r["role"]}, None

    def has_user(self, name):
        return self.db.con.execute("SELECT 1 FROM users WHERE name=?", (name,)).fetchone() is not None

    def manage_users(self, me, data):
        """Admin only: list / save (create or change password+role) / delete."""
        act = data.get("action")
        if act == "list":
            return {"users": self.users()}
        name = str(data.get("name", "")).strip()
        if act == "save":
            pw, role = str(data.get("password", "")), data.get("role", "agent")
            if not re.fullmatch(r"[A-Za-z0-9_.\-\u0600-\u06FF]{2,30}", name):
                raise ValueError("نام کاربری ۲ تا ۳۰ نویسه باشد (حرف، عدد، _ . -)")
            if len(pw) < 6:
                raise ValueError("رمز حداقل ۶ نویسه باشد")
            if role not in ("admin", "agent", "viewer"):
                raise ValueError("نقش نامعتبر است")
            if name != me and role != "admin" and self._is_last_admin(name):
                raise ValueError("باید دست‌کم یک مدیر بماند")
            self.add_user(name, pw, role)
            self._drop_sessions(name)
            return {"ok": True}
        if act == "delete":
            if name == me:
                raise ValueError("نمی‌توانی خودت را حذف کنی")
            if self._is_last_admin(name):
                raise ValueError("باید دست‌کم یک مدیر بماند")
            with self.lock:
                self.db.con.execute("DELETE FROM users WHERE name=?", (name,))
                self.db.con.commit()
            self._drop_sessions(name)
            return {"ok": True}
        raise ValueError("دستور نامعتبر")

    def _is_last_admin(self, name):
        admins = [u["name"] for u in self.users() if u["role"] == "admin"]
        return admins == [name]

    def _drop_sessions(self, name):
        for t in [t for t, v in self.sessions.items() if v[0] == name]:
            self.sessions.pop(t, None)

    def change_own_password(self, name, old, new, ip):
        if len(new) < 6:
            raise ValueError("رمز جدید حداقل ۶ نویسه باشد")
        with self.lock:
            r = self.db.con.execute("SELECT * FROM users WHERE name=?", (name,)).fetchone()
        if not r or not hmac.compare_digest(_hash(old, r["salt"]), r["hash"]):
            raise ValueError("رمز فعلی درست نیست")
        self.add_user(name, new, r["role"])
        return {"ok": True}

    def match(self, data):
        from . import match
        with self.lock:
            if data.get("client"):
                c = self.db.one("SELECT * FROM clients WHERE id=?", int(data["client"]))
                res = match.props_for_client(self.db, c, 5) if c else []
            else:
                p = self.db.one("SELECT * FROM properties WHERE id=?", int(data.get("property", 0)))
                res = match.clients_for_property(self.db, p, 5) if p else []
        return [{"score": sc, "reasons": why, "item": _ser(it)} for sc, why, it in res]

    def snapshot_bytes(self):
        import tempfile
        tmp = Path(tempfile.mkdtemp()) / "kelid.db"
        dst = sqlite3.connect(tmp)
        with dst:
            self.db.con.backup(dst)
        dst.close()
        data = tmp.read_bytes()
        tmp.unlink()
        tmp.parent.rmdir()
        return data

    def who(self, tok):
        s = self.sessions.get(tok)
        if not s or s[2] < time.time():
            self.sessions.pop(tok, None)
            return None
        return s

    def act(self, user, role, action, data):
        from . import webapi, webapi2
        if action in webapi2.SLOW:
            return _ser(webapi2.act_slow(self, user, role, action, data))
        from . import webapi3, webapi4
        if role == "viewer" and not (action in READ_ACT or action.endswith(("_list", "_get", "_status", "_info", "get"))):
            raise PermissionError("حساب «مشاهده‌گر» فقط اجازهٔ دیدن دارد")
        if action in webapi3.SLOW:
            return _ser(webapi3.act_slow(self, user, role, action, data))
        from . import webapi5
        if action in webapi5.SLOW:
            if role == "viewer":
                raise PermissionError("حساب «مشاهده‌گر» فقط اجازهٔ دیدن دارد")
            return _ser(webapi5.act_slow(self, user, role, action, data))
        if action in webapi4.SLOW:
            return _ser(webapi4.act_slow(self, user, role, action, data))
        with self.lock:
            try:
                webapi4.before(self, user, action, data)
            except Exception:  # noqa: BLE001
                pass
            out = webapi.act(self, user, role, action, data)
            try:
                webapi3.after(self, action, data, out)
            except Exception:  # noqa: BLE001
                pass
            if not action.endswith(("_list", "_get", "_status", "get")) and action not in READ_ACT:
                self.db.con.execute("INSERT INTO audit(at,user,method,args) VALUES(datetime('now'),?,?,?)",
                                    (user, action, json.dumps(data, ensure_ascii=False)[:300] if action != "photo_add" else "photo"))
                self.db.con.commit()
        if action == "property_add" and isinstance(out, dict) and out.get("id"):
            threading.Thread(target=self._notify_new_property, args=(out["id"], user), daemon=True).start()
        return _ser(out)

    def _notify_new_property(self, pid, user):
        """Tell the agents (on Telegram) whose clients fit a new property. The owner is told by the bot itself."""
        try:
            from . import match
            from .telegram import Telegram
            from .db import KINDS
            from .util import fa, money
            with self.lock:
                p = self.db.one("SELECT * FROM properties WHERE id=?", pid)
                hits = [(sc, c) for sc, _w, c in match.clients_for_property(self.db, p, 6) if sc >= 60]
                chats = {r["name"]: r["tg_chat"] for r in self.db.con.execute("SELECT name, tg_chat FROM users WHERE tg_chat<>'' AND tg_chat IS NOT NULL")}
                tg = Telegram(self.db)
            mine = {}
            for sc, c in hits:
                who = (c["agent"] or "") if "agent" in c.keys() else ""
                if who in chats and who != user:
                    mine.setdefault(who, []).append((sc, c))
            for who, lst in mine.items():
                msg = (f"🆕 ملک تازه: {p['title']}\n{KINDS[p['kind']]} · {fa(int(p['m2'] or 0))} متر · {money(p['price'])}\n"
                       "🎯 مناسب برای مشتری‌های تو: " + "، ".join(f"{c['name']} ({fa(sc)}٪)" for sc, c in lst))
                tg.send(msg, chat=chats[who])
        except Exception as e:  # noqa: BLE001
            print("[kelid] match notify failed:", e, flush=True)

    def _owns_client(self, role, user, cid):
        from . import webapi
        r = self.db.con.execute("SELECT agent FROM clients WHERE id=?", (int(cid),)).fetchone()
        return role == "admin" or (r is not None and webapi.can(role, webapi.names_of(self, user), r["agent"]))

    def rpc(self, user, role, method, args, kwargs=None):
        from . import webapi
        kwargs = kwargs or {}
        if method.startswith("_") or method in ("con", "path", "seed", "seed_clients"):
            raise PermissionError("این دستور مجاز نیست")
        if role != "admin" and method not in AGENT_RPC:
            raise PermissionError("این کار فقط برای مدیر است")
        if role == "viewer" and method not in READ:
            raise PermissionError("حساب «مشاهده‌گر» فقط اجازهٔ دیدن دارد")
        if method in ("q", "one", "x") and args and "users" in str(args[0]).lower().replace("audit", ""):
            raise PermissionError("دسترسی به جدول کاربران مجاز نیست")
        if method in ("q", "one", "x") and args and "audit" in str(args[0]).lower() and role != "admin":
            raise PermissionError("فقط مدیر")
        if method == "put" and args and args[0] in SECRET_KEYS and role != "admin":
            raise PermissionError("فقط مدیر می‌تواند تنظیمات هوش مصنوعی و تلگرام را تغییر دهد")
        fn = getattr(self.db, method, None)
        if not callable(fn):
            raise AttributeError(method)
        with self.lock:
            names = webapi.names_of(self, user)
            if role != "admin":
                if method == "stats":
                    return webapi.agent_stats(self, user)
                if method == "alerts":
                    return [list(a) for a in webapi.agent_alerts(self, user)]
                if method in ("add_followup", "deals_of_client") and args and not self._owns_client(role, user, args[0]):
                    raise PermissionError("این مشتری برای تو نیست")
                if method == "toggle_followup" and args:
                    f = self.db.con.execute("SELECT client_id FROM followups WHERE id=?", (int(args[0]),)).fetchone()
                    if not f or not self._owns_client(role, user, f["client_id"]):
                        raise PermissionError("این پیگیری برای تو نیست")
                if method in ("confirm_property", "set_property_status") and args:
                    pr = self.db.con.execute("SELECT agent FROM properties WHERE id=?", (int(args[0]),)).fetchone()
                    if not pr or not webapi.can(role, names, pr["agent"]):
                        raise PermissionError("این ملک برای تو نیست")
                if method == "move_deal" and args:
                    dl = self.db.con.execute("SELECT agent FROM deals WHERE id=?", (int(args[0]),)).fetchone()
                    if not dl or not webapi.can(role, names, dl["agent"]):
                        raise PermissionError("این معامله برای تو نیست")
            if method not in READ:
                self.db.con.execute("INSERT INTO audit(at,user,method,args) VALUES(datetime('now'),?,?,?)",
                                    (user, method, json.dumps([args, kwargs], ensure_ascii=False)[:300]))
            out = fn(*args, **kwargs)
            if role != "admin":
                if method == "clients":
                    out = [r for r in out if webapi.can(role, names, r["agent"])]
                elif method == "properties":
                    out = [r for r in out if webapi.can(role, names, r["agent"])]
                elif method == "deals":
                    out = [r for r in out if webapi.can(role, names, r["agent"])]
                elif method == "followups":
                    keep = {r["id"] for r in self.db.con.execute("SELECT id, agent FROM clients") if webapi.can(role, names, r["agent"])}
                    out = [r for r in out if r["client_id"] in keep]
        return _ser(out)


def _icon(size):
    """A plain brand-coloured PNG with a white key-like ring (pure Python, no image library)."""
    import struct
    import zlib
    cx, cy, r1, r2 = size * 0.4, size * 0.5, size * 0.2, size * 0.1
    rows = []
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            d = ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5
            ring = r2 <= d <= r1
            shaft = size * 0.4 <= x <= size * 0.84 and abs(y - cy) <= size * 0.04
            tooth = (size * 0.66 <= x <= size * 0.72 or size * 0.78 <= x <= size * 0.84) and cy <= y <= cy + size * 0.14
            row += bytes((255, 255, 255)) if (ring or shaft or tooth) else bytes((15, 92, 77))
        rows.append(bytes(row))
    def chunk(t, d):
        c = struct.pack(">I", len(d)) + t + d
        return c + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(b"".join(rows), 6)) + chunk(b"IEND", b""))


def make_handler(state):
    class H(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def _origin(self, override=""):
            """Public base URL for links we print or preview. Learned from the real Host (tunnel) and remembered for local use."""
            local_re = r"(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.0\.0\.0)"
            host = (self.headers.get("Host") or "").strip()
            if not re.fullmatch(r"[A-Za-z0-9.\-:]{1,100}", host):
                return ""
            if re.match(local_re, host):
                if override and re.fullmatch(r"https?://[A-Za-z0-9.\-:]{3,100}", override) and not re.match(r"https?://" + local_re, override):
                    return override
                return state.db.get("public_base") or f"http://{host}"
            proto = (self.headers.get("X-Forwarded-Proto") or "").split(",")[0].strip() or "https"
            base = f"{proto}://{host}"
            try:
                if state.db.get("public_base") != base:
                    with state.lock:
                        state.db.put("public_base", base)
            except Exception:  # noqa: BLE001
                pass
            return base

        def _ip(self):
            return self.headers.get("CF-Connecting-IP") or (self.headers.get("X-Forwarded-For") or "").split(",")[0].strip() or self.client_address[0]

        def _send(self, code, obj):
            body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def _file(self, path, ctype):
            data = Path(path).read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store" if ctype.startswith("text/html") else "max-age=86400")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            here = Path(__file__).resolve().parent
            if self.path in ("/", "/index.html", "/m"):
                return self._file(here / "web" / "index.html", "text/html; charset=utf-8")
            if self.path == "/font.ttf":
                return self._file(here / "fonts" / "Vazirmatn-Regular.ttf", "font/ttf")
            if self.path == "/font-bold.ttf":
                return self._file(here / "fonts" / "Vazirmatn-Bold.ttf", "font/ttf")
            u = urlparse(self.path)
            q = parse_qs(u.query)
            if u.path == "/manifest.json":
                return self._raw(200, "application/manifest+json", json.dumps({
                    "name": "کلید", "short_name": "کلید", "lang": "fa", "dir": "rtl", "start_url": "/", "display": "standalone",
                    "background_color": "#0f5c4d", "theme_color": "#0f5c4d",
                    "icons": [{"src": "/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any maskable"},
                              {"src": "/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable"}]}, ensure_ascii=False).encode())
            if u.path == "/sw.js":
                return self._raw(200, "application/javascript", b"self.addEventListener('install',e=>self.skipWaiting());self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));self.addEventListener('fetch',e=>{});")
            if u.path == "/_push":
                key = os.environ.get("KELID_LOCAL_KEY", "")
                if not key or self.headers.get("X-Kelid-Local", "") != key:
                    return self._send(403, {"error": "ممنوع"})
                from . import webapi5
                try:
                    since = int(parse_qs(u.query).get("since", ["-1"])[0])
                except ValueError:
                    since = -1
                return self._send(200, webapi5.push_poll(state, since))
            if u.path in ("/v", "/v/"):
                from . import webapi4
                page = webapi4.showcase_page(state)
                return self._raw(200, "text/html; charset=utf-8", page.encode()) if page else self._send(404, {"error": "ویترین فعال نیست"})
            if u.path.startswith("/f/"):
                from . import webapi3
                page = webapi3.intake_page(state, u.path[3:])
                return self._raw(200, "text/html; charset=utf-8", page.encode()) if page else self._send(404, {"error": "این فرم فعال نیست"})
            if u.path.startswith(("/c/", "/d/")):
                from . import webapi5
                page = (webapi5.cpage_page if u.path[1] == "c" else webapi5.deal_page)(state, u.path[3:])
                if page and u.path[1] == "c":
                    from . import webapi6
                    webapi6.track(state, "c", u.path[3:], self._ip(), self.headers.get("User-Agent", ""))
                return self._raw(200, "text/html; charset=utf-8", page.encode()) if page else self._send(404, {"error": "این صفحه فعال نیست"})
            if u.path.startswith(("/o/", "/sign/")):
                from . import webapi6
                if u.path.startswith("/o/"):
                    page = webapi6.owner_page(state, u.path[3:])
                    if page:
                        webapi6.track(state, "o", u.path[3:], self._ip(), self.headers.get("User-Agent", ""))
                else:
                    page = webapi6.sign_page(state, u.path[6:], self._origin(parse_qs(u.query).get("b", [""])[0]))
                return self._raw(200, "text/html; charset=utf-8", page.encode()) if page else self._send(404, {"error": "این صفحه فعال نیست"})
            if u.path.startswith("/pm/"):
                from . import webapi5
                svg = webapi5.public_map(state, u.path[4:])
                return self._raw(200, "image/svg+xml; charset=utf-8", svg.encode(), cache="public, max-age=300") if svg else self._send(404, {"error": "پیدا نشد"})
            if u.path.startswith("/cph/"):
                from . import webapi5
                try:
                    _x, _y, tk, fid = u.path.split("/")
                    fp = webapi5.cpage_photo(state, tk, int(fid))
                except (ValueError, TypeError):
                    fp = None
                if not fp:
                    return self._send(404, {"error": "پیدا نشد"})
                return self._raw(200, {".png": "image/png", ".webp": "image/webp"}.get(fp.suffix.lower(), "image/jpeg"), fp.read_bytes(), cache="public, max-age=3600")
            if u.path.startswith("/p/"):
                from . import webapi2
                page = webapi2.public_page(state, u.path[3:], self._origin())
                if page:
                    from . import webapi6
                    webapi6.track(state, "p", u.path[3:], self._ip(), self.headers.get("User-Agent", ""))
                return self._raw(200, "text/html; charset=utf-8", page.encode()) if page else self._send(404, {"error": "این آگهی دیگر فعال نیست"})
            if u.path.startswith("/pp/"):
                from . import webapi2
                try:
                    _x, _y, tk, fid = u.path.split("/")
                    fp = webapi2.public_photo(state, tk, int(fid))
                except (ValueError, TypeError):
                    fp = None
                if not fp:
                    return self._send(404, {"error": "پیدا نشد"})
                return self._raw(200, {".png": "image/png", ".webp": "image/webp"}.get(fp.suffix.lower(), "image/jpeg"), fp.read_bytes(), cache="public, max-age=3600")
            if u.path in ("/icon-192.png", "/icon-512.png"):
                return self._raw(200, "image/png", _icon(192 if "192" in u.path else 512), cache="max-age=86400")
            if u.path.startswith("/ddoc/"):
                s2 = state.who(q.get("k", [""])[0])
                if not s2:
                    return self._send(401, {"error": "نشست تمام شده"})
                try:
                    from . import webapi
                    with state.lock:
                        f = state.db.con.execute("SELECT dd.*, d.agent AS dagent FROM deal_docs dd JOIN deals d ON d.id=dd.deal_id WHERE dd.id=?", (int(u.path.rsplit("/", 1)[1]),)).fetchone()
                        ok = f and webapi.can(s2[1], webapi.names_of(state, s2[0]), f["dagent"])
                    path = Path(f["path"]) if ok else None
                    if not path or not path.is_file():
                        return self._send(404, {"error": "پیدا نشد"})
                    ct = {".png": "image/png", ".webp": "image/webp", ".pdf": "application/pdf"}.get(path.suffix.lower(), "image/jpeg")
                    return self._raw(200, ct, path.read_bytes(), cache="private, max-age=3600")
                except (ValueError, IndexError):
                    return self._send(404, {"error": "پیدا نشد"})
            if u.path.startswith(("/photo/", "/backup")):
                s = state.who(q.get("k", [""])[0])
                if not s:
                    return self._send(401, {"error": "وارد شو"})
                if u.path == "/backup":
                    if s[1] != "admin":
                        return self._send(403, {"error": "فقط مدیر"})
                    with state.lock:
                        data = state.snapshot_bytes()
                    return self._raw(200, "application/octet-stream", data, extra={"Content-Disposition": 'attachment; filename="kelid.db"'})
                try:
                    from . import webapi
                    with state.lock:
                        f = state.db.con.execute("SELECT pf.*, p.agent AS pagent FROM property_files pf JOIN properties p ON p.id=pf.property_id WHERE pf.id=?", (int(u.path.rsplit("/", 1)[1]),)).fetchone()
                        ok = f and webapi.can(s[1], webapi.names_of(state, s[0]), f["pagent"])
                    path = Path(f["path"]) if ok else None
                    if not path or not path.is_file():
                        return self._send(404, {"error": "پیدا نشد"})
                    ct = {".png": "image/png", ".webp": "image/webp"}.get(path.suffix.lower(), "image/jpeg")
                    return self._raw(200, ct, path.read_bytes(), cache="private, max-age=3600")
                except (ValueError, IndexError):
                    return self._send(404, {"error": "پیدا نشد"})
            self._send(200, {"ok": True, "app": "kelid"})

        def _raw(self, code, ctype, data, cache="no-cache", extra=None):
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", cache)
            self.send_header("X-Content-Type-Options", "nosniff")
            for k, v in (extra or {}).items():
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(data)

        def do_POST(self):
            try:
                n = int(self.headers.get("Content-Length", 0))
                if n > 9_000_000:
                    return self._send(413, {"error": "حجم زیاد است"})
                data = json.loads(self.rfile.read(n) or b"{}")
                if self.path.startswith("/c/"):
                    from . import webapi5
                    return self._send(200, webapi5.cpage_vote(state, self.path[3:], data, self.client_address[0]))
                if self.path.startswith("/f/"):
                    from . import webapi3
                    return self._send(200, webapi3.intake_submit(state, self.path[3:], data, self.client_address[0]))
                if self.path == "/login":
                    res, err = state.login(str(data.get("name", "")), str(data.get("password", "")), self.client_address[0], str(data.get("code", "") or ""), self.headers.get("User-Agent", ""))
                    return self._send(200, res) if res else self._send(401, {"error": err})
                s = state.who((self.headers.get("Authorization") or "").replace("Bearer ", ""))
                if not s:
                    return self._send(401, {"error": "نشست تمام شده؛ دوباره وارد شو"})
                if self.path == "/users":
                    if s[1] != "admin":
                        return self._send(403, {"error": "فقط مدیر"})
                    return self._send(200, state.manage_users(s[0], data))
                if self.path == "/mypass":
                    return self._send(200, state.change_own_password(s[0], str(data.get("old", "")), str(data.get("new", "")), self.client_address[0]))
                if self.path == "/match":
                    return self._send(200, {"result": state.match(data)})
                if self.path == "/act":
                    return self._send(200, {"result": state.act(s[0], s[1], str(data.get("action", "")), data.get("data", {}) or {})})
                if self.path == "/rpc":
                    return self._send(200, {"result": state.rpc(s[0], s[1], data["method"], data.get("args", []), data.get("kwargs", {}))})
                self._send(404, {"error": "پیدا نشد"})
            except PermissionError as e:
                self._send(403, {"error": str(e)})
            except ValueError as e:
                self._send(400, {"error": str(e)})
            except Exception as e:  # noqa: BLE001
                self._send(500, {"error": f"{type(e).__name__}: {e}"})
    return H


def lan_ips():
    ips = []
    try:
        s_ = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s_.connect(("10.255.255.255", 1))
        ips.append(s_.getsockname()[0])
        s_.close()
    except Exception:  # noqa: BLE001
        pass
    try:
        for ip in socket.gethostbyname_ex(socket.gethostname())[2]:
            if not ip.startswith("127.") and ip not in ips:
                ips.append(ip)
    except Exception:  # noqa: BLE001
        pass
    return ips


class Runner:
    """Runs the team server inside the desktop app (same database file as the app)."""

    def __init__(self, path):
        self.path = str(path)
        self.state = None
        self.httpd = None
        self.port = None

    @property
    def running(self):
        return self.httpd is not None

    def start(self, port=8765, host="0.0.0.0"):
        if self.running:
            return
        self.state = self.state or State(self.path)
        self.httpd = ThreadingHTTPServer((host, int(port)), make_handler(self.state))
        self.httpd.daemon_threads = True
        self.port = int(port)
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def stop(self):
        if self.httpd:
            self.httpd.shutdown()
            self.httpd.server_close()
            self.httpd = None


def serve(host, port, path, cert=None, key=None, demo=False):
    st = State(path, demo)
    if not st.users():
        pw = secrets.token_urlsafe(9)
        st.add_user("admin", pw, "admin")
        print(f"\n  کاربر مدیر ساخته شد\n  نام کاربری: admin\n  رمز: {pw}\n  (رمز را ذخیره کن؛ دوباره نشان داده نمی‌شود. با `passwd admin` عوضش کن)\n")
    io_tools.backup(st.db.path)

    def backups():
        while True:
            time.sleep(6 * 3600)
            with st.lock:
                io_tools.backup(st.db.path)
    threading.Thread(target=backups, daemon=True).start()
    httpd = ThreadingHTTPServer((host, port), make_handler(st))
    scheme = "http"
    if cert and key:
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.load_cert_chain(cert, key)
        httpd.socket = ctx.wrap_socket(httpd.socket, server_side=True)
        scheme = "https"
    print(f"سرور کلید روی {scheme}://{host}:{port} فعال است — برای توقف Ctrl+C")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass


def main(argv=None):
    ap = argparse.ArgumentParser(prog="kelid.server")
    ap.add_argument("cmd", nargs="?", default="serve", choices=["serve", "adduser", "passwd", "users"])
    ap.add_argument("name", nargs="?")
    ap.add_argument("role", nargs="?", default="agent", choices=["admin", "agent"])
    ap.add_argument("--host", default="0.0.0.0")
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--db", default=None)
    ap.add_argument("--demo", action="store_true", help="با داده‌های نمونه شروع کن")
    ap.add_argument("--cert")
    ap.add_argument("--key")
    a = ap.parse_args(argv)
    path = a.db or (default_path().parent / "server.db")
    if a.cmd == "serve":
        return serve(a.host, a.port, path, a.cert, a.key, a.demo)
    st = State(path)
    if a.cmd == "users":
        for u in st.users():
            print(u["name"], u["role"])
    elif a.cmd in ("adduser", "passwd"):
        if not a.name:
            sys.exit("نام کاربری را بنویس")
        existing = {u["name"]: u["role"] for u in st.users()}
        role = existing.get(a.name, a.role) if a.cmd == "passwd" else a.role
        pw = getpass.getpass(f"رمز برای {a.name}: ")
        if len(pw) < 6:
            sys.exit("رمز حداقل ۶ نویسه باشد")
        st.add_user(a.name, pw, role)
        print("انجام شد")


if __name__ == "__main__":
    main()
