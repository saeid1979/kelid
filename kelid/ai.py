"""AI helpers. Work with any OpenAI-compatible API (Groq by default); every feature also has an offline fallback."""
import json
import os
import re
import urllib.request
import urllib.error

try:
    from PySide6.QtCore import QThread, Signal
except ImportError:  # server / bot on a machine without Qt (a phone, a small VPS)
    QThread = Signal = None

from .db import KINDS, CLIENT_KINDS
from .util import ascii_digits, fa, fa_number, money

DEFAULT_BASE = "https://api.groq.com/openai/v1"
DEFAULT_MODEL = "llama-3.3-70b-versatile"
PROVIDERS = {
    "Groq (رایگان)": (DEFAULT_BASE, DEFAULT_MODEL),
    "Google Gemini (کلید از aistudio.google.com)": ("https://generativelanguage.googleapis.com/v1beta/openai", "gemini-flash-latest"),
    "OpenAI": ("https://api.openai.com/v1", "gpt-4o-mini"),
    "OpenRouter (رایگان، کلید از openrouter.ai/settings/keys)": ("https://openrouter.ai/api/v1", "openrouter/free"),
    "Ollama (مدل محلی، روی همین کامپیوتر)": ("http://localhost:11434/v1", "qwen2.5:7b"),
}


class AIError(Exception):
    pass


if QThread is not None:
    class Task(QThread):
        """Runs fn() off the UI thread."""
        done = Signal(object)
        failed = Signal(str)

        def __init__(self, fn, parent=None):
            super().__init__(parent)
            self.fn = fn

        def run(self):
            try:
                self.done.emit(self.fn())
            except Exception as e:  # noqa: BLE001
                self.failed.emit(str(e))


class AI:
    """Main provider plus an optional backup ("ai2_*" settings): if the first one is busy or down, the backup answers."""

    def __init__(self, db, prefix="ai"):
        self.db = db
        self.prefix = prefix
        self.alt = AI(db, "ai2") if prefix == "ai" else None
        self.reload()

    def reload(self):
        """Read settings on the UI thread (SQLite objects must not be touched from worker threads)."""
        g, p = self.db.get, self.prefix
        self._key = (g(p + "_key") or (os.environ.get("KELID_API_KEY") if p == "ai" else "") or "").strip()
        self._base = (g(p + "_base") or DEFAULT_BASE).rstrip("/")
        self._model = g(p + "_model") or DEFAULT_MODEL
        if self.alt:
            self.alt.reload()

    def _chain(self, name, *a, vision=False, **k):
        """Try this provider, then the backup. Image requests prefer providers that can see (not Groq's text models)."""
        provs = [x for x in (self, self.alt) if x and x.key]
        if vision:
            provs.sort(key=lambda x: "groq" in x.base)
        last = None
        for pr in provs:
            try:
                res = getattr(pr, "_" + name)(*a, **k)
                if res is None and len(provs) > 1:
                    continue
                return res
            except AIError as e:
                last = e
        if last:
            raise last
        if name == "chat":
            raise AIError("کلید هوش مصنوعی ثبت نشده است")
        return None

    def chat(self, *a, vision=False, **k):
        return self._chain("chat", *a, vision=vision, **k)

    def transcribe(self, *a, **k):
        return self._chain("transcribe", *a, **k)

    def voice_to_command(self, *a, **k):
        return self._chain("voice_to_command", *a, **k)

    # ---- settings ----
    @property
    def key(self):
        return self._key

    @property
    def base(self):
        return self._base

    @property
    def model(self):
        return self._model

    def online(self):
        return bool(self.key) or bool(self.alt and self.alt.key)

    def _fast_gemini(self):
        m = self.model.lower()
        return "generativelanguage.googleapis.com" in self.base and "2.5" in m and "pro" not in m

    # ---- low level ----
    def _chat(self, system, user, json_mode=False, temperature=0.3):
        if not self.key:
            raise AIError("کلید هوش مصنوعی ثبت نشده است")
        body = {"model": self.model, "temperature": temperature,
                "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]}
        if json_mode:
            body["response_format"] = {"type": "json_object"}
        if self._fast_gemini() and not getattr(self, "_no_effort", False):
            body["reasoning_effort"] = "none"  # skip slow "thinking" for these simple extraction tasks
        req = urllib.request.Request(self.base + "/chat/completions", data=json.dumps(body).encode("utf-8"),
                                     headers={"Content-Type": "application/json", "Authorization": "Bearer " + self.key,
                                              "User-Agent": "kelid/1.0"})
        if not self.base.startswith("http") or "api-keys" in self.base or "console." in self.base:
            raise AIError("«آدرس سرویس» درست نیست. از لیست «سرویس» یکی را انتخاب کن تا آدرس خودکار پر شود.")
        import time
        try:
            for attempt in range(4):  # busy servers (503/429) usually recover within seconds
                try:
                    with urllib.request.urlopen(req, timeout=60) as r:
                        data = json.loads(r.read().decode("utf-8"))
                    break
                except urllib.error.HTTPError as e:
                    if e.code in (429, 500, 502, 503, 504) and attempt < 3:
                        time.sleep((3, 8, 15)[attempt])
                        continue
                    raise
                except urllib.error.URLError:
                    if attempt < 3:
                        time.sleep(3)
                        continue
                    raise
        except urllib.error.HTTPError as e:
            if e.code == 400 and self._fast_gemini() and not getattr(self, "_no_effort", False):
                self._no_effort = True  # this model rejects reasoning_effort; remember and retry
                return self._chat(system, user, json_mode, temperature)
            if e.code == 400 and json_mode:  # some services do not support response_format
                return self._chat(system + " فقط JSON معتبر بده.", user, False, temperature)
            if e.code in (429, 503):
                raise AIError("سرویس هوش مصنوعی الان شلوغ است؛ چند دقیقه بعد دوباره امتحان کن.")
            raise AIError(f"خطای سرویس ({e.code}): {e.read().decode('utf-8', 'ignore')[:200]}")
        except Exception as e:  # noqa: BLE001
            raise AIError(f"اتصال برقرار نشد: {e}")
        try:
            text = data["choices"][0]["message"]["content"].strip()
        except (KeyError, IndexError, TypeError, AttributeError):
            raise AIError("پاسخ سرویس قابل فهم نبود")
        if json_mode:
            text = re.sub(r"^```(?:json)?|```$", "", text.strip()).strip()
        return text

    def test(self):
        return self._chat("Reply with the single word: ok", "ping", temperature=0)

    # ---- voice ----
    def _transcribe(self, data, mime="audio/ogg"):
        """Speech (Telegram voice note) -> Persian text. Gemini via its native API, others via /audio/transcriptions."""
        import base64, uuid
        if not self.key:
            raise AIError("برای پیام صوتی، کلید هوش مصنوعی لازم است")
        if "generativelanguage.googleapis.com" in self.base:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent"
            body = {"generationConfig": ({"thinkingConfig": {"thinkingBudget": 0}} if self._fast_gemini() else {}),
                    "contents": [{"parts": [
                {"text": "این پیام صوتی فارسی است. فقط متن دقیق گفته‌شده را بنویس، بدون هیچ توضیح اضافه."},
                {"inline_data": {"mime_type": mime, "data": base64.b64encode(data).decode()}}]}]}
            req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={
                "Content-Type": "application/json", "x-goog-api-key": self.key, "User-Agent": "kelid/1.0"})
            out = self._send(req, 90)
            try:
                return out["candidates"][0]["content"]["parts"][0]["text"].strip()
            except (KeyError, IndexError, TypeError):
                raise AIError("پیام صوتی خوانده نشد")
        model = "whisper-large-v3-turbo" if "groq" in self.base else "whisper-1"
        b = uuid.uuid4().hex
        fields = [("model", model), ("language", "fa")]
        body = b"".join(f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in fields)
        body += (f'--{b}\r\nContent-Disposition: form-data; name="file"; filename="voice.ogg"\r\n'
                 f'Content-Type: {mime}\r\n\r\n').encode() + data + f"\r\n--{b}--\r\n".encode()
        req = urllib.request.Request(self.base + "/audio/transcriptions", data=body, headers={
            "Content-Type": f"multipart/form-data; boundary={b}", "Authorization": "Bearer " + self.key, "User-Agent": "kelid/1.0"})
        return (self._send(req, 90).get("text") or "").strip()

    def _voice_to_command(self, data, mime, today):
        """One round trip: audio -> (text, command). Gemini only; returns None elsewhere."""
        import base64
        if "generativelanguage.googleapis.com" not in self.base:
            return None
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent"
        prompt = (f"امروز {today} است. این پیام صوتی فارسی یک بنگاه‌دار است. فقط یک JSON بده با کلیدهای text (متن دقیق گفته‌شده) و command "
                  "(تبدیل جمله به دقیقاً یکی از این دستورها یا none): امروز | مشتری <نام> | ملک <کلمه> | "
                  "پیگیری <نام مشتری> <امروز|فردا|پس‌فردا|تعداد روز> <متن> | ثبت مشتری <نام> <تلفن> <خرید یا اجاره> <بودجه> <توضیح> | "
                  "ثبت ملک <مشخصات> | گزارش | پیشنهاد | پیام <نام مشتری>. اعداد را با رقم بنویس.")
        gen = {"responseMimeType": "application/json"}
        if self._fast_gemini():
            gen["thinkingConfig"] = {"thinkingBudget": 0}
        body = {"contents": [{"parts": [{"text": prompt}, {"inline_data": {"mime_type": mime, "data": base64.b64encode(data).decode()}}]}],
                "generationConfig": gen}
        req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={
            "Content-Type": "application/json", "x-goog-api-key": self.key, "User-Agent": "kelid/1.0"})
        try:
            out = self._send(req, 60)
            d = json.loads(re.sub(r"^```(?:json)?|```$", "", out["candidates"][0]["content"]["parts"][0]["text"].strip()).strip())
            return str(d.get("text") or "").strip(), str(d.get("command") or "none").strip().splitlines()[0]
        except AIError:
            raise
        except Exception:  # noqa: BLE001
            return None

    def _send(self, req, timeout):
        import time
        for attempt in range(4):
            try:
                with urllib.request.urlopen(req, timeout=timeout) as r:
                    return json.loads(r.read().decode("utf-8"))
            except urllib.error.HTTPError as e:
                if e.code in (429, 500, 502, 503, 504) and attempt < 3:
                    time.sleep((3, 8, 15)[attempt]); continue
                if e.code in (429, 503):
                    raise AIError("سرویس هوش مصنوعی الان شلوغ است؛ چند دقیقه بعد دوباره امتحان کن.")
                raise AIError(f"خطای سرویس ({e.code}): {e.read().decode('utf-8', 'ignore')[:200]}")
            except Exception as e:  # noqa: BLE001
                raise AIError(f"اتصال برقرار نشد: {e}")

    def to_command(self, spoken, today):
        """Spoken sentence -> exactly one bot command line (or 'none')."""
        system = (f"امروز {today} است. جملهٔ کاربر (بنگاه‌دار) را به دقیقاً یکی از این دستورها تبدیل کن و فقط همان یک خط را بنویس:\n"
                  "امروز\nمشتری <نام>\nملک <کلمه>\nپیگیری <نام مشتری> <امروز|فردا|پس‌فردا|تعداد روز> <متن پیگیری>\n"
                  "ثبت مشتری <نام> <تلفن اگر گفته شد> <خرید یا اجاره> <بودجه مثل ۱۰ میلیارد> <توضیح>\n"
                  "ثبت ملک <مشخصات ملک شامل نوع معامله، متراژ، منطقه، آدرس، قیمت>\nگزارش\nپیشنهاد\nپیام <نام مشتری>\n"
                  "اگر هیچ‌کدام نبود فقط بنویس: none. اعداد را با رقم بنویس. چیزی از خودت اضافه نکن.")
        return self.chat(system, spoken, temperature=0).strip().splitlines()[0].strip()

    # ---- 1) text -> property ----
    def parse_file(self, path):
        """Photo or PDF of an ad -> listing fields. Photos need an online AI with vision."""
        import base64, mimetypes
        from pathlib import Path
        path = Path(path)
        ext = path.suffix.lower()
        if ext == ".pdf":
            from .io_tools import pdf_text
            text = pdf_text(path)
            if len(text.strip()) < 15:
                raise AIError("این PDF متن قابل خواندن ندارد (اسکن است). عکس آن را بفرست.")
            return self.parse_listing(text[:6000])
        mime = mimetypes.guess_type(str(path))[0] or "image/jpeg"
        if not mime.startswith("image/"):
            raise AIError("فقط عکس یا PDF پشتیبانی می‌شود")
        raw = path.read_bytes()
        small = shrink_image(raw, mime)
        return self.parse_listing("", image=("image/jpeg" if small is not raw else mime, small))

    def parse_listing(self, text, image=None):
        if image and not self.online():
            raise AIError("برای خواندن عکس، کلید هوش مصنوعی لازم است (در تنظیمات هوش مصنوعی ثبت کن).")
        base = parse_listing_offline(text)
        if not self.online():
            return base, False
        system = ("تو دستیار یک بنگاه املاک هستی. از متن کاربر مشخصات ملک را استخراج کن و فقط یک JSON بده با کلیدهای: "
                  "title (عنوان کوتاه فارسی), kind (یکی از sale, rent, build, join), area (منطقه), m2 (عدد), "
                  "price (عدد صحیح به تومان؛ برای اجاره مبلغ رهن), agent, address, floor, plate. "
                  "اگر قیمت «متری» (هر متر مربع) نوشته شده، price را برابر قیمت متری ضرب در m2 بگذار تا قیمت کل شود. "
                  "اگر چیزی در متن نبود مقدارش را خالی بگذار (متن خالی یا 0). چیزی از خودت اضافه نکن.")
        try:
            user = text
            if image:
                import base64
                url = f"data:{image[0]};base64," + base64.b64encode(image[1]).decode()
                user = [{"type": "text", "text": "مشخصات ملک را از این تصویر آگهی استخراج کن. " + text},
                        {"type": "image_url", "image_url": {"url": url}}]
            raw = self.chat(system, user, json_mode=True, temperature=0, vision=bool(image))
            data = json.loads(raw)
        except Exception as e:  # noqa: BLE001
            if image:
                if isinstance(e, AIError):
                    raise
                raise AIError(f"خواندن عکس نشد: {e}")
            return base, False
        out = dict(base)
        for k in ("title", "area", "agent", "address", "floor", "plate"):
            v = str(data.get(k) or "").strip()
            if v:
                out[k] = v
        if data.get("kind") in KINDS:
            out["kind"] = data["kind"]
        try:
            m2 = float(ascii_digits(str(data.get("m2") or 0)))
            if m2 > 0:
                out["m2"] = m2
            pr = int(float(ascii_digits(str(data.get("price") or 0))))
            if pr > 0:
                out["price"] = pr
        except ValueError:
            pass
        return out, True

    # ---- 2) ad + messages ----
    def write_ad(self, p):
        fallback = ad_offline(p)
        if not self.online():
            return fallback, False
        info = describe_property(p)
        system = ("تو کپی‌رایتر آگهی املاک فارسی هستی. یک آگهی جذاب، صادقانه و کوتاه (حداکثر ۹۰ کلمه) بنویس: یک تیتر، "
                  "چند خط توضیح، و در آخر دعوت به تماس. فقط از اطلاعات داده‌شده استفاده کن و هیچ ویژگی، قیمت یا امکاناتی "
                  "اختراع نکن. بدون ایموجی زیاد.")
        try:
            return self.chat(system, info), True
        except AIError:
            return fallback, False

    def write_message(self, client, props):
        fallback = message_offline(client, props)
        if not self.online():
            return fallback, False
        lines = "\n".join("- " + describe_property(p) for p in props) or "(ملک مناسبی ثبت نشده)"
        system = ("تو مشاور املاک مؤدب و حرفه‌ای هستی. یک پیام کوتاه تلگرام/واتساپ به فارسی برای مشتری بنویس که "
                  "ملک‌های داده‌شده را معرفی و برای بازدید دعوت کند. فقط از اطلاعات داده‌شده استفاده کن و چیزی اختراع نکن.")
        user = f"مشتری: {client['name']}\nنیاز: {CLIENT_KINDS[client['kind']]}\nتوضیح نیاز: {client['note'] or ''}\nملک‌ها:\n{lines}"
        try:
            return self.chat(system, user), True
        except AIError:
            return fallback, False


# ---------------- offline helpers ----------------
def shrink_image(data, mime, max_side=1280):
    """Smaller photo = faster upload and faster answer. Falls back to the original on any problem."""
    try:
        from PySide6.QtCore import QBuffer, QByteArray, QIODevice, Qt
        from PySide6.QtGui import QImage
        img = QImage.fromData(data)
        if img.isNull():
            return data
        if max(img.width(), img.height()) > max_side:
            img = img.scaled(max_side, max_side, Qt.KeepAspectRatio, Qt.SmoothTransformation)
        ba = QByteArray()
        buf = QBuffer(ba)
        buf.open(QIODevice.WriteOnly)
        img.save(buf, "JPEG", 80)
        return bytes(ba) if len(ba) < len(data) else data
    except Exception:  # noqa: BLE001
        return data


def describe_property(p):
    parts = [p["title"], KINDS[p["kind"]]]
    if p["area"]:
        parts.append(p["area"])
    if p["m2"]:
        parts.append(f"{fa_number(p['m2'])} متر")
    if p["floor"] and p["floor"] != "-":
        parts.append(f"طبقه {p['floor']}")
    if p["address"]:
        parts.append(p["address"])
    if p["price"]:
        parts.append(("رهن " if p["kind"] == "rent" else "قیمت ") + money(p["price"]))
    return "، ".join(str(x) for x in parts)


def ad_offline(p):
    lines = [f"{p['title']}", ""]
    lines.append(describe_property(p) + ".")
    lines += ["", "برای دیدن ملک و دریافت اطلاعات بیشتر با ما تماس بگیرید."]
    return "\n".join(lines)


def message_offline(client, props):
    out = [f"سلام {client['name']} عزیز، وقت شما بخیر.",
           f"با توجه به نیازتان ({CLIENT_KINDS[client['kind']]}) این موارد را پیدا کرده‌ام:"]
    for p in props:
        out.append("• " + describe_property(p))
    if not props:
        out = [out[0], "هنوز ملک کاملاً مناسبی ندارم، اما به‌محض رسیدن مورد تازه خبر می‌دهم."]
    else:
        out.append("اگر مایل باشید برای بازدید هماهنگ کنم.")
    return "\n".join(out)


_UNITS = {"میلیارد": 10**9, "میلیون": 10**6, "هزار": 10**3}


def _num(s):
    s = ascii_digits(s).replace("٫", ".").replace("،", "").replace(",", "")
    return float(s)


def parse_listing_offline(text):
    t = ascii_digits(text)
    out = {"title": "", "kind": "sale", "area": "", "m2": 0, "price": 0, "agent": "", "address": "", "floor": "", "plate": ""}
    if re.search(r"مشارکت|شریک", t):
        out["kind"] = "join"
    elif re.search(r"ساخت|بسازم|پیمان", t):
        out["kind"] = "build"
    elif re.search(r"اجاره|رهن", t):
        out["kind"] = "rent"
    m = re.search(r"([\d٫\.]+)\s*(?:متر|م\b)", t)
    if m:
        try:
            out["m2"] = _num(m.group(1))
        except ValueError:
            pass
    m = re.search(r"([\d٫\.]+)\s*(میلیارد|میلیون|هزار)", t)
    if m:
        try:
            out["price"] = int(_num(m.group(1)) * _UNITS[m.group(2)])
        except ValueError:
            pass
    m = re.search(r"(?:متری|هر\s*متر(?:\s*مربع)?)\s*[:：]?\s*([\d٫\.]+)\s*(میلیارد|میلیون|هزار)", t)
    if m and out["m2"]:  # price per metre -> total price
        try:
            out["price"] = int(_num(m.group(1)) * _UNITS[m.group(2)] * out["m2"])
        except ValueError:
            pass
    m = re.search(r"منطقه\s*(\d+)", t)
    if m:
        out["area"] = "منطقه " + fa(m.group(1))
    m = re.search(r"طبقه\s*([^\s،,.]+)", t)
    if m:
        out["floor"] = fa(m.group(1))
    m = re.search(r"پلاک(?:\s*ثبتی)?\s*([\d/]+)", t)
    if m:
        out["plate"] = fa(m.group(1))
    m = re.search(r"(?:خیابان|بلوار|میدان|کوچه|نبش)(?:(?!منطقه|طبقه|برای|پلاک|فروش|اجاره|رهن|قیمت)[^،,.\n])*", text)
    if m:
        out["address"] = m.group(0).strip()
    first = re.split(r"[،,\n.]|منطقه|طبقه|برای|پلاک|قیمت", text.strip())[0].strip()
    out["title"] = (first or text.strip())[:60]
    return out
