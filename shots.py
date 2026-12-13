import os, sys, tempfile
os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")
from kelid.app import build_app
app, win = build_app(os.path.join(tempfile.mkdtemp(), "t.db"))
win.show()
out = sys.argv[1] if len(sys.argv) > 1 else "shots"
os.makedirs(out, exist_ok=True)
for i, name in enumerate(["dashboard", "listings", "pipeline", "project", "clients"]):
    win.go(i); app.processEvents(); app.processEvents(); import time; time.sleep(0.1); app.processEvents()
    win.grab().save(f"{out}/{name}.png")
print("ok")
