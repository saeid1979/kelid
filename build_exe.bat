@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist .venv (python -m venv .venv)
call .venv\Scripts\activate
pip install -q -r requirements.txt pyinstaller
pyinstaller --noconsole --name Kelid --add-data "kelid\fonts;kelid\fonts" --add-data "kelid\web;kelid\web" main.py
echo.
echo Done: dist\Kelid\Kelid.exe
pause
