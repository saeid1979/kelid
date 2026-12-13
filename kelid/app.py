import sys
from pathlib import Path
from PySide6.QtCore import Qt, QTimer
from PySide6.QtGui import QFontDatabase, QFont, QIcon
from PySide6.QtWidgets import (QMessageBox, QApplication, QMainWindow, QWidget, QHBoxLayout, QVBoxLayout, QFrame, QPushButton,
                               QStackedWidget, QLabel, QButtonGroup, QProgressBar)

from . import theme
from .db import DB
from .ai import AI, Task
from .telegram import Telegram, build_digest, BotListener
from .pages.ai_tools import SettingsDialog, TelegramDialog
from .pages.team import ConnectDialog, ServerDialog
from .util import fa, money, now
from .widgets import label
from .pages.dashboard import Dashboard
from .pages.listings import Listings
from .pages.pipeline import Pipeline
from .pages.project import ProjectPage
from .pages.clients import Clients

ROOT = Path(__file__).resolve().parent


def load_fonts():
    for f in sorted((ROOT / "fonts").glob("*.ttf")):
        QFontDatabase.addApplicationFont(str(f))


class MainWindow(QMainWindow):
    def __init__(self, db):
        super().__init__()
        self.db = db
        self.setWindowTitle("کلید · مدیریت املاک و پروژه")
        self.resize(1440, 900)
        self.setMinimumSize(1100, 700)
        central = QWidget()
        self.setCentralWidget(central)
        row = QHBoxLayout(central)
        row.setContentsMargins(0, 0, 0, 0)
        row.setSpacing(0)

        side = QFrame(); side.setObjectName("sidebar"); side.setFixedWidth(248)
        sl = QVBoxLayout(side); sl.setContentsMargins(16, 24, 16, 20); sl.setSpacing(4)
        brand = QHBoxLayout()
        mark = QLabel("🔑"); mark.setFixedSize(40, 40); mark.setAlignment(Qt.AlignCenter)
        mark.setStyleSheet("background:#0B6B63; border-radius:12px; font-size:18px; color:white;")
        bl = QVBoxLayout(); bl.setSpacing(0)
        bl.addWidget(label("کلید", "brand"))
        small = label("مدیریت املاک و پروژه"); small.setStyleSheet("font-size:12px; color:#9FB0BD;")
        bl.addWidget(small)
        brand.addWidget(mark); brand.addLayout(bl); brand.addStretch()
        sl.addLayout(brand)
        sl.addSpacing(22)

        self.stack = QStackedWidget()
        self.pages = [Dashboard(db), Listings(db), Pipeline(db), ProjectPage(db), Clients(db)]
        grp = QButtonGroup(self)
        for i, (pg, name) in enumerate(zip(self.pages, ["داشبورد", "ملک‌ها و آگهی‌ها", "مسیر معامله‌ها", "پروژه‌ها و مشارکت", "مشتری‌ها و پیگیری"])):
            b = QPushButton(name); b.setObjectName("nav"); b.setCheckable(True); b.setCursor(Qt.PointingHandCursor)
            b.clicked.connect(lambda _=False, k=i: self.go(k))
            grp.addButton(b)
            sl.addWidget(b)
            self.stack.addWidget(pg)
            if i == 0:
                b.setChecked(True)
        sl.addStretch()
        self.ai_btn = QPushButton(); self.ai_btn.setObjectName("nav"); self.ai_btn.setCursor(Qt.PointingHandCursor)
        self.ai_btn.clicked.connect(self.ai_settings)
        sl.addWidget(self.ai_btn)
        self.tg_btn = QPushButton(); self.tg_btn.setObjectName("nav"); self.tg_btn.setCursor(Qt.PointingHandCursor)
        self.tg_btn.clicked.connect(self.tg_settings)
        sl.addWidget(self.tg_btn)
        self.net_btn = QPushButton(); self.net_btn.setObjectName("nav"); self.net_btn.setCursor(Qt.PointingHandCursor)
        self.net_btn.clicked.connect(lambda: ConnectDialog(self).exec())
        sl.addWidget(self.net_btn)
        self.up_btn = QPushButton("⬆️ به‌روزرسانی"); self.up_btn.setObjectName("nav"); self.up_btn.setCursor(Qt.PointingHandCursor)
        self.up_btn.clicked.connect(lambda: self.update_check(True))
        sl.addWidget(self.up_btn)
        self.srv_btn = QPushButton(); self.srv_btn.setObjectName("nav"); self.srv_btn.setCursor(Qt.PointingHandCursor)
        self.srv_btn.clicked.connect(self.server_dialog)
        sl.addWidget(self.srv_btn)
        from .server import Runner
        self.runner = Runner(self.db.path if self.is_local() else "")
        if self.is_local() and self.db.get("srv_auto") == "1":
            try:
                self.runner.start(int(self.db.get("srv_port") or 8765))
            except Exception:  # noqa: BLE001
                pass
        self._ai_label()
        goal = QFrame(); goal.setObjectName("goal")
        gl = QVBoxLayout(goal); gl.setContentsMargins(14, 14, 14, 14); gl.setSpacing(8)
        t = label("هدف کمیسیون این ماه"); t.setStyleSheet("color:white; font-weight:700;")
        self.goal_bar = QProgressBar(); self.goal_bar.setTextVisible(False)
        self.goal_text = label(""); self.goal_text.setStyleSheet("font-size:12px; color:#9FB0BD;")
        gl.addWidget(t); gl.addWidget(self.goal_bar); gl.addWidget(self.goal_text)
        sl.addWidget(goal)
        row.addWidget(side)
        row.addWidget(self.stack, 1)
        self.pages[2].open_client = self.open_client
        QTimer.singleShot(1500, self.restart_bot)
        QTimer.singleShot(6000, self.update_check)
        self._timer = QTimer(self)
        self._timer.timeout.connect(self.daily_digest)
        self._timer.start(30 * 60 * 1000)
        QTimer.singleShot(4000, self.daily_digest)
        self._mtimer = QTimer(self)
        self._mtimer.timeout.connect(self.match_alerts)
        self._mtimer.start(60 * 1000)
        self.go(0)

    def _ai_label(self):
        self.ai_btn.setText("✨ هوش مصنوعی: " + ("متصل" if self.db.ai.online() else "آفلاین (تنظیم)"))
        who = self.db.name if not self.is_local() else None
        self.net_btn.setText(f"🌐 تیم: {who}" if who else "🌐 اتصال به سرور تیم")
        self.srv_btn.setVisible(self.is_local())
        self.srv_btn.setText("🖥️ سرور تیم: " + ("روشن" if self.runner.running else "خاموش"))
        self.tg_btn.setText("✈️ تلگرام: " + ("متصل" if self.db.tg.ready() else "تنظیم نشده"))

    def is_local(self):
        from .remote import RemoteDB
        return not isinstance(self.db, RemoteDB)

    def server_dialog(self):
        if not self.is_local():
            return
        ServerDialog(self.runner, self.db, self).exec()
        self._ai_label()

    def closeEvent(self, e):
        try:
            if hasattr(self, 'bot'):
                self.bot.stop()
            self.runner.stop()
        except Exception:  # noqa: BLE001
            pass
        super().closeEvent(e)

    def restart_bot(self):
        """Two-way Telegram bot: only on the computer that owns the database."""
        if hasattr(self, "bot"):
            self.bot.stop()
        from . import headless
        if self.is_local() and self.db.tg.ready() and not headless.running():
            self.bot = BotListener(self.db.tg, self.db.path, self.db.ai)
            self.bot.start()

    def tg_settings(self):
        TelegramDialog(self.db.tg, self).exec()
        self.restart_bot()
        self._ai_label()

    def update_check(self, manual=False):
        """Looks for a newer release on GitHub; asks before installing."""
        from . import updater
        from .ai import Task
        repo = updater.clean_repo(self.db.get("update_repo") or "") or updater.DEFAULT_REPO
        if manual and not repo:
            from PySide6.QtWidgets import QInputDialog
            repo, ok = QInputDialog.getText(self, "به‌روزرسانی", "آدرس مخزن GitHub (مثل saeid1979/kelid):")
            repo = updater.clean_repo(repo)
            if not ok or not repo:
                return
            self.db.put("update_repo", repo)
        if not repo:
            return
        self._upt = Task(lambda: updater.check(repo), self)
        self._upt.done.connect(lambda r: self._update_found(r, manual))
        def _fail(m):
            if manual:
                self.db.put("update_repo", "")  # let the user type the address again
                QMessageBox.warning(self, "به‌روزرسانی", "بررسی نشد: " + m)
        self._upt.failed.connect(_fail)
        self._upt.start()

    def _update_found(self, info, manual):
        from . import updater
        from .ai import Task
        if not info:
            if manual:
                QMessageBox.information(self, "به‌روزرسانی", f"نسخهٔ شما ({updater.VERSION}) آخرین نسخه است.")
            return
        msg = f"نسخهٔ {info['version']} آماده است.\n\n{info['notes'][:400]}\n\nالان نصب شود؟ (داده‌ها حفظ می‌شود)"
        if QMessageBox.question(self, "به‌روزرسانی", msg) != QMessageBox.Yes:
            return
        if updater.frozen() or not info["src_url"]:
            import webbrowser
            webbrowser.open(info["page"])
            return
        self._upt2 = Task(lambda: updater.apply(info["src_url"]), self)
        self._upt2.done.connect(lambda _r: QMessageBox.information(self, "انجام شد", "نصب شد. برنامه را ببند و دوباره باز کن."))
        self._upt2.failed.connect(lambda m: QMessageBox.warning(self, "به‌روزرسانی", m))
        self._upt2.start()

    def match_alerts(self):
        """New property/client added in the app -> Telegram tells who fits (skipped when the background bot does it)."""
        from . import headless
        from .alerts import new_matches
        tg = self.db.tg
        if not self.is_local() or not tg.ready() or (self.db.get("tg_alerts") or "1") != "1" or headless.running():
            return
        msgs = new_matches(self.db)
        if msgs:
            self._tg_task2 = Task(lambda: [tg.send(m) for m in msgs], self)
            self._tg_task2.start()

    def daily_digest(self):
        """Once a day after 08:00, send today's and overdue follow-ups to the owner's Telegram."""
        tg = self.db.tg
        from . import headless
        if not tg.ready() or (self.db.get("tg_daily") or "1") != "1" or headless.running():
            return
        t = now()
        if t.hour < 8 or self.db.get("tg_last_digest") == t.date().isoformat():
            return
        text = build_digest(self.db, self.db.get("tg_last_digest_at"))
        self.db.put("tg_last_digest", t.date().isoformat())
        self.db.put("tg_last_digest_at", t.isoformat())
        if text:
            self._tg_task = Task(lambda: tg.send(text), self)
            self._tg_task.start()

    def ai_settings(self):
        SettingsDialog(self.db.ai, self).exec()
        self._ai_label()

    def open_client(self, cid):
        self.pages[4].sel = cid
        self.go(4)

    def go(self, i):
        self.stack.setCurrentIndex(i)
        self.pages[i].refresh()
        s = self.db.stats()
        pct = min(100, round(s["commission_now"] * 100 / max(1, s["commission_target"])))
        self.goal_bar.setValue(pct)
        self.goal_text.setText(f"{fa(pct)}٪ از {money(s['commission_target'])}")


def build_app(db_path=None, db=None):
    app = QApplication.instance() or QApplication(sys.argv)
    load_fonts()
    app.setLayoutDirection(Qt.RightToLeft)
    f = QFont("Vazirmatn", 10)
    app.setFont(f)
    app.setStyleSheet(theme.QSS)
    db = db or DB(db_path)
    db.ai = AI(db)
    db.tg = Telegram(db)
    win = MainWindow(db)
    from . import keys
    keys.install(app, win)
    return app, win


def main():
    from . import io_tools
    from .db import default_path
    from .remote import load_config
    from .pages.team import LoginDialog
    cfg = load_config()
    db = None
    app = None
    if cfg and cfg.get("server"):
        # the address points at this very computer: the server runs inside this app, so just work locally
        from urllib.parse import urlparse
        from .server import lan_ips
        host = urlparse(cfg["server"]).hostname
        if host in ("127.0.0.1", "localhost") or host in lan_ips():
            cfg = None
    if cfg and cfg.get("server"):
        app = QApplication.instance() or QApplication(sys.argv)
        load_fonts()
        app.setLayoutDirection(Qt.RightToLeft)
        app.setFont(QFont("Vazirmatn", 10))
        app.setStyleSheet(theme.QSS)
        dlg = LoginDialog(cfg["server"])
        if not dlg.exec():
            sys.exit(0)
        db = None if dlg.use_local else dlg.db
    if db is None:
        io_tools.backup(default_path())
    app, win = build_app(db=db)
    win.show()
    sys.exit(app.exec())
