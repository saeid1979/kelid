"""Client side of team mode: behaves like DB, but every call goes to the server."""
import json
import urllib.error
import urllib.request
from pathlib import Path

from .db import default_path


class RemoteError(Exception):
    pass


def config_path():
    return Path(default_path()).parent / "connection.json"


def load_config():
    try:
        return json.loads(config_path().read_text(encoding="utf-8"))
    except Exception:  # noqa: BLE001
        return None


def save_config(url):
    p = config_path()
    if url:
        p.write_text(json.dumps({"server": url.rstrip("/")}), encoding="utf-8")
    elif p.exists():
        p.unlink()


class RemoteDB:
    def __init__(self, url, name, password):
        self.url, self.name, self._pw = url.rstrip("/"), name, password
        self.token = None
        self.role = None
        self.login()

    def _post(self, path, payload, auth=True):
        req = urllib.request.Request(self.url + path, data=json.dumps(payload).encode("utf-8"),
                                     headers={"Content-Type": "application/json", "User-Agent": "kelid/1.0",
                                              **({"Authorization": "Bearer " + self.token} if auth and self.token else {})})
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                return json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            try:
                msg = json.loads(e.read().decode("utf-8")).get("error", "")
            except Exception:  # noqa: BLE001
                msg = ""
            err = RemoteError(msg or f"خطای سرور ({e.code})")
            err.code = e.code
            raise err
        except Exception as e:  # noqa: BLE001
            raise RemoteError(f"به سرور وصل نشد: {e}")

    def login(self):
        r = self._post("/login", {"name": self.name, "password": self._pw}, auth=False)
        self.token, self.role = r["token"], r["role"]

    def _call(self, method, args, kwargs=None):
        try:
            return self._post("/rpc", {"method": method, "args": list(args), "kwargs": kwargs or {}})["result"]
        except RemoteError as e:
            if getattr(e, "code", 0) == 401:
                self.login()
                return self._post("/rpc", {"method": method, "args": list(args), "kwargs": kwargs or {}})["result"]
            raise

    def __getattr__(self, name):
        if name.startswith("_"):
            raise AttributeError(name)
        return lambda *a, **kw: self._call(name, a, kw)
