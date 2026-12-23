"""Private chat + call-signaling server (standard library only, runs inside the Kelid phone app).

The server never sees plaintext: messages and call signaling arrive already end-to-end encrypted
by the browsers (ECDH P-256 + AES-GCM). Audio/video flows peer-to-peer over WebRTC.
Storage: SQLite. HTTP + WebSocket are implemented here on asyncio because the phone's Python has no aiohttp.
"""
import asyncio
import base64
import gzip
import hashlib
import hmac
import json
import mimetypes
mimetypes.add_type("application/wasm", ".wasm")
import os
import re
import secrets
import sqlite3
import struct
import sys
import time
import urllib.error
import urllib.request
from collections import defaultdict, deque
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

from . import bots, clips, preview, webpush

BASE = Path(__file__).parent
STATIC = BASE / "static"
HOME = Path(os.environ.get("HOME") or BASE)
DB_PATH = os.environ.get("CHAT_DB", str(HOME / "chat.db"))
PORT = int(os.environ.get("PORT", "8766"))
HOST = os.environ.get("HOST", "127.0.0.1")  # the Cloudflare tunnel connects locally; never expose directly
INVITE = os.environ.get("INVITE_CODE") or secrets.token_urlsafe(6)
INVITE_IS_RANDOM = not os.environ.get("INVITE_CODE")
SESSION_DAYS = 90
MAX_PAYLOAD = 20000  # chars of base64 ciphertext per message/signal
MAX_BODY = 200_000
MAX_BLOB = 48 * 1024 * 1024  # encrypted attachment (photo/voice/file), bytes
BLOB_DAYS = 14
USERNAME_RE = re.compile(r"^[a-z0-9_]{3,20}$")
GUID = b"258EAFA5-E914-47DA-95CA-C5AB0DC85B11"

AI_KEY = os.environ.get("AI_API_KEY", "").strip()
AI_URL = os.environ.get("AI_BASE_URL", "").strip() or "https://generativelanguage.googleapis.com/v1beta/openai"
if not AI_URL.rstrip("/").endswith("/chat/completions"):  # تنظیم «کلید» فقط آدرس پایه را نگه می‌دارد
    AI_URL = AI_URL.rstrip("/") + "/chat/completions"
AI_MODEL = os.environ.get("AI_MODEL", "").strip()
# بدون AI_MODEL، به‌ترتیب مدل‌های جدید گوگل را امتحان می‌کنیم؛ اولین مدلی که جواب بدهد یادآوری می‌شود
AI_MODELS = list(dict.fromkeys(([AI_MODEL] if AI_MODEL else []) + ["gemini-flash-latest", "gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-2.5-flash", "gemini-2.5-flash-lite"]))
_ai_good = [None]
AI_SYSTEM = ("You are a helpful, honest and knowledgeable AI assistant inside a private messenger. "
             "Reply in the same language the user writes in (Persian by default). Be clear and reasonably concise; "
             "use short paragraphs, lists and code blocks when they help. If you are unsure, say so.")
ai_hits = defaultdict(deque)
CF_TURN_KEY_ID = os.environ.get("CF_TURN_KEY_ID", "")
CF_TURN_API_TOKEN = os.environ.get("CF_TURN_API_TOKEN", "")
TURN_URLS = [u for u in os.environ.get("TURN_URLS", "").split(",") if u]
TURN_USER = os.environ.get("TURN_USER", "")
TURN_CRED = os.environ.get("TURN_CRED", "")

BLOB_DIR = Path(os.environ.get("BLOB_DIR", str(Path(DB_PATH).with_name("blobs"))))
VAPID_FILE = os.environ.get("VAPID_FILE", str(Path(DB_PATH).with_name("vapid_private.hex")))
VAPID_SUB = os.environ.get("VAPID_SUB", "mailto:admin@casadekebab.com")
VAPID_PRIV = 0
VAPID_PUBB = b""
VAPID_PUB = ""
STATS = {"start": time.time(), "msgs": 0, "signals": 0, "blobs_in": 0}
CALL_TTL = 45  # seconds an unanswered offer is held for an offline callee

db = None
conns: dict = defaultdict(set)  # username -> live WebSocket objects
held: dict = {}  # callee -> unanswered call offer (ciphertext only) waiting for them to come online
attempts: dict = defaultdict(deque)


def open_db(path=None):
    global db
    db = sqlite3.connect(path or DB_PATH, check_same_thread=False)
    db.executescript(
        """
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS users(
  username TEXT PRIMARY KEY, salt BLOB, hash BLOB, pubkey TEXT, created REAL);
CREATE TABLE IF NOT EXISTS sessions(
  token TEXT PRIMARY KEY, username TEXT, created REAL);
CREATE TABLE IF NOT EXISTS pending(
  id TEXT PRIMARY KEY, to_user TEXT, from_user TEXT, payload TEXT, ts REAL);
CREATE INDEX IF NOT EXISTS pending_to ON pending(to_user, ts);
CREATE TABLE IF NOT EXISTS sched(
  id TEXT PRIMARY KEY, from_user TEXT, to_user TEXT, ct TEXT, iv TEXT, at REAL);
CREATE INDEX IF NOT EXISTS sched_at ON sched(at);
CREATE TABLE IF NOT EXISTS push(
  endpoint TEXT PRIMARY KEY, username TEXT, sub TEXT, created REAL);
CREATE INDEX IF NOT EXISTS push_user ON push(username);
CREATE TABLE IF NOT EXISTS blobs(
  id TEXT PRIMARY KEY, owner TEXT, recipients TEXT, size INTEGER, ts REAL);
CREATE TABLE IF NOT EXISTS seen(
  username TEXT PRIMARY KEY, ts REAL, hide INTEGER DEFAULT 0);
"""
    )
    for col in ("dn", "photo", "bio"):
        try:
            db.execute(f"ALTER TABLE users ADD COLUMN {col} TEXT DEFAULT ''")
        except sqlite3.OperationalError:
            pass
    bots.init(db)
    clips.init(db)
    db.commit()


def init_vapid():
    global VAPID_PRIV, VAPID_PUBB, VAPID_PUB
    VAPID_PRIV, VAPID_PUBB = webpush.load_or_create_key(VAPID_FILE)
    VAPID_PUB = webpush.b64u(VAPID_PUBB)


# ---------------------------------------------------------------- minimal HTTP layer
class Request:
    def __init__(self, method, path, query, headers, body, ip):
        self.method, self.path, self.query, self.headers, self.body, self.ip = method, path, query, headers, body, ip

    def json(self):
        try:
            d = json.loads(self.body.decode("utf-8") or "{}")
        except Exception:
            raise HttpError(400, "bad json")
        if not isinstance(d, dict):
            raise HttpError(400, "bad json")
        return d

    def bearer(self):
        h = self.headers.get("authorization", "")
        return h[7:] if h.startswith("Bearer ") else None


class HttpError(Exception):
    def __init__(self, status, msg=""):
        self.status, self.msg = status, msg


STATUS = {101: "Switching Protocols", 304: "Not Modified", 200: "OK", 400: "Bad Request", 401: "Unauthorized", 403: "Forbidden",
          404: "Not Found", 405: "Method Not Allowed", 409: "Conflict", 413: "Payload Too Large",
          429: "Too Many Requests", 500: "Internal Server Error"}


def response(status, body=b"", ctype="text/plain; charset=utf-8", extra=None):
    if isinstance(body, str):
        body = body.encode("utf-8")
    h = {
        "Content-Type": ctype,
        "Content-Length": str(len(body)),
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
        "Permissions-Policy": "camera=(self), microphone=(self)",
    }
    h.update(extra or {})
    head = f"HTTP/1.1 {status} {STATUS.get(status, 'OK')}\r\n" + "".join(f"{k}: {v}\r\n" for k, v in h.items()) + "\r\n"
    return head.encode("latin-1") + body


def jresp(obj, status=200):
    return response(status, json.dumps(obj, ensure_ascii=False), "application/json; charset=utf-8", {"Cache-Control": "no-store"})


def err(msg, status=400):
    return jresp({"error": msg}, status)


_gz_cache = {}
_GZ_TYPES = ("text/", "application/javascript", "application/json", "application/wasm", "image/svg", "font/ttf", "application/x-font-ttf", "application/manifest")


def static_response(path, headers=None):
    headers = headers or {}
    rel = unquote(path).lstrip("/") or "index.html"
    f = (STATIC / rel).resolve()
    if STATIC.resolve() not in f.parents or not f.is_file():
        return response(404, "not found")
    ctype = mimetypes.guess_type(str(f))[0] or "application/octet-stream"
    base_type = ctype
    if ctype.startswith("text/") or ctype in ("application/javascript", "application/json"):
        ctype += "; charset=utf-8"
    st = f.stat()
    etag = '"%x-%x"' % (int(st.st_mtime), st.st_size)
    extra = {"ETag": etag, "Vary": "Accept-Encoding"}
    if rel.startswith("fx/") or rel == "tv/hls.min.js":  # big, never-changing effect engine files: cache for a month
        extra["Cache-Control"] = "public, max-age=2592000, immutable"
    else:
        extra["Cache-Control"] = "no-cache"  # revalidate (cheap 304) so updates reach phones at once
        if headers.get("if-none-match") == etag:
            return response(304, b"", ctype, extra)
    body = f.read_bytes()
    if "gzip" in headers.get("accept-encoding", "") and len(body) > 1024 and base_type.startswith(_GZ_TYPES):
        key = (str(f), etag)
        z = _gz_cache.get(key)
        if z is None:
            if len(_gz_cache) > 200:
                _gz_cache.clear()
            z = _gz_cache[key] = gzip.compress(body, 6, mtime=0)
        if len(z) < len(body):
            body = z
            extra["Content-Encoding"] = "gzip"
    return response(200, body, ctype, extra)


def limited(ip, limit=10, window=300):
    now = time.time()
    q = attempts[ip]
    while q and q[0] < now - window:
        q.popleft()
    if len(q) >= limit:
        return True
    q.append(now)
    return False


def hash_pw(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 200_000)


def user_from_token(token):
    if not token:
        return None
    row = db.execute("SELECT username, created FROM sessions WHERE token=?", (token,)).fetchone()
    if not row or row[1] < time.time() - SESSION_DAYS * 86400:
        return None
    return row[0]


def valid_pubkey(s):
    if not isinstance(s, str) or len(s) > 1000:
        return False
    try:
        j = json.loads(s)
    except Exception:
        return False
    return isinstance(j, dict) and j.get("kty") == "EC" and j.get("crv") == "P-256" and "x" in j and "y" in j


def new_session(username):
    token = secrets.token_urlsafe(32)
    db.execute("INSERT INTO sessions VALUES(?,?,?)", (token, username, time.time()))
    db.commit()
    return token


# ---------------------------------------------------------------- REST handlers
async def h_register(req):
    if limited(req.ip):
        return err("تعداد تلاش زیاد است؛ چند دقیقه بعد دوباره امتحان کنید", 429)
    d = req.json()
    username = str(d.get("username", "")).strip().lower()
    password = str(d.get("password", ""))
    if not hmac.compare_digest(str(d.get("invite", "")).encode(), INVITE.encode()):
        return err("کد دعوت اشتباه است", 403)
    if not USERNAME_RE.match(username):
        return err("نام کاربری: ۳ تا ۲۰ حرف انگلیسی کوچک، عدد یا _")
    if len(password) < 8:
        return err("رمز عبور حداقل ۸ کاراکتر باشد")
    if not valid_pubkey(d.get("pubkey")):
        return err("کلید نامعتبر")
    if db.execute("SELECT 1 FROM users WHERE username=?", (username,)).fetchone():
        return err("این نام کاربری گرفته شده", 409)
    salt = secrets.token_bytes(16)
    h = await asyncio.get_running_loop().run_in_executor(None, hash_pw, password, salt)
    db.execute("INSERT INTO users(username,salt,hash,pubkey,created) VALUES(?,?,?,?,?)", (username, salt, h, d["pubkey"], time.time()))
    db.commit()
    return jresp({"token": new_session(username), "username": username})


async def h_login(req):
    if limited(req.ip):
        return err("تعداد تلاش زیاد است؛ چند دقیقه بعد دوباره امتحان کنید", 429)
    d = req.json()
    username = str(d.get("username", "")).strip().lower()
    row = db.execute("SELECT salt, hash, pubkey FROM users WHERE username=?", (username,)).fetchone()
    h = await asyncio.get_running_loop().run_in_executor(
        None, hash_pw, str(d.get("password", "")), row[0] if row else b"x" * 16)
    if not row or not hmac.compare_digest(h, row[1]):
        return err("نام کاربری یا رمز اشتباه است", 401)
    if valid_pubkey(d.get("pubkey")) and d["pubkey"] != row[2]:
        db.execute("UPDATE users SET pubkey=? WHERE username=?", (d["pubkey"], username))
        db.commit()
    return jresp({"token": new_session(username), "username": username})


def admin_user():
    """مدیر سرور: متغیر ADMIN_USER، وگرنه اولین کاربر ثبت‌نام‌شده."""
    a = os.environ.get("ADMIN_USER", "").strip().lower()
    if a:
        return a
    row = db.execute("SELECT username FROM users ORDER BY created ASC, rowid ASC LIMIT 1").fetchone()
    return row[0] if row else ""


async def h_me(req):
    u = user_from_token(req.bearer())
    return jresp({"username": u, "admin": u == admin_user()}) if u else err("unauthorized", 401)


def _rss_mb():
    try:
        with open("/proc/self/status") as f:
            for ln in f:
                if ln.startswith("VmRSS:"):
                    return round(int(ln.split()[1]) / 1024)
    except Exception:
        pass
    try:
        import resource
        return round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024)
    except Exception:
        return None


async def h_status(req):
    u = user_from_token(req.bearer())
    if not u:
        return err("unauthorized", 401)
    if u != admin_user():
        return err("فقط مدیر سرور", 403)
    import shutil
    now = time.time()
    q1 = lambda sql, *a: db.execute(sql, a).fetchone()[0]
    try:
        disk = shutil.disk_usage(str(Path(DB_PATH).parent))
        disk_free, disk_total = round(disk.free / 1e6), round(disk.total / 1e6)
    except Exception:
        disk_free = disk_total = None
    try:
        db_mb = round(sum(p.stat().st_size for p in Path(DB_PATH).parent.glob(Path(DB_PATH).name + "*")) / 1e6, 1)
    except Exception:
        db_mb = None
    online = sorted(n for n, ws in conns.items() if ws)
    return jresp({
        "uptime": int(now - STATS["start"]), "py": sys.version.split()[0], "rss_mb": _rss_mb(),
        "users": q1("SELECT COUNT(*) FROM users"), "online": len(online), "online_names": online[:30],
        "sessions": q1("SELECT COUNT(*) FROM sessions WHERE created>?", now - SESSION_DAYS * 86400),
        "pending": q1("SELECT COUNT(*) FROM pending"), "push_subs": q1("SELECT COUNT(*) FROM push"),
        "blobs": q1("SELECT COUNT(*) FROM blobs"), "blobs_mb": round((q1("SELECT COALESCE(SUM(size),0) FROM blobs")) / 1e6, 1),
        "db_mb": db_mb, "disk_free_mb": disk_free, "disk_total_mb": disk_total,
        "msgs": STATS["msgs"], "blob_limit_mb": MAX_BLOB // 1048576,
        "ai": {"configured": bool(AI_KEY), "model": _ai_good[0] or (AI_MODELS[0] if AI_MODELS else ""), "url": bool(AI_URL)},
        "turn": bool(TURN_USER), "blob_days": BLOB_DAYS,
    })


async def h_user(req):
    if not user_from_token(req.bearer()):
        return err("unauthorized", 401)
    name = unquote(req.path[len("/api/user/"):]).lower()
    row = db.execute("SELECT pubkey FROM users WHERE username=?", (name,)).fetchone()
    if not row:
        return err("کاربری با این نام پیدا نشد", 404)
    p = db.execute("SELECT dn, photo, created, bio FROM users WHERE username=?", (name,)).fetchone()
    return jresp({"username": name, "pubkey": row[0], "dn": (p[0] or "") if p else "", "photo": (p[1] or "") if p else "", "since": (p[2] or 0) if p else 0, "bio": (p[3] or "") if p else ""})


class AIError(Exception):
    def __init__(self, code, msg):
        super().__init__(msg)
        self.code, self.msg = code, msg


def _llm(make_body, timeout):
    """OpenAI-compatible chat call with retry on busy errors and fallback across models."""
    good = _ai_good[0]
    order = ([good] if good in AI_MODELS else []) + [m for m in AI_MODELS if m != good]
    last = AIError(0, "به سرویس هوش مصنوعی وصل نشد")
    for model in order:
        for attempt in (0, 1):
            try:
                r = urllib.request.Request(AI_URL, data=make_body(model), headers={"Content-Type": "application/json", "Authorization": "Bearer " + AI_KEY})
                with urllib.request.urlopen(r, timeout=timeout) as resp:
                    d = json.loads(resp.read().decode("utf-8"))
                text = ((d["choices"][0]["message"].get("content")) or "").strip()
                _ai_good[0] = model
                return text
            except urllib.error.HTTPError as e:
                try:
                    detail = e.read()[:300].decode("utf-8", "replace")
                except Exception:
                    detail = ""
                print(f"[chat] AI {model} HTTP {e.code}: {detail}", flush=True)
                if e.code == 429:
                    last = AIError(429, "سرویس هوش مصنوعی پر است؛ کمی بعد دوباره بپرسید")
                elif e.code in (401, 403) or "API key" in detail:
                    last = AIError(e.code, "کلید API هوش مصنوعی نامعتبر یا بدون دسترسی است (%d)" % e.code)
                elif e.code >= 500:
                    last = AIError(e.code, "سرویس هوش مصنوعی گوگل موقتاً در دسترس نیست (%d)؛ چند لحظه بعد دوباره بپرس" % e.code)
                else:
                    last = AIError(e.code, "خطا از سرویس هوش مصنوعی (%d)" % e.code)
                if e.code in (429, 500, 502, 503, 504) and attempt == 0:
                    time.sleep(2)
                    continue
                break
            except (urllib.error.URLError, TimeoutError, OSError, ValueError, KeyError, IndexError) as e:
                print(f"[chat] AI {model} {type(e).__name__}: {e}", flush=True)
                last = AIError(0, "به سرویس هوش مصنوعی وصل نشد")
                if attempt == 0 and not isinstance(e, (ValueError, KeyError, IndexError)):
                    time.sleep(1)
                    continue
                break
    raise last


def _ai_call(msgs):
    return _llm(lambda model: json.dumps({"model": model, "messages": [{"role": "system", "content": AI_SYSTEM}] + msgs}).encode(), 90)


async def h_ai_status(req):
    if not user_from_token(req.bearer()):
        return err("unauthorized", 401)
    return jresp({"on": bool(AI_KEY)})


async def h_ai(req):
    u = user_from_token(req.bearer())
    if not u:
        return err("unauthorized", 401)
    if not AI_KEY:
        return err("هوش مصنوعی هنوز روی سرور تنظیم نشده است", 503)
    q = ai_hits[u]
    now = time.time()
    while q and q[0] < now - 600:
        q.popleft()
    if len(q) >= 30:
        return err("تعداد سؤال‌ها زیاد است؛ چند دقیقه بعد دوباره امتحان کنید", 429)
    q.append(now)
    d = req.json()
    msgs, total = [], 0
    for m in (d.get("messages") or [])[-20:]:
        if not isinstance(m, dict) or m.get("role") not in ("user", "assistant"):
            continue
        c = str(m.get("content") or "")[:6000]
        if not c.strip():
            continue
        total += len(c)
        msgs.append({"role": m["role"], "content": c})
    if not msgs or msgs[-1]["role"] != "user" or total > 24000:
        return err("درخواست نامعتبر", 400)
    try:
        reply = await asyncio.to_thread(_ai_call, msgs)
    except AIError as e:
        return err(e.msg, 429 if e.code == 429 else 502)
    except Exception as e:
        print(f"[chat] AI error {type(e).__name__}: {e}", flush=True)
        return err("به سرویس هوش مصنوعی وصل نشد", 502)
    return jresp({"reply": reply or "(پاسخی نیامد)"})


async def h_preview(req):
    u = user_from_token(req.bearer())
    if not u:
        return err("unauthorized", 401)
    q = ai_hits["pv:" + u]
    now = time.time()
    while q and q[0] < now - 600:
        q.popleft()
    if len(q) >= 25:
        return err("تعداد درخواست زیاد است", 429)
    q.append(now)
    url = str(req.json().get("u") or "")[:500]
    try:
        r = await asyncio.wait_for(asyncio.to_thread(preview.fetch, url), 8)
    except Exception:
        return err("پیش‌نمایش ممکن نشد", 502)
    return jresp(r)


async def h_bot(req):
    u = user_from_token(req.bearer())
    if not u:
        return err("unauthorized", 401)
    q = ai_hits["bot:" + u]
    now = time.time()
    while q and q[0] < now - 600:
        q.popleft()
    if len(q) >= 40:
        return err("دستورها زیاد است؛ چند دقیقه صبر کنید", 429)
    q.append(now)
    text = str(req.json().get("text") or "")[:300]
    tz = str(req.json().get("tz") or "UTC")[:40]
    try:
        reply = await asyncio.to_thread(bots.handle_sync, db, u, text, tz)
    except Exception as e:
        print(f"[chat] bot error {type(e).__name__}: {e}", flush=True)
        reply = "الان نتوانستم به سرویس بیرونی وصل شوم؛ کمی بعد دوباره امتحان کنید."
    return jresp({"reply": reply})


_clip_busy = [0.0]


async def h_clips(req):
    u = user_from_token(req.bearer())
    if not u:
        return err("unauthorized", 401)
    q = req.query

    def one(k, d=""):
        return (q.get(k, [d])[0] or d)

    try:
        after, before, n = float(one("after", "0")), float(one("before", "0")), max(1, min(20, int(one("n", "8"))))
    except ValueError:
        return err("پارامتر نامعتبر")
    langs = [l for l in one("langs").split(",") if l]
    items = clips.pick(db, langs, after, before, n)
    total = db.execute("SELECT COUNT(*) FROM clips").fetchone()[0]
    if total == 0 and time.time() - _clip_busy[0] > 120:   # اولین بار: همین حالا بساز
        _clip_busy[0] = time.time()
        asyncio.create_task(asyncio.to_thread(clips.refresh_sync, db, None, 0.3))
    return jresp({"items": items, "total": total, "busy": time.time() - _clip_busy[0] < 120})


async def h_clips_refresh(req):
    u = user_from_token(req.bearer())
    if not u:
        return err("unauthorized", 401)
    if time.time() - _clip_busy[0] < 600:
        return jresp({"started": False, "msg": "تازه‌سازی اخیراً انجام شده؛ چند دقیقه بعد دوباره امتحان کن"})
    _clip_busy[0] = time.time()
    asyncio.create_task(asyncio.to_thread(clips.refresh_sync, db))
    return jresp({"started": True})


async def h_clips_status(req):
    u = user_from_token(req.bearer())
    if not u:
        return err("unauthorized", 401)
    return jresp({"lines": clips.report(), "total": db.execute("SELECT COUNT(*) FROM clips").fetchone()[0]})


async def bot_deliver(user, text):
    ts = time.time()
    if not await send_to(user, {"type": "bot", "ts": ts, "text": text}):
        db.execute("INSERT INTO bot_out(user, ts, text) VALUES(?,?,?)", (user, ts, text))
        db.commit()
        asyncio.create_task(push_user(user, {"t": "msg", "from": "ربات"}, ttl=86400))


def _stt_call(wav_b64):
    def body(model):
        return json.dumps({"model": model, "messages": [{"role": "user", "content": [
            {"type": "text", "text": "Transcribe this audio exactly in its original language (Persian, Spanish, English, Turkish ...). Output only the transcript text, no commentary. If there is no speech, output an empty string."},
            {"type": "input_audio", "input_audio": {"data": wav_b64, "format": "wav"}}]}]}).encode()
    return _llm(body, 120)


async def h_transcribe(req):
    u = user_from_token(req.bearer())
    if not u:
        return err("unauthorized", 401)
    if not AI_KEY:
        return err("هوش مصنوعی هنوز روی سرور تنظیم نشده است", 503)
    q = ai_hits["stt:" + u]
    now = time.time()
    while q and q[0] < now - 600:
        q.popleft()
    if len(q) >= 15:
        return err("تعداد درخواست‌ها زیاد است؛ چند دقیقه بعد دوباره امتحان کنید", 429)
    q.append(now)
    raw = req.body
    if len(raw) < 100 or len(raw) > 12 * 1048576 or raw[:4] != b"RIFF":
        return err("فایل صوتی نامعتبر است", 400)
    try:
        text = await asyncio.to_thread(_stt_call, base64.b64encode(raw).decode())
    except AIError as e:
        return err(e.msg, 429 if e.code == 429 else 502)
    except Exception as e:
        print(f"[chat] STT error {type(e).__name__}: {e}", flush=True)
        return err("به سرویس هوش مصنوعی وصل نشد", 502)
    return jresp({"text": text})


async def h_profile_put(req):
    u = user_from_token(req.bearer())
    if not u:
        return err("unauthorized", 401)
    d = req.json()
    dn = str(d.get("dn") or "").strip()[:40]
    photo = str(d.get("photo") or "")
    if photo and (not photo.startswith("data:image/jpeg;base64,") or len(photo) > 60000):
        return err("تصویر نامعتبر یا بزرگ است", 400)
    bio = str(d.get("bio") or "").strip()[:140]
    db.execute("UPDATE users SET dn=?, photo=?, bio=? WHERE username=?", (dn, photo, bio, u))
    db.commit()
    return jresp({"ok": True})


async def h_account_delete(req):
    """حذف کامل حساب: نیازمند رمز عبور. همهٔ داده‌های این کاربر روی سرور پاک می‌شود."""
    u = user_from_token(req.bearer())
    if not u:
        return err("unauthorized", 401)
    if limited(req.ip):
        return err("تعداد تلاش زیاد است؛ چند دقیقه بعد دوباره امتحان کنید", 429)
    d = req.json()
    row = db.execute("SELECT salt, hash FROM users WHERE username=?", (u,)).fetchone()
    h = await asyncio.get_running_loop().run_in_executor(None, hash_pw, str(d.get("password", "")), row[0] if row else b"x" * 16)
    if not row or not hmac.compare_digest(h, row[1]):
        return err("رمز عبور اشتباه است", 401)
    for (bid,) in db.execute("SELECT id FROM blobs WHERE owner=?", (u,)).fetchall():
        try:
            (BLOB_DIR / bid).unlink()
        except OSError:
            pass
    for sql in ("DELETE FROM blobs WHERE owner=?", "DELETE FROM pending WHERE to_user=? OR from_user=?", "DELETE FROM push WHERE username=?",
                "DELETE FROM seen WHERE username=?", "DELETE FROM sessions WHERE username=?", "DELETE FROM bot_sub WHERE user=?",
                "DELETE FROM bot_seen WHERE user=?", "DELETE FROM bot_out WHERE user=?", "DELETE FROM users WHERE username=?"):
        try:
            db.execute(sql, (u, u) if sql.count("?") == 2 else (u,))
        except Exception:
            pass
    db.commit()
    held.pop(u, None)
    for w in list(conns.get(u, ())):
        try:
            await w.close()
        except Exception:
            pass
    conns.pop(u, None)
    return jresp({"ok": True})


_ice_cache = {"t": 0, "v": None}


def _fetch_turn():
    last = None
    for ep in ("generate-ice-servers", "generate"):
        r = urllib.request.Request(
            f"https://rtc.live.cloudflare.com/v1/turn/keys/{CF_TURN_KEY_ID}/credentials/{ep}",
            data=json.dumps({"ttl": 86400}).encode(), method="POST",
            headers={"Authorization": f"Bearer {CF_TURN_API_TOKEN}",
                     "Content-Type": "application/json",
                     "Accept": "application/json",
                     "User-Agent": "Mozilla/5.0 (Linux; Android 14) KelidChat/1.0"})
        try:
            with urllib.request.urlopen(r, timeout=8) as resp:
                j = json.loads(resp.read().decode())
            if ep == "generate" and "iceServers" in j and isinstance(j["iceServers"], dict):
                j = {"iceServers": [j["iceServers"]]}
            return j
        except urllib.error.HTTPError as e:
            body = ""
            try:
                body = e.read().decode("utf-8", "replace")[:160].replace("\n", " ")
            except Exception:
                pass
            last = RuntimeError(f"{ep}: HTTP {e.code} {body}")
    raise last


async def h_build(req):
    """نسخهٔ فایل‌های وب؛ کلاینت با آن می‌فهمد صفحه‌اش قدیمی شده و خودش تازه می‌شود."""
    try:
        m = max(int(p.stat().st_mtime) for p in STATIC.iterdir() if p.is_file() and p.suffix in (".js", ".css", ".html"))
    except Exception:
        m = 0
    return jresp({"build": str(m)})


async def h_ice(req):
    if not user_from_token(req.bearer()):
        return err("unauthorized", 401)
    servers = [{"urls": ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"]}]
    if TURN_URLS:
        servers.append({"urls": TURN_URLS, "username": TURN_USER, "credential": TURN_CRED})
    elif CF_TURN_KEY_ID and CF_TURN_API_TOKEN:
        if time.time() - _ice_cache["t"] > 1800 or not _ice_cache["v"]:
            try:
                j = await asyncio.get_running_loop().run_in_executor(None, _fetch_turn)
                got = j.get("iceServers", [])
                if isinstance(got, dict):
                    got = [got]
                _ice_cache.update(t=time.time(), v=got)
            except Exception as e:  # keep working with STUN only
                print("[chat] TURN fetch failed:", e, flush=True)
                _ice_cache.update(t=time.time() - 1500, v=[])
        servers += _ice_cache["v"] or []
    return jresp({"iceServers": servers})


def has_push(user):
    return db.execute("SELECT 1 FROM push WHERE username=? LIMIT 1", (user,)).fetchone() is not None


async def push_user(user, payload, ttl=60, urgent=False):
    """Push carries only metadata (type + sender name), never message content."""
    loop = asyncio.get_running_loop()
    for ep, sub in db.execute("SELECT endpoint, sub FROM push WHERE username=?", (user,)).fetchall():
        try:
            code = await loop.run_in_executor(
                None, lambda sub=sub: webpush.send(json.loads(sub), payload, VAPID_PRIV, VAPID_PUBB, VAPID_SUB, ttl, urgent))
            print(f"[push] {user} <- {payload.get('t')} from {payload.get('from')}: HTTP {code}", flush=True)
        except urllib.error.HTTPError as e:
            body = ""
            try:
                body = e.read().decode("utf-8", "replace")[:200]
            except Exception:
                pass
            print(f"[push] {user} <- {payload.get('t')}: FAILED HTTP {e.code} {body}", flush=True)
            if e.code in (404, 410):
                db.execute("DELETE FROM push WHERE endpoint=?", (ep,))
                db.commit()
                print(f"[push] subscription of {user} removed (expired/unregistered, HTTP {e.code})", flush=True)
        except Exception as e:
            print(f"[push] {user}: ERROR {type(e).__name__}: {e}", flush=True)


async def h_push_key(req):
    if not user_from_token(req.bearer()):
        return err("unauthorized", 401)
    return jresp({"key": VAPID_PUB})


async def h_push_subscribe(req):
    u = user_from_token(req.bearer())
    if not u:
        return err("unauthorized", 401)
    sub = req.json().get("subscription") or {}
    ep = str(sub.get("endpoint", ""))
    keys = sub.get("keys")
    if not ep.startswith("https://") or len(ep) > 1000 or not isinstance(keys, dict) or not keys.get("p256dh") or not keys.get("auth"):
        return err("invalid subscription")
    db.execute("INSERT OR REPLACE INTO push VALUES(?,?,?,?)", (ep, u, json.dumps(sub), time.time()))
    db.commit()
    return jresp({"ok": True})


async def h_push_test(req):
    """Sends a test push to the caller's own devices after 10 s (so the app can be closed first)."""
    u = user_from_token(req.bearer())
    if not u:
        return err("unauthorized", 401)

    async def later():
        await asyncio.sleep(10)
        await push_user(u, {"t": "call", "from": "آزمایش"}, ttl=60, urgent=True)

    asyncio.create_task(later())
    return jresp({"ok": True})


async def h_push_unsubscribe(req):
    u = user_from_token(req.bearer())
    if not u:
        return err("unauthorized", 401)
    d = req.json()
    db.execute("DELETE FROM push WHERE endpoint=? AND username=?", (str(d.get("endpoint", "")), u))
    db.commit()
    return jresp({"ok": True})


async def h_assetlinks(req):
    f = HOME / "assetlinks.json"
    if not f.exists():
        return response(404, "not found")
    return response(200, f.read_bytes(), "application/json")



async def h_blob_put(req):
    u = user_from_token(req.bearer())
    if not u:
        return err("unauthorized", 401)
    if not req.body or len(req.body) > MAX_BLOB:
        return err("حجم فایل نامعتبر است (حداکثر ۲۴ مگابایت)", 413)
    to = [x for x in (req.query.get("to", [""])[0]).lower().split(",") if USERNAME_RE.match(x)][:50]
    if not to:
        return err("گیرنده نامعتبر")
    bid = secrets.token_urlsafe(16)
    BLOB_DIR.mkdir(parents=True, exist_ok=True)
    (BLOB_DIR / bid).write_bytes(req.body)
    db.execute("INSERT INTO blobs VALUES(?,?,?,?,?)", (bid, u, ",".join(to), len(req.body), time.time()))
    db.commit()
    return jresp({"id": bid})


async def h_blob_get(req):
    u = user_from_token(req.bearer())
    if not u:
        return err("unauthorized", 401)
    bid = req.path[len("/api/blob/"):]
    row = db.execute("SELECT owner, recipients FROM blobs WHERE id=?", (bid,)).fetchone() if re.fullmatch(r"[A-Za-z0-9_-]{10,40}", bid) else None
    f = BLOB_DIR / bid
    if not row or (u != row[0] and u not in row[1].split(",")) or not f.is_file():
        return err("فایل پیدا نشد یا منقضی شده", 404)
    return response(200, f.read_bytes(), "application/octet-stream", {"Cache-Control": "no-store"})


def is_online(user):
    return any(getattr(w, "web", False) for w in conns.get(user, ()))


def touch_seen(user):
    db.execute("INSERT INTO seen(username, ts) VALUES(?,?) ON CONFLICT(username) DO UPDATE SET ts=excluded.ts", (user, time.time()))
    db.commit()


def is_hidden(user):
    row = db.execute("SELECT hide FROM seen WHERE username=?", (user,)).fetchone()
    return bool(row and row[0])


def presence_for(requester, names):
    out = {}
    if is_hidden(requester):  # who hides their own status can't see others' either
        return out
    for n in names[:50]:
        n = str(n).lower()
        if not USERNAME_RE.match(n):
            continue
        if is_hidden(n):
            out[n] = {"h": 1}
            continue
        if is_online(n):
            out[n] = {"o": 1}
        else:
            row = db.execute("SELECT ts FROM seen WHERE username=?", (n,)).fetchone()
            if row:
                out[n] = {"o": 0, "t": row[0]}
    return out


async def h_backup_put(req):
    u = user_from_token(req.bearer())
    if not u:
        return err("unauthorized", 401)
    if not req.body or len(req.body) > MAX_BLOB:
        return err("پشتیبان خیلی بزرگ است (حداکثر ۲۴ مگابایت)", 413)
    BLOB_DIR.mkdir(parents=True, exist_ok=True)
    f = BLOB_DIR / ("backup_" + u)
    tmp = f.with_suffix(".tmp")
    tmp.write_bytes(req.body)
    tmp.replace(f)
    return jresp({"ok": True, "size": len(req.body)})


async def h_backup_get(req):
    u = user_from_token(req.bearer())
    if not u:
        return err("unauthorized", 401)
    f = BLOB_DIR / ("backup_" + u)
    if not f.is_file():
        return err("پشتیبانی روی سرور پیدا نشد", 404)
    return response(200, f.read_bytes(), "application/octet-stream", {"Cache-Control": "no-store", "X-Backup-Ts": str(int(f.stat().st_mtime))})


def record_missed(callee, caller):
    """A call that was never answered: keep a record for the callee (shown in their call history)."""
    mid = "m-" + secrets.token_hex(6)
    ts = time.time()
    db.execute("INSERT INTO pending VALUES(?,?,?,?,?)", (mid, callee, caller, json.dumps({"missed": 1}), ts))
    db.commit()
    asyncio.ensure_future(send_to(callee, {"type": "missed", "id": mid, "from": caller, "ts": ts}))


def expire_offer(callee, offer_ts):
    h = held.get(callee)
    if h and h["ts"] == offer_ts:
        held.pop(callee, None)
        record_missed(callee, h["from"])


ROUTES = {
    ("POST", "/api/register"): h_register,
    ("POST", "/api/login"): h_login,
    ("GET", "/api/me"): h_me,
    ("POST", "/api/profile"): h_profile_put,
    ("POST", "/api/account/delete"): h_account_delete,
    ("POST", "/api/ai"): h_ai,
    ("GET", "/api/ai/status"): h_ai_status,
    ("POST", "/api/ai/transcribe"): h_transcribe,
    ("POST", "/api/bot"): h_bot,
    ("GET", "/api/clips"): h_clips,
    ("POST", "/api/clips/refresh"): h_clips_refresh,
    ("GET", "/api/clips/status"): h_clips_status,
    ("GET", "/api/status"): h_status,
    ("POST", "/api/preview"): h_preview,
    ("GET", "/api/ice"): h_ice,
    ("GET", "/api/build"): h_build,
    ("GET", "/api/push/key"): h_push_key,
    ("POST", "/api/push/subscribe"): h_push_subscribe,
    ("POST", "/api/push/unsubscribe"): h_push_unsubscribe,
    ("POST", "/api/push/test"): h_push_test,
    ("POST", "/api/blob"): h_blob_put,
    ("POST", "/api/backup"): h_backup_put,
    ("GET", "/api/backup"): h_backup_get,
    ("GET", "/.well-known/assetlinks.json"): h_assetlinks,
}


# ---------------------------------------------------------------- WebSocket
class WS:
    def __init__(self, reader, writer):
        self.reader, self.writer = reader, writer
        self.lock = asyncio.Lock()
        self.closed = False

    async def _send(self, opcode, payload=b""):
        if self.closed:
            raise ConnectionResetError("closed")
        n = len(payload)
        head = bytes([0x80 | opcode])
        if n < 126:
            head += bytes([n])
        elif n < 65536:
            head += b"\x7e" + struct.pack(">H", n)
        else:
            head += b"\x7f" + struct.pack(">Q", n)
        async with self.lock:
            self.writer.write(head + payload)
            await self.writer.drain()

    async def send_json(self, obj):
        await self._send(1, json.dumps(obj, ensure_ascii=False).encode("utf-8"))

    async def close(self):
        if not self.closed:
            try:
                await self._send(8, struct.pack(">H", 1000))
            except Exception:
                pass
            self.closed = True
            try:
                self.writer.close()
            except Exception:
                pass

    async def recv(self, timeout=70):
        """Returns text of the next text message, or None when the peer closed. Answers pings itself."""
        buf, opcode0 = b"", 0
        while True:
            h = await asyncio.wait_for(self.reader.readexactly(2), timeout)
            fin, op, masked, n = h[0] & 0x80, h[0] & 0x0F, h[1] & 0x80, h[1] & 0x7F
            if n == 126:
                n = struct.unpack(">H", await self.reader.readexactly(2))[0]
            elif n == 127:
                n = struct.unpack(">Q", await self.reader.readexactly(8))[0]
            if n > 100_000:
                await self.close()
                return None
            mask = await self.reader.readexactly(4) if masked else b""
            data = await self.reader.readexactly(n) if n else b""
            if masked and n:
                m = (mask * (n // 4 + 1))[:n]
                data = (int.from_bytes(data, "big") ^ int.from_bytes(m, "big")).to_bytes(n, "big")
            if op == 8:
                await self.close()
                return None
            if op == 9:
                await self._send(10, data)
                continue
            if op == 10:
                continue
            if op in (1, 2):
                opcode0 = op
                buf = data
            elif op == 0:
                buf += data
            if fin:
                return buf.decode("utf-8", "replace") if opcode0 == 1 else ""


async def send_to(user, obj):
    ok = False
    for w in list(conns.get(user, ())):
        try:
            await w.send_json(obj)
            ok = True
        except Exception:
            conns[user].discard(w)
    return ok


async def ws_session(reader, writer, req):
    key = req.headers.get("sec-websocket-key", "")
    accept = base64.b64encode(hashlib.sha1(key.encode() + GUID).digest()).decode()
    writer.write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                  f"Sec-WebSocket-Accept: {accept}\r\n\r\n").encode())
    await writer.drain()
    ws = WS(reader, writer)
    user = None

    async def pinger():
        while not ws.closed:
            await asyncio.sleep(25)
            try:
                await ws._send(9, b"")
            except Exception:
                return

    ptask = asyncio.create_task(pinger())
    try:
        first = await ws.recv(10)
        if first is None:
            return
        try:
            d = json.loads(first)
        except Exception:
            d = {}
        user = user_from_token(d.get("token")) if d.get("type") == "auth" else None
        if not user:
            await ws.send_json({"type": "auth_failed"})
            await ws.close()
            return
        ws.web = bool(d.get("web"))  # the page itself (not the background service) decides "online"
        conns[user].add(ws)
        if ws.web:
            touch_seen(user)
        await ws.send_json({"type": "ready"})
        rows = db.execute("SELECT id, from_user, payload, ts FROM pending WHERE to_user=? ORDER BY ts", (user,)).fetchall()
        for i, frm, payload, ts in rows:
            pj = json.loads(payload)
            if pj.get("missed"):
                await ws.send_json({"type": "missed", "id": i, "from": frm, "ts": ts})
            else:
                await ws.send_json({"type": "msg", "id": i, "from": frm, "ts": ts, **pj})
        for bi, bts, btxt in db.execute("SELECT id, ts, text FROM bot_out WHERE user=? ORDER BY id", (user,)).fetchall():
            await ws.send_json({"type": "bot", "ts": bts, "text": btxt})
            db.execute("DELETE FROM bot_out WHERE id=?", (bi,))
        db.commit()
        h = held.get(user)
        if h and time.time() - h["ts"] < CALL_TTL:  # caller is still ringing
            await ws.send_json({"type": "signal", "kind": "offer", "from": h["from"], "iv": h["iv"], "ct": h["ct"]})
            for c in h["cands"]:
                await ws.send_json({"type": "signal", "kind": "cand", "from": h["from"], **c})

        while True:
            text = await ws.recv()
            if text is None:
                break
            try:
                d = json.loads(text)
            except Exception:
                continue
            if not isinstance(d, dict):
                continue
            t = d.get("type")
            to = str(d.get("to", "")).lower()
            ct, iv = d.get("ct"), d.get("iv")
            if getattr(ws, "web", False) and time.time() - getattr(ws, "seen_t", 0) > 20:
                ws.seen_t = time.time()
                touch_seen(user)
            if t == "typing":
                if USERNAME_RE.match(to) and not is_hidden(user):
                    g = d.get("g")
                    await send_to(to, {"type": "typing", "from": user, **({"g": str(g)[:40]} if g else {})})
                continue
            if t == "presence":
                names = d.get("users")
                await ws.send_json({"type": "presence", "data": presence_for(user, names if isinstance(names, list) else [])})
                continue
            if t == "prefs":
                db.execute("INSERT INTO seen(username, ts, hide) VALUES(?,?,?) ON CONFLICT(username) DO UPDATE SET hide=excluded.hide",
                           (user, time.time(), 1 if d.get("hide") else 0))
                db.commit()
                continue
            if t in ("msg", "signal"):
                if not (isinstance(ct, str) and isinstance(iv, str) and len(ct) < MAX_PAYLOAD and len(iv) < 64):
                    continue
                if not db.execute("SELECT 1 FROM users WHERE username=?", (to,)).fetchone():
                    await ws.send_json({"type": "no_such_user", "to": to})
                    continue
            if t == "msg":
                mid = str(d.get("id", ""))[:64]
                if not mid:
                    continue
                at = d.get("at")
                if isinstance(at, (int, float)) and not d.get("ctl"):
                    now = time.time()
                    if at > now + 90 * 86400:
                        await ws.send_json({"type": "sched_err", "id": mid, "why": "range"})
                        continue
                    if at < now + 20:
                        at = None  # time already (almost) here, e.g. queued while offline: deliver right away
                if isinstance(at, (int, float)) and not d.get("ctl"):
                    if db.execute("SELECT COUNT(*) FROM sched WHERE from_user=?", (user,)).fetchone()[0] >= 300:
                        await ws.send_json({"type": "sched_err", "id": mid, "why": "limit"})
                        continue
                    db.execute("INSERT OR IGNORE INTO sched VALUES(?,?,?,?,?,?)", (mid, user, to, ct, iv, float(at)))
                    db.commit()
                    await ws.send_json({"type": "sched_ok", "id": mid, "at": at})
                    continue
                STATS["msgs"] += 1
                ctl = bool(d.get("ctl"))  # control messages (read receipts, deletes, group info) never ring or push
                extra = {"ctl": True} if ctl else {}
                db.execute("INSERT OR IGNORE INTO pending VALUES(?,?,?,?,?)",
                           (mid, to, user, json.dumps({"ct": ct, "iv": iv, **extra}), time.time()))
                db.commit()
                await ws.send_json({"type": "sent", "id": mid})
                if not await send_to(to, {"type": "msg", "id": mid, "from": user, "ts": time.time(), "ct": ct, "iv": iv, **extra}):
                    if not ctl:
                        asyncio.create_task(push_user(to, {"t": "msg", "from": user}, ttl=86400))
            elif t == "sched_list":
                rows = db.execute("SELECT id, at FROM sched WHERE from_user=? ORDER BY at LIMIT 300", (user,)).fetchall()
                await ws.send_json({"type": "sched_info", "now": time.time(), "items": [[r[0], r[1]] for r in rows]})
            elif t == "sched_del":
                ids = d.get("ids")
                if isinstance(ids, list):
                    for sid in ids[:200]:
                        db.execute("DELETE FROM sched WHERE id=? AND from_user=?", (str(sid)[:80], user))
                    db.commit()
                    await ws.send_json({"type": "sched_deleted", "ids": ids[:200]})
            elif t == "ping":
                await ws.send_json({"type": "pong"})
            elif t == "ack":
                mid = str(d.get("id", ""))
                row = db.execute("SELECT from_user FROM pending WHERE id=? AND to_user=?", (mid, user)).fetchone()
                if row:
                    db.execute("DELETE FROM pending WHERE id=?", (mid,))
                    db.commit()
                    if not mid.startswith("m-"):
                        await send_to(row[0], {"type": "delivered", "id": mid, "from": user})
            elif t == "signal":
                kind = d.get("kind")
                delivered = await send_to(to, {"type": "signal", "kind": kind if kind in ("offer", "answer", "cand", "bye") else "", "from": user, "ct": ct, "iv": iv})
                if kind == "bye" and held.get(to, {}).get("from") == user:
                    held.pop(to, None)           # caller gave up before the callee answered
                    record_missed(to, user)
                if kind in ("answer", "bye"):  # callee replied / either side hung up: stop holding the offer
                    for callee in (user, to):
                        if held.get(callee, {}).get("from") in (user, to):
                            held.pop(callee, None)
                elif kind == "offer":
                    # keep the offer for CALL_TTL seconds and wake the callee's phone
                    held[to] = {"from": user, "iv": iv, "ct": ct, "ts": time.time(), "cands": []}
                    asyncio.get_running_loop().call_later(CALL_TTL + 3, expire_offer, to, held[to]["ts"])
                    if delivered:
                        await ws.send_json({"type": "calling", "to": to})  # رسید سرور؛ «زنگ می‌خورد» را خود گوشی مقصد با سیگنال ringing اعلام می‌کند
                    if has_push(to):
                        asyncio.create_task(push_user(to, {"t": "call", "from": user}, ttl=CALL_TTL, urgent=True))
                        if not delivered:
                            await ws.send_json({"type": "calling", "to": to})  # اعلان فرستاده شد؛ هنوز به گوشی نرسیده
                    elif not delivered:
                        held.pop(to, None)
                        print(f"[call] {user} -> {to}: callee offline and has no push subscription", flush=True)
                        row = db.execute("SELECT ts FROM seen WHERE username=?", (to,)).fetchone()
                        await ws.send_json({"type": "unavailable", "to": to, "seen": (row[0] if row and not is_hidden(to) else None), "push": False})
                elif kind == "cand":
                    h = held.get(to)
                    if h and h["from"] == user and len(h["cands"]) < 60:
                        h["cands"].append({"iv": iv, "ct": ct})
    except (asyncio.TimeoutError, asyncio.IncompleteReadError, ConnectionError, OSError):
        pass
    finally:
        ptask.cancel()
        if user:
            conns[user].discard(ws)
            if getattr(ws, "web", False):
                touch_seen(user)
        ws.closed = True
        try:
            writer.close()
        except Exception:
            pass


# ---------------------------------------------------------------- connection loop
async def read_request(reader, writer):
    line = await asyncio.wait_for(reader.readline(), 30)
    if not line:
        return None
    try:
        method, target, _ = line.decode("latin-1").split(" ", 2)
    except ValueError:
        raise HttpError(400, "bad request")
    headers, total = {}, 0
    while True:
        l = await asyncio.wait_for(reader.readline(), 15)
        total += len(l)
        if total > 16384:
            raise HttpError(413, "headers too large")
        if l in (b"\r\n", b"\n", b""):
            break
        k, _, v = l.decode("latin-1").partition(":")
        headers[k.strip().lower()] = v.strip()
    n = int(headers.get("content-length", "0") or 0)
    u = urlsplit(target)
    big = method.upper() == "POST" and u.path in ("/api/blob", "/api/backup")
    if big:
        h = headers.get("authorization", "")
        if not user_from_token(h[7:] if h.startswith("Bearer ") else None):
            raise HttpError(401, "unauthorized")
    if n > (MAX_BLOB if big else MAX_BODY):
        raise HttpError(413, "body too large")
    body = await asyncio.wait_for(reader.readexactly(n), 180 if big else 30) if n else b""
    peer = writer.get_extra_info("peername")
    ip = headers.get("cf-connecting-ip") or (peer[0] if peer else "?")
    return Request(method.upper(), u.path, parse_qs(u.query), headers, body, ip)


async def handle(reader, writer):
    try:
        while True:
            try:
                req = await read_request(reader, writer)
            except HttpError as e:
                writer.write(response(e.status, e.msg, extra={"Connection": "close"}))
                await writer.drain()
                return
            if req is None:
                return
            if req.path == "/ws" and "websocket" in req.headers.get("upgrade", "").lower():
                await ws_session(reader, writer, req)
                return
            try:
                if req.path == "/healthz":
                    out = response(200, "ok")
                elif req.path.startswith("/api/user/") and req.method == "GET":
                    out = await h_user(req)
                elif req.path.startswith("/api/blob/") and req.method == "GET":
                    out = await h_blob_get(req)
                elif (req.method, req.path) in ROUTES:
                    out = await ROUTES[(req.method, req.path)](req)
                elif req.method == "GET" and not req.path.startswith("/api"):
                    out = static_response(req.path, req.headers)
                else:
                    out = response(404, "not found")
            except HttpError as e:
                out = err(e.msg or "error", e.status)
            except Exception as e:  # never kill the connection loop on a handler bug
                print(f"[chat] handler error {req.method} {req.path}: {type(e).__name__}: {e}", flush=True)
                out = err("server error", 500)
            writer.write(out)
            await writer.drain()
            if req.headers.get("connection", "").lower() == "close":
                return
    except (asyncio.TimeoutError, asyncio.IncompleteReadError, ConnectionError, OSError):
        pass
    finally:
        try:
            writer.close()
        except Exception:
            pass


async def sched_loop():
    """پیام‌های زمان‌بندی‌شده (رمزنگاری‌شده؛ سرور فقط تا زمان ارسال نگه می‌دارد)."""
    while True:
        await asyncio.sleep(10)
        try:
            rows = db.execute("SELECT id, from_user, to_user, ct, iv FROM sched WHERE at<=? ORDER BY at LIMIT 100", (time.time(),)).fetchall()
            for mid, frm, to, ct, iv in rows:
                db.execute("DELETE FROM sched WHERE id=?", (mid,))
                if not db.execute("SELECT 1 FROM users WHERE username=?", (to,)).fetchone():
                    continue
                STATS["msgs"] += 1
                db.execute("INSERT OR IGNORE INTO pending VALUES(?,?,?,?,?)", (mid, to, frm, json.dumps({"ct": ct, "iv": iv}), time.time()))
                db.commit()
                await send_to(frm, {"type": "sched_sent", "id": mid})
                if not await send_to(to, {"type": "msg", "id": mid, "from": frm, "ts": time.time(), "ct": ct, "iv": iv}):
                    asyncio.create_task(push_user(to, {"t": "msg", "from": frm}, ttl=86400))
            db.commit()
        except Exception as e:  # never let the scheduler die
            print("sched error:", e, flush=True)


async def cleanup_loop():
    while True:
        await asyncio.sleep(3600)
        db.execute("DELETE FROM sessions WHERE created<?", (time.time() - SESSION_DAYS * 86400,))
        for k in [k for k, h in held.items() if time.time() - h["ts"] > CALL_TTL]:
            held.pop(k, None)
        db.execute("DELETE FROM pending WHERE ts<?", (time.time() - 30 * 86400,))  # undelivered > 30 days
        for (bid,) in db.execute("SELECT id FROM blobs WHERE ts<?", (time.time() - BLOB_DAYS * 86400,)).fetchall():
            try:
                (BLOB_DIR / bid).unlink()
            except OSError:
                pass
            db.execute("DELETE FROM blobs WHERE id=?", (bid,))
        db.commit()


async def serve(host=HOST, port=PORT):
    server = await asyncio.start_server(handle, host, port, limit=2 ** 20)
    asyncio.create_task(cleanup_loop())
    asyncio.create_task(sched_loop())
    asyncio.create_task(bots.scheduler(db, bot_deliver))
    asyncio.create_task(clips.loop(db))
    async with server:
        await server.serve_forever()


def main():
    open_db()
    init_vapid()
    print(f"[chat] Private chat on http://{HOST}:{PORT}", flush=True)
    print(f"[chat] Push notifications: ON (own Web Push implementation)", flush=True)
    print(f"[chat] Invite code for sign-up: {INVITE}" + ("  (random; set INVITE_CODE to keep it fixed)" if INVITE_IS_RANDOM else ""), flush=True)
    print(f"[chat] TURN: {'configured' if (TURN_URLS or CF_TURN_KEY_ID) else 'not set (STUN only)'}", flush=True)
    try:
        asyncio.run(serve())
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
