"""Starts the background bot together with Windows (a hidden launcher in the user's Startup folder)."""
import os
import subprocess
import sys
from pathlib import Path

from . import headless

NAME = "KelidBot.vbs"


def _folder():
    appdata = os.environ.get("APPDATA")
    if not appdata:
        return None
    return Path(appdata) / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Startup"


def _command():
    if getattr(sys, "frozen", False):
        return [sys.executable, "--bot"]
    main = Path(__file__).resolve().parent.parent / "main.py"
    py = Path(sys.executable)
    pyw = py.with_name("pythonw.exe")
    return [str(pyw if pyw.exists() else py), str(main), "--bot"]


def supported():
    return _folder() is not None


def enabled():
    f = _folder()
    return bool(f and (f / NAME).exists())


def start_now():
    flags = 0x08000000 | 0x00000008 if os.name == "nt" else 0  # no console window, detached
    subprocess.Popen(_command(), creationflags=flags, close_fds=True)


def enable():
    f = _folder()
    if not f:
        raise RuntimeError("فقط روی ویندوز")
    f.mkdir(parents=True, exist_ok=True)
    cmd = " ".join('""' + c + '""' for c in _command())
    (f / NAME).write_text('CreateObject("WScript.Shell").Run "' + cmd + '", 0, False\r\n', encoding="utf-8")
    headless.STOP.unlink(missing_ok=True)
    if not headless.running():
        start_now()


def disable():
    f = _folder()
    if f:
        (f / NAME).unlink(missing_ok=True)
    headless.STOP.parent.mkdir(exist_ok=True)
    headless.STOP.write_text("1")
