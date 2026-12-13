from pathlib import Path

from PySide6.QtCore import Qt, QSize, QUrl
from PySide6.QtGui import QDesktopServices, QIcon, QPixmap
from PySide6.QtWidgets import (QDialog, QVBoxLayout, QHBoxLayout, QListWidget, QListWidgetItem, QPushButton, QFileDialog,
                               QMessageBox, QInputDialog, QListView)

from .. import files
from ..widgets import label
from ..util import fa


class PhotosDialog(QDialog):
    """Photos and documents of one property, plus the one-page presentation card (PDF)."""

    def __init__(self, db, pid, parent=None):
        super().__init__(parent)
        self.db, self.pid = db, pid
        p = db.one("SELECT * FROM properties WHERE id=?", pid)
        self.setWindowTitle("عکس و فایل ملک: " + (p["title"] if p else ""))
        self.setMinimumSize(640, 480)
        lay = QVBoxLayout(self)
        lay.setContentsMargins(20, 18, 20, 16); lay.setSpacing(10)
        lay.addWidget(label("عکس‌ها و سندهای این ملک. روی هر مورد دوبار کلیک کنی باز می‌شود.", "muted", wrap=True))
        self.list = QListWidget()
        self.list.setViewMode(QListView.IconMode)
        self.list.setIconSize(QSize(150, 110))
        self.list.setGridSize(QSize(170, 150))
        self.list.setResizeMode(QListView.Adjust)
        self.list.setMovement(QListView.Static)
        self.list.setWordWrap(True)
        self.list.itemDoubleClicked.connect(self._open)
        lay.addWidget(self.list, 1)
        self.msg = label("", "muted", wrap=True)
        lay.addWidget(self.msg)
        row = QHBoxLayout()
        for text, fn, name in (("+ افزودن عکس یا فایل", self.add, "primary"), ("حذف", self.remove, "ghost"),
                               ("کارت معرفی (PDF)", self.card, "ghost"), ("بستن", self.accept, "ghost")):
            b = QPushButton(text); b.setObjectName(name); b.clicked.connect(fn); row.addWidget(b)
        row.insertStretch(3)
        lay.addLayout(row)
        self.reload()

    def reload(self):
        self.list.clear()
        for f in self.db.pfiles(self.pid):
            it = QListWidgetItem(f["name"])
            it.setData(Qt.UserRole, f["id"]); it.setData(Qt.UserRole + 1, f["path"])
            if f["kind"] == "image":
                pm = QPixmap(f["path"])
                if not pm.isNull():
                    it.setIcon(QIcon(pm.scaled(150, 110, Qt.KeepAspectRatio, Qt.SmoothTransformation)))
            else:
                it.setText("📄 " + f["name"])
            self.list.addItem(it)

    def add(self):
        paths, _ = QFileDialog.getOpenFileNames(self, "عکس یا فایل", "", "عکس و فایل (*.jpg *.jpeg *.png *.webp *.bmp *.pdf *.doc *.docx *.xlsx);;همه (*)")
        for p in paths:
            try:
                files.add_path(self.db, self.pid, p)
            except Exception as e:  # noqa: BLE001
                self.msg.setText(f"{Path(p).name}: {e}")
        self.reload()

    def remove(self):
        it = self.list.currentItem()
        if it and QMessageBox.question(self, "حذف", "این مورد حذف شود؟") == QMessageBox.Yes:
            self.db.del_pfile(it.data(Qt.UserRole))
            self.reload()

    def _open(self, it):
        QDesktopServices.openUrl(QUrl.fromLocalFile(it.data(Qt.UserRole + 1)))

    def card(self):
        from ..reports import property_card_pdf
        if not self.db.get("agency_name"):
            name, ok = QInputDialog.getText(self, "نام بنگاه", "نام بنگاه (روی کارت چاپ می‌شود):")
            if not ok:
                return
            self.db.put("agency_name", name.strip())
            phone, _ = QInputDialog.getText(self, "تلفن بنگاه", "تلفن تماس (اختیاری):")
            self.db.put("agency_phone", phone.strip())
        path, _ = QFileDialog.getSaveFileName(self, "ذخیرهٔ کارت", f"کارت ملک {self.pid}.pdf", "PDF (*.pdf)")
        if not path:
            return
        try:
            property_card_pdf(self.db, self.pid, path)
        except Exception as e:  # noqa: BLE001
            self.msg.setText(f"نشد: {e}"); return
        self.msg.setText("ذخیره شد ✓")
        QDesktopServices.openUrl(QUrl.fromLocalFile(path))
