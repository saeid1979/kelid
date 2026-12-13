"""Reusable widgets. Custom-painted ones draw right-to-left by hand."""
from PySide6.QtCore import Qt, QRectF, QPointF, QSize
from PySide6.QtGui import QPainter, QColor, QFont, QPen, QBrush, QPainterPath
from PySide6.QtWidgets import QFrame, QLineEdit, QLabel, QVBoxLayout, QHBoxLayout, QWidget, QSizePolicy

from . import theme
from .util import fa


def card(layout_cls=QVBoxLayout, margins=(18, 16, 18, 16), spacing=10):
    f = QFrame()
    f.setObjectName("card")
    lay = layout_cls(f)
    lay.setContentsMargins(*margins)
    lay.setSpacing(spacing)
    return f, lay


def label(text="", name=None, wrap=False):
    l = QLabel(text)
    if name:
        l.setObjectName(name)
    l.setWordWrap(wrap)
    return l


class Pill(QLabel):
    """Small rounded tag. `fg` and `bg` are hex colours."""

    def __init__(self, text, fg, bg):
        super().__init__(text)
        self.setStyleSheet(f"background:{bg}; color:{fg}; border-radius:11px; padding:2px 11px; font-size:12px; font-weight:700;")
        self.setAlignment(Qt.AlignCenter)
        self.setSizePolicy(QSizePolicy.Fixed, QSizePolicy.Fixed)


def kind_pill(kind, text):
    fg, bg = theme.KIND_COLORS[kind]
    return Pill(text, fg, bg)


def cell(widget):
    """Wrap a widget so it sits at the start of a table cell instead of stretching."""
    w = QWidget()
    lay = QHBoxLayout(w)
    lay.setContentsMargins(6, 0, 6, 0)
    lay.addWidget(widget)
    lay.addStretch()
    return w


class BarChart(QWidget):
    """Vertical bars. The oldest value is drawn at the right edge (right-to-left reading order)."""

    def __init__(self):
        super().__init__()
        self.data = []
        self.setMinimumHeight(150)

    def set_data(self, data):  # [(label, value)]
        self.data = data
        self.update()

    def paintEvent(self, _):
        if not self.data:
            return
        p = QPainter(self)
        p.setRenderHint(QPainter.Antialiasing)
        w, h = self.width(), self.height()
        top, bottom = 22, 24
        n = len(self.data)
        slot = w / n
        mx = max(v for _, v in self.data) or 1
        small = QFont(self.font())
        small.setPixelSize(12)
        p.setFont(small)
        p.setPen(QPen(QColor(theme.LINE), 1))
        p.drawLine(0, h - bottom, w, h - bottom)
        for i, (lab, v) in enumerate(self.data):
            x = w - (i + 1) * slot
            bw = min(44, slot * 0.55)
            bh = (h - top - bottom) * v / mx
            r = QRectF(x + (slot - bw) / 2, h - bottom - bh, bw, bh)
            path = QPainterPath()
            path.addRoundedRect(r.adjusted(0, 0, 0, 10), 8, 8)
            p.save()
            p.setClipRect(r)
            p.fillPath(path, QColor(theme.ACCENT if i == n - 1 else "#A9D9D3"))
            p.restore()
            p.setPen(QColor(theme.MUTED))
            p.drawText(QRectF(x, r.top() - 20, slot, 18), Qt.AlignCenter, fa(round(v / 1e6)))
            p.drawText(QRectF(x, h - bottom + 4, slot, 18), Qt.AlignCenter, lab)


class Funnel(QWidget):
    COLORS = ["#0B6B63", "#2F8A81", "#5FA8A0", "#8CC3BD"]
    LABELS = ["سرنخ", "بازدید", "مذاکره", "قرارداد"]

    def __init__(self):
        super().__init__()
        self.values = [0, 0, 0, 0]
        self.setMinimumHeight(130)

    def set_values(self, v):
        self.values = v
        self.update()

    def paintEvent(self, _):
        p = QPainter(self)
        p.setRenderHint(QPainter.Antialiasing)
        w, h = self.width(), self.height()
        rows = len(self.values)
        rh = h / rows
        mx = max(self.values) or 1
        f = QFont(self.font())
        f.setPixelSize(13)
        p.setFont(f)
        lab_w = 62
        for i, v in enumerate(self.values):
            y = i * rh + 4
            p.setPen(QColor(theme.MUTED))
            p.drawText(QRectF(w - lab_w, y, lab_w, rh - 8), Qt.AlignRight | Qt.AlignVCenter, self.LABELS[i])
            track = QRectF(0, y, w - lab_w - 8, rh - 8)
            p.setBrush(QColor("#F2F5F7"))
            p.setPen(Qt.NoPen)
            p.drawRoundedRect(track, 8, 8)
            bw = max(34, track.width() * v / mx)
            bar = QRectF(track.right() - bw, y, bw, rh - 8)
            p.setBrush(QColor(self.COLORS[i]))
            p.drawRoundedRect(bar, 8, 8)
            p.setPen(QColor("white" if i < 3 else theme.INK))
            p.drawText(bar.adjusted(0, 0, -10, 0), Qt.AlignRight | Qt.AlignVCenter, fa(v))


class Stepper(QWidget):
    """Construction phases. state: 0 todo, 1 current, 2 done."""

    def __init__(self):
        super().__init__()
        self.phases = []
        self.setMinimumHeight(84)

    def set_phases(self, phases):  # [(name, note, state)]
        self.phases = phases
        self.update()

    def paintEvent(self, _):
        if not self.phases:
            return
        p = QPainter(self)
        p.setRenderHint(QPainter.Antialiasing)
        n = len(self.phases)
        slot = self.width() / n
        cy = 16
        f = QFont(self.font())
        for i, (name, note, st) in enumerate(self.phases):
            cx = self.width() - (i + 0.5) * slot
            if i < n - 1:  # line toward the next (left) phase
                done = st == 2
                p.setPen(QPen(QColor(theme.ACCENT if done else "#DCE3E8"), 3))
                p.drawLine(QPointF(cx - 15, cy), QPointF(cx - slot + 15, cy))
            if st == 2:
                p.setBrush(QColor(theme.ACCENT)); p.setPen(Qt.NoPen)
            elif st == 1:
                p.setBrush(QColor("white")); p.setPen(QPen(QColor("#D9822B"), 3))
            else:
                p.setBrush(QColor("#EEF1F3")); p.setPen(Qt.NoPen)
            p.drawEllipse(QPointF(cx, cy), 14, 14)
            f.setPixelSize(13); f.setBold(True); p.setFont(f)
            p.setPen(QColor("white" if st == 2 else ("#8A4B05" if st == 1 else theme.MUTED)))
            p.drawText(QRectF(cx - 14, cy - 14, 28, 28), Qt.AlignCenter, "✓" if st == 2 else fa(i + 1))
            f.setPixelSize(14); f.setBold(True); p.setFont(f)
            p.setPen(QColor(theme.INK))
            p.drawText(QRectF(cx - slot / 2, 38, slot, 20), Qt.AlignCenter, name)
            f.setPixelSize(12); f.setBold(False); p.setFont(f)
            p.setPen(QColor(theme.MUTED))
            p.drawText(QRectF(cx - slot / 2, 58, slot, 18), Qt.AlignCenter, note)


class ShareBar(QWidget):
    COLORS = ["#0B6B63", "#5FA8A0", "#B6DAD5", "#D9822B"]

    def __init__(self):
        super().__init__()
        self.parts = []
        self.setFixedHeight(30)

    def set_parts(self, parts):  # list of fractions (floats summing to 1)
        self.parts = parts
        self.update()

    def paintEvent(self, _):
        if not self.parts:
            return
        p = QPainter(self)
        p.setRenderHint(QPainter.Antialiasing)
        path = QPainterPath()
        path.addRoundedRect(QRectF(0, 0, self.width(), self.height()), 10, 10)
        p.setClipPath(path)
        x = self.width()
        for i, frac in enumerate(self.parts):
            wd = self.width() * frac
            p.fillRect(QRectF(x - wd, 0, wd - (2 if i < len(self.parts) - 1 else 0), self.height()), QColor(self.COLORS[i % 4]))
            x -= wd


def swatch(color):
    s = QLabel()
    s.setFixedSize(14, 14)
    s.setStyleSheet(f"background:{color}; border-radius:4px;")
    return s


def hline():
    f = QFrame()
    f.setFixedHeight(1)
    f.setStyleSheet(f"background:{theme.LINE};")
    return f


class ElidedLabel(QLabel):
    """One-line label that cuts long text with an ellipsis and shows the full text as a tooltip."""

    def __init__(self, text="", name=None):
        super().__init__("")
        self._full = text
        if name:
            self.setObjectName(name)
        self.setMinimumWidth(10)
        self.setFixedHeight(21)
        self.setSizePolicy(QSizePolicy.Ignored, QSizePolicy.Preferred)
        self.set_full(text)

    def set_full(self, text):
        self._full = text
        self.setToolTip(text)
        self.update()

    def paintEvent(self, _):
        from PySide6.QtGui import QFontMetrics
        p = QPainter(self)
        p.setFont(self.font())
        p.setPen(self.palette().color(self.foregroundRole()))
        fm = QFontMetrics(self.font())
        p.drawText(self.rect(), Qt.AlignRight | Qt.AlignVCenter, fm.elidedText(self._full, Qt.ElideRight, self.width()))


class NumberEdit(QLineEdit):
    """Number field: Persian digits, thousands separators while typing, value() returns an int."""

    def __init__(self, placeholder=""):
        super().__init__()
        self.setPlaceholderText(placeholder)
        self.setAlignment(Qt.AlignRight | Qt.AlignVCenter)
        self.textEdited.connect(self._fmt)

    def _fmt(self, text):
        from .util import parse_int, fa_number
        n = parse_int(text)
        self.setText(fa_number(n) if n else "")
        self.setCursorPosition(len(self.text()))

    def value(self):
        from .util import parse_int
        return parse_int(self.text())

    def set_value(self, n):
        from .util import fa_number
        self.setText(fa_number(int(n)) if n else "")
