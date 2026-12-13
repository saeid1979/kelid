"""Keyboard and scrolling comfort: Enter moves between fields, wheel scrolls pages, shortcuts."""
from PySide6.QtCore import QObject, QEvent, Qt, QCoreApplication
from PySide6.QtGui import QShortcut, QKeySequence
from PySide6.QtWidgets import (QApplication, QLineEdit, QDialog, QComboBox, QAbstractSpinBox, QAbstractScrollArea,
                               QScrollArea, QPushButton, QWidget)


def _next_field(w):
    """Move focus to the next editable field of the same window; return False if w is the last one."""
    win = w.window()
    fields = [c for c in win.findChildren(QWidget)
              if isinstance(c, (QLineEdit, QComboBox, QAbstractSpinBox)) and c.isVisible() and c.isEnabled()
              and c.focusPolicy() != Qt.NoFocus and not (isinstance(c.parent(), (QAbstractSpinBox, QComboBox)))]
    fields.sort(key=lambda c: (c.mapTo(win, c.rect().topLeft()).y(), c.mapTo(win, c.rect().topLeft()).x()))
    try:
        i = fields.index(w)
    except ValueError:
        return False
    if i + 1 < len(fields):
        n = fields[i + 1]
        n.setFocus(Qt.TabFocusReason)
        if isinstance(n, QLineEdit):
            n.selectAll()
        return True
    return False


class KeyHelper(QObject):
    def eventFilter(self, obj, ev):
        t = ev.type()
        # Enter / Return moves to the next field; on the last one it confirms the dialog.
        if t == QEvent.KeyPress and ev.key() in (Qt.Key_Return, Qt.Key_Enter) and not ev.modifiers() & Qt.ShiftModifier:
            if isinstance(obj, QLineEdit) and not isinstance(obj.parent(), QAbstractSpinBox):
                win = obj.window()
                if isinstance(win, QDialog):
                    if not _next_field(obj):
                        for b in win.findChildren(QPushButton):
                            if b.objectName() == "primary" and b.isVisible():
                                b.click()
                                return True
                    return True
                # search boxes etc. on a normal page: Enter moves on to the next control
                if _next_field(obj):
                    return True
            elif isinstance(obj, (QComboBox, QAbstractSpinBox)) and isinstance(obj.window(), QDialog):
                if not _next_field(obj):
                    for b in obj.window().findChildren(QPushButton):
                        if b.objectName() == "primary" and b.isVisible():
                            b.click()
                            return True
                return True
        # Mouse wheel: do not change a combo/spin box by accident; let the page scroll instead.
        if t == QEvent.Wheel:
            if isinstance(obj, (QComboBox, QAbstractSpinBox)) and not obj.hasFocus():
                self._forward(obj, ev)
                return True
            if isinstance(obj, QAbstractScrollArea) is False and isinstance(obj.parent(), QAbstractScrollArea):
                area = obj.parent()
                bar = area.verticalScrollBar()
                if not isinstance(area, QScrollArea) and bar.maximum() == 0:
                    self._forward(area, ev)
                    return True
        return False

    @staticmethod
    def _forward(w, ev):
        p = w.parentWidget()
        while p is not None and not isinstance(p, QScrollArea):
            p = p.parentWidget()
        if p is not None:
            QCoreApplication.sendEvent(p.viewport(), ev)


def install(app, win):
    helper = KeyHelper(app)
    app.installEventFilter(helper)
    app._key_helper = helper

    def sc(seq, fn):
        s = QShortcut(QKeySequence(seq), win)
        s.setContext(Qt.ApplicationShortcut)
        s.activated.connect(fn)
        return s

    for i in range(len(win.pages)):
        sc(f"Ctrl+{i + 1}", lambda i=i: win.go(i))

    def focus_search():
        page = win.pages[win.stack.currentIndex()]
        s = getattr(page, "search", None)
        if s:
            s.setFocus(); s.selectAll()

    def new_item():
        page = win.pages[win.stack.currentIndex()]
        if hasattr(page, "add"):
            page.add()

    sc("Ctrl+F", focus_search)
    sc("Ctrl+N", new_item)
    sc("Ctrl+Tab", lambda: win.go((win.stack.currentIndex() + 1) % len(win.pages)))
    sc("Ctrl+Shift+Tab", lambda: win.go((win.stack.currentIndex() - 1) % len(win.pages)))
