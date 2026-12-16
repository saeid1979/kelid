#!/data/data/com.termux/files/usr/bin/bash
# Runs the Kelid Telegram bot + team server on an Android phone with Termux. Safe to run again to update.
set -e
echo "== Kelid on Termux =="
pkg update -y
pkg install -y python git curl
cd "$HOME"
if [ -d kelid/.git ]; then git -C kelid pull -q; else git clone -q --depth 1 https://github.com/saeid1979/kelid.git; fi

if [ ! -f "$HOME/.kelid.env" ]; then
  printf "Admin password for the Kelid server (min 12 characters): "
  read -r PW </dev/tty
  if [ "${#PW}" -lt 12 ]; then echo "Password too short"; exit 1; fi
  printf 'export KELID_ADMIN_PASSWORD=%s\nexport PORT=8765\nexport TZ=Asia/Tehran\n' "$PW" > "$HOME/.kelid.env"
  chmod 600 "$HOME/.kelid.env"
fi

# runner: keeps the bot alive and restarts it if it ever stops
cat > "$HOME/kelid-run.sh" <<'RUN'
#!/data/data/com.termux/files/usr/bin/bash
termux-wake-lock 2>/dev/null || true
. "$HOME/.kelid.env"
cd "$HOME/kelid"
while true; do
  python -m kelid.cloud >> "$HOME/kelid.log" 2>&1
  sleep 5
done
RUN
chmod +x "$HOME/kelid-run.sh"

# start with the phone (needs the Termux:Boot app, installed from F-Droid and opened once)
mkdir -p "$HOME/.termux/boot"
printf '#!/data/data/com.termux/files/usr/bin/bash\nnohup "$HOME/kelid-run.sh" >/dev/null 2>&1 &\n' > "$HOME/.termux/boot/kelid.sh"
chmod +x "$HOME/.termux/boot/kelid.sh"

pkill -f "kelid.cloud" 2>/dev/null || true
nohup "$HOME/kelid-run.sh" >/dev/null 2>&1 &
sleep 5
tail -5 "$HOME/kelid.log" || true
echo
echo "Done. The bot runs in the background. Log: tail -f ~/kelid.log"
