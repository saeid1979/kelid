"""Social-media style picture (JPG 1080x1350) and caption for a property, ready to send to customers or put on a website."""
from pathlib import Path

from PySide6.QtCore import Qt, QRectF, QPointF, QBuffer, QByteArray, QIODevice
from PySide6.QtGui import (QImage, QPainter, QColor, QFont, QLinearGradient, QBrush, QPen, QPainterPath)

from .db import KINDS
from .util import fa, money

W, H = 1080, 1350
TEAL, AMBER = QColor("#0B6B63"), QColor("#E8A736")
KIND_COLOR = {"sale": "#0B6B63", "rent": "#2E7D9A", "build": "#C98A1B", "join": "#7A4FA3"}


def _cover(img, w, h):
    """Scale and crop to fill w x h."""
    s = max(w / img.width(), h / img.height())
    sc = img.scaled(int(img.width() * s) + 1, int(img.height() * s) + 1, Qt.IgnoreAspectRatio, Qt.SmoothTransformation)
    return sc.copy((sc.width() - w) // 2, (sc.height() - h) // 2, w, h)


def _text(p, rect, text, size, bold=False, color="white", flags=Qt.AlignRight | Qt.AlignVCenter):
    f = QFont("Vazirmatn", 10)
    f.setPixelSize(size); f.setBold(bold)
    p.setFont(f); p.setPen(QColor(color))
    p.drawText(QRectF(*rect), int(flags | Qt.TextWordWrap), text)


def post_image(db, pid):
    """Returns the finished picture as a QImage."""
    prop = db.one("SELECT * FROM properties WHERE id=?", pid)
    if not prop:
        raise ValueError("ملک پیدا نشد")
    photos = []
    if hasattr(db, "pfiles"):
        photos = [QImage(f["path"]) for f in db.pfiles(pid) if f["kind"] == "image"]
        photos = [i for i in photos if not i.isNull()]
    img = QImage(W, H, QImage.Format_RGB32)
    p = QPainter(img)
    p.setRenderHints(QPainter.Antialiasing | QPainter.TextAntialiasing | QPainter.SmoothPixmapTransform)
    if photos:
        p.drawImage(0, 0, _cover(photos[0], W, H))
    else:
        g = QLinearGradient(0, 0, W, H)
        g.setColorAt(0, QColor("#0B6B63")); g.setColorAt(1, QColor("#14212B"))
        p.fillRect(0, 0, W, H, QBrush(g))
        p.setPen(QPen(QColor(255, 255, 255, 22), 2))
        for i in range(-H, W, 90):
            p.drawLine(i, H, i + H, 0)
    # dark gradient from the bottom so text is readable on any photo
    g = QLinearGradient(0, H * 0.32, 0, H)
    g.setColorAt(0, QColor(10, 24, 30, 0)); g.setColorAt(0.55, QColor(10, 24, 30, 205)); g.setColorAt(1, QColor(10, 24, 30, 245))
    p.fillRect(0, 0, W, H, QBrush(g))
    # kind badge (top right)
    kc = QColor(KIND_COLOR.get(prop["kind"], "#0B6B63"))
    path = QPainterPath(); path.addRoundedRect(QRectF(W - 60 - 220, 56, 220, 74), 37, 37)
    p.fillPath(path, kc)
    _text(p, (W - 280, 56, 220, 74), "برای " + KINDS[prop["kind"]], 36, True, "white", Qt.AlignCenter)
    # extra thumbnails (top left)
    x = 60
    for im in photos[1:3]:
        t = _cover(im, 150, 150)
        pp = QPainterPath(); pp.addRoundedRect(QRectF(x, 56, 150, 150), 22, 22)
        p.save(); p.setClipPath(pp); p.drawImage(x, 56, t); p.restore()
        p.setPen(QPen(QColor("white"), 4)); p.drawPath(pp)
        x += 168
    # title, price
    _text(p, (60, 700, W - 120, 190), prop["title"], 66, True, "white", Qt.AlignRight | Qt.AlignBottom)
    _text(p, (60, 900, W - 120, 100), money(prop["price"]), 78, True, "#E8A736", Qt.AlignRight | Qt.AlignVCenter)
    # spec chips
    chips = [("متراژ", fa(int(prop["m2"] or 0)) + " متر")]
    if prop["area"]:
        chips.append(("منطقه", prop["area"]))
    if prop["floor"]:
        chips.append(("طبقه", prop["floor"]))
    cw, gap, x0 = 300, 20, W - 60
    for i, (a, b) in enumerate(chips[:3]):
        x = x0 - cw - i * (cw + gap)
        path = QPainterPath(); path.addRoundedRect(QRectF(x, 1030, cw, 120), 26, 26)
        p.fillPath(path, QColor(255, 255, 255, 36))
        _text(p, (x, 1040, cw, 40), a, 26, False, "#BFD3D0", Qt.AlignCenter)
        _text(p, (x, 1076, cw, 62), b, 38, True, "white", Qt.AlignCenter)
    if prop["address"]:
        _text(p, (60, 1160, W - 120, 56), "📍 " + prop["address"], 32, False, "#E3ECEA")
    # footer
    p.fillRect(0, H - 110, W, 110, TEAL)
    agency = db.get("agency_name") or "بنگاه املاک"
    phone = db.get("agency_phone") or ""
    _text(p, (60, H - 110, W - 120, 110), agency, 44, True, "white")
    if phone:
        _text(p, (60, H - 110, W - 120, 110), fa(phone), 40, True, "white", Qt.AlignLeft | Qt.AlignVCenter)
    p.end()
    return img


def save_jpg(img, path, quality=90):
    img.save(str(path), "JPEG", quality)


def jpg_bytes(img, quality=90):
    ba = QByteArray(); b = QBuffer(ba); b.open(QIODevice.WriteOnly)
    img.save(b, "JPEG", quality)
    return bytes(ba)


def caption(db, ai, pid):
    """Caption text for the post: AI-written when an AI is set up, otherwise a clean template. Ends with hashtags."""
    prop = db.one("SELECT * FROM properties WHERE id=?", pid)
    text = None
    if ai is not None:
        try:
            text = ai.write_ad(prop)[0]
        except Exception:  # noqa: BLE001
            text = None
    if not text:
        from .ai import ad_offline
        text = ad_offline(prop)
    phone = db.get("agency_phone") or ""
    agency = db.get("agency_name") or ""
    tail = "\n".join(x for x in (f"📞 {fa(phone)}" if phone else "", agency) if x)
    tags = ["#املاک", "#" + {"sale": "فروش", "rent": "اجاره", "build": "ساخت", "join": "مشارکت"}[prop["kind"]]]
    if prop["area"]:
        tags.append("#" + prop["area"].replace(" ", "_"))
    return (text.strip() + ("\n\n" + tail if tail else "") + "\n\n" + " ".join(tags)).strip()
