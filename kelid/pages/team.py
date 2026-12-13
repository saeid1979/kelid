from PySide6.QtCore import Qt
from PySide6.QtWidgets import (QDialog, QFormLayout, QLineEdit, QHBoxLayout, QVBoxLayout, QPushButton, QComboBox,
                               QCheckBox, QLabel, QSpinBox)

from ..remote import RemoteDB, RemoteError, load_config, save_config
from ..widgets import label


def _btn(t, n):
    b = QPushButton(t); b.setObjectName(n); return b


class LoginDialog(QDialog):
    """Shown at start-up when the app is set to team mode."""

    def __init__(self, url, parent=None):
        super().__init__(parent)
        self.url, self.db = url, None
        self.setWindowTitle("ورود به کلید")
        self.setMinimumWidth(420)
        form = QFormLayout(self)
        form.setContentsMargins(24, 22, 24, 18); form.setSpacing(12)
        form.addRow(label(f"سرور: {url}", "muted"))
        self.name = QLineEdit(); self.pw = QLineEdit(); self.pw.setEchoMode(QLineEdit.Password)
        form.addRow("نام کاربری", self.name)
        form.addRow("رمز", self.pw)
        self.status = label("", "muted", wrap=True)
        form.addRow(self.status)
        row = QHBoxLayout()
        ok = _btn("ورود", "primary"); ok.clicked.connect(self._go)
        local = _btn("کار روی همین کامپیوتر (بدون سرور)", "ghost"); local.clicked.connect(self._local)
        row.addWidget(ok); row.addWidget(local)
        form.addRow(row)
        self.use_local = False
        self.name.setFocus()

    def _go(self):
        try:
            self.db = RemoteDB(self.url, self.name.text().strip(), self.pw.text())
            self.accept()
        except RemoteError as e:
            self.status.setText(str(e))

    def _local(self):
        self.use_local = True
        self.accept()


class ConnectDialog(QDialog):
    def __init__(self, parent=None):
        super().__init__(parent)
        self.setWindowTitle("اتصال به سرور تیم")
        self.setMinimumWidth(480)
        form = QFormLayout(self)
        form.setContentsMargins(24, 22, 24, 18); form.setSpacing(12)
        form.addRow(label("برای کار گروهی، سرور را روی یک کامپیوتر روشن اجرا کن (راهنما در README) و آدرسش را اینجا بنویس. "
                          "خالی بگذاری، برنامه مثل قبل روی همین کامپیوتر کار می‌کند. بعد از ذخیره، برنامه را دوباره باز کن.", "muted", wrap=True))
        cfg = load_config() or {}
        self.url = QLineEdit(cfg.get("server", ""))
        self.url.setPlaceholderText("http://192.168.1.10:8765")
        form.addRow("آدرس سرور", self.url)
        row = QHBoxLayout()
        ok = _btn("ذخیره", "primary"); ok.clicked.connect(self._save)
        no = _btn("بستن", "ghost"); no.clicked.connect(self.reject)
        row.addWidget(ok); row.addStretch(); row.addWidget(no)
        form.addRow(row)

    def _save(self):
        u = self.url.text().strip()
        if u and not u.startswith("http"):
            u = "http://" + u
        save_config(u)
        self.accept()


class ServerDialog(QDialog):
    """Turn this computer into the team server, and manage users."""

    def __init__(self, runner, db, parent=None):
        super().__init__(parent)
        self.r, self.db = runner, db
        self.setWindowTitle("این کامپیوتر به‌عنوان سرور تیم")
        self.setMinimumWidth(560)
        lay = QVBoxLayout(self)
        lay.setContentsMargins(24, 22, 24, 18); lay.setSpacing(10)
        lay.addWidget(label("وقتی روشن باشد، مشاورهای دیگر از کامپیوتر خودشان به همین پایگاه داده وصل می‌شوند. کامپیوتر باید روشن و برنامه باز بماند.", "muted", wrap=True))
        self.status = label("", "h2", wrap=True)
        lay.addWidget(self.status)
        self.addr = label("", wrap=True)
        self.addr.setTextInteractionFlags(Qt.TextSelectableByMouse)
        lay.addWidget(self.addr)
        row = QHBoxLayout()
        self.port = QSpinBox(); self.port.setRange(1024, 65535); self.port.setValue(int(db.get("srv_port") or 8765))
        self.port.setButtonSymbols(QSpinBox.NoButtons)
        self.toggle = _btn("", "primary"); self.toggle.clicked.connect(self._toggle)
        self.auto = QCheckBox("با باز شدن برنامه خودکار روشن شود"); self.auto.setChecked(db.get("srv_auto") == "1")
        self.auto.stateChanged.connect(lambda _: db.put("srv_auto", "1" if self.auto.isChecked() else "0"))
        row.addWidget(label("درگاه")); row.addWidget(self.port); row.addWidget(self.toggle); row.addStretch()
        lay.addLayout(row); lay.addWidget(self.auto)
        lay.addWidget(label("کاربران", "h2"))
        self.users = label("", wrap=True)
        lay.addWidget(self.users)
        form = QFormLayout(); form.setSpacing(8)
        self.u_name, self.u_pw = QLineEdit(), QLineEdit(); self.u_pw.setEchoMode(QLineEdit.Password)
        self.u_role = QComboBox(); self.u_role.addItem("مشاور", "agent"); self.u_role.addItem("مدیر", "admin")
        form.addRow("نام کاربری", self.u_name); form.addRow("رمز (حداقل ۶ نویسه)", self.u_pw); form.addRow("نقش", self.u_role)
        lay.addLayout(form)
        self.msg = label("", "muted", wrap=True)
        lay.addWidget(self.msg)
        row2 = QHBoxLayout()
        add = _btn("افزودن کاربر / تغییر رمز", "ghost"); add.clicked.connect(self._add)
        close = _btn("بستن", "ghost"); close.clicked.connect(self.accept)
        row2.addWidget(add); row2.addStretch(); row2.addWidget(close)
        lay.addLayout(row2)
        self._refresh()

    def _state(self):
        from ..server import State
        self.r.state = self.r.state or State(self.r.path)
        return self.r.state

    def _refresh(self):
        from ..server import lan_ips
        on = self.r.running
        self.status.setText("🟢 سرور روشن است" if on else "⚪ سرور خاموش است")
        self.toggle.setText("خاموش کردن" if on else "روشن کردن")
        self.port.setEnabled(not on)
        if on:
            ips = lan_ips() or ["آدرس-این-کامپیوتر"]
            self.addr.setText("آدرسی که به بقیه می‌دهی (فقط در همان شبکه Wi-Fi/LAN):\n" + "\n".join(f"http://{ip}:{self.r.port}" for ip in ips))
        else:
            self.addr.setText("")
        try:
            us = self._state().users()
            self.users.setText("، ".join(f"{u['name']} ({'مدیر' if u['role'] == 'admin' else 'مشاور'})" for u in us) or "هنوز کاربری نیست. اول یک مدیر بساز.")
        except Exception as e:  # noqa: BLE001
            self.users.setText(str(e))

    def _toggle(self):
        try:
            if self.r.running:
                self.r.stop()
            else:
                if not self._state().users():
                    self.msg.setText("اول یک کاربر مدیر بساز (نام و رمز را پر کن و نقش «مدیر» را انتخاب کن)")
                    return
                self.db.put("srv_port", self.port.value())
                self.r.start(self.port.value())
        except OSError as e:
            self.msg.setText(f"روشن نشد: {e} (درگاه دیگری را امتحان کن)")
        self._refresh()

    def _add(self):
        name, pw = self.u_name.text().strip(), self.u_pw.text()
        if not name or len(pw) < 6:
            self.msg.setText("نام کاربری و رمز (حداقل ۶ نویسه) لازم است")
            return
        self._state().add_user(name, pw, self.u_role.currentData())
        self.u_name.clear(); self.u_pw.clear()
        self.msg.setText(f"«{name}» ذخیره شد ✓")
        self._refresh()
