from PySide6.QtCore import Qt, QSize, QRectF, Signal, QTimer
from PySide6.QtGui import QPainter, QColor, QFont, QPen, QFontMetrics
from PySide6.QtWidgets import (QWidget, QVBoxLayout, QHBoxLayout, QPushButton, QListWidget, QListWidgetItem,
                               QAbstractItemView, QStyledItemDelegate, QStyle, QDialog, QFormLayout, QLineEdit,
                               QComboBox, QDialogButtonBox, QLabel, QButtonGroup)

from .. import theme
from ..db import KINDS, STAGES, STUCK_DEAL_DAYS
from ..util import fa, money, days_since, parse_int
from ..widgets import card, label, Pill, NumberEdit

ROLE = Qt.UserRole


class CardDelegate(QStyledItemDelegate):
    H = 132

    def sizeHint(self, option, index):
        return QSize(option.rect.width(), self.H)

    def paint(self, p, option, index):
        d = index.data(ROLE + 1)
        p.save()
        p.setRenderHint(QPainter.Antialiasing)
        r = QRectF(option.rect).adjusted(2, 2, -2, -2)
        sel = option.state & QStyle.State_Selected
        p.setBrush(QColor("white"))
        p.setPen(QPen(QColor(theme.ACCENT if sel else "#DCE3E8"), 2 if sel else 1))
        p.drawRoundedRect(r, 14, 14)
        fg, bg = theme.KIND_COLORS[d["kind"]]
        f = QFont(option.font)
        # kind pill (right)
        f.setPixelSize(12); f.setBold(True); p.setFont(f)
        txt = KINDS[d["kind"]]
        tw = QFontMetrics(f).horizontalAdvance(txt) + 22
        pr = QRectF(r.right() - 12 - tw, r.top() + 12, tw, 22)
        p.setBrush(QColor(bg)); p.setPen(Qt.NoPen)
        p.drawRoundedRect(pr, 11, 11)
        p.setPen(QColor(fg)); p.drawText(pr, Qt.AlignCenter, txt)
        # age (left)
        age = days_since(d["stage_since"])
        late = age > STUCK_DEAL_DAYS
        f.setBold(False); p.setFont(f)
        p.setPen(QColor(theme.DANGER if late else theme.MUTED))
        p.drawText(QRectF(r.left() + 12, r.top() + 12, r.width() - tw - 36, 22), Qt.AlignLeft | Qt.AlignVCenter,
                   f"{fa(age)} روز در این مرحله")
        # title
        f.setPixelSize(14); f.setBold(True); p.setFont(f)
        p.setPen(QColor(theme.INK))
        p.drawText(QRectF(r.left() + 12, r.top() + 40, r.width() - 24, 40), Qt.AlignRight | Qt.TextWordWrap, d["title"])
        # price + client
        f.setPixelSize(15); p.setFont(f)
        p.drawText(QRectF(r.right() - 160, r.bottom() - 40, 148, 22), Qt.AlignRight | Qt.AlignVCenter, money(d["value"]))
        f.setPixelSize(12); f.setBold(False); p.setFont(f)
        p.setPen(QColor(theme.MUTED))
        p.drawText(QRectF(r.left() + 12, r.bottom() - 40, r.width() - 180, 22), Qt.AlignLeft | Qt.AlignVCenter,
                   (d["client"] or "") + " · " + (d["agent"] or ""))
        # stage progress
        track = QRectF(r.left() + 12, r.bottom() - 14, r.width() - 24, 5)
        p.setBrush(QColor("#EEF1F3")); p.setPen(Qt.NoPen)
        p.drawRoundedRect(track, 2.5, 2.5)
        frac = (d["stage"] + 1) / 4
        p.setBrush(QColor(["#8CC3BD", "#5FA8A0", "#2F8A81", "#0B6B63"][d["stage"]]))
        p.drawRoundedRect(QRectF(track.right() - track.width() * frac, track.top(), track.width() * frac, 5), 2.5, 2.5)
        p.restore()


class DealList(QListWidget):
    dropped = Signal()

    def __init__(self, db, stage):
        super().__init__()
        self.db, self.stage = db, stage
        self.setItemDelegate(CardDelegate())
        self.setSpacing(5)
        self.setDragEnabled(True)
        self.setAcceptDrops(True)
        self.setDragDropMode(QAbstractItemView.DragDrop)
        self.setDefaultDropAction(Qt.MoveAction)
        self.setSelectionMode(QAbstractItemView.SingleSelection)
        self.setVerticalScrollMode(QAbstractItemView.ScrollPerPixel)
        self.setHorizontalScrollBarPolicy(Qt.ScrollBarAlwaysOff)

    def dropEvent(self, e):
        src = e.source()
        ids = [it.data(ROLE) for it in src.selectedItems()] if isinstance(src, DealList) else []
        e.setDropAction(Qt.MoveAction)
        super().dropEvent(e)
        for did in ids:
            self.db.move_deal(did, self.stage)
        QTimer.singleShot(0, self.dropped.emit)


class DealDialog(QDialog):
    def _pick_prop(self):
        pid = self.prop.currentData()
        if not pid:
            return
        p = self.db.one("SELECT * FROM properties WHERE id=?", pid)
        if not self.title.text().strip():
            self.title.setText(p["title"])
        self.kind.setCurrentIndex(max(0, self.kind.findData(p["kind"])))
        if not self.value.value() and p["price"]:
            self.value.set_value(p["price"])

    def __init__(self, db, parent=None):
        super().__init__(parent)
        self.db = db
        self.setWindowTitle("معامله جدید")
        self.setMinimumWidth(440)
        form = QFormLayout(self)
        form.setContentsMargins(24, 22, 24, 18)
        form.setSpacing(12)
        self.title = QLineEdit()
        self.kind = QComboBox()
        for k, v in KINDS.items():
            self.kind.addItem(v, k)
        self.value = NumberEdit("مبلغ به تومان")
        self.client = QComboBox(); self.client.setEditable(True)
        self.client.addItem("")
        for c in db.clients():
            self.client.addItem(c["name"])
        self.client.setCurrentIndex(0)
        self.client.lineEdit().setPlaceholderText("نام مشتری موجود یا جدید")
        self.prop = QComboBox()
        self.prop.addItem("— بدون ملک —", None)
        for p in db.properties():
            self.prop.addItem(p["title"], p["id"])
        self.prop.currentIndexChanged.connect(self._pick_prop)
        self.agent = QLineEdit()
        for lab, w in [("ملک مرتبط", self.prop), ("عنوان", self.title), ("نوع", self.kind), ("ارزش (تومان)", self.value), ("مشتری", self.client), ("مشاور", self.agent)]:
            form.addRow(lab, w)
        bb = QDialogButtonBox()
        ok = bb.addButton("ثبت", QDialogButtonBox.AcceptRole); ok.setObjectName("primary")
        no = bb.addButton("انصراف", QDialogButtonBox.RejectRole); no.setObjectName("ghost")
        bb.accepted.connect(lambda: self.accept() if self.title.text().strip() else self.title.setFocus())
        bb.rejected.connect(self.reject)
        form.addRow(bb)


class Pipeline(QWidget):
    title = "مسیر معامله‌ها"
    open_client = None  # set by the main window

    def __init__(self, db):
        super().__init__()
        self.setObjectName("page")
        self.db = db
        self.kind_filter = ""
        root = QVBoxLayout(self)
        root.setContentsMargins(28, 22, 28, 22)
        root.setSpacing(16)
        head = QHBoxLayout()
        col = QVBoxLayout(); col.setSpacing(2)
        col.addWidget(label("مسیر معامله‌ها", "h1"))
        col.addWidget(label("کارت را بکش و در مرحلهٔ بعد بینداز؛ با دوبار کلیک روی کارت، پروندهٔ مشتری باز می‌شود", "muted"))
        head.addLayout(col)
        head.addStretch()
        grp = QButtonGroup(self)
        for i, (k, name) in enumerate([("", "همه")] + list(KINDS.items())):
            b = QPushButton(name); b.setObjectName("chip"); b.setCheckable(True); b.setChecked(i == 0)
            b.clicked.connect(lambda _=False, kk=k: self._filter(kk))
            grp.addButton(b)
            head.addWidget(b)
        add = QPushButton("+ معامله جدید"); add.setObjectName("primary"); add.clicked.connect(self.add)
        head.addWidget(add)
        ct = QPushButton("قرارداد PDF"); ct.setObjectName("ghost"); ct.setToolTip("اول یک کارت را انتخاب کن")
        ct.clicked.connect(self.contract)
        head.addWidget(ct)
        root.addLayout(head)

        cols = QHBoxLayout(); cols.setSpacing(16)
        self.lists, self.heads, self.sums = [], [], []
        for s, name in enumerate(STAGES):
            box = QWidget()
            box.setStyleSheet("background:#E8EDF0; border-radius:16px;")
            bl = QVBoxLayout(box); bl.setContentsMargins(12, 12, 12, 12); bl.setSpacing(8)
            hr = QHBoxLayout()
            title = label(name); title.setStyleSheet("font-weight:700; font-size:15px; background:transparent;")
            cnt = label("0"); cnt.setStyleSheet("background:white; border-radius:10px; padding:0 9px; font-weight:700; font-size:12px;")
            total = label("", "muted"); total.setStyleSheet("background:transparent; color:#5B6B78; font-size:12px;")
            hr.addWidget(title); hr.addWidget(cnt); hr.addStretch(); hr.addWidget(total)
            bl.addLayout(hr)
            lst = DealList(db, s)
            lst.dropped.connect(self.refresh)
            lst.itemDoubleClicked.connect(self._open)
            bl.addWidget(lst, 1)
            self.lists.append(lst); self.heads.append(cnt); self.sums.append(total)
            cols.addWidget(box, 1)
        root.addLayout(cols, 1)

    def _open(self, it):
        cid = it.data(ROLE + 1).get("client_id")
        if cid and self.open_client:
            self.open_client(cid)

    def _filter(self, kind):
        self.kind_filter = kind
        self.refresh()

    def refresh(self):
        deals = [d for d in self.db.deals() if not self.kind_filter or d["kind"] == self.kind_filter]
        for s, lst in enumerate(self.lists):
            lst.clear()
            items = [d for d in deals if d["stage"] == s]
            for d in items:
                it = QListWidgetItem()
                it.setData(ROLE, d["id"])
                it.setData(ROLE + 1, dict(d))
                lst.addItem(it)
            self.heads[s].setText(fa(len(items)))
            self.sums[s].setText(money(sum(d["value"] or 0 for d in items), unit=False))

    def add(self):
        dlg = DealDialog(self.db, self)
        if dlg.exec() == QDialog.Accepted:
            self.db.add_deal(dlg.title.text().strip(), dlg.kind.currentData(), dlg.value.value(),
                             dlg.client.currentText().strip(), dlg.agent.text().strip(), dlg.prop.currentData())
            self.refresh()

    def contract(self):
        from PySide6.QtWidgets import QFileDialog, QMessageBox
        from .. import reports
        it = next((l.currentItem() for l in self.lists if l.currentItem()), None)
        if not it:
            QMessageBox.information(self, "قرارداد", "اول روی کارت یک معامله کلیک کن، بعد این دکمه را بزن.")
            return
        d = it.data(ROLE + 1)
        path, _ = QFileDialog.getSaveFileName(self, "ذخیرهٔ قرارداد", f"contract-{d['id']}.pdf", "PDF (*.pdf)")
        if path:
            reports.contract_pdf(self.db, d["id"], path)
            QMessageBox.information(self, "انجام شد", "پیش‌نویس قرارداد ذخیره شد. جاهای خالی را تکمیل و با وکیل بررسی کن.")
