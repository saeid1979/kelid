"""Backup, CSV (opens in Excel) import/export and the project PDF report."""
import csv
import sqlite3
from decimal import Decimal
from pathlib import Path

try:
    from PySide6.QtCore import QMarginsF
    from PySide6.QtGui import QPdfWriter, QPageSize, QTextDocument, QFont, QPageLayout
except ImportError:  # only the PDF helpers need Qt
    pass

from .db import KINDS
from .util import ascii_digits, fa, fa_number, money, parse_int, jalali_long, now

COLS = ["عنوان", "نوع", "منطقه", "متراژ", "قیمت", "مشاور", "نشانی", "طبقه", "پلاک"]
KIND_BY_NAME = {v: k for k, v in KINDS.items()}
KIND_BY_NAME.update({"خرید": "sale"})


def backup(db_path, keep=10):
    p = Path(db_path)
    if not p.exists() or p.stat().st_size == 0:
        return None
    d = p.parent / "backups"
    d.mkdir(exist_ok=True)
    dst = d / f"kelid-{now().strftime('%Y%m%d-%H%M%S')}.db"
    src = sqlite3.connect(str(p))
    out = sqlite3.connect(str(dst))
    with out:
        src.backup(out)  # safe even while the database is in use (WAL mode)
    src.close(); out.close()
    for old in sorted(d.glob("kelid-*.db"))[:-keep]:
        old.unlink()
    return dst


def export_properties(db, path):
    rows = db.properties(include_archived=True)
    with open(path, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(COLS)
        for r in rows:
            w.writerow([r["title"], KINDS[r["kind"]], r["area"], int(r["m2"] or 0), r["price"] or 0,
                        r["agent"], r["address"], r["floor"], r["plate"]])
    return len(rows)


def import_properties(db, path):
    """Returns (added, skipped_duplicates, bad_rows)."""
    added = dup = bad = 0
    with open(path, newline="", encoding="utf-8-sig") as f:
        sample = f.read(4096)
        f.seek(0)
        delim = ";" if sample.count(";") > sample.count(",") else ("\t" if sample.count("\t") > sample.count(",") else ",")
        rd = csv.DictReader(f, delimiter=delim)
        for row in rd:
            row = {(k or "").strip(): (v or "").strip() for k, v in row.items()}
            title = row.get("عنوان", "")
            kind = KIND_BY_NAME.get(row.get("نوع", ""))
            if not title or not kind:
                bad += 1
                continue
            try:
                m2 = float(ascii_digits(row.get("متراژ", "") or "0").replace("٫", ".") or 0)
            except ValueError:
                m2 = 0
            vals = (title, kind, row.get("منطقه", ""), m2, parse_int(row.get("قیمت", "")), row.get("مشاور", ""),
                    row.get("نشانی", ""), row.get("طبقه", ""), row.get("پلاک", ""))
            if db.find_duplicates(vals[6], vals[3], vals[7], vals[8]):
                dup += 1
                continue
            db.add_property(*vals)
            added += 1
    return added, dup, bad


def project_pdf(db, path):
    p = db.project()
    pid = p["id"]
    units = db.units(pid)
    pays = db.payments(pid)
    docs = db.docs(pid)
    sold = [u for u in units if u["status"] == "sold"]
    presale = sum(Decimal(u["price"]) for u in sold)
    total = Decimal(p["total_value"]) or Decimal(1)
    n = Decimal(len(units) or 1)
    holders = {}
    for u in units:
        holders[u["holder"]] = holders.get(u["holder"], 0) + 1
    st = {"sold": "فروخته", "reserved": "رزرو", "free": "آزاد"}
    ps = {1: "پرداخت‌شده", 0: "معوق", 2: "در آینده"}

    def table(head, rows):
        h = "".join(f"<th style='background:#EEF1F3;padding:6px;border:1px solid #DCE3E8'>{x}</th>" for x in head)
        b = "".join("<tr>" + "".join(f"<td style='padding:6px;border:1px solid #DCE3E8'>{c}</td>" for c in r) + "</tr>" for r in rows)
        return f"<table width='100%' cellspacing='0'><tr>{h}</tr>{b}</table>"

    html = f"""<html><body dir='rtl' style='font-family:Vazirmatn; color:#14212B'>
<h1 style='color:#0B6B63'>گزارش پروژه: {p['name']}</h1>
<p style='color:#5B6B78'>{p['area']} · {fa(p['floors'])} طبقه · تاریخ گزارش: {jalali_long(now())}</p>
<h3>خلاصه</h3>
{table(['پیشرفت فیزیکی', 'واحد فروخته‌شده', 'جمع پیش‌فروش', 'درصد از ارزش پروژه'],
       [[fa(p['progress']) + '٪', f"{fa(len(sold))} از {fa(len(units))}", money(int(presale)), fa(round(presale * 100 / total)) + '٪']])}
<h3>مراحل ساخت</h3>
{table(['مرحله', 'وضعیت'], [[x['name'], x['note']] for x in db.phases(pid)])}
<h3>واحدها</h3>
{table(['واحد', 'طبقه', 'متراژ', 'وضعیت', 'قیمت', 'شریک'],
       [[u['code'], fa(u['floor']), fa_number(u['m2']), st[u['status']], money(u['price']), u['holder']] for u in units])}
<h3>برنامهٔ پرداخت</h3>
{table(['قسط', 'مبلغ', 'وضعیت'], [[x['label'], money(x['amount']), ps[x['state']]] for x in pays])}
<h3>سهم شرکا</h3>
{table(['شریک', 'تعداد واحد', 'سهم'], [[h, fa(c), fa((Decimal(c) * 100 / n).quantize(Decimal('0.1')))+'٪'] for h, c in holders.items()])}
<h3>مدارک</h3>
{table(['مدرک', 'وضعیت', 'توضیح'], [[d['title'], 'تکمیل' if d['ok'] else 'در انتظار', d['note'] or ''] for d in docs])}
</body></html>"""
    w = QPdfWriter(str(path))
    w.setPageSize(QPageSize(QPageSize.A4))
    w.setPageMargins(QMarginsF(14, 14, 14, 14), QPageLayout.Millimeter)
    doc = QTextDocument()
    doc.setDefaultFont(QFont("Vazirmatn", 10))
    doc.setHtml(html)
    doc.print_(w)


def pdf_text(path):
    try:
        from pypdf import PdfReader
    except ImportError:
        raise RuntimeError("برای خواندن PDF بسته pypdf لازم است: pip install pypdf")
    r = PdfReader(str(path))
    return "\n".join((pg.extract_text() or "") for pg in r.pages[:5])
