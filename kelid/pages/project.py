from decimal import Decimal
from PySide6.QtCore import Qt
from PySide6.QtWidgets import (QWidget, QVBoxLayout, QHBoxLayout, QPushButton, QTableWidget, QTableWidgetItem,
                               QHeaderView, QAbstractItemView, QScrollArea, QInputDialog, QFileDialog, QMessageBox, QProgressBar, QFrame, QSizePolicy)

from .. import io_tools
from ..util import fa, fa_number, money
from ..widgets import card, label, Pill, kind_pill, cell, Stepper, ShareBar, swatch

STATUS = {"sold": ("فروخته", "#FFFFFF", "#14212B"), "reserved": ("رزرو", "#8A4B05", "#FBEBD3"), "free": ("آزاد", "#1F5FA8", "#E1ECF8")}
PAY = {1: ("پرداخت‌شده", "#0B6B63", "#DDF0EE", "#DCE3E8", "white"),
       0: ("معوق", "#8A4B05", "#FBEBD3", "#E8C7A0", "#FFF7EC"),
       2: ("در آینده", "#5B6B78", "#EEF1F3", "#DCE3E8", "white")}


class ProjectPage(QWidget):
    title = "پروژه‌ها"

    def __init__(self, db):
        super().__init__()
        self.setObjectName("page")
        self.db = db
        outer = QVBoxLayout(self)
        outer.setContentsMargins(0, 0, 0, 0)
        sc = QScrollArea(); sc.setWidgetResizable(True)
        outer.addWidget(sc)
        self.empty = QWidget(); self.empty.setObjectName("page")
        el = QVBoxLayout(self.empty); el.addStretch()
        t = label("هنوز پروژه‌ای ثبت نشده", "h1"); t.setAlignment(Qt.AlignCenter)
        el.addWidget(t)
        t2 = label("پروژهٔ ساخت یا مشارکت را ثبت کن تا مراحل، واحدها، پرداخت‌ها و سهم شرکا را ببینی", "muted"); t2.setAlignment(Qt.AlignCenter)
        el.addWidget(t2)
        nb = QPushButton("+ پروژه جدید"); nb.setObjectName("primary"); nb.setFixedWidth(180); nb.clicked.connect(self.add)
        el.addWidget(nb, 0, Qt.AlignCenter); el.addStretch()
        outer.addWidget(self.empty)
        self.sc = sc
        body = QWidget(); body.setObjectName("page")
        sc.setWidget(body)
        self.root = QVBoxLayout(body)
        self.root.setContentsMargins(28, 22, 28, 22)
        self.root.setSpacing(16)

        head = QHBoxLayout()
        self.name = label("", "h1")
        self.sub = label("", "muted")
        head.addWidget(self.name)
        self.pill = kind_pill("join", "مشارکت در ساخت")
        head.addWidget(self.pill)
        head.addWidget(self.sub)
        head.addStretch()
        b = QPushButton("ثبت پیشرفت"); b.setObjectName("primary"); b.clicked.connect(self.set_progress)
        head.addWidget(b)
        pdf = QPushButton("گزارش PDF"); pdf.setObjectName("ghost"); pdf.clicked.connect(self.pdf)
        head.addWidget(pdf)
        self.root.addLayout(head)

        row = QHBoxLayout(); row.setSpacing(16)
        self.k = []
        for _ in range(4):
            f, l = card(spacing=3)
            a, v, s = label("", "muted"), label("", "big"), label("", "muted")
            for w in (a, v, s):
                l.addWidget(w)
            self.k.append((a, v, s))
            row.addWidget(f)
        self.bar = QProgressBar()
        self.bar.setTextVisible(False)
        self.bar.setStyleSheet("QProgressBar{background:#EEF1F3;} QProgressBar::chunk{background:#0B6B63;}")
        self.k[0][0].parentWidget().layout().addWidget(self.bar)
        self.root.addLayout(row)

        f, l = card()
        l.addWidget(label("مراحل ساخت", "h2"))
        self.stepper = Stepper()
        l.addWidget(self.stepper)
        self.root.addWidget(f)

        cols = QHBoxLayout(); cols.setSpacing(16)
        left = QVBoxLayout(); left.setSpacing(16)
        fu, lu = card()
        lu.addWidget(label("واحدها و پیش‌فروش", "h2"))
        lu.addWidget(label("روی ستون «وضعیت» دوبار کلیک کن تا آزاد، رزرو و فروخته عوض شود", "muted"))
        self.units = QTableWidget(0, 6)
        self.units.setHorizontalHeaderLabels(["واحد", "طبقه", "متراژ", "وضعیت", "قیمت پیش‌فروش", "سهم"])
        self.units.verticalHeader().setVisible(False)
        self.units.setEditTriggers(QAbstractItemView.NoEditTriggers)
        self.units.setSelectionBehavior(QAbstractItemView.SelectRows)
        self.units.setShowGrid(False)
        self.units.verticalHeader().setDefaultSectionSize(42)
        uh = self.units.horizontalHeader()
        uh.setSectionResizeMode(QHeaderView.Fixed)
        uh.setSectionResizeMode(4, QHeaderView.Stretch)
        for col, wd in {0: 100, 1: 70, 2: 100, 3: 110, 5: 120}.items():
            self.units.setColumnWidth(col, wd)
        self.units.setVerticalScrollBarPolicy(Qt.ScrollBarAlwaysOff)
        self.units.cellDoubleClicked.connect(self._unit_click)
        lu.addWidget(self.units)
        left.addWidget(fu)
        fp, lp = card()
        lp.addWidget(label("برنامهٔ پرداخت پیش‌خریداران (برای تغییر وضعیت کلیک کن)", "h2"))
        self.pay = QHBoxLayout(); self.pay.setSpacing(12)
        lp.addLayout(self.pay)
        left.addWidget(fp)
        cols.addLayout(left, 17)

        right = QVBoxLayout(); right.setSpacing(16)
        fs, ls = card()
        ls.addWidget(label("سهم شرکا", "h2"))
        self.share = ShareBar()
        ls.addWidget(self.share)
        self.share_rows = QVBoxLayout(); self.share_rows.setSpacing(6)
        ls.addLayout(self.share_rows)
        ls.addWidget(label("سهم‌ها از تعداد واحد هر شریک محاسبه می‌شود و با عدد دقیق (Decimal) جمع می‌خورد. هر تغییر در قرارداد باید نسخهٔ جدید و امضای همهٔ شرکا داشته باشد.", "muted", wrap=True))
        right.addWidget(fs)
        fd, ld = card()
        ld.addWidget(label("مدارک پروژه (کلیک کن تا وضعیت عوض شود)", "h2"))
        self.docs = QVBoxLayout(); self.docs.setSpacing(4)
        ld.addLayout(self.docs)
        right.addWidget(fd)
        right.addStretch()
        cols.addLayout(right, 10)
        self.root.addLayout(cols)

    # --- actions
    def add(self):
        from PySide6.QtWidgets import QDialog, QFormLayout, QLineEdit, QDialogButtonBox
        from ..widgets import NumberEdit
        d = QDialog(self); d.setWindowTitle("پروژه جدید"); d.setMinimumWidth(420)
        f = QFormLayout(d); f.setContentsMargins(24, 22, 24, 18); f.setSpacing(12)
        name, area = QLineEdit(), QLineEdit()
        floors, total = NumberEdit("تعداد طبقه"), NumberEdit("ارزش کل پروژه (تومان)")
        for lab, w in [("نام پروژه", name), ("منطقه", area), ("تعداد طبقه", floors), ("ارزش کل", total)]:
            f.addRow(lab, w)
        bb = QDialogButtonBox()
        ok = bb.addButton("ثبت", QDialogButtonBox.AcceptRole); ok.setObjectName("primary")
        no = bb.addButton("انصراف", QDialogButtonBox.RejectRole); no.setObjectName("ghost")
        bb.accepted.connect(lambda: d.accept() if name.text().strip() else name.setFocus()); bb.rejected.connect(d.reject)
        f.addRow(bb)
        if d.exec():
            self.db.add_project(name.text().strip(), area.text().strip(), floors.value(), total.value())
            self.refresh()

    def pdf(self):
        path, _ = QFileDialog.getSaveFileName(self, "ذخیرهٔ گزارش", "project-report.pdf", "PDF (*.pdf)")
        if path:
            io_tools.project_pdf(self.db, path)
            QMessageBox.information(self, "انجام شد", "گزارش PDF ذخیره شد.")

    def set_progress(self):
        p = self.db.project()
        v, ok = QInputDialog.getInt(self, "ثبت پیشرفت", "درصد پیشرفت فیزیکی (۰ تا ۱۰۰):", p["progress"], 0, 100)
        if ok:
            self.db.set_progress(p["id"], v)
            self.refresh()

    def _unit_click(self, row, col):
        if col == 3:
            self.db.cycle_unit(self.units.item(row, 0).data(Qt.UserRole))
            self.refresh()

    # --- render
    def refresh(self):
        db = self.db
        p = db.project()
        self.sc.setVisible(bool(p)); self.empty.setVisible(not p)
        if not p:
            return
        pid = p["id"]
        self.name.setText(p["name"])
        self.sub.setText(f"{p['area']} · {fa(p['floors'])} طبقه")
        units = db.units(pid)
        sold = [u for u in units if u["status"] == "sold"]
        res = [u for u in units if u["status"] == "reserved"]
        free = [u for u in units if u["status"] == "free"]
        presale = sum(Decimal(u["price"]) for u in sold)
        overdue = [x for x in db.payments(pid) if x["state"] == 0]
        pending_docs = [d for d in db.docs(pid) if not d["ok"]]
        total_val = Decimal(p["total_value"])
        data = [
            ("پیشرفت فیزیکی", fa(p["progress"]) + "٪", ""),
            ("واحدهای فروخته‌شده", f"{fa(len(sold))} از {fa(len(units))}", f"{fa(len(res))} رزرو · {fa(len(free))} آزاد"),
            ("جمع پیش‌فروش", money(int(presale)), f"{fa(round(presale * 100 / total_val) if total_val else 0)}٪ ارزش کل پروژه"),
            ("هشدارهای پروژه", fa(len(overdue) + len(pending_docs)), "پرداخت معوق و مدرک در انتظار"),
        ]
        for (a, v, s), (t1, t2, t3) in zip(self.k, data):
            a.setText(t1); v.setText(t2); s.setText(t3)
        self.bar.setValue(p["progress"])
        self.stepper.set_phases([(x["name"], x["note"], x["state"]) for x in db.phases(pid)])

        # units
        self.units.setRowCount(len(units))
        self.units.setFixedHeight(42 * len(units) + 36)
        total_units = len(units) or 1
        for i, u in enumerate(units):
            code = QTableWidgetItem(u["code"]); code.setData(Qt.UserRole, u["id"])
            f = code.font(); f.setBold(True); code.setFont(f)
            self.units.setItem(i, 0, code)
            self.units.setItem(i, 1, QTableWidgetItem(fa(u["floor"])))
            self.units.setItem(i, 2, QTableWidgetItem(fa_number(u["m2"]) + " متر"))
            name, fg, bg = STATUS[u["status"]]
            self.units.setCellWidget(i, 3, cell(Pill(name, fg, bg)))
            self.units.setItem(i, 4, QTableWidgetItem(money(u["price"])))
            self.units.setItem(i, 5, QTableWidgetItem(u["holder"]))

        # payments
        self._clear(self.pay)
        for x in db.payments(pid):
            name, fg, bg, border, fill = PAY[x["state"]]
            b = QPushButton()
            b.setCursor(Qt.PointingHandCursor)
            b.setStyleSheet(f"QPushButton{{background:{fill}; border:1px solid {border}; border-radius:12px; padding:10px 12px; text-align:right;}}")
            lay = QVBoxLayout(b)
            lay.setContentsMargins(8, 4, 8, 4); lay.setSpacing(3)
            for w in (label(x["label"], "muted"), label(money(x["amount"]), "h2"), Pill(name, fg, bg)):
                if isinstance(w, QLabel_):
                    w.setAttribute(Qt.WA_TransparentForMouseEvents)
                lay.addWidget(w)
            b.setMinimumHeight(96)
            b.clicked.connect(lambda _=False, i=x["id"]: (db.cycle_payment(i), self.refresh()))
            self.pay.addWidget(b)

        # shares (exact decimals, fractions of units per holder)
        holders = {}
        for u in units:
            holders[u["holder"]] = holders.get(u["holder"], 0) + 1
        order = sorted(holders.items(), key=lambda kv: kv[0] != "مالک زمین")
        fracs = [float(Decimal(c) / Decimal(total_units)) for _, c in order]
        self.share.set_parts(fracs)
        self._clear(self.share_rows)
        for idx, (h, c) in enumerate(order):
            r = QHBoxLayout()
            r.addWidget(swatch(ShareBar.COLORS[idx % 4]))
            r.addWidget(label(h), 1)
            r.addWidget(label(f"{fa(c)} واحد", "muted"))
            pct = (Decimal(c) * 100 / Decimal(total_units)).quantize(Decimal("0.1"))
            txt = fa(str(pct).rstrip("0").rstrip(".")) + "٪"
            lb = label(txt); lb.setStyleSheet("font-weight:700; min-width:52px;")
            r.addWidget(lb)
            self.share_rows.addLayout(r)

        # docs
        self._clear(self.docs)
        for d in db.docs(pid):
            b = QPushButton()
            b.setStyleSheet("QPushButton{background:transparent; border:none; text-align:right; padding:4px 0;}")
            b.setCursor(Qt.PointingHandCursor)
            lay = QHBoxLayout(b)
            lay.setContentsMargins(0, 0, 0, 0)
            mark = label("✓" if d["ok"] else "!")
            mark.setFixedSize(22, 22); mark.setAlignment(Qt.AlignCenter)
            mark.setStyleSheet("border-radius:11px; font-weight:700; " + ("background:#0B6B63; color:white;" if d["ok"] else "background:#FBEBD3; color:#8A4B05;"))
            lay.addWidget(mark)
            lay.addWidget(label(d["title"]), 1)
            lay.addWidget(label(d["note"] or "", "muted"))
            for ch in b.findChildren(QLabel_):
                ch.setAttribute(Qt.WA_TransparentForMouseEvents)
            b.clicked.connect(lambda _=False, i=d["id"]: (db.toggle_doc(i), self.refresh()))
            self.docs.addWidget(b)

    @staticmethod
    def _clear(layout):
        while layout.count():
            it = layout.takeAt(0)
            w = it.widget()
            if w:
                w.setParent(None)
                w.deleteLater()
            elif it.layout():
                ProjectPage._clear(it.layout())


from PySide6.QtWidgets import QLabel as QLabel_  # noqa: E402
