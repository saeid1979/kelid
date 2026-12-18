"""SQLite storage. Money is stored as whole tomans (integers) so there is never a float rounding error."""
import sqlite3
from pathlib import Path
from datetime import datetime, timedelta
from .util import ago, now, normalize_text, days_since

KINDS = {"sale": "فروش", "rent": "اجاره", "build": "ساخت", "join": "مشارکت"}
CLIENT_KINDS = {"sale": "خرید", "rent": "اجاره (مستأجر)", "build": "ساخت", "join": "مشارکت"}  # what a client wants
STAGES = ["سرنخ جدید", "بازدید", "مذاکره", "قرارداد"]
STALE_LISTING_DAYS = 14
STUCK_DEAL_DAYS = 7

SCHEMA = """
CREATE TABLE IF NOT EXISTS properties(
  id INTEGER PRIMARY KEY, title TEXT NOT NULL, kind TEXT NOT NULL, area TEXT, m2 REAL, price INTEGER,
  agent TEXT, address TEXT, floor TEXT, plate TEXT, status TEXT DEFAULT 'active',
  created_at TEXT, updated_at TEXT, dup_key TEXT);
CREATE TABLE IF NOT EXISTS property_files(
  id INTEGER PRIMARY KEY, property_id INTEGER, name TEXT, path TEXT, kind TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS deals(
  id INTEGER PRIMARY KEY, title TEXT NOT NULL, kind TEXT NOT NULL, stage INTEGER DEFAULT 0, value INTEGER,
  client TEXT, agent TEXT, stage_since TEXT);
CREATE TABLE IF NOT EXISTS projects(
  id INTEGER PRIMARY KEY, name TEXT, kind TEXT, area TEXT, floors INTEGER, progress INTEGER, total_value INTEGER);
CREATE TABLE IF NOT EXISTS phases(id INTEGER PRIMARY KEY, project_id INTEGER, ord INTEGER, name TEXT, note TEXT, state INTEGER);
CREATE TABLE IF NOT EXISTS units(
  id INTEGER PRIMARY KEY, project_id INTEGER, code TEXT, floor INTEGER, m2 REAL, status TEXT, price INTEGER, holder TEXT);
CREATE TABLE IF NOT EXISTS payments(id INTEGER PRIMARY KEY, project_id INTEGER, label TEXT, amount INTEGER, state INTEGER);
CREATE TABLE IF NOT EXISTS docs(id INTEGER PRIMARY KEY, project_id INTEGER, title TEXT, ok INTEGER, note TEXT);
CREATE TABLE IF NOT EXISTS commissions(ym TEXT PRIMARY KEY, label TEXT, amount INTEGER);
CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS clients(id INTEGER PRIMARY KEY, name TEXT, phone TEXT, kind TEXT, budget INTEGER, note TEXT, created TEXT);
CREATE TABLE IF NOT EXISTS followups(id INTEGER PRIMARY KEY, client_id INTEGER, text TEXT, due TEXT, done INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS visits(id INTEGER PRIMARY KEY, property_id INTEGER, client_id INTEGER, at TEXT, note TEXT, agent TEXT, done INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS pub_links(token TEXT PRIMARY KEY, property_id INTEGER, created TEXT);
CREATE TABLE IF NOT EXISTS price_hist(id INTEGER PRIMARY KEY, property_id INTEGER, price INTEGER, at TEXT);
CREATE TABLE IF NOT EXISTS deal_steps(id INTEGER PRIMARY KEY, deal_id INTEGER, ord INTEGER, label TEXT, done INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS dues(id INTEGER PRIMARY KEY, kind TEXT, title TEXT, amount INTEGER, due TEXT, done INTEGER DEFAULT 0, agent TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS expenses(id INTEGER PRIMARY KEY, day TEXT, cat TEXT, amount INTEGER, note TEXT, user TEXT);
CREATE TABLE IF NOT EXISTS templates(id INTEGER PRIMARY KEY, name TEXT, body TEXT);
CREATE TABLE IF NOT EXISTS deal_pay(id INTEGER PRIMARY KEY, deal_id INTEGER, side TEXT, label TEXT, amount INTEGER, due TEXT DEFAULT '', paid INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS deal_docs(id INTEGER PRIMARY KEY, deal_id INTEGER, name TEXT, path TEXT, created TEXT);
CREATE TABLE IF NOT EXISTS tasks(id INTEGER PRIMARY KEY, title TEXT, assignee TEXT, by TEXT, due TEXT DEFAULT '', done INTEGER DEFAULT 0, note TEXT DEFAULT '', created TEXT);
CREATE TABLE IF NOT EXISTS history(id INTEGER PRIMARY KEY, at TEXT, user TEXT, tbl TEXT, rid INTEGER, op TEXT, data TEXT);
CREATE TABLE IF NOT EXISTS push_q(id INTEGER PRIMARY KEY, at TEXT, agent TEXT DEFAULT '', title TEXT, body TEXT, app INTEGER DEFAULT 0, tg INTEGER DEFAULT 0, own INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS map_cache(key TEXT PRIMARY KEY, data TEXT, at TEXT);
CREATE TABLE IF NOT EXISTS cpages(token TEXT PRIMARY KEY, client_id INTEGER, created TEXT);
CREATE TABLE IF NOT EXISTS cp_items(id INTEGER PRIMARY KEY, token TEXT, property_id INTEGER, vote INTEGER DEFAULT 0, visit_at TEXT DEFAULT '', visit_id INTEGER DEFAULT 0, seen INTEGER DEFAULT 1, at TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS deal_tok(token TEXT PRIMARY KEY, deal_id INTEGER, created TEXT);
CREATE TABLE IF NOT EXISTS match_skip(client_id INTEGER, property_id INTEGER, PRIMARY KEY(client_id, property_id));
CREATE TABLE IF NOT EXISTS notes(id INTEGER PRIMARY KEY, ref TEXT, user TEXT, text TEXT, at TEXT);
CREATE TABLE IF NOT EXISTS link_views(id INTEGER PRIMARY KEY, kind TEXT, token TEXT, h TEXT, at TEXT);
CREATE INDEX IF NOT EXISTS ix_link_views ON link_views(kind, token);
CREATE TABLE IF NOT EXISTS owner_tok(token TEXT PRIMARY KEY, property_id INTEGER, created TEXT);
"""


def default_path() -> Path:
    d = Path.home() / ".kelid"
    d.mkdir(exist_ok=True)
    return d / "kelid.db"


class DB:
    def __init__(self, path=None, seed=True):
        self.path = str(path or default_path())
        self.con = sqlite3.connect(self.path, timeout=15)
        self.con.execute("PRAGMA journal_mode=WAL")
        self.con.row_factory = sqlite3.Row
        self.con.executescript(SCHEMA)
        self._migrate_deals()
        self._migrate_cols()
        if not seed:
            self.put("seeded", 1)
            self.put("seeded_clients", 1)
        if not self.get("seeded"):
            self.seed()
            self._migrate_deals()
        if not self.get("seeded_clients"):
            self.seed_clients()

    def _migrate_cols(self):
        cols = {r[1] for r in self.con.execute("PRAGMA table_info(clients)")}
        if "agent" not in cols:
            self.con.execute("ALTER TABLE clients ADD COLUMN agent TEXT DEFAULT ''")
        for col, typ in (("ref_by", "TEXT DEFAULT ''"), ("blocked", "INTEGER DEFAULT 0"), ("block_note", "TEXT DEFAULT ''"), ("birthday", "TEXT DEFAULT ''"), ("src", "TEXT DEFAULT ''")):
            if col not in cols:
                self.con.execute(f"ALTER TABLE clients ADD COLUMN {col} {typ}")
        pc = {r[1] for r in self.con.execute("PRAGMA table_info(properties)")}
        for col, typ in (("public", "INTEGER DEFAULT 0"), ("tags", "TEXT DEFAULT ''"), ("expires", "TEXT DEFAULT ''"), ("owner_name", "TEXT DEFAULT ''"), ("owner_phone", "TEXT DEFAULT ''"), ("lat", "REAL"), ("lng", "REAL")):
            if col not in pc:
                self.con.execute(f"ALTER TABLE properties ADD COLUMN {col} {typ}")
        for tbl, col, typ in (("visits", "result", "TEXT DEFAULT ''"), ("visits", "feedback", "TEXT DEFAULT ''"), ("deals", "agent2", "TEXT DEFAULT ''"), ("deals", "split2", "INTEGER DEFAULT 0")):
            if col not in {r[1] for r in self.con.execute(f"PRAGMA table_info({tbl})")}:
                self.con.execute(f"ALTER TABLE {tbl} ADD COLUMN {col} {typ}")
        self.con.commit()

    # ---- generic ----
    def q(self, sql, *a):
        return self.con.execute(sql, a).fetchall()

    def one(self, sql, *a):
        return self.con.execute(sql, a).fetchone()

    def x(self, sql, *a):
        cur = self.con.execute(sql, a)
        self.con.commit()
        return cur.lastrowid

    def get(self, k, default=None):
        r = self.one("SELECT v FROM settings WHERE k=?", k)
        return r["v"] if r else default

    def put(self, k, v):
        self.x("INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", k, str(v))

    # ---- property files (photos, documents) ----
    def pfiles(self, pid):
        return self.q("SELECT * FROM property_files WHERE property_id=? ORDER BY id", pid)

    def pfile_count(self, pid):
        return self.one("SELECT COUNT(*) c FROM property_files WHERE property_id=? AND kind='image'", pid)["c"]

    def add_pfile(self, pid, name, path, kind):
        return self.x("INSERT INTO property_files(property_id,name,path,kind,created_at) VALUES(?,?,?,?,?)",
                      pid, name, str(path), kind, now().isoformat())

    def del_pfile(self, fid):
        r = self.one("SELECT * FROM property_files WHERE id=?", fid)
        if r:
            try:
                Path(r["path"]).unlink()
            except OSError:
                pass
            self.x("DELETE FROM property_files WHERE id=?", fid)

    # ---- properties ----
    @staticmethod
    def dup_key(address, m2, floor, plate):
        return "|".join([normalize_text(address), str(int(round(float(m2 or 0)))), normalize_text(floor), normalize_text(plate)])

    def find_duplicates(self, address, m2, floor, plate, exclude_id=None):
        key = self.dup_key(address, m2, floor, plate)
        plate_n = normalize_text(plate)
        out = []
        for r in self.q("SELECT * FROM properties WHERE status='active'"):
            if r["id"] == exclude_id:
                continue
            same_plate = plate_n and normalize_text(r["plate"]) == plate_n
            if r["dup_key"] == key or same_plate:
                out.append(r)
        return out

    def add_property(self, title, kind, area, m2, price, agent, address, floor, plate):
        t = now().isoformat()
        return self.x(
            "INSERT INTO properties(title,kind,area,m2,price,agent,address,floor,plate,created_at,updated_at,dup_key)"
            " VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
            title, kind, area, m2, price, agent, address, floor, plate, t, t, self.dup_key(address, m2, floor, plate))

    def confirm_property(self, pid):
        self.x("UPDATE properties SET updated_at=? WHERE id=?", now().isoformat(), pid)

    def set_property_status(self, pid, status):
        self.x("UPDATE properties SET status=?, updated_at=? WHERE id=?", status, now().isoformat(), pid)

    def properties(self, text="", kind="", include_archived=False):
        rows = self.q("SELECT * FROM properties ORDER BY updated_at DESC")
        text_n = normalize_text(text)
        out = []
        for r in rows:
            if not include_archived and r["status"] != "active":
                continue
            if kind and r["kind"] != kind:
                continue
            hay = normalize_text(" ".join(str(r[k] or "") for k in ("title", "area", "agent", "address", "plate")))
            if text_n and text_n not in hay:
                continue
            out.append(r)
        return out

    # ---- deals ----
    def deals(self):
        return self.q("SELECT * FROM deals ORDER BY stage, id")

    def _migrate_deals(self):
        cols = [r["name"] for r in self.q("PRAGMA table_info(deals)")]
        for c in ("client_id", "property_id"):
            if c not in cols:
                self.x(f"ALTER TABLE deals ADD COLUMN {c} INTEGER")
        for r in self.q("SELECT id,kind,client FROM deals WHERE client_id IS NULL AND client IS NOT NULL AND client<>''"):
            self.x("UPDATE deals SET client_id=? WHERE id=?", self.get_or_create_client(r["client"], r["kind"]), r["id"])

    def get_or_create_client(self, name, kind="sale"):
        name = (name or "").strip()
        if not name:
            return None
        r = self.one("SELECT id FROM clients WHERE name=?", name)
        if r:
            return r["id"]
        return self.add_client(name, "", kind, 0, "")

    def deals_of_client(self, cid):
        return self.q("SELECT * FROM deals WHERE client_id=? ORDER BY stage DESC, id DESC", cid)

    def add_deal(self, title, kind, value, client, agent, property_id=None):
        return self.x("INSERT INTO deals(title,kind,stage,value,client,agent,stage_since,client_id,property_id) VALUES(?,?,0,?,?,?,?,?,?)",
                      title, kind, value, client, agent, now().isoformat(), self.get_or_create_client(client, kind), property_id)

    def move_deal(self, did, stage):
        cur = self.one("SELECT stage FROM deals WHERE id=?", did)
        if cur and cur["stage"] != stage:
            self.x("UPDATE deals SET stage=?, stage_since=? WHERE id=?", stage, now().isoformat(), did)

    def add_project(self, name, area, floors, total_value, kind="join"):
        pid = self.x("INSERT INTO projects(name,kind,area,floors,progress,total_value) VALUES(?,?,?,?,0,?)",
                     name, kind, area, floors, total_value)
        for i, n in enumerate(["خاک‌برداری", "اسکلت", "سفت‌کاری", "نازک‌کاری", "تحویل"]):
            self.x("INSERT INTO phases(project_id,ord,name,note,state) VALUES(?,?,?,?,0)", pid, i, n, "")
        return pid

    # ---- clients ----
    def clients(self, text=""):
        rows = self.q("SELECT * FROM clients ORDER BY id DESC")
        t = normalize_text(text)
        return [r for r in rows if not t or t in normalize_text(r["name"] + " " + (r["phone"] or "") + " " + (r["note"] or ""))]

    def add_client(self, name, phone, kind, budget, note):
        return self.x("INSERT INTO clients(name,phone,kind,budget,note,created) VALUES(?,?,?,?,?,?)",
                      name, phone, kind, budget, note, now().isoformat())

    def followups(self, client_id=None, include_done=True):
        sql = "SELECT f.*, c.name AS client FROM followups f JOIN clients c ON c.id=f.client_id"
        cond, args = [], []
        if client_id:
            cond.append("f.client_id=?"); args.append(client_id)
        if not include_done:
            cond.append("f.done=0")
        if cond:
            sql += " WHERE " + " AND ".join(cond)
        return self.q(sql + " ORDER BY f.done, f.due", *args)

    def add_followup(self, client_id, text, in_days):
        return self.x("INSERT INTO followups(client_id,text,due,done) VALUES(?,?,?,0)", client_id, text,
                      (now() + timedelta(days=in_days)).isoformat())

    def toggle_followup(self, fid):
        self.x("UPDATE followups SET done=1-done WHERE id=?", fid)

    def seed_clients(self):
        B = 10**9
        data = [("حسین مرادی", "۰۹۱۲۰۰۰۱۲۳۴", "sale", 15 * B, "آپارتمان ۱۰۰ تا ۱۲۰ متر، حوالی بلوار نخل"),
                ("لیلا مرادی", "۰۹۳۵۰۰۰۵۶۷۸", "rent", 400 * 10**6, "رهن کامل، نزدیک مترو"),
                ("شرکت آرمان", "۰۲۱۸۸۰۰۱۱۲۲", "join", 180 * B, "شریک ساخت؛ زمین ۴۵۰ متری")]
        for n, ph, k, b, note in data:
            c = self.get_or_create_client(n, k)
            self.x("UPDATE clients SET phone=?, kind=?, budget=?, note=? WHERE id=?", ph, k, b, note, c)
            self.add_followup(c, "تماس برای هماهنگی بازدید", -2)
            self.add_followup(c, "ارسال فایل ملک‌های مناسب", 3)
        self.put("seeded_clients", 1)

    # ---- dashboard numbers ----
    def stats(self):
        s = {}
        s["active"] = self.one("SELECT COUNT(*) c FROM properties WHERE status='active'")["c"]
        week = ago(7)
        s["new_week"] = self.one("SELECT COUNT(*) c FROM properties WHERE created_at>=?", week)["c"]
        s["contracts"] = self.one("SELECT COUNT(*) c FROM deals WHERE stage=3")["c"]
        s["viewings"] = self.one("SELECT COUNT(*) c FROM deals WHERE stage=1")["c"]
        com = self.q("SELECT * FROM commissions ORDER BY ym")
        s["commissions"] = [(r["label"], r["amount"]) for r in com]
        s["commission_now"] = com[-1]["amount"] if com else 0
        s["commission_target"] = int(self.get("commission_target", 900_000_000))
        s["funnel"] = [self.one("SELECT COUNT(*) c FROM deals WHERE stage>=?", i)["c"] for i in range(4)]
        return s

    def alerts(self):
        out = []
        for r in self.q("SELECT * FROM properties WHERE status='active'"):
            d = days_since(r["updated_at"])
            if d > STALE_LISTING_DAYS:
                out.append(("warn", f"آگهی «{r['title']}» {d} روز به‌روز نشده", "قیمت و وضعیت را تأیید کنید"))
        for r in self.q("SELECT * FROM deals WHERE stage<3"):
            d = days_since(r["stage_since"])
            if d > STUCK_DEAL_DAYS:
                out.append(("warn", f"معامله «{r['title']}» {d} روز در «{STAGES[r['stage']]}» مانده", r["client"] or ""))
        for r in self.followups(include_done=False):
            if datetime.fromisoformat(r["due"]) < now():
                out.append(("warn", f"پیگیری عقب‌افتاده: {r['text']}", r["client"]))
        for r in self.q("SELECT * FROM payments WHERE state=0"):
            out.append(("bad", f"پرداخت معوق: {r['label']}", "پروژه نیلوفر"))
        for r in self.q("SELECT * FROM docs WHERE ok=0"):
            out.append(("warn", f"مدرک در انتظار: {r['title']}", r["note"] or ""))
        return out

    # ---- project ----
    def project(self):
        return self.one("SELECT * FROM projects ORDER BY id LIMIT 1")

    def phases(self, pid):
        return self.q("SELECT * FROM phases WHERE project_id=? ORDER BY ord", pid)

    def units(self, pid):
        return self.q("SELECT * FROM units WHERE project_id=? ORDER BY id", pid)

    def cycle_unit(self, uid):
        order = ["free", "reserved", "sold"]
        r = self.one("SELECT status FROM units WHERE id=?", uid)
        self.x("UPDATE units SET status=? WHERE id=?", order[(order.index(r["status"]) + 1) % 3], uid)

    def payments(self, pid):
        return self.q("SELECT * FROM payments WHERE project_id=? ORDER BY id", pid)

    def cycle_payment(self, pid_):
        r = self.one("SELECT state FROM payments WHERE id=?", pid_)
        self.x("UPDATE payments SET state=? WHERE id=?", {1: 0, 0: 2, 2: 1}[r["state"]], pid_)

    def docs(self, pid):
        return self.q("SELECT * FROM docs WHERE project_id=? ORDER BY id", pid)

    def toggle_doc(self, did):
        self.x("UPDATE docs SET ok=1-ok WHERE id=?", did)

    def set_progress(self, pid, value):
        self.x("UPDATE projects SET progress=? WHERE id=?", max(0, min(100, int(value))), pid)

    # ---- sample data ----
    def seed(self):
        B = 10**9
        M = 10**6
        props = [
            ("آپارتمان ۱۲۰ متری، بلوار نخل", "sale", "منطقه ۳", 120, int(14.2 * B), "علی کریمی", "بلوار نخل، کوچه ۴", "۴", "۱۲۱۵/۳۲", 2),
            ("واحد دوخوابه، خیابان بهار", "rent", "منطقه ۵", 84, 200 * M, "سارا نوری", "خیابان بهار، پلاک ۱۲", "۲", "۲۲۰۱/۵", 20),
            ("برج مسکونی نیلوفر، ۳۲ واحد", "join", "منطقه ۲", 6800, 180 * B, "مریم رضایی", "میدان آزادی، نبش نیلوفر", "-", "۴۴۰۱/۲", 1),
            ("ساخت مجتمع تجاری ۱۵ واحدی", "build", "منطقه ۷", 2400, 95 * B, "رضا احمدی", "بلوار صنعت، قطعه ۹", "-", "۹۹۰۴/۷", 6),
            ("پنت‌هاوس ۱۸۰ متری با تراس", "sale", "منطقه ۱", 180, 31 * B, "رضا احمدی", "خیابان باغ‌ملی", "۸", "۱۱۰۲/۱", 3),
            ("دو واحد تجاری طبقه همکف", "sale", "منطقه ۴", 95, 19 * B, "علی کریمی", "بازار مرکزی، ردیف ۳", "همکف", "۳۳۱۰/۴", 17),
            ("اجارهٔ دفتر اداری ۶۰ متری", "rent", "منطقه ۶", 60, 600 * M, "سارا نوری", "مجتمع پارس، طبقه ۳", "۳", "۵۵۲۰/۶", 4),
        ]
        for t, k, a, m2, pr, ag, addr, fl, pl, d in props:
            i = self.add_property(t, k, a, m2, pr, ag, addr, fl, pl)
            self.x("UPDATE properties SET created_at=?, updated_at=? WHERE id=?", ago(d + 3), ago(d), i)
        deals = [
            ("خرید آپارتمان ۹۰ تا ۱۱۰ متر، منطقه ۳", "sale", 12 * B, "نیما صادقی", "علی کریمی", 0, 1),
            ("رهن کامل دوخوابه نزدیک مترو", "rent", 400 * M, "لیلا مرادی", "سارا نوری", 0, 2),
            ("زمین ۴۵۰ متری برای مشارکت در ساخت", "join", 38 * B, "آقای حیدری", "مریم رضایی", 0, 9),
            ("واحد ۱۲۰ متری بلوار نخل", "sale", int(14.2 * B), "خانم شریفی", "علی کریمی", 1, 3),
            ("دوخوابه خیابان بهار", "rent", 212 * M, "پوریا کمالی", "سارا نوری", 1, 5),
            ("پنت‌هاوس ۱۸۰ متری با تراس", "sale", 31 * B, "آقای فرهمند", "رضا احمدی", 1, 8),
            ("برج نیلوفر: تعیین سهم سازنده و مالک", "join", 180 * B, "شرکت آرمان‌ساز", "مریم رضایی", 2, 4),
            ("مجتمع تجاری ۱۵ واحدی، برآورد هزینه", "build", 95 * B, "آقای نوروزی", "رضا احمدی", 2, 12),
            ("دو واحد تجاری طبقه همکف", "sale", 19 * B, "خانم اکبری", "علی کریمی", 2, 6),
            ("بیعنامه واحد ۸۵ متری", "sale", int(9.6 * B), "آقای بابایی", "سارا نوری", 3, 2),
            ("اجاره‌نامهٔ اداری، ثبت در سامانه", "rent", 600 * M, "شرکت پارس‌داده", "علی کریمی", 3, 1),
            ("قرارداد مشارکت پروژهٔ ۸ واحدی", "join", 44 * B, "آقای رحیمی", "مریم رضایی", 3, 3),
        ]
        for t, k, v, c, ag, st, d in deals:
            i = self.add_deal(t, k, v, c, ag)
            self.x("UPDATE deals SET stage=?, stage_since=? WHERE id=?", st, ago(d), i)
        pid = self.x("INSERT INTO projects(name,kind,area,floors,progress,total_value) VALUES(?,?,?,?,?,?)",
                     "برج مسکونی نیلوفر", "join", "منطقه ۲", 8, 58, 180 * B)
        for i, (n, note, st) in enumerate([("خاک‌برداری", "تکمیل · مهر ۱۴۰۴", 2), ("اسکلت", "تکمیل · آبان ۱۴۰۵", 2),
                                           ("سفت‌کاری", "در جریان", 1), ("نازک‌کاری", "شروع بهمن ۱۴۰۵", 0),
                                           ("تحویل", "پیش‌بینی خرداد ۱۴۰۶", 0)]):
            self.x("INSERT INTO phases(project_id,ord,name,note,state) VALUES(?,?,?,?,?)", pid, i, n, note, st)
        units = [("الف-۱۰۱", 1, 92, "sold", 2.8, "سازنده"), ("الف-۲۰۲", 2, 108, "sold", 3.4, "مالک زمین"),
                 ("الف-۲۰۳", 2, 92, "reserved", 3.1, "سازنده"), ("ب-۳۰۱", 3, 130, "free", 4.2, "مالک زمین"),
                 ("ب-۳۰۲", 3, 115, "sold", 3.7, "سرمایه‌گذار"), ("ب-۴۰۱", 4, 130, "free", 4.3, "سازنده"),
                 ("ب-۴۰۲", 4, 115, "sold", 3.8, "مالک زمین"), ("ج-۵۰۱", 5, 120, "free", 4.5, "سازنده"),
                 ("ج-۶۰۱", 6, 120, "sold", 4.7, "سازنده"), ("ج-۷۰۱", 7, 150, "reserved", 6.0, "مالک زمین"),
                 ("ج-۸۰۱", 8, 180, "reserved", 7.1, "سازنده"), ("ج-۸۰۲", 8, 180, "free", 7.2, "سرمایه‌گذار")]
        for code, fl, m2, st, pr, holder in units:
            self.x("INSERT INTO units(project_id,code,floor,m2,status,price,holder) VALUES(?,?,?,?,?,?,?)",
                   pid, code, fl, m2, st, int(pr * B), holder)
        for lab, st in [("قسط اول · مهر", 1), ("قسط دوم · آذر", 1), ("قسط سوم · بهمن", 0), ("قسط چهارم · فروردین", 2)]:
            self.x("INSERT INTO payments(project_id,label,amount,state) VALUES(?,?,?,?)", pid, lab, 18 * B, st)
        for t, ok, n in [("پروانهٔ ساخت", 1, "معتبر تا ۱۴۰۶"), ("سند زمین", 1, "تأییدشده"), ("بیمهٔ مسئولیت", 1, "معتبر"),
                         ("قرارداد مشارکت", 0, "۲ امضا مانده"), ("نقشه‌های اجرایی", 1, "نسخهٔ ۳"), ("صورت‌جلسهٔ تحویل فاز ۲", 0, "در انتظار")]:
            self.x("INSERT INTO docs(project_id,title,ok,note) VALUES(?,?,?,?)", pid, t, ok, n)
        t = now()
        from .util import jalali_month
        from datetime import timedelta
        vals = [420, 510, 380, 640, 590, 720, 810]
        for i, v in enumerate(vals):
            d = t - timedelta(days=30 * (len(vals) - 1 - i))
            self.x("INSERT OR REPLACE INTO commissions(ym,label,amount) VALUES(?,?,?)", d.strftime("%Y-%m"), jalali_month(d), v * M)
        self.put("commission_target", 900 * M)
        self.put("contract_target", 50)
        self.put("seeded", 1)
