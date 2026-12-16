"""Photos and documents of a property, stored under ~/.kelid/files/<property id>/ (photos are shrunk to keep the folder small)."""
import re
import time
from pathlib import Path

from .db import default_path

IMG = (".jpg", ".jpeg", ".png", ".webp", ".bmp", ".gif")


def folder(pid):
    d = default_path().parent / "files" / str(int(pid))
    d.mkdir(parents=True, exist_ok=True)
    return d


def _shrink(data, max_side=1600):
    from .ai import shrink_image
    return shrink_image(data, "image/jpeg", max_side)


def add_bytes(db, pid, data, name="photo.jpg"):
    """Add a photo from raw bytes; returns the file id."""
    data = _shrink(data)
    stem = re.sub(r"[^\w\-]+", "_", Path(name).stem)[:40] or "photo"
    path = folder(pid) / f"{int(time.time() * 1000)}_{stem}.jpg"
    path.write_bytes(data)
    return db.add_pfile(pid, Path(name).name, path, "image")


def add_path(db, pid, src):
    src = Path(src)
    if src.suffix.lower() in IMG:
        return add_bytes(db, pid, src.read_bytes(), src.name)
    path = folder(pid) / f"{int(time.time() * 1000)}_{re.sub(r'[^\w.\-]+', '_', src.name)[:60]}"
    path.write_bytes(src.read_bytes())
    return db.add_pfile(pid, src.name, path, "file")


def local(db):
    """Photos live in a folder on this computer, so they are available only when the app uses its own database."""
    from .remote import RemoteDB
    return not isinstance(db, RemoteDB)
