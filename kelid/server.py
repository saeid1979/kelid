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

from .db import DB, default_path
from . import io_tools

READ = {"q", "one", "get", "properties", "deals", "stats", "alerts", "clients", "followups", "project", "phases",
        "units", "payments", "docs", "find_duplicates", "deals_of_client", "commissions"}
SECRET_KEYS = {"ai_key", "ai_base", "ai_model", "tg_token", "tg_chat", "tg_daily"}
SESSION_HOURS = 12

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
        self.lock = threading.Lock()
        self.sessions = {}  # token -> (name, role, expires)
        self.fails = {}  # ip -> (count, first_time)

    # users
    def add_user(self, name, pw, role):
        salt = secrets.token_hex(16)
        with self.lock:
            self.db.con.execute("INSERT OR REPLACE INTO users VALUES(?,?,?,?,datetime('now'))", (name, salt, _hash(pw, salt), role))
            self.db.con.commit()

    def users(self):
        return [dict(r) for r in self.db.con.execute("SELECT name, role, created FROM users")]

    def login(self, name, pw, ip):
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
        self.fails.pop(ip, None)
        tok = secrets.token_urlsafe(32)
        self.sessions[tok] = (r["name"], r["role"], time.time() + SESSION_HOURS * 3600)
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
            if role not in ("admin", "agent"):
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

    def who(self, tok):
        s = self.sessions.get(tok)
        if not s or s[2] < time.time():
            self.sessions.pop(tok, None)
            return None
        return s

    def rpc(self, user, role, method, args, kwargs=None):
        kwargs = kwargs or {}
        if method.startswith("_") or method in ("con", "path", "seed", "seed_clients"):
            raise PermissionError("این دستور مجاز نیست")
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
            if method not in READ:
                self.db.con.execute("INSERT INTO audit(at,user,method,args) VALUES(datetime('now'),?,?,?)",
                                    (user, method, json.dumps([args, kwargs], ensure_ascii=False)[:300]))
            out = fn(*args, **kwargs)
        return _ser(out)


def make_handler(state):
    class H(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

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
            self._send(200, {"ok": True, "app": "kelid"})

        def do_POST(self):
            try:
                n = int(self.headers.get("Content-Length", 0))
                if n > 5_000_000:
                    return self._send(413, {"error": "حجم زیاد است"})
                data = json.loads(self.rfile.read(n) or b"{}")
                if self.path == "/login":
                    res, err = state.login(str(data.get("name", "")), str(data.get("password", "")), self.client_address[0])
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
