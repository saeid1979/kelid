"""Cloud mode (Render free web service): team server + Telegram bot in one process, 24/7, no laptop needed.
The database is kept in a PRIVATE Hugging Face dataset: restored at start, saved again every couple of minutes and on shutdown.

Environment: HF_TOKEN (write token, secret), HF_DATASET (e.g. "username/kelid-data"), KELID_ADMIN_PASSWORD (secret), PORT (7860)."""
import hashlib
import os
import secrets
import signal
import sqlite3
import sys
import tempfile
import threading
import time
from http.server import ThreadingHTTPServer
from pathlib import Path


def log(*a):
    print("[kelid-cloud]", *a, flush=True)


class Sync:
    DB_NAME = "kelid.db"

    def __init__(self, repo, token, folder, api=None):
        self.repo, self.token, self.folder = repo, token, Path(folder)
        self.db_path = self.folder / self.DB_NAME
        self.lock = threading.Lock()
        self.last_hash = None
        self.last_files = None
        self.api = api
        if self.api is None:
            from huggingface_hub import HfApi
            self.api = HfApi(token=token)

    # ---- restore (at start) ----
    def restore(self, tries=5):
        """True when the dataset was read (even if still empty). False -> do NOT start: an empty DB must never overwrite real data."""
        from huggingface_hub import snapshot_download
        for i in range(tries):
            try:
                self.api.create_repo(self.repo, repo_type="dataset", private=True, exist_ok=True)
                snapshot_download(repo_id=self.repo, repo_type="dataset", local_dir=str(self.folder), token=self.token)
                if self.db_path.exists():
                    self.last_hash = self._snapshot_hash()
                log("restored" if self.db_path.exists() else "dataset is empty (fresh start)")
                return True
            except Exception as e:  # noqa: BLE001
                log(f"restore failed ({i + 1}/{tries}): {e}")
                time.sleep(5 * (i + 1))
        return False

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
                if force or h != self.last_hash:
                    self.api.upload_file(path_or_fileobj=str(tmp), path_in_repo=self.DB_NAME, repo_id=self.repo,
                                         repo_type="dataset", commit_message="sync")
                    self.last_hash = h
                    sent = True
                    log("database saved")
                fdir = self.folder / "files"
                if fdir.exists():
                    sig = sorted((str(p), p.stat().st_size) for p in fdir.rglob("*") if p.is_file())
                    if sig != self.last_files:
                        self.api.upload_folder(folder_path=str(fdir), path_in_repo="files", repo_id=self.repo,
                                               repo_type="dataset", commit_message="sync files")
                        self.last_files = sig
                        log("files saved")
            except Exception as e:  # noqa: BLE001
                log("save failed (will retry):", e)
                return False
            finally:
                tmp.unlink(missing_ok=True)
                try:
                    tmp.parent.rmdir()
                except OSError:
                    pass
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
    else:
        log("WARNING: HF_DATASET / HF_TOKEN are not set. Data lives only on this machine's disk (no cloud backup).")
    DB(path, seed=False).con.close()  # creates tables on a fresh start, without demo data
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
