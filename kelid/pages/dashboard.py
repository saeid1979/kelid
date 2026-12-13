from PySide6.QtCore import Qt
from PySide6.QtWidgets import (QPushButton, QWidget, QVBoxLayout, QHBoxLayout, QGridLayout, QLabel, QTableWidget,
                               QHeaderView, QAbstractItemView, QScrollArea, QFrame)

from ..db import KINDS
from ..util import fa, fa_number, money, now, jalali_long, days_since
from ..widgets import card, label, kind_pill, cell, BarChart, Funnel, swatch, Pill, ElidedLabel


class Dashboard(QWidget):
    title = "داشبورد"

    def __init__(self, db):
        super().__init__()
        self.setObjectName("page")
        self.db = db
        root = QVBoxLayout(self)
        root.setContentsMargins(28, 22, 28, 22)
        root.setSpacing(16)

        head = QHBoxLayout()
        head.addWidget(label("صبح بخیر", "h1"))
        self.date = label("", "muted")
        head.addWidget(self.date)
        head.addStretch()
        rep = QPushButton("گزارش ماهانه PDF"); rep.setObjectName("ghost"); rep.clicked.connect(self.report)
        head.addWidget(rep)
        root.addLayout(head)

        self.kpis = []
        row = QHBoxLayout()
        row.setSpacing(16)
        for _ in range(4):
            f, lay = card(spacing=3)
            t, v, s = label("", "muted"), label("", "big"), label("", "good")
            for w in (t, v, s):
                lay.addWidget(w)
            self.kpis.append((t, v, s))
            row.addWidget(f)
        root.addLayout(row)

        mid = QHBoxLayout()
        mid.setSpacing(16)
        f1, l1 = card()
        l1.addWidget(label("کمیسیون ماهانه (میلیون تومان)", "h2"))
        self.chart = BarChart()
        l1.addWidget(self.chart, 1)
        f2, l2 = card()
        l2.addWidget(label("قیف معامله", "h2"))
        self.funnel = Funnel()
        l2.addWidget(self.funnel, 1)
        self.rate = label("", "muted")
        l2.addWidget(self.rate)
        f3, l3 = card()
        f3.setFixedWidth(340)
        l3.addWidget(label("نیاز به اقدام", "h2"))
        sc = QScrollArea()
        sc.setWidgetResizable(True)
        inner = QWidget()
        self.alert_lay = QVBoxLayout(inner)
        self.alert_lay.setContentsMargins(0, 0, 6, 0)
        self.alert_lay.setSpacing(10)
        sc.setWidget(inner)
        l3.addWidget(sc, 1)
        mid.addWidget(f1, 5)
        mid.addWidget(f2, 4)
        mid.addWidget(f3)
        for f in (f1, f2, f3):
            f.setMinimumHeight(250)
            f.setMaximumHeight(270)
        root.addLayout(mid)

        f4, l4 = card()
        l4.addWidget(label("آخرین ملک‌ها", "h2"))
        self.table = QTableWidget(0, 6)
        self.table.setHorizontalHeaderLabels(["عنوان", "نوع", "منطقه", "متراژ", "قیمت یا ارزش", "مشاور"])
        self.table.verticalHeader().setVisible(False)
        self.table.setEditTriggers(QAbstractItemView.NoEditTriggers)
        self.table.setSelectionBehavior(QAbstractItemView.SelectRows)
        self.table.setShowGrid(False)
        self.table.verticalHeader().setDefaultSectionSize(44)
        hh = self.table.horizontalHeader()
        hh.setSectionResizeMode(QHeaderView.Stretch)
        hh.setSectionResizeMode(0, QHeaderView.Stretch)
        l4.addWidget(self.table)
        root.addWidget(f4, 1)

    def refresh(self):
        s = self.db.stats()
        t = now()
        self.date.setText(f"{jalali_long(t)}")
        data = [
            ("ملک‌های فعال", fa(s["active"]), f"{fa(s['new_week'])} ملک تازه این هفته", "good"),
            ("قرارداد در جریان", fa(s["contracts"]), "مرحلهٔ امضا و ثبت", "good"),
            ("کمیسیون ماه", money(s["commission_now"]),
             f"{fa(max(0, 100 - round(s['commission_now'] * 100 / max(1, s['commission_target']))))}٪ مانده تا هدف", "muted"),
            ("در مرحلهٔ بازدید", fa(s["viewings"]), "معامله‌ای که بازدید دارد", "warnText"),
        ]
        for (tw, vw, sw), (a, b, c, name) in zip(self.kpis, data):
            tw.setText(a); vw.setText(b); sw.setText(c); sw.setObjectName(name)
            sw.style().unpolish(sw); sw.style().polish(sw)
        self.chart.set_data(s["commissions"])
        self.funnel.set_values(s["funnel"])
        f = s["funnel"]
        self.rate.setText(f"نرخ تبدیل سرنخ به قرارداد: {fa(round(f[3] * 100 / f[0]) if f[0] else 0)}٪")

        while self.alert_lay.count():
            it = self.alert_lay.takeAt(0)
            w = it.widget()
            if w:
                w.setParent(None)
                w.deleteLater()
        for sev, title, sub in self.db.alerts()[:12]:
            r = QWidget()
            r.setFixedHeight(44)
            h = QHBoxLayout(r)
            h.setContentsMargins(0, 0, 0, 0)
            h.setSpacing(10)
            h.addWidget(swatch("#B3352B" if sev == "bad" else "#D9822B"), 0, Qt.AlignTop)
            col = QVBoxLayout()
            col.setSpacing(0)
            col.addWidget(ElidedLabel(title))
            col.addWidget(ElidedLabel(sub, "muted"))
            h.addLayout(col, 1)
            self.alert_lay.addWidget(r)
        self.alert_lay.addStretch()

        rows = self.db.properties()[:5]
        self.table.setRowCount(len(rows))
        for i, r in enumerate(rows):
            self.table.setItem(i, 0, self._item(r["title"], bold=True))
            self.table.setCellWidget(i, 1, cell(kind_pill(r["kind"], KINDS[r["kind"]])))
            self.table.setItem(i, 2, self._item(r["area"]))
            self.table.setItem(i, 3, self._item(fa_number(r["m2"]) + " متر"))
            self.table.setItem(i, 4, self._item(money(r["price"])))
            self.table.setItem(i, 5, self._item(r["agent"]))

    @staticmethod
    def _item(text, bold=False):
        from PySide6.QtWidgets import QTableWidgetItem
        it = QTableWidgetItem(text)
        if bold:
            f = it.font(); f.setBold(True); it.setFont(f)
        return it

    def report(self):
        from PySide6.QtWidgets import QFileDialog, QMessageBox
        from .. import reports
        from ..ai import Task
        path, _ = QFileDialog.getSaveFileName(self, "ذخیرهٔ گزارش", "monthly-report.pdf", "PDF (*.pdf)")
        if not path:
            return
        reports.report_pdf(self.db, path)
        tg = getattr(self.db, "tg", None)
        if tg and tg.ready() and QMessageBox.question(self, "گزارش ساخته شد", "برای تلگرام هم فرستاده شود؟") == QMessageBox.Yes:
            self._t = Task(lambda: tg.send_document(path, "گزارش ماهانه کلید"), self)
            self._t.done.connect(lambda _r: QMessageBox.information(self, "انجام شد", "در تلگرام فرستاده شد."))
            self._t.failed.connect(lambda m: QMessageBox.warning(self, "ارسال نشد", m))
            self._t.start()
        else:
            QMessageBox.information(self, "انجام شد", "گزارش PDF ذخیره شد.")
