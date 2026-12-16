from PySide6.QtCore import Qt
from PySide6.QtWidgets import (QFileDialog, QWidget, QVBoxLayout, QHBoxLayout, QLineEdit, QComboBox, QPushButton, QCheckBox,
                               QTableWidget, QTableWidgetItem, QHeaderView, QAbstractItemView, QDialog,
                               QFormLayout, QDoubleSpinBox, QMessageBox, QDialogButtonBox, QLabel)

from ..db import KINDS, STALE_LISTING_DAYS
from ..util import fa, fa_number, money, parse_int, days_since
from ..widgets import card, label, kind_pill, cell, Pill, NumberEdit
from .ai_tools import ImportDialog, ad_dialog
from .photos import PhotosDialog, PostDialog
from .. import files
from .. import io_tools


def _spin_price_row():
    e = QLineEdit()
    e.setPlaceholderText("مثلاً ۱۴۲۰۰۰۰۰۰۰۰ تومان")
    return e


class PropertyDialog(QDialog):
    def __init__(self, parent=None):
        super().__init__(parent)
        self.setWindowTitle("ثبت ملک جدید")
        self.setMinimumWidth(480)
        form = QFormLayout(self)
        form.setContentsMargins(24, 22, 24, 18)
        form.setSpacing(12)
        self.title = QLineEdit()
        self.kind = QComboBox()
        for k, v in KINDS.items():
            self.kind.addItem(v, k)
        self.area = QLineEdit()
        self.m2 = NumberEdit("مثلاً ۱۲۰")
        self.price = NumberEdit("مثلاً ۱۴٬۲۰۰٬۰۰۰٬۰۰۰")
        self.agent = QLineEdit()
        self.address = QLineEdit()
        self.floor = QLineEdit()
        self.plate = QLineEdit()
        for lab, w in [("عنوان", self.title), ("نوع", self.kind), ("منطقه", self.area), ("متراژ (متر)", self.m2),
                       ("قیمت یا ارزش (تومان)", self.price), ("مشاور", self.agent), ("نشانی", self.address),
                       ("طبقه", self.floor), ("پلاک ثبتی", self.plate)]:
            form.addRow(lab, w)
        self.err = QLabel("")
        self.err.setStyleSheet("color:#B3352B;")
        form.addRow(self.err)
        bb = QDialogButtonBox()
        ok = bb.addButton("ثبت ملک", QDialogButtonBox.AcceptRole); ok.setObjectName("primary")
        no = bb.addButton("انصراف", QDialogButtonBox.RejectRole); no.setObjectName("ghost")
        bb.accepted.connect(self._ok)
        bb.rejected.connect(self.reject)
        form.addRow(bb)

    def fill(self, d):
        self.title.setText(d.get("title", ""))
        i = self.kind.findData(d.get("kind", "sale"))
        self.kind.setCurrentIndex(max(0, i))
        self.area.setText(d.get("area", ""))
        self.m2.set_value(d.get("m2") or 0)
        self.price.set_value(d.get("price") or 0)
        self.agent.setText(d.get("agent", ""))
        self.address.setText(d.get("address", ""))
        self.floor.setText(fa(d.get("floor", "")))
        self.plate.setText(fa(d.get("plate", "")))

    def _ok(self):
        if not self.title.text().strip():
            self.err.setText("عنوان را بنویس.")
            return
        self.accept()

    def values(self):
        return (self.title.text().strip(), self.kind.currentData(), self.area.text().strip(), float(self.m2.value()),
                self.price.value(), self.agent.text().strip(), self.address.text().strip(),
                self.floor.text().strip(), self.plate.text().strip())


class Listings(QWidget):
    title = "ملک‌ها"
    changed = None

    def __init__(self, db):
        super().__init__()
        self.setObjectName("page")
        self.db = db
        root = QVBoxLayout(self)
        root.setContentsMargins(28, 22, 28, 22)
        root.setSpacing(16)
        head = QHBoxLayout()
        col = QVBoxLayout()
        col.setSpacing(2)
        col.addWidget(label("ملک‌ها و آگهی‌ها", "h1"))
        col.addWidget(label("هر ملک یک بار ثبت می‌شود و تازگی‌اش زیر نظر است", "muted"))
        head.addLayout(col)
        head.addStretch()
        self.search = QLineEdit()
        self.search.setPlaceholderText("جستجو در عنوان، نشانی، پلاک یا مشاور")
        self.search.setMinimumWidth(300)
        self.search.textChanged.connect(self.refresh)
        self.kind = QComboBox()
        self.kind.addItem("همهٔ نوع‌ها", "")
        for k, v in KINDS.items():
            self.kind.addItem(v, k)
        self.kind.currentIndexChanged.connect(self.refresh)
        self.archived = QCheckBox("نمایش بایگانی")
        self.archived.stateChanged.connect(self.refresh)
        add = QPushButton("+ ثبت ملک جدید")
        add.setObjectName("primary")
        add.clicked.connect(self.add)
        imp = QPushButton("ثبت از متن")
        imp.setObjectName("ghost")
        imp.clicked.connect(self.import_text)
        xin = QPushButton("ورود از Excel")
        xin.setObjectName("ghost")
        xin.clicked.connect(self.import_csv)
        xout = QPushButton("خروجی Excel")
        xout.setObjectName("ghost")
        xout.clicked.connect(self.export_csv)
        for w in (self.search, self.kind, self.archived, xin, xout, imp, add):
            head.addWidget(w)
        root.addLayout(head)

        f, lay = card(margins=(18, 12, 18, 12))
        self.table = QTableWidget(0, 8)
        self.table.setHorizontalHeaderLabels(["عنوان", "نوع", "منطقه", "متراژ", "قیمت یا ارزش", "مشاور", "تازگی", ""])
        self.table.verticalHeader().setVisible(False)
        self.table.setEditTriggers(QAbstractItemView.NoEditTriggers)
        self.table.setSelectionBehavior(QAbstractItemView.SelectRows)
        self.table.setShowGrid(False)
        self.table.verticalHeader().setDefaultSectionSize(52)
        hh = self.table.horizontalHeader()
        hh.setSectionResizeMode(QHeaderView.Fixed)
        hh.setSectionResizeMode(0, QHeaderView.Stretch)
        for col, wd in {1: 100, 2: 100, 3: 100, 4: 170, 5: 120, 6: 130, 7: 400}.items():
            self.table.setColumnWidth(col, wd)
        lay.addWidget(self.table)
        self.count = label("", "muted")
        lay.addWidget(self.count)
        root.addWidget(f, 1)

    def refresh(self, *_):
        rows = self.db.properties(self.search.text(), self.kind.currentData() or "", self.archived.isChecked())
        self.table.setRowCount(len(rows))
        for i, r in enumerate(rows):
            def it(t, bold=False):
                x = QTableWidgetItem(t)
                if bold:
                    f = x.font(); f.setBold(True); x.setFont(f)
                return x
            self.table.setItem(i, 0, it(r["title"] + ("  (بایگانی)" if r["status"] != "active" else ""), True))
            self.table.setCellWidget(i, 1, cell(kind_pill(r["kind"], KINDS[r["kind"]])))
            self.table.setItem(i, 2, it(r["area"]))
            self.table.setItem(i, 3, it(fa_number(r["m2"]) + " متر"))
            self.table.setItem(i, 4, it(money(r["price"])))
            self.table.setItem(i, 5, it(r["agent"]))
            d = days_since(r["updated_at"])
            if d > STALE_LISTING_DAYS:
                pill = Pill(f"{fa(d)} روز · کهنه", "#B3352B", "#F9E3E0")
            elif d > 7:
                pill = Pill(f"{fa(d)} روز پیش", "#8A4B05", "#FBEBD3")
            else:
                pill = Pill("امروز" if d == 0 else f"{fa(d)} روز پیش", "#0B6B63", "#DDF0EE")
            self.table.setCellWidget(i, 6, cell(pill))
            w = QWidget()
            h = QHBoxLayout(w)
            h.setContentsMargins(4, 0, 4, 0)
            h.setSpacing(6)
            ba = QPushButton("آگهی")
            ba.setObjectName("small")
            ba.clicked.connect(lambda _=False, pid=r["id"]: self.ad(pid))
            h.addWidget(ba)
            if files.local(self.db):
                n = self.db.pfile_count(r["id"])
                bp = QPushButton("عکس‌ها" + (f" ({fa(n)})" if n else ""))
                bp.setObjectName("small")
                bp.clicked.connect(lambda _=False, pid=r["id"]: self.photos(pid))
                h.addWidget(bp)
            if r["status"] == "active":
                b1 = QPushButton("تأیید به‌روز")
                b1.setObjectName("small")
                b1.clicked.connect(lambda _=False, pid=r["id"]: self._act(self.db.confirm_property, pid))
                b2 = QPushButton("بایگانی")
                b2.setObjectName("small")
                b2.clicked.connect(lambda _=False, pid=r["id"]: self._act(self.db.set_property_status, pid, "archived"))
                h.addWidget(b1); h.addWidget(b2)
            else:
                b = QPushButton("فعال‌سازی")
                b.setObjectName("small")
                b.clicked.connect(lambda _=False, pid=r["id"]: self._act(self.db.set_property_status, pid, "active"))
                h.addWidget(b)
            self.table.setCellWidget(i, 7, w)
        self.count.setText(f"{fa(len(rows))} ملک")

    def _act(self, fn, *args):
        fn(*args)
        self.refresh()

    def photos(self, pid):
        PhotosDialog(self.db, pid, self).exec()
        self.refresh()

    def ad(self, pid):
        prop = self.db.one("SELECT * FROM properties WHERE id=?", pid)
        ad_dialog(self.db.ai, self.db, prop, self, self.db.tg).exec()

    def import_csv(self):
        path, _ = QFileDialog.getOpenFileName(self, "فایل CSV یا Excel (ذخیره‌شده به‌صورت CSV)", "", "CSV (*.csv *.txt)")
        if not path:
            return
        try:
            a, d, b = io_tools.import_properties(self.db, path)
        except Exception as e:  # noqa: BLE001
            QMessageBox.warning(self, "ورود ناموفق", str(e))
            return
        QMessageBox.information(self, "ورود انجام شد",
                                f"{fa(a)} ملک اضافه شد\n{fa(d)} مورد تکراری رد شد\n{fa(b)} ردیف ناقص (عنوان یا نوع ندارد) رد شد\n\n"
                                "ستون‌های لازم: " + "، ".join(io_tools.COLS))
        self.refresh()

    def export_csv(self):
        path, _ = QFileDialog.getSaveFileName(self, "ذخیرهٔ ملک‌ها", "properties.csv", "CSV (*.csv)")
        if path:
            n = io_tools.export_properties(self.db, path)
            QMessageBox.information(self, "انجام شد", f"{fa(n)} ملک ذخیره شد. این فایل را می‌توان با Excel باز کرد.")

    def import_text(self):
        d = ImportDialog(self.db.ai, self)
        if d.exec() == QDialog.Accepted and d.result:
            self.add(prefill=d.result)

    def add(self, prefill=None):
        if not isinstance(prefill, dict):
            prefill = None
        dlg = PropertyDialog(self)
        if prefill:
            dlg.fill(prefill)
        if dlg.exec() != QDialog.Accepted:
            return
        v = dlg.values()
        title, kind, area, m2, price, agent, address, floor, plate = v
        dups = self.db.find_duplicates(address, m2, floor, plate)
        if dups:
            box = QMessageBox(self)
            box.setWindowTitle("ملک مشابه پیدا شد")
            box.setIcon(QMessageBox.Warning)
            box.setText("این ملک شبیه ملک‌های زیر است:")
            box.setInformativeText("\n".join(f"• {d['title']} — {d['agent']} ({fa(days_since(d['updated_at']))} روز پیش)" for d in dups))
            keep = box.addButton("باز هم ثبت کن", QMessageBox.AcceptRole)
            cancel = box.addButton("انصراف", QMessageBox.RejectRole)
            box.setDefaultButton(cancel)
            box.exec()
            if box.clickedButton() is not keep:
                return
        pid = self.db.add_property(*v)
        self.refresh()
        if files.local(self.db) and QMessageBox.question(
                self, "تصویر پست", "ملک ثبت شد. تصویر آمادهٔ پست و متن تبلیغاتی ساخته شود؟\n(برای سایت و ارسال به مشتری؛ عکس‌ها را بعداً هم می‌توانی اضافه کنی)") == QMessageBox.Yes:
            if not self.db.get("agency_name"):
                PhotosDialog(self.db, pid, self)._ask_agency()
            PostDialog(self.db, pid, self).exec()
            self.refresh()
