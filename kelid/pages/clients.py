from datetime import datetime
from PySide6.QtCore import Qt
from PySide6.QtWidgets import (QWidget, QVBoxLayout, QHBoxLayout, QLineEdit, QComboBox, QPushButton, QTableWidget,
                               QTableWidgetItem, QHeaderView, QAbstractItemView, QDialog, QFormLayout, QDialogButtonBox,
                               QLabel, QInputDialog)

from ..db import CLIENT_KINDS, STAGES
from ..util import fa, money, parse_int, jalali_long, now
from ..widgets import NumberEdit, card, label, kind_pill, cell, Pill
from ..match import props_for_client
from .ai_tools import message_dialog


class ClientDialog(QDialog):
    def __init__(self, parent=None):
        super().__init__(parent)
        self.setWindowTitle("مشتری جدید")
        self.setMinimumWidth(440)
        form = QFormLayout(self)
        form.setContentsMargins(24, 22, 24, 18)
        form.setSpacing(12)
        self.name, self.phone, self.note = QLineEdit(), QLineEdit(), QLineEdit()
        self.budget = NumberEdit("بودجه به تومان")
        self.kind = QComboBox()
        for k, v in CLIENT_KINDS.items():
            self.kind.addItem(v, k)
        for lab, w in [("نام", self.name), ("تلفن", self.phone), ("نیاز", self.kind), ("بودجه (تومان)", self.budget), ("توضیح", self.note)]:
            form.addRow(lab, w)
        bb = QDialogButtonBox()
        ok = bb.addButton("ثبت", QDialogButtonBox.AcceptRole); ok.setObjectName("primary")
        no = bb.addButton("انصراف", QDialogButtonBox.RejectRole); no.setObjectName("ghost")
        bb.accepted.connect(lambda: self.accept() if self.name.text().strip() else self.name.setFocus())
        bb.rejected.connect(self.reject)
        form.addRow(bb)


class Clients(QWidget):
    title = "مشتری‌ها"

    def __init__(self, db):
        super().__init__()
        self.setObjectName("page")
        self.db = db
        self.sel = None
        root = QVBoxLayout(self)
        root.setContentsMargins(28, 22, 28, 22)
        root.setSpacing(16)
        head = QHBoxLayout()
        col = QVBoxLayout(); col.setSpacing(2)
        col.addWidget(label("مشتری‌ها و پیگیری‌ها", "h1"))
        col.addWidget(label("هیچ تماسی فراموش نمی‌شود؛ پیگیری‌های عقب‌افتاده در داشبورد هشدار می‌دهند", "muted"))
        head.addLayout(col)
        head.addStretch()
        self.search = QLineEdit(); self.search.setPlaceholderText("جستجوی نام، تلفن یا توضیح"); self.search.setFixedWidth(260)
        self.search.textChanged.connect(self.refresh)
        self.kind_f = QComboBox(); self.kind_f.setFixedWidth(170)
        self.kind_f.currentIndexChanged.connect(self.refresh)
        add = QPushButton("+ مشتری جدید"); add.setObjectName("primary"); add.clicked.connect(self.add)
        head.addWidget(self.kind_f); head.addWidget(self.search); head.addWidget(add)
        root.addLayout(head)

        body = QHBoxLayout(); body.setSpacing(16)
        fl, ll = card()
        self.table = QTableWidget(0, 4)
        self.table.setHorizontalHeaderLabels(["نام", "نیاز", "بودجه", "پیگیری باز"])
        self.table.verticalHeader().setVisible(False)
        self.table.setEditTriggers(QAbstractItemView.NoEditTriggers)
        self.table.setSelectionBehavior(QAbstractItemView.SelectRows)
        self.table.setSelectionMode(QAbstractItemView.SingleSelection)
        self.table.setShowGrid(False)
        self.table.verticalHeader().setDefaultSectionSize(48)
        hh = self.table.horizontalHeader()
        hh.setSectionResizeMode(QHeaderView.Fixed)
        hh.setSectionResizeMode(0, QHeaderView.Stretch)
        for c, w in {1: 100, 2: 150, 3: 110}.items():
            self.table.setColumnWidth(c, w)
        self.table.itemSelectionChanged.connect(self._select)
        ll.addWidget(self.table)
        body.addWidget(fl, 3)

        fr, self.rl = card()
        fr.setMinimumWidth(380)
        self.d_name = label("", "h2")
        self.d_info = label("", "muted", wrap=True)
        self.d_note = label("", wrap=True)
        self.rl.addWidget(self.d_name); self.rl.addWidget(self.d_info); self.rl.addWidget(self.d_note)
        self.rl.addWidget(label("معامله‌های این مشتری", "h2"))
        self.dl = QVBoxLayout(); self.dl.setSpacing(6)
        self.rl.addLayout(self.dl)
        self.rl.addWidget(label("پیگیری‌ها (برای انجام‌شد کلیک کن)", "h2"))
        self.fu = QVBoxLayout(); self.fu.setSpacing(6)
        self.rl.addLayout(self.fu)
        self.rl.addWidget(label("ملک‌های مناسب این مشتری", "h2"))
        self.mt = QVBoxLayout(); self.mt.setSpacing(6)
        self.rl.addLayout(self.mt)
        self.msg = QPushButton("نوشتن پیام برای مشتری"); self.msg.setObjectName("primary"); self.msg.clicked.connect(self.write_msg)
        self.rl.addWidget(self.msg)
        self.addfu = QPushButton("+ پیگیری جدید"); self.addfu.setObjectName("ghost"); self.addfu.clicked.connect(self.add_followup)
        self.rl.addWidget(self.addfu)
        self.rl.addStretch()
        body.addWidget(fr, 2)
        root.addLayout(body, 1)

    def add(self):
        d = ClientDialog(self)
        if d.exec() == QDialog.Accepted:
            cid = self.db.add_client(d.name.text().strip(), d.phone.text().strip(), d.kind.currentData(),
                                     d.budget.value(), d.note.text().strip())
            self.sel = cid
            self.refresh()

    def add_followup(self):
        if not self.sel:
            return
        text, ok = QInputDialog.getText(self, "پیگیری جدید", "چه کاری؟")
        if not ok or not text.strip():
            return
        days, ok = QInputDialog.getInt(self, "پیگیری جدید", "چند روز دیگر؟", 2, 0, 365)
        if ok:
            self.db.add_followup(self.sel, text.strip(), days)
            self.refresh()

    def _select(self):
        r = self.table.currentRow()
        if r >= 0 and self.table.item(r, 0):
            self.sel = self.table.item(r, 0).data(Qt.UserRole)
            self._detail()

    def refresh(self):
        allrows = self.db.clients(self.search.text())
        cur = self.kind_f.currentData() if self.kind_f.count() else ""
        self.kind_f.blockSignals(True)
        self.kind_f.clear()
        self.kind_f.addItem(f"همه ({fa(len(allrows))})", "")
        for k, v in CLIENT_KINDS.items():
            self.kind_f.addItem(f"{v} ({fa(sum(1 for r in allrows if r['kind'] == k))})", k)
        i = self.kind_f.findData(cur or "")
        self.kind_f.setCurrentIndex(max(i, 0))
        self.kind_f.blockSignals(False)
        rows = [r for r in allrows if not self.kind_f.currentData() or r["kind"] == self.kind_f.currentData()]
        open_cnt = {}
        for f in self.db.followups(include_done=False):
            open_cnt[f["client_id"]] = open_cnt.get(f["client_id"], 0) + 1
        self.table.blockSignals(True)
        self.table.setRowCount(len(rows))
        keep = None
        for i, c in enumerate(rows):
            it = QTableWidgetItem(c["name"]); it.setData(Qt.UserRole, c["id"])
            f = it.font(); f.setBold(True); it.setFont(f)
            self.table.setItem(i, 0, it)
            self.table.setCellWidget(i, 1, cell(kind_pill(c["kind"], CLIENT_KINDS[c["kind"]])))
            self.table.setItem(i, 2, QTableWidgetItem(money(c["budget"])))
            n = open_cnt.get(c["id"], 0)
            self.table.setCellWidget(i, 3, cell(Pill(fa(n) + " مورد", "#8A4B05", "#FBEBD3") if n else Pill("—", "#5B6B78", "#EEF1F3")))
            if c["id"] == self.sel:
                keep = i
        if keep is None and rows:
            keep = 0
            self.sel = rows[0]["id"]
        if keep is not None:
            self.table.selectRow(keep)
        self.table.blockSignals(False)
        self._detail()

    def write_msg(self):
        c = self.db.one("SELECT * FROM clients WHERE id=?", self.sel) if self.sel else None
        if c:
            props = [p for _, _, p in props_for_client(self.db, c, 3)]
            message_dialog(self.db.ai, c, props, self, self.db.tg).exec()

    def _detail(self):
        for lay in (self.fu, self.mt, self.dl):
            while lay.count():
                w = lay.takeAt(0).widget()
                if w:
                    w.setParent(None); w.deleteLater()
        c = self.db.one("SELECT * FROM clients WHERE id=?", self.sel) if self.sel else None
        self.addfu.setEnabled(bool(c))
        self.msg.setEnabled(bool(c))
        if c:
            deals = self.db.deals_of_client(c["id"])
            if not deals:
                self.dl.addWidget(label("هنوز معامله‌ای ثبت نشده", "muted"))
            for d in deals:
                box = QWidget(); bl = QHBoxLayout(box); bl.setContentsMargins(0, 0, 0, 0)
                col = QVBoxLayout(); col.setSpacing(0)
                col.addWidget(label(d["title"]))
                col.addWidget(label(money(d["value"]), "muted"))
                bl.addWidget(Pill(STAGES[d["stage"]], "#1F5FA8", "#E1ECF8")); bl.addLayout(col, 1)
                self.dl.addWidget(box)
            found = props_for_client(self.db, c)
            if not found:
                self.mt.addWidget(label("ملک مناسبی پیدا نشد", "muted"))
            for sc, why, p in found:
                box = QWidget(); bl = QHBoxLayout(box); bl.setContentsMargins(0, 0, 0, 0)
                col = QVBoxLayout(); col.setSpacing(0)
                col.addWidget(label(p["title"]))
                col.addWidget(label(money(p["price"]) + " · " + " · ".join(why[1:3]), "muted"))
                bl.addWidget(Pill(fa(sc) + "٪", "#0B6B63", "#DDF0EE")); bl.addLayout(col, 1)
                self.mt.addWidget(box)
        if not c:
            self.d_name.setText("مشتری‌ای انتخاب نشده"); self.d_info.setText(""); self.d_note.setText("")
            return
        self.d_name.setText(c["name"])
        self.d_info.setText(f"{c['phone'] or '—'} · {CLIENT_KINDS[c['kind']]} · بودجه {money(c['budget'])}")
        self.d_note.setText(c["note"] or "")
        for f in self.db.followups(c["id"]):
            due = datetime.fromisoformat(f["due"])
            late = not f["done"] and due < now()
            b = QPushButton()
            b.setCursor(Qt.PointingHandCursor)
            bg, bd = ("#FDECEA", "#E9B3AD") if late else ("white", "#DCE3E8")
            b.setStyleSheet(f"QPushButton{{background:{bg}; border:1px solid {bd}; border-radius:10px; padding:8px 10px;}}")
            b.setMinimumHeight(54)
            lay = QHBoxLayout(b); lay.setContentsMargins(6, 2, 6, 2)
            mark = label("✓" if f["done"] else "○"); mark.setFixedWidth(22)
            col = QVBoxLayout(); col.setSpacing(0)
            t = label(f["text"])
            if f["done"]:
                t.setStyleSheet("color:#8A98A3; text-decoration:line-through;")
            s = label(("عقب‌افتاده · " if late else "") + jalali_long(due), "muted")
            if late:
                s.setStyleSheet("color:#B3352B;")
            col.addWidget(t); col.addWidget(s)
            lay.addWidget(mark); lay.addLayout(col, 1)
            for ch in b.findChildren(QLabel):
                ch.setAttribute(Qt.WA_TransparentForMouseEvents)
            b.clicked.connect(lambda _=False, i=f["id"]: (self.db.toggle_followup(i), self.refresh()))
            self.fu.addWidget(b)
