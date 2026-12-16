#!/usr/bin/env bash
# Installs the Kelid cloud server + Telegram bot on an Ubuntu 24.04 VM and keeps it running (systemd). Safe to run again to update.
set -e
echo "== Kelid cloud setup =="
sudo apt-get update -y
sudo apt-get install -y git python3 python3-venv python3-pip tzdata curl \
  libegl1 libgl1 libxkbcommon0 libfontconfig1 libdbus-1-3 libglib2.0-0

cd "$HOME"
if [ -d kelid/.git ]; then git -C kelid pull -q; else git clone -q --depth 1 https://github.com/saeid1979/kelid.git; fi
[ -d kelid-venv ] || python3 -m venv kelid-venv
./kelid-venv/bin/pip install -q --upgrade pip
./kelid-venv/bin/pip install -q PySide6-Essentials pypdf huggingface_hub

if [ ! -f /etc/kelid.env ]; then
  read -r -s -p "Admin password for the Kelid server (min 12 characters, you will use it in the app): " PW </dev/tty; echo
  if [ "${#PW}" -lt 12 ]; then echo "Password too short"; exit 1; fi
  printf 'KELID_ADMIN_PASSWORD=%s\nPORT=8765\nTZ=Asia/Tehran\nQT_QPA_PLATFORM=offscreen\nPYTHONUNBUFFERED=1\n' "$PW" | sudo tee /etc/kelid.env >/dev/null
  sudo chmod 600 /etc/kelid.env
fi

sudo tee /etc/systemd/system/kelid.service >/dev/null <<UNIT
[Unit]
Description=Kelid server and Telegram bot
After=network-online.target
Wants=network-online.target

[Service]
User=$USER
WorkingDirectory=$HOME/kelid
EnvironmentFile=/etc/kelid.env
ExecStart=$HOME/kelid-venv/bin/python -m kelid.cloud
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl daemon-reload
sudo systemctl enable --now kelid
sudo systemctl restart kelid
sleep 4
sudo systemctl --no-pager --lines=8 status kelid || true
echo
echo "Done. Logs:  sudo journalctl -u kelid -f"
echo "Update later: run this script again."
