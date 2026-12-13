from PySide6.QtCore import Qt
from PySide6.QtGui import QGuiApplication
from PySide6.QtWidgets import (QDialog, QVBoxLayout, QHBoxLayout, QPlainTextEdit, QPushButton, QLabel, QLineEdit,
                               QFormLayout, QFrame)

from PySide6.QtWidgets import QComboBox
from ..ai import AI, Task, DEFAULT_BASE, DEFAULT_MODEL, PROVIDERS
from ..match import clients_for_property
from ..util import fa
from ..widgets import label, Pill


def _btn(text, name=None):
    b = QPushButton(text)
    if name:
        b.setObjectName(name)
    return b


class ImportDialog(QDialog):
    """Write a listing as plain text; the form is filled in for you."""

    def __init__(self, ai: AI, parent=None):
        super().__init__(parent)
        self.ai, self.result = ai, None
        self.setWindowTitle("ثبت ملک از متن")
        self.setMinimumSize(560, 360)
        lay = QVBoxLayout(self)
        lay.setContentsMargins(24, 20, 24, 18); lay.setSpacing(10)
        lay.addWidget(label("ملک را هر طور که می‌گویی بنویس", "h2"))
        lay.addWidget(label("مثلاً: آپارتمان ۱۲۰ متری بلوار نخل منطقه ۳ طبقه ۴ برای فروش ۱۴ میلیارد", "muted", wrap=True))
        self.text = QPlainTextEdit()
        self.text.setPlaceholderText("متن ملک...")
        lay.addWidget(self.text, 1)
        self.status = label("", "muted")
        lay.addWidget(self.status)
        row = QHBoxLayout()
        self.go = _btn("تحلیل و پر کردن فرم", "primary")
        self.go.clicked.connect(self.run)
        fl = _btn("از عکس یا PDF…", "ghost"); fl.clicked.connect(self.run_file)
        no = _btn("انصراف", "ghost"); no.clicked.connect(self.reject)
        row.addWidget(self.go); row.addWidget(fl); row.addWidget(no); row.addStretch()
        lay.addLayout(row)

    def keyPressEvent(self, e):
        if e.key() in (Qt.Key_Return, Qt.Key_Enter) and e.modifiers() & Qt.ControlModifier:
            self.run()
        else:
            super().keyPressEvent(e)

    def run(self):
        t = self.text.toPlainText().strip()
        if not t:
            return
        self.go.setEnabled(False)
        self.status.setText("در حال تحلیل…")
        self.task = Task(lambda: self.ai.parse_listing(t), self)
        self.task.done.connect(self._done)
        self.task.failed.connect(lambda m: (self.status.setText(m), self.go.setEnabled(True)))
        self.task.start()

    def run_file(self):
        from PySide6.QtWidgets import QFileDialog
        path, _ = QFileDialog.getOpenFileName(self, "عکس یا PDF آگهی", "", "Images and PDF (*.jpg *.jpeg *.png *.webp *.pdf)")
        if not path:
            return
        self.go.setEnabled(False)
        self.status.setText("در حال خواندن فایل…")
        self.task = Task(lambda: self.ai.parse_file(path), self)
        self.task.done.connect(self._done)
        self.task.failed.connect(lambda m: (self.status.setText(m), self.go.setEnabled(True)))
        self.task.start()

    def _done(self, res):
        self.result, used_ai = res
        self.accept()


class TextDialog(QDialog):
    """Shows generated text that can be edited, copied or regenerated; optional extra panel below."""

    def __init__(self, title, producer, parent=None, extra=None, tg=None):
        super().__init__(parent)
        self.producer = producer
        self.tg = tg
        self.setWindowTitle(title)
        self.setMinimumSize(580, 480)
        lay = QVBoxLayout(self)
        lay.setContentsMargins(24, 20, 24, 18); lay.setSpacing(10)
        lay.addWidget(label(title, "h2"))
        self.mode = label("", "muted")
        lay.addWidget(self.mode)
        self.text = QPlainTextEdit()
        lay.addWidget(self.text, 1)
        if extra is not None:
            lay.addWidget(extra)
        row = QHBoxLayout()
        self.copy = _btn("کپی متن", "primary"); self.copy.clicked.connect(self._copy)
        self.regen = _btn("بازنویسی", "ghost"); self.regen.clicked.connect(self.generate)
        close = _btn("بستن", "ghost"); close.clicked.connect(self.accept)
        row.addWidget(self.copy); row.addWidget(self.regen)
        if tg is not None:
            self.send = _btn("ارسال برای خودم در تلگرام", "ghost"); self.send.clicked.connect(self._send)
            self.send.setEnabled(tg.ready())
            row.addWidget(self.send)
        row.addStretch(); row.addWidget(close)
        lay.addLayout(row)
        self.generate()

    def generate(self):
        self.regen.setEnabled(False)
        self.mode.setText("در حال نوشتن…")
        self.task = Task(self.producer, self)
        self.task.done.connect(self._done)
        self.task.failed.connect(lambda m: (self.mode.setText(m), self.regen.setEnabled(True)))
        self.task.start()

    def _done(self, res):
        text, used_ai = res
        self.text.setPlainText(text)
        self.mode.setText("نوشته‌شده با هوش مصنوعی — قبل از ارسال بخوان و ویرایش کن" if used_ai
                          else "قالب آماده (کلید هوش مصنوعی ثبت نشده؛ از «تنظیمات هوش مصنوعی» ثبتش کن تا متن بهتری بنویسد)")
        self.regen.setEnabled(True)

    def _send(self):
        self.send.setEnabled(False)
        self.mode.setText("در حال ارسال…")
        txt = self.text.toPlainText()
        self.task2 = Task(lambda: self.tg.send(txt), self)
        self.task2.done.connect(lambda _: (self.mode.setText("به تلگرام شما فرستاده شد ✓ (از آنجا برای مشتری فوروارد کن)"), self.send.setEnabled(True)))
        self.task2.failed.connect(lambda m: (self.mode.setText(m), self.send.setEnabled(True)))
        self.task2.start()

    def _copy(self):
        QGuiApplication.clipboard().setText(self.text.toPlainText())
        self.mode.setText("کپی شد ✓")


def ad_dialog(ai, db, prop, parent, tg=None):
    extra = QFrame()
    el = QVBoxLayout(extra); el.setContentsMargins(0, 0, 0, 0); el.setSpacing(4)
    el.addWidget(label("مشتریان مناسب این ملک", "h2"))
    found = clients_for_property(db, prop)
    if not found:
        el.addWidget(label("مشتری مناسبی پیدا نشد", "muted"))
    for s, why, c in found:
        r = QHBoxLayout()
        r.addWidget(label(c["name"], None), 0)
        r.addWidget(Pill(fa(s) + "٪", "#0B6B63", "#DDF0EE"))
        r.addWidget(label(" · ".join(why[:2]), "muted"), 1)
        el.addLayout(r)
    return TextDialog("نوشتن آگهی", lambda: ai.write_ad(prop), parent, extra, tg)


def message_dialog(ai, client, props, parent, tg=None):
    return TextDialog("پیام برای " + client["name"], lambda: ai.write_message(client, props), parent, None, tg)


class SettingsDialog(QDialog):
    def __init__(self, ai: AI, parent=None):
        super().__init__(parent)
        self.ai = ai
        self.setWindowTitle("تنظیمات هوش مصنوعی")
        self.setMinimumWidth(560)
        form = QFormLayout(self)
        form.setContentsMargins(24, 22, 24, 18); form.setSpacing(12)
        form.addRow(label("بدون کلید، همهٔ بخش‌ها با قالب‌های آماده و تحلیل ساده کار می‌کنند. با کلید، متن‌ها بهتر و دقیق‌تر می‌شوند. "
                          "اول «سرویس» را انتخاب کن تا آدرس و مدل خودکار پر شود، بعد کلید را بچسبان. کلید Groq از console.groq.com و کلید Gemini از aistudio.google.com/api-keys گرفته می‌شود.", "muted", wrap=True))
        self.prov = QComboBox()
        self.prov.addItem("— انتخاب سرویس —", None)
        for name, (b, m) in PROVIDERS.items():
            self.prov.addItem(name, (b, m))
        self.prov.currentIndexChanged.connect(self._prov)
        self.key = QLineEdit(ai.db.get("ai_key") or ""); self.key.setEchoMode(QLineEdit.Password)
        self.key.setPlaceholderText("gsk_...")
        self.model = QLineEdit(ai.db.get("ai_model") or DEFAULT_MODEL)
        self.base = QLineEdit(ai.db.get("ai_base") or DEFAULT_BASE)
        form.addRow("سرویس", self.prov)
        form.addRow("کلید API", self.key)
        form.addRow("مدل", self.model)
        form.addRow("آدرس سرویس", self.base)
        form.addRow(label("سرویس پشتیبان (اختیاری): اگر سرویس اول شلوغ بود یا جواب نداد، خودکار این یکی جواب می‌دهد. "
                          "پیشنهاد: Groq را اصلی و Gemini را پشتیبان بگذار (هر دو رایگان). مدل محلی Ollama هم می‌تواند پشتیبان باشد و داده‌ها از کامپیوتر بیرون نمی‌رود.", "muted", wrap=True))
        g = ai.db.get
        self.prov2 = QComboBox()
        self.prov2.addItem("— انتخاب سرویس —", None)
        for name, (b, m) in PROVIDERS.items():
            self.prov2.addItem(name, (b, m))
        self.prov2.currentIndexChanged.connect(self._prov2)
        self.key2 = QLineEdit(g("ai2_key") or ""); self.key2.setEchoMode(QLineEdit.Password)
        self.model2 = QLineEdit(g("ai2_model") or "")
        self.base2 = QLineEdit(g("ai2_base") or "")
        form.addRow("سرویس پشتیبان", self.prov2)
        form.addRow("کلید پشتیبان", self.key2)
        form.addRow("مدل پشتیبان", self.model2)
        form.addRow("آدرس پشتیبان", self.base2)
        self.status = label("", "muted")
        form.addRow(self.status)
        row = QHBoxLayout()
        save = _btn("ذخیره", "primary"); save.clicked.connect(self._save)
        test = _btn("آزمایش اتصال", "ghost"); test.clicked.connect(self._test)
        no = _btn("بستن", "ghost"); no.clicked.connect(self.reject)
        row.addWidget(save); row.addWidget(test); row.addStretch(); row.addWidget(no)
        form.addRow(row)

    def _prov(self):
        d = self.prov.currentData()
        if d:
            self.base.setText(d[0]); self.model.setText(d[1])
            if "localhost" in d[0] and not self.key.text().strip():
                self.key.setText("ollama")

    def _prov2(self):
        d = self.prov2.currentData()
        if d:
            self.base2.setText(d[0]); self.model2.setText(d[1])
            if "localhost" in d[0] and not self.key2.text().strip():
                self.key2.setText("ollama")  # local servers need no key, the app just needs a non-empty value

    def _store(self):
        for k, w in (("ai2_key", self.key2), ("ai2_model", self.model2), ("ai2_base", self.base2)):
            self.ai.db.put(k, w.text().strip())
        self.ai.db.put("ai_key", self.key.text().strip())
        self.ai.db.put("ai_model", self.model.text().strip() or DEFAULT_MODEL)
        self.ai.db.put("ai_base", self.base.text().strip() or DEFAULT_BASE)
        self.ai.reload()

    def _save(self):
        try:
            self._store()
        except Exception as e:  # noqa: BLE001
            self.status.setText(str(e))
            return
        self.accept()

    def _test(self):
        try:
            self._store()
        except Exception as e:  # noqa: BLE001
            self.status.setText(str(e))
            return
        self.status.setText("در حال آزمایش…")

        def both():
            out = []
            for name, pr in (("اصلی", self.ai), ("پشتیبان", self.ai.alt)):
                if pr and pr.key:
                    try:
                        pr.test(); out.append(f"{name} ✓")
                    except Exception as e:  # noqa: BLE001
                        out.append(f"{name} ✗ ({str(e)[:70]})")
            return " · ".join(out) or "کلیدی ثبت نشده"
        self.task = Task(both, self)
        self.task.done.connect(lambda r: self.status.setText(r))
        self.task.failed.connect(lambda m: self.status.setText(m))
        self.task.start()


class TelegramDialog(QDialog):
    def __init__(self, tg, parent=None):
        super().__init__(parent)
        self.tg = tg
        self.setWindowTitle("اتصال تلگرام")
        self.setMinimumWidth(540)
        form = QFormLayout(self)
        form.setContentsMargins(24, 22, 24, 18); form.setSpacing(12)
        form.addRow(label("بات خودت را در تلگرام از @BotFather بساز (دستور /newbot) و توکنش را اینجا بچسبان. بعد به بات یک پیام (/start) بفرست و «پیدا کردن خودکار» را بزن. "
                          "بات فقط برای خودت پیام می‌فرستد: یادآوری پیگیری‌های هر روز صبح و متن آگهی و پیام‌هایی که می‌نویسی تا از تلگرام برای مشتری فوروارد کنی.", "muted", wrap=True))
        self.token = QLineEdit(tg.db.get("tg_token") or ""); self.token.setEchoMode(QLineEdit.Password)
        self.token.setPlaceholderText("123456:ABC...")
        self.chat = QLineEdit(tg.db.get("tg_chat") or "")
        self.chat.setPlaceholderText("خودکار پر می‌شود")
        self.daily = QComboBox()
        self.daily.addItem("یادآوری روزانهٔ صبح: روشن", "1"); self.daily.addItem("یادآوری روزانهٔ صبح: خاموش", "0")
        self.daily.setCurrentIndex(0 if (tg.db.get("tg_daily") or "1") == "1" else 1)
        form.addRow("توکن بات", self.token)
        form.addRow("شناسهٔ گفتگو", self.chat)
        form.addRow("یادآوری", self.daily)
        from .. import autostart
        self.bg = _btn("", "ghost"); self.bg.clicked.connect(self._toggle_bg)
        self._bg_label()
        form.addRow("ربات ۲۴ ساعته", self.bg)
        form.addRow(label("با روشن شدن، ربات بی‌صدا و بدون پنجره با ویندوز شروع می‌شود و تا وقتی کامپیوتر روشن و آنلاین است جواب می‌دهد (رایگان). "
                          "برنامه را هم می‌توانی ببندی.", "muted", wrap=True))
        self.status = label("", "muted", wrap=True)
        form.addRow(self.status)
        row = QHBoxLayout()
        save = _btn("ذخیره", "primary"); save.clicked.connect(self._save)
        find = _btn("پیدا کردن خودکار", "ghost"); find.clicked.connect(self._find)
        test = _btn("ارسال آزمایشی", "ghost"); test.clicked.connect(self._test)
        no = _btn("بستن", "ghost"); no.clicked.connect(self.reject)
        row.addWidget(save); row.addWidget(find); row.addWidget(test); row.addStretch(); row.addWidget(no)
        form.addRow(row)

    def _bg_label(self):
        from .. import autostart
        if not autostart.supported():
            self.bg.setText("فقط روی ویندوز"); self.bg.setEnabled(False)
        else:
            self.bg.setText("✅ روشن — برای خاموش کردن بزن" if autostart.enabled() else "روشن کردن ربات پشت‌صحنه")

    def _toggle_bg(self):
        from .. import autostart
        try:
            if autostart.enabled():
                autostart.disable()
                self.status.setText("ربات پشت‌صحنه خاموش شد.")
            else:
                self._store()
                autostart.enable()
                self.status.setText("روشن شد. ربات پشت‌صحنه تا چند ثانیه دیگر بالا می‌آید و با هر بار روشن شدن ویندوز خودش شروع می‌شود.")
        except Exception as e:  # noqa: BLE001
            self.status.setText(f"نشد: {e}")
        self._bg_label()

    def _store(self):
        db = self.tg.db
        db.put("tg_token", self.token.text().strip())
        db.put("tg_chat", self.chat.text().strip())
        db.put("tg_daily", self.daily.currentData())
        self.tg.reload()

    def _save(self):
        try:
            self._store()
        except Exception as e:  # noqa: BLE001
            self.status.setText(str(e))
            return
        self.accept()

    def _find(self):
        tok = self.token.text().strip()
        self.status.setText("در حال جستجو…")
        self.task = Task(lambda: self.tg.find_chat(tok), self)
        self.task.done.connect(self._found)
        self.task.failed.connect(lambda m: self.status.setText(m))
        self.task.start()

    def _found(self, res):
        cid, name = res
        self.chat.setText(cid)
        self.status.setText(f"پیدا شد: {name or cid} ✓ — ذخیره را بزن")

    def _test(self):
        try:
            self._store()
        except Exception as e:  # noqa: BLE001
            self.status.setText(str(e))
            return
        self.status.setText("در حال ارسال…")
        self.task = Task(lambda: self.tg.send("✅ اتصال «کلید» به تلگرام برقرار است."), self)
        self.task.done.connect(lambda _: self.status.setText("پیام آزمایشی ارسال شد ✓"))
        self.task.failed.connect(lambda m: self.status.setText(m))
        self.task.start()
