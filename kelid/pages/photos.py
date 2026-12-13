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
                               ("کارت معرفی (PDF)", self.card, "ghost"), ("تصویر پست (JPG)", self.post, "ghost"), ("بستن", self.accept, "ghost")):
            b = QPushButton(text); b.setObjectName(name); b.clicked.connect(fn); row.addWidget(b)
        row.insertStretch(4)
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

    def post(self):
        if not self.db.get("agency_name"):
            self._ask_agency()
        PostDialog(self.db, self.pid, self).exec()

    def _ask_agency(self):
        name, ok = QInputDialog.getText(self, "نام بنگاه", "نام بنگاه (روی تصویر و کارت چاپ می‌شود):")
        if ok:
            self.db.put("agency_name", name.strip())
            phone, _ = QInputDialog.getText(self, "تلفن بنگاه", "تلفن تماس (اختیاری):")
            self.db.put("agency_phone", phone.strip())

    def card(self):
        from ..reports import property_card_pdf
        if not self.db.get("agency_name"):
            self._ask_agency()
        path, _ = QFileDialog.getSaveFileName(self, "ذخیرهٔ کارت", f"کارت ملک {self.pid}.pdf", "PDF (*.pdf)")
        if not path:
            return
        try:
            property_card_pdf(self.db, self.pid, path)
        except Exception as e:  # noqa: BLE001
            self.msg.setText(f"نشد: {e}"); return
        self.msg.setText("ذخیره شد ✓")
        QDesktopServices.openUrl(QUrl.fromLocalFile(path))


class PostDialog(QDialog):
    """Ready-made picture (JPG) + caption for a property: preview, save, copy."""

    def __init__(self, db, pid, parent=None):
        super().__init__(parent)
        from PySide6.QtWidgets import QLabel, QPlainTextEdit
        from .. import post
        self.db, self.pid, self.post = db, pid, post
        self.setWindowTitle("تصویر پست و متن آماده")
        self.setMinimumSize(760, 640)
        lay = QHBoxLayout(self)
        lay.setContentsMargins(20, 18, 20, 16); lay.setSpacing(16)
        self.img = post.post_image(db, pid)
        pv = QLabel()
        pv.setPixmap(QPixmap.fromImage(self.img).scaledToHeight(560, Qt.SmoothTransformation))
        lay.addWidget(pv, 0)
        col = QVBoxLayout(); col.setSpacing(8)
        col.addWidget(label("متن تبلیغاتی (قابل ویرایش)", "h2"))
        self.text = QPlainTextEdit(post.caption(db, db.ai if hasattr(db, "ai") else None, pid))
        col.addWidget(self.text, 1)
        self.msg = label("", "muted", wrap=True)
        col.addWidget(self.msg)
        for t, fn, n in (("ذخیرهٔ تصویر (JPG)", self.save, "primary"), ("کپی متن", self.copy, "ghost"),
                         ("فرستادن به تلگرام خودم", self.tg, "ghost"), ("بستن", self.accept, "ghost")):
            b = QPushButton(t); b.setObjectName(n); b.clicked.connect(fn); col.addWidget(b)
        lay.addLayout(col, 1)

    def save(self):
        path, _ = QFileDialog.getSaveFileName(self, "ذخیرهٔ تصویر", f"ملک {self.pid}.jpg", "JPG (*.jpg)")
        if path:
            self.post.save_jpg(self.img, path)
            self.msg.setText("ذخیره شد ✓")
            QDesktopServices.openUrl(QUrl.fromLocalFile(path))

    def copy(self):
        from PySide6.QtWidgets import QApplication
        QApplication.clipboard().setText(self.text.toPlainText())
        self.msg.setText("متن کپی شد ✓")

    def tg(self):
        tg = getattr(self.db, "tg", None)
        if not tg or not tg.ready():
            self.msg.setText("تلگرام تنظیم نشده است.")
            return
        try:
            tg.send_photo(self.post.jpg_bytes(self.img))
            tg.send(self.text.toPlainText())
            self.msg.setText("به تلگرام فرستاده شد ✓")
        except Exception as e:  # noqa: BLE001
            self.msg.setText(f"نشد: {e}")
