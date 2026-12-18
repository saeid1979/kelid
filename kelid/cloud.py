"""Cloud mode (Render free web service): team server + Telegram bot in one process, 24/7, no laptop needed.
The database is kept in a PRIVATE Hugging Face dataset: restored at start, saved again every couple of minutes and on shutdown.

Environment: HF_TOKEN (write token, secret), HF_DATASET (e.g. "username/kelid-data"), KELID_ADMIN_PASSWORD (secret), PORT (7860)."""
import base64
import hashlib
import json
import os
import secrets
import signal
import shutil
import sqlite3
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path


def log(*a):
    print("[kelid-cloud]", *a, flush=True)


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


class HubApi:
    """Minimal Hugging Face Hub client on plain urllib (no pip packages: also runs inside the Android app / Termux)."""

    def __init__(self, token, base="https://huggingface.co"):
        self.token, self.base = token, base.rstrip("/")

    def _open(self, url, data=None, headers=None, method=None, timeout=90):
        h = {"Authorization": f"Bearer {self.token}", "User-Agent": "kelid/1.0"}
        h.update(headers or {})
        opener = urllib.request.build_opener(_NoRedirect)
        for _ in range(6):
            req = urllib.request.Request(url, data=data, headers=h, method=method)
            try:
                return opener.open(req, timeout=timeout)
            except urllib.error.HTTPError as e:
                if e.code in (301, 302, 303, 307, 308) and e.headers.get("Location"):
                    url = urllib.parse.urljoin(url, e.headers["Location"])
                    if urllib.parse.urlparse(url).netloc != urllib.parse.urlparse(self.base).netloc:
                        h.pop("Authorization", None)  # never send the token to the CDN host
                    continue
                raise
        raise OSError("too many redirects")

    def list_files(self, repo):
        """[(path, size)] of the dataset, or None when the dataset does not exist."""
        out, url = [], f"{self.base}/api/datasets/{repo}/tree/main?recursive=true"
        while url:
            try:
                r = self._open(url)
            except urllib.error.HTTPError as e:
                if e.code == 404:
                    return None
                raise
            for it in json.loads(r.read().decode("utf-8")):
                if it.get("type") == "file":
                    out.append((it["path"], it.get("size", 0)))
            nxt = (r.headers.get("Link") or "")
            url = nxt.split(";")[0].strip("<> ") if 'rel="next"' in nxt else None
        return out

    def create_repo(self, repo, private=True):
        org, name = repo.split("/", 1)
        body = json.dumps({"type": "dataset", "name": name, "organization": org, "private": private}).encode()
        try:
            self._open(f"{self.base}/api/repos/create", data=body, headers={"Content-Type": "application/json"}, method="POST")
        except urllib.error.HTTPError as e:
            if e.code != 409:
                raise

    def download_one(self, repo, path, dest):
        r = self._open(f"{self.base}/datasets/{repo}/resolve/main/{urllib.parse.quote(path)}")
        dest = Path(dest)
        tmp = dest.with_name(dest.name + ".part")
        with open(tmp, "wb") as f:
            while True:
                chunk = r.read(1 << 16)
                if not chunk:
                    break
                f.write(chunk)
        os.replace(tmp, dest)

    def download_all(self, repo, folder):
        folder = Path(folder)
        for path, _size in self.list_files(repo) or []:
            if path == ".gitattributes" or path.startswith(("backups/", "app/")):
                continue
            r = self._open(f"{self.base}/datasets/{repo}/resolve/main/{urllib.parse.quote(path)}")
            dest = folder / path
            dest.parent.mkdir(parents=True, exist_ok=True)
            tmp = dest.with_name(dest.name + ".part")
            with open(tmp, "wb") as f:
                while True:
                    chunk = r.read(1 << 16)
                    if not chunk:
                        break
                    f.write(chunk)
            os.replace(tmp, dest)

    def commit(self, repo, files, message="sync", deletes=()):
        """files: [(path_in_repo, bytes)] (and files to delete) in ONE commit."""
        lines = [json.dumps({"key": "header", "value": {"summary": message}})]
        for path in deletes:
            lines.append(json.dumps({"key": "deletedFile", "value": {"path": path}}))
        for path, data in files:
            lines.append(json.dumps({"key": "file", "value": {"content": base64.b64encode(data).decode(), "path": path, "encoding": "base64"}}))
        self._open(f"{self.base}/api/datasets/{repo}/commit/main", data="\n".join(lines).encode(),
                   headers={"Content-Type": "application/x-ndjson"}, method="POST", timeout=300)

    def upload_file(self, path_or_fileobj, path_in_repo, repo_id, repo_type="dataset", commit_message="sync"):
        self.commit(repo_id, [(path_in_repo, Path(path_or_fileobj).read_bytes())], commit_message)

    def upload_folder(self, folder_path, path_in_repo, repo_id, repo_type="dataset", commit_message="sync"):
        batch, size = [], 0
        for p in sorted(Path(folder_path).rglob("*")):
            if not p.is_file():
                continue
            data = p.read_bytes()
            if batch and size + len(data) > 12 * 1024 * 1024:
                self.commit(repo_id, batch, commit_message)
                batch, size = [], 0
            batch.append((f"{path_in_repo}/{p.relative_to(folder_path).as_posix()}", data))
            size += len(data)
        if batch:
            self.commit(repo_id, batch, commit_message)


class Sync:
    DB_NAME = "kelid.db"

    def __init__(self, repo, token, folder, api=None):
        self.repo, self.token, self.folder = repo, token, Path(folder)
        self.db_path = self.folder / self.DB_NAME
        self.lock = threading.Lock()
        self.last_hash = None
        self.last_files = None
        self.last_backup_day = None
        self.api = api or HubApi(token)

    # ---- restore (at start) ----
    def restore(self, tries=5):
        """True when the dataset was read (even if still empty). False -> do NOT start: an empty DB must never overwrite real data."""
        for i in range(tries):
            try:
                if self.api.list_files(self.repo) is None:
                    self.api.create_repo(self.repo)
                else:
                    self.folder.mkdir(parents=True, exist_ok=True)
                    for ext in ("-wal", "-shm"):  # stale WAL files from an older copy would corrupt the fresh download
                        (self.folder / (self.DB_NAME + ext)).unlink(missing_ok=True)
                    self.api.download_all(self.repo, self.folder)
                if self.db_path.exists():
                    self.last_hash = self._snapshot_hash()
                log("restored" if self.db_path.exists() else "dataset is empty (fresh start)")
                return True
            except Exception as e:  # noqa: BLE001
                log(f"restore failed ({i + 1}/{tries}): {e}")
                time.sleep(5 * (i + 1))
        return False


    # ---- integrity / repair (at start) ----
    @staticmethod
    def _ok(path):
        try:
            c = sqlite3.connect(path)
            try:
                return c.execute("PRAGMA quick_check").fetchone()[0] == "ok"
            finally:
                c.close()
        except Exception:  # noqa: BLE001
            return False

    @staticmethod
    def _score(path):
        try:
            c = sqlite3.connect(path)
            n = 0
            for t in ("clients", "properties", "deals", "visits"):
                try:
                    n += c.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
                except Exception:  # noqa: BLE001
                    pass
            c.close()
            return n
        except Exception:  # noqa: BLE001
            return -1

    @staticmethod
    def _salvage(src, dst):
        """Copy every readable row of a damaged database into a fresh file. Returns True when something was copied."""
        try:
            s = sqlite3.connect(src)
            items = s.execute("SELECT type,name,sql FROM sqlite_master WHERE sql IS NOT NULL").fetchall()
        except Exception as e:  # noqa: BLE001
            log("salvage: cannot read schema:", e)
            return False
        Path(dst).unlink(missing_ok=True)
        d = sqlite3.connect(dst)
        copied = 0
        for typ, name, sql in items:
            if typ == "table" and not name.startswith("sqlite_"):
                try:
                    d.execute(sql)
                except Exception:  # noqa: BLE001
                    continue
        for typ, name, sql in items:
            if typ != "table" or name.startswith("sqlite_"):
                continue
            try:
                cur = s.execute(f'SELECT * FROM "{name}"')
                n = len(cur.description)
                ph = ",".join("?" * n)
                while True:
                    try:
                        row = cur.fetchone()
                    except Exception:  # noqa: BLE001
                        break
                    if row is None:
                        break
                    try:
                        d.execute(f'INSERT OR IGNORE INTO "{name}" VALUES({ph})', row)
                        copied += 1
                    except Exception:  # noqa: BLE001
                        pass
            except Exception as e:  # noqa: BLE001
                log(f"salvage: table {name} unreadable:", e)
        for typ, name, sql in items:
            if typ in ("index", "trigger", "view"):
                try:
                    d.execute(sql)
                except Exception:  # noqa: BLE001
                    pass
        d.commit(); d.close(); s.close()
        return copied > 0

    def ensure_good(self):
        """If the restored database is damaged, rebuild it from readable rows or from the newest healthy daily backup.
        Returns 'ok' | 'repaired' | 'none'. The damaged file is kept as kelid.db.corrupt."""
        if not self.db_path.exists() or self._ok(self.db_path):
            return "ok"
        log("RESTORED DATABASE IS DAMAGED - trying to repair")
        bad = self.folder / (self.DB_NAME + ".corrupt")
        for ext in ("-wal", "-shm"):
            (self.folder / (self.DB_NAME + ext)).unlink(missing_ok=True)
        shutil.copy2(self.db_path, bad)
        cands = []
        sal = self.folder / "salvaged.db"
        if self._salvage(bad, sal) and self._ok(sal):
            cands.append(("salvage", sal))
        try:
            names = sorted((p for p, _ in (self.api.list_files(self.repo) or []) if p.startswith("backups/kelid-")), reverse=True)
        except Exception:  # noqa: BLE001
            names = []
        for nm in names[:14]:
            f = self.folder / ("bk_" + Path(nm).name)
            try:
                self.api.download_one(self.repo, nm, f)
            except Exception as e:  # noqa: BLE001
                log("backup download failed:", nm, e)
                continue
            if self._ok(f):
                cands.append((nm, f))
                break
            f.unlink(missing_ok=True)
        if not cands:
            log("repair failed: no usable copy")
            return "none"
        cands.sort(key=lambda c: self._score(c[1]), reverse=True)
        name, f = cands[0]
        shutil.copy2(f, self.db_path)
        for _, g in cands:
            Path(g).unlink(missing_ok=True)
        log(f"database repaired from: {name}")
        self.last_hash = None
        return "repaired"

    # ---- save ----
    def _snapshot(self):
        """Consistent copy of the live database (SQLite backup API, safe while it is being written)."""
        tmp = Path(tempfile.mkdtemp()) / self.DB_NAME
        src = sqlite3.connect(self.db_path, timeout=30)
        dst = sqlite3.connect(tmp)
        with dst:
            src.backup(dst)
        dst.close(); src.close()
        return tmp

    def _snapshot_hash(self):
        tmp = self._snapshot()
        h = hashlib.sha1(tmp.read_bytes()).hexdigest()
        tmp.unlink(); tmp.parent.rmdir()
        return h

    def push(self, force=False):
        with self.lock:
            if not self.db_path.exists():
                return False
            tmp = self._snapshot()
            h = hashlib.sha1(tmp.read_bytes()).hexdigest()
            sent = False
            try:
                chk = sqlite3.connect(tmp)
                ok = chk.execute("PRAGMA quick_check").fetchone()[0] == "ok"
                chk.close()
            except Exception:  # noqa: BLE001
                ok = False
            if not ok:
                log("local database failed the integrity check - NOT uploading (cloud copy kept)")
                tmp.unlink(missing_ok=True)
                return False
            try:
                if force or h != self.last_hash:
                    self.api.upload_file(path_or_fileobj=str(tmp), path_in_repo=self.DB_NAME, repo_id=self.repo,
                                         repo_type="dataset", commit_message="sync")
                    self.last_hash = h
                    sent = True
                    log("database saved")
            except Exception as e:  # noqa: BLE001
                log("save failed (will retry):", e)
                return False
            finally:
                tmp.unlink(missing_ok=True)
                try:
                    tmp.parent.rmdir()
                except OSError:
                    pass
            try:  # one dated copy per day, the last 14 are kept (a bad edit can be undone from these)
                day = time.strftime("%Y-%m-%d")
                if day != self.last_backup_day:
                    snap = self._snapshot()
                    try:
                        old = sorted(p for p, _ in (self.api.list_files(self.repo) or []) if p.startswith("backups/kelid-") and p != f"backups/kelid-{day}.db")
                        stale = old[:-13] if len(old) > 13 else []
                        self.api.commit(self.repo, [(f"backups/kelid-{day}.db", snap.read_bytes())], "daily backup", deletes=stale)
                    finally:
                        snap.unlink(missing_ok=True)
                        try:
                            snap.parent.rmdir()
                        except OSError:
                            pass
                    self.last_backup_day = day
                    log("daily backup saved")
            except Exception as e:  # noqa: BLE001
                log("daily backup failed (will retry):", e)
            try:  # photos: failure here must not block the database
                fdir = self.folder / "files"
                if fdir.exists():
                    sig = sorted((str(p), p.stat().st_size) for p in fdir.rglob("*") if p.is_file())
                    if sig != self.last_files:
                        self.api.upload_folder(folder_path=str(fdir), path_in_repo="files", repo_id=self.repo,
                                               repo_type="dataset", commit_message="sync files")
                        self.last_files = sig
                        log("files saved")
            except Exception as e:  # noqa: BLE001
                log("photo save failed (will retry):", e)
            return sent

    def loop(self, every=120):
        while True:
            time.sleep(every)
            self.push()


def start_server(path, port):
    from .server import State, make_handler
    st = State(path)
    pw = os.environ.get("KELID_ADMIN_PASSWORD", "")
    if pw and len(pw) >= 6:
        st.add_user("admin", pw, "admin")  # the secret is the source of truth for the admin password
    elif not st.users():
        pw = secrets.token_urlsafe(9)
        st.add_user("admin", pw, "admin")
        log(f"admin user created. password: {pw}  (set KELID_ADMIN_PASSWORD in the Space secrets to choose your own)")
    for line in os.environ.get("KELID_USERS", "").splitlines():  # "name:password" per line -> a colleague account (role agent)
        name, _, pwd = line.strip().partition(":")
        if name and name != "admin" and len(pwd) >= 6:
            if not st.has_user(name):  # never overwrite a password that was changed in the web page
                st.add_user(name, pwd, "agent")
            log(f"colleague account ready: {name}")
        elif line.strip():
            log("skipped a colleague line (needs name:password with 6+ characters, name must not be admin)")
    httpd = ThreadingHTTPServer(("0.0.0.0", port), make_handler(st))
    httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    log(f"server listening on port {port}")
    return httpd


def main():
    from .db import DB, default_path
    path = default_path()
    repo, token = os.environ.get("HF_DATASET", ""), os.environ.get("HF_TOKEN", "")
    sync = None
    if repo and token:
        sync = Sync(repo, token, path.parent)
        if not sync.restore():
            log("could not read the data store; stopping so nothing gets overwritten")
            sys.exit(1)
        if sync.ensure_good() == "repaired":
            sync.push(force=True)
    else:
        log("WARNING: HF_DATASET / HF_TOKEN are not set. Data lives only on this machine's disk (no cloud backup).")
    db = DB(path, seed=False)  # creates tables on a fresh start, without demo data
    tgt, chat = os.environ.get("KELID_TG_TOKEN", "").strip(), os.environ.get("KELID_TG_CHAT", "").strip()
    if tgt:  # a token typed into the phone app wins over the one stored in the data
        db.put("tg_token", tgt)
        log("bot token taken from the app settings (bot id " + tgt.split(":")[0] + ")")
    if chat:
        db.put("tg_chat", chat)
    db.con.commit()
    db.con.close()
    start_server(path, int(os.environ.get("PORT", "7860")))
    if sync:
        threading.Thread(target=sync.loop, daemon=True).start()

        def bye(*_):
            log("shutting down: saving data")
            sync.push(force=True)
            os._exit(0)
        signal.signal(signal.SIGTERM, bye)
    from .headless import run_bot
    run_bot()


if __name__ == "__main__":
    main()
