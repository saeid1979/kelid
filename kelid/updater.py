"""Update check against GitHub Releases, and in-place update for the source install."""
import json
import shutil
import sys
import tempfile
import urllib.request
import zipfile
from pathlib import Path

from .version import VERSION

DEFAULT_REPO = ""  # "owner/repo"; set in the update dialog


def _vt(v):
    return tuple(int(x) for x in v.lower().lstrip("v").split(".") if x.isdigit())


def frozen():
    return bool(getattr(sys, "frozen", False))


def check(repo):
    """Returns dict(version, notes, src_url, page) if newer than the running version, else None."""
    if "/" not in (repo or ""):
        raise ValueError("آدرس مخزن را به شکل owner/repo بنویس")
    req = urllib.request.Request(f"https://api.github.com/repos/{repo}/releases/latest",
                                 headers={"User-Agent": "kelid-updater", "Accept": "application/vnd.github+json"})
    with urllib.request.urlopen(req, timeout=20) as r:
        data = json.loads(r.read().decode())
    ver = data["tag_name"].lstrip("v")
    if _vt(ver) <= _vt(VERSION):
        return None
    src = next((a["browser_download_url"] for a in data.get("assets", []) if a["name"] == "kelid-src.zip"), None)
    return {"version": ver, "notes": data.get("body") or "", "src_url": src, "page": data["html_url"]}


def apply(src_url):
    """Download the source zip and copy it over this installation. User data lives in ~/.kelid and is untouched."""
    if frozen():
        raise RuntimeError("نسخهٔ exe با دانلود نسخهٔ جدید از صفحهٔ release عوض می‌شود")
    dest = Path(__file__).resolve().parent.parent
    tmp = Path(tempfile.mkdtemp())
    z = tmp / "u.zip"
    req = urllib.request.Request(src_url, headers={"User-Agent": "kelid-updater"})
    with urllib.request.urlopen(req, timeout=120) as r, open(z, "wb") as f:
        shutil.copyfileobj(r, f)
    with zipfile.ZipFile(z) as zf:
        zf.extractall(tmp / "x")
    root = next((p.parent for p in (tmp / "x").rglob("main.py")), None)
    if not root or not (root / "kelid").is_dir():
        raise RuntimeError("فایل به‌روزرسانی معتبر نیست")
    for item in root.iterdir():
        if item.name in (".venv", "venv") or item.suffix == ".db":
            continue
        target = dest / item.name
        if item.is_dir():
            shutil.copytree(item, target, dirs_exist_ok=True)
        else:
            shutil.copy2(item, target)
    shutil.rmtree(tmp, ignore_errors=True)
