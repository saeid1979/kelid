"""Monthly report with charts, and contract drafts, written as PDF."""
import base64
from datetime import datetime

from PySide6.QtCore import QMarginsF, QRectF, Qt, QUrl, QBuffer, QIODevice
from PySide6.QtGui import QPdfWriter, QPageSize, QTextDocument, QFont, QPageLayout, QImage, QPainter, QColor, QPen

from .db import KINDS, STAGES
from .util import fa, money, jalali_long, now, ago, days_since

TEAL, INK, MUTED, LINE = "#0B6B63", "#14212B", "#5B6B78", "#DCE3E8"


def month_stats(db, days=30):
    since = ago(days)
    n = now()
    deals = db.q("SELECT * FROM deals")
    contracts = [d for d in deals if d["stage"] == 3 and (d["stage_since"] or "") >= since]
    fus = db.followups()
    return {
        "props": db.one("SELECT COUNT(*) c FROM properties WHERE created_at>=?", since)["c"],
        "clients": db.one("SELECT COUNT(*) c FROM clients WHERE created>=?", since)["c"],
        "deals": sum(1 for d in deals if (d["stage_since"] or "") >= since),
        "contracts": len(contracts),
        "contract_value": sum(d["value"] or 0 for d in contracts),
        "fu_done": sum(1 for f in fus if f["done"] and f["due"] >= since),
        "fu_late": sum(1 for f in fus if not f["done"] and datetime.fromisoformat(f["due"]) < n),
    }


# ---------- charts (drawn with QPainter, embedded as images) ----------
def bar_chart(labels, values, fmt=str, color=TEAL, w=760, h=320):
    img = QImage(w, h, QImage.Format_ARGB32)
    img.fill(QColor("white"))
    p = QPainter(img)
    p.setRenderHint(QPainter.Antialiasing)
    f = QFont("Vazirmatn", 10)
    p.setFont(f)
    top, bottom, left, right = 26, 44, 20, 20
    vmax = max(values + [1])
    n = max(len(values), 1)
    slot = (w - left - right) / n
    bw = min(slot * 0.58, 90)
    ph = h - top - bottom
    p.setPen(QPen(QColor(LINE), 1))
    p.drawLine(left, h - bottom, w - right, h - bottom)
    for i, (lb, v) in enumerate(zip(labels, values)):
        x = left + slot * i + (slot - bw) / 2
        bh = ph * v / vmax
        p.setPen(Qt.NoPen)
        p.setBrush(QColor(color))
        p.drawRoundedRect(QRectF(x, h - bottom - bh, bw, bh), 5, 5)
        p.setPen(QColor(INK))
        p.drawText(QRectF(x - 30, h - bottom - bh - 22, bw + 60, 20), Qt.AlignCenter, fmt(v))
        p.setPen(QColor(MUTED))
        p.drawText(QRectF(left + slot * i, h - bottom + 6, slot, 30), Qt.AlignCenter | Qt.TextWordWrap, lb)
    p.end()
    return img


def _res(doc, name, img):
    doc.addResource(QTextDocument.ImageResource, QUrl(name), img)
    return f"<img src='{name}' width='430'/>"


def _table(head, rows):
    h = "".join(f"<th style='background:#EEF1F3;padding:6px;border:1px solid {LINE}'>{x}</th>" for x in head)
    b = "".join("<tr>" + "".join(f"<td style='padding:6px;border:1px solid {LINE}'>{c}</td>" for c in r) + "</tr>" for r in rows)
    return f"<table width='100%' cellspacing='0'><tr>{h}</tr>{b}</table>"


def _write(doc, path):
    w = QPdfWriter(str(path))
    w.setPageSize(QPageSize(QPageSize.A4))
    w.setPageMargins(QMarginsF(16, 16, 16, 16), QPageLayout.Millimeter)
    doc.print_(w)


def report_pdf(db, path, days=30):
    m = month_stats(db, days)
    st = db.stats()
    doc = QTextDocument()
    doc.setDefaultFont(QFont("Vazirmatn", 10))
    com = st["commissions"][-6:]
    c1 = _res(doc, "c1", bar_chart([a for a, _ in com], [b for _, b in com], lambda v: fa(round(v / 1e6)) + " م")) if com else ""
    c2 = _res(doc, "c2", bar_chart(list(STAGES), st["funnel"], lambda v: fa(v), "#2E7D9A"))
    kinds = {k: db.one("SELECT COUNT(*) c FROM properties WHERE status='active' AND kind=?", k)["c"] for k in KINDS}
    c3 = _res(doc, "c3", bar_chart(list(KINDS.values()), list(kinds.values()), lambda v: fa(v), "#C98A1B"))
    kpi = _table(["ملک تازه", "مشتری تازه", "معامله‌های دارای حرکت", "به قرارداد رسیده", "ارزش قراردادها"],
                 [[fa(m["props"]), fa(m["clients"]), fa(m["deals"]), fa(m["contracts"]), money(m["contract_value"])]])
    agents = {}
    for d in db.deals():
        a = d["agent"] or "—"
        r = agents.setdefault(a, [0, 0, 0])
        r[0] += 1
        if d["stage"] == 3:
            r[1] += 1; r[2] += d["value"] or 0
    ag = _table(["مشاور", "معامله", "قرارداد", "ارزش قرارداد"],
                [[a, fa(r[0]), fa(r[1]), money(r[2])] for a, r in sorted(agents.items(), key=lambda x: -x[1][2])]) if agents else ""
    al = db.alerts()[:12]
    alt = _table(["هشدار", "توضیح"], [[a[1], a[2]] for a in al]) if al else "<p>هشداری وجود ندارد 🎉</p>"
    html = f"""<html><body dir='rtl' style='font-family:Vazirmatn; color:{INK}'>
<h1 style='color:{TEAL}'>گزارش {fa(days)} روز اخیر</h1>
<p style='color:{MUTED}'>تاریخ گزارش: {jalali_long(now())} · پیگیری انجام‌شده: {fa(m['fu_done'])} · عقب‌افتاده: {fa(m['fu_late'])}</p>
<h3>خلاصه</h3>{kpi}
<h3>کمیسیون ماه‌های اخیر (میلیون تومان)</h3>{c1}
<h3>قیف معامله‌ها (تعداد در هر مرحله یا بالاتر)</h3>{c2}
<h3>ملک‌های فعال بر اساس نوع</h3>{c3}
<h3>عملکرد مشاوران</h3>{ag}
<h3>هشدارها</h3>{alt}
</body></html>"""
    doc.setHtml(html)
    _write(doc, path)


# ---------- contracts ----------
BL = "........................"


def contract_pdf(db, deal_id, path):
    d = db.one("SELECT * FROM deals WHERE id=?", deal_id)
    if not d:
        raise ValueError("معامله پیدا نشد")
    c = db.one("SELECT * FROM clients WHERE id=?", d["client_id"]) if d["client_id"] else None
    p = db.one("SELECT * FROM properties WHERE id=?", d["property_id"]) if d["property_id"] else None
    buyer = (c["name"] if c else d["client"]) or BL
    phone = (c["phone"] if c else "") or BL
    addr = (p["address"] if p else "") or BL
    m2 = fa(int(p["m2"])) if p and p["m2"] else BL
    plate = (p["plate"] if p else "") or BL
    floor = (p["floor"] if p else "") or BL
    value = money(d["value"]) if d["value"] else BL
    kind = d["kind"]
    titles = {"sale": "مبایعه‌نامه ملک", "rent": "قرارداد اجاره (رهن و اجاره)", "build": "قرارداد ساخت", "join": "قرارداد مشارکت در ساخت"}
    t0 = jalali_long(now())
    if kind == "sale":
        party1, party2 = "فروشنده", "خریدار"
        body = f"""
<h3>ماده ۱ — موضوع قرارداد</h3>
<p>فروش یک واحد ملک به متراژ {m2} متر مربع، طبقهٔ {floor}، به نشانی «{addr}»، پلاک ثبتی {plate}، با کلیهٔ متعلقات و حقوق ارتفاقی آن.</p>
<h3>ماده ۲ — ثمن و نحوهٔ پرداخت</h3>
<p>ثمن معامله مبلغ <b>{value}</b> (به حروف: {BL}) است. مبلغ {BL} هنگام امضای این قرارداد به عنوان بیعانه و باقی‌مانده تا تاریخ {BL} هنگام تنظیم سند رسمی پرداخت می‌شود.</p>
<h3>ماده ۳ — تحویل و انتقال سند</h3>
<p>فروشنده متعهد است ملک را تا تاریخ {BL} تخلیه و تحویل دهد و سند رسمی را در تاریخ {BL} در دفترخانهٔ شمارهٔ {BL} به نام خریدار منتقل کند.</p>
<h3>ماده ۴ — تعهدات فروشنده</h3>
<p>فروشنده اقرار می‌کند ملک مورد معامله ملک او و فاقد رهن، بازداشت و هرگونه معارض است و بدهی‌های ملک (آب، برق، گاز، شارژ) تا زمان تحویل بر عهدهٔ اوست.</p>
<h3>ماده ۵ — خسارت عدم ایفای تعهد</h3>
<p>در صورت انصراف خریدار، بیعانه به فروشنده تعلق می‌گیرد و در صورت انصراف یا عدم انتقال سند توسط فروشنده، معادل {BL} به خریدار پرداخت می‌شود.</p>"""
    elif kind == "rent":
        party1, party2 = "مؤجر", "مستأجر"
        body = f"""
<h3>ماده ۱ — موضوع قرارداد</h3>
<p>اجارهٔ یک واحد ملک به متراژ {m2} متر مربع، طبقهٔ {floor}، به نشانی «{addr}»، پلاک ثبتی {plate}، برای استفادهٔ مسکونی.</p>
<h3>ماده ۲ — مدت</h3>
<p>مدت اجاره {BL} ماه از تاریخ {BL} تا {BL} است.</p>
<h3>ماده ۳ — رهن و اجاره‌بها</h3>
<p>مبلغ رهن: <b>{value}</b>. اجاره‌بهای ماهانه: {BL} تومان که هر ماه تا روز {BL} پرداخت می‌شود.</p>
<h3>ماده ۴ — تعهدات</h3>
<p>مستأجر ملک را به صورت سالم نگه می‌دارد و بدون اجازهٔ کتبی مؤجر به دیگری واگذار نمی‌کند. قبوض مصرفی در مدت اجاره با مستأجر است. مؤجر در پایان مدت، پس از تحویل ملک، رهن را بازمی‌گرداند.</p>
<h3>ماده ۵ — فسخ و تمدید</h3>
<p>تمدید یا فسخ زودتر از موعد با توافق کتبی طرفین انجام می‌شود.</p>"""
    else:
        party1, party2 = "مالک / سازنده", "طرف دوم"
        body = f"""
<h3>ماده ۱ — موضوع</h3>
<p>{titles[kind]} برای ملک به نشانی «{addr}» به متراژ {m2} متر مربع، پلاک ثبتی {plate}.</p>
<h3>ماده ۲ — ارزش و سهم طرفین</h3>
<p>ارزش مورد توافق: <b>{value}</b>. سهم مالک: {BL} و سهم سازنده/شریک: {BL}.</p>
<h3>ماده ۳ — زمان‌بندی</h3>
<p>شروع کار: {BL} — مدت اجرا: {BL} ماه — تحویل: {BL}.</p>
<h3>ماده ۴ — تعهدات و خسارت تأخیر</h3>
<p>تعهدات هر طرف و میزان خسارت تأخیر: {BL}.</p>"""
    html = f"""<html><body dir='rtl' style='font-family:Vazirmatn; color:{INK}; line-height:160%'>
<h1 style='color:{TEAL}; text-align:center'>{titles[kind]}</h1>
<p style='text-align:center; color:{MUTED}'>پیش‌نویس · تاریخ تنظیم: {t0} · شمارهٔ معامله: {fa(d['id'])}</p>
<h3>مشخصات طرفین</h3>
{_table([party1, party2], [[f"نام: {BL}<br>کد ملی: {BL}<br>تلفن: {BL}<br>نشانی: {BL}", f"نام: {buyer}<br>کد ملی: {BL}<br>تلفن: {phone}<br>نشانی: {BL}"]])}
{body}
<h3>ماده آخر — حل اختلاف</h3>
<p>اختلافات ابتدا از طریق توافق و در صورت عدم حصول نتیجه از طریق مراجع قضایی صالح حل می‌شود. این قرارداد در دو نسخه با اعتبار یکسان تنظیم شده است.</p>
<p>مشاور املاک: {d['agent'] or BL}</p>
<br>
{_table([party1, party2, 'مشاور املاک'], [['<br><br>امضا و اثر انگشت', '<br><br>امضا و اثر انگشت', '<br><br>امضا و مهر']])}
<p style='color:{MUTED}; font-size:9pt'>این متن یک پیش‌نویس راهنما برای تنظیم سریع است و جایگزین مشاورهٔ حقوقی نیست. پیش از امضا، مفاد آن را با وکیل یا دفتر اسناد رسمی/املاک بررسی کنید و جاهای خالی را کامل نمایید.</p>
</body></html>"""
    doc = QTextDocument()
    doc.setDefaultFont(QFont("Vazirmatn", 11))
    doc.setHtml(html)
    _write(doc, path)


# ---------- property card ----------
def property_card_pdf(db, pid, path):
    """One-page presentation of a property with photos, for sending to customers."""
    p = db.one("SELECT * FROM properties WHERE id=?", pid)
    if not p:
        raise ValueError("ملک پیدا نشد")
    doc = QTextDocument()
    doc.setDefaultFont(QFont("Vazirmatn", 10))
    photos = []
    for f in db.pfiles(pid):
        if f["kind"] == "image":
            img = QImage(f["path"])
            if not img.isNull():
                photos.append(img.scaledToWidth(900, Qt.SmoothTransformation) if img.width() > 900 else img)
    imgs = ""
    if photos:
        doc.addResource(QTextDocument.ImageResource, QUrl("main"), photos[0])
        imgs = "<p align='center'><img src='main' width='440'/></p>"
        small = ""
        for i, im in enumerate(photos[1:4], 1):
            doc.addResource(QTextDocument.ImageResource, QUrl(f"s{i}"), im)
            small += f"<td align='center'><img src='s{i}' width='135'/></td>"
        if small:
            imgs += f"<table width='100%'><tr>{small}</tr></table>"
    agency = db.get("agency_name") or "بنگاه املاک"
    aphone = db.get("agency_phone") or ""
    rows = [["نوع", KINDS[p["kind"]]], ["متراژ", fa(int(p["m2"] or 0)) + " متر"], ["قیمت یا ارزش", money(p["price"])]]
    for lab, v in (("منطقه", p["area"]), ("طبقه", p["floor"]), ("نشانی", p["address"])):
        if v:
            rows.append([lab, v])
    spec = "".join(f"<tr><td style='padding:7px;border-bottom:1px solid {LINE};color:{MUTED}' width='30%'>{a}</td>"
                   f"<td style='padding:7px;border-bottom:1px solid {LINE}'><b>{b}</b></td></tr>" for a, b in rows)
    contact = " · ".join(x for x in (p["agent"] and f"مشاور: {p['agent']}", aphone and f"تلفن: {aphone}") if x)
    html = f"""<html><body dir='rtl' style='font-family:Vazirmatn; color:{INK}'>
<table width='100%'><tr><td style='background:{TEAL};color:white;padding:12px'><span style='font-size:16pt'><b>{agency}</b></span></td></tr></table>
<h1 style='color:{TEAL}'>{p['title']}</h1>
{imgs}
<table width='100%' cellspacing='0' style='margin-top:10px'>{spec}</table>
<p style='color:{MUTED};margin-top:14px'>{contact}</p>
<p style='color:{MUTED};font-size:8pt'>تاریخ: {jalali_long(now())} · کد ملک {fa(p['id'])}</p>
</body></html>"""
    doc.setHtml(html)
    _write(doc, path)
