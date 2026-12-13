"""Colours and the application style sheet. Every colour pair used for text meets 4.5:1 contrast."""
INK = "#14212B"
MUTED = "#5B6B78"
LINE = "#E3E8EC"
GROUND = "#F2F5F7"
CARD = "#FFFFFF"
ACCENT = "#0B6B63"
ACCENT_SOFT = "#DDF0EE"
SIDEBAR = "#14212B"
SIDEBAR_TEXT = "#C9D3DB"
MINT = "#7FE0D2"
DANGER = "#B3352B"

# kind -> (text colour, soft background)
KIND_COLORS = {
    "sale": ("#1F5FA8", "#E1ECF8"),
    "rent": ("#0B6B63", "#DDF0EE"),
    "build": ("#8A4B05", "#FBEBD3"),
    "join": ("#6A3FA0", "#ECE4F6"),
}
KIND_SOLID = {"sale": "#1F5FA8", "rent": "#0B6B63", "build": "#B8730F", "join": "#6A3FA0"}

QSS = f"""
* {{ font-family: 'Vazirmatn'; color: {INK}; }}
QMainWindow, QWidget#page {{ background: {GROUND}; }}
QScrollArea {{ border: none; background: transparent; }}
QScrollArea > QWidget > QWidget {{ background: transparent; }}
QFrame#card {{ background: {CARD}; border: 1px solid {LINE}; border-radius: 16px; }}
QLabel {{ background: transparent; }}
QLabel#muted {{ color: {MUTED}; }}
QLabel#h1 {{ font-size: 22px; font-weight: 700; }}
QLabel#h2 {{ font-size: 15px; font-weight: 700; }}
QLabel#big {{ font-size: 27px; font-weight: 700; }}
QLabel#good {{ color: {ACCENT}; font-weight: 500; }}
QLabel#warnText {{ color: #8A4B05; font-weight: 500; }}

QFrame#sidebar {{ background: {SIDEBAR}; }}
QFrame#sidebar QLabel {{ color: {SIDEBAR_TEXT}; }}
QLabel#brand {{ color: white; font-size: 20px; font-weight: 700; }}
QPushButton#nav {{ background: transparent; color: {SIDEBAR_TEXT}; border: none; border-radius: 12px;
  padding: 11px 14px; text-align: right; font-size: 14px; }}
QPushButton#nav:hover {{ background: #1B2D3B; }}
QPushButton#nav:checked {{ background: #1F3A40; color: {MINT}; font-weight: 700; }}
QFrame#goal {{ background: #1D2F3D; border-radius: 14px; }}
QFrame#goal QLabel {{ color: #C9D3DB; }}
QProgressBar {{ background: #2E4456; border: none; border-radius: 4px; max-height: 8px; min-height: 8px; }}
QProgressBar::chunk {{ background: #5ED4C4; border-radius: 4px; }}

QPushButton#primary {{ background: {ACCENT}; color: white; border: none; border-radius: 12px; padding: 10px 18px; font-weight: 700; }}
QPushButton#primary:hover {{ background: #0A5A54; }}
QPushButton#ghost {{ background: white; border: 1px solid #DCE3E8; border-radius: 12px; padding: 10px 16px; font-weight: 500; }}
QPushButton#ghost:hover {{ background: #F7F9FA; }}
QPushButton#chip {{ background: white; border: 1px solid #DCE3E8; border-radius: 17px; padding: 6px 16px; font-weight: 500; }}
QPushButton#chip:checked {{ background: {INK}; color: white; border-color: {INK}; }}
QPushButton#small {{ background: white; border: 1px solid #DCE3E8; border-radius: 8px; padding: 3px 10px; font-size: 12px; }}
QPushButton#small:hover {{ background: {ACCENT_SOFT}; border-color: {ACCENT}; }}
QPushButton:focus {{ outline: none; border: 2px solid {ACCENT}; }}

QLineEdit, QComboBox, QDoubleSpinBox, QSpinBox {{ background: white; border: 1px solid #DCE3E8; border-radius: 10px; padding: 8px 12px; min-height: 22px; }}
QLineEdit:focus, QComboBox:focus, QDoubleSpinBox:focus, QSpinBox:focus {{ border: 2px solid {ACCENT}; }}
QComboBox::drop-down {{ border: none; width: 24px; }}
QCheckBox {{ spacing: 8px; }}

QTableWidget {{ background: transparent; border: none; gridline-color: transparent; selection-background-color: {ACCENT_SOFT}; selection-color: {INK}; }}
QTableWidget::item {{ border-bottom: 1px solid #EEF1F3; padding: 4px 8px; }}
QHeaderView::section {{ background: transparent; border: none; color: {MUTED}; font-size: 12px; padding: 6px 8px; text-align: right; }}
QHeaderView {{ background: transparent; border: none; }}
QTableCornerButton::section {{ background: transparent; border: none; }}
QListWidget {{ background: transparent; border: none; outline: none; }}
QScrollBar:vertical {{ background: transparent; width: 10px; margin: 2px; }}
QScrollBar::handle:vertical {{ background: #C5CED5; border-radius: 4px; min-height: 30px; }}
QScrollBar::add-line, QScrollBar::sub-line {{ height: 0; width: 0; }}
QDialog {{ background: {GROUND}; }}
QMessageBox {{ background: white; }}
QToolTip {{ background: {INK}; color: white; border: none; padding: 4px 8px; }}
"""
