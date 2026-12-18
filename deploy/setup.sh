#!/usr/bin/env bash
# Sets up troonooz on a fresh Ubuntu 24.04 server. Run once, as root, from the folder this file is in:
#   bash setup.sh
# It installs Docker, closes every port but SSH, asks for your keys, starts troonooz and Tailscale,
# and installs the nightly update and backup. Safe to run again (it keeps keys you already gave).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
APP=/opt/troonooz

if [ "$(id -u)" != 0 ]; then echo "Run this as root (ssh root@<server>)."; exit 1; fi

echo "== Installing Docker and tools =="
apt-get update -q
DEBIAN_FRONTEND=noninteractive apt-get install -y -q ca-certificates curl unattended-upgrades ufw rclone
command -v docker >/dev/null || curl -fsSL https://get.docker.com | sh
# Security updates install themselves (Ubuntu's default, made sure of here).
dpkg-reconfigure -f noninteractive unattended-upgrades >/dev/null

echo "== Firewall: only SSH is open (troonooz is reached through Tailscale) =="
ufw allow OpenSSH >/dev/null
ufw --force enable >/dev/null

echo "== Files in $APP =="
mkdir -p "$APP/data" "$APP/tailscale" "$APP/backups"
for f in docker-compose.yml serve.json update.sh backup.sh import-data.sh export-data.sh go-public.sh go-private.sh; do install -m 0644 "$HERE/$f" "$APP/$f"; done
chmod 0755 "$APP"/*.sh
# The troonooz container runs as user 1000 ("node").
chown -R 1000:1000 "$APP/data"

ask() { # ask VAR "question" [secret]
  # Already given (by keys.env or an earlier run), even if left empty on purpose.
  if [ -n "${!1+x}" ]; then return; fi
  if [ "${3:-}" = secret ]; then read -r -s -p "$2: " "$1"; echo; else read -r -p "$2: " "$1"; fi
}
# Answers can come from a keys.env file next to this script (one NAME=value per line), so nothing
# needs typing over ssh. It is read once, then deleted.
if [ -f "$HERE/keys.env" ]; then
  sed -i 's/\r$//; 1s/^\xEF\xBB\xBF//' "$HERE/keys.env"
  set -a; . "$HERE/keys.env"; set +a
  rm -f "$HERE/keys.env"
fi
# Keep what an earlier run saved.
[ -f "$APP/.env" ] && set -a && . "$APP/.env" && set +a
[ -f "$APP/troonooz.env" ] && set -a && . "$APP/troonooz.env" && set +a

echo "== Your keys (typing is hidden for secrets; paste and press Enter) =="
ask ANTHROPIC_API_KEY "Claude API key (sk-ant-...)" secret
ask TS_AUTHKEY "Tailscale auth key (tskey-auth-..., or just Enter to sign in with a link)" secret
ask TROONOOZ_OWNER_LOGIN "Your Tailscale account email"
ask GHCR_TOKEN "GitHub token with read:packages (ghp_...)" secret

umask 077
cat > "$APP/.env" <<ENV
TS_AUTHKEY=$TS_AUTHKEY
GHCR_TOKEN=$GHCR_TOKEN
ENV
if [ ! -f "$APP/troonooz.env" ]; then
  cat > "$APP/troonooz.env" <<ENV
ANTHROPIC_API_KEY=$ANTHROPIC_API_KEY
TROONOOZ_OWNER_LOGIN=$TROONOOZ_OWNER_LOGIN
ENV
fi
umask 022

echo "== Signing in to GitHub's image registry =="
echo "$GHCR_TOKEN" | docker login ghcr.io -u douglasbtyson --password-stdin >/dev/null

echo "== Update check every 15 minutes, and a nightly backup (3:30 AM New York time) =="
cat > /etc/systemd/system/troonooz-update.service <<UNIT
[Unit]
Description=Update troonooz to the newest image
[Service]
Type=oneshot
ExecStart=$APP/update.sh
UNIT
cat > /etc/systemd/system/troonooz-update.timer <<UNIT
[Unit]
Description=Check for a newer troonooz every 15 minutes
[Timer]
OnCalendar=*:0/15
[Install]
WantedBy=timers.target
UNIT
cat > /etc/systemd/system/troonooz-backup.service <<UNIT
[Unit]
Description=Back up troonooz's data
[Service]
Type=oneshot
ExecStart=$APP/backup.sh
UNIT
cat > /etc/systemd/system/troonooz-backup.timer <<UNIT
[Unit]
Description=Back up troonooz nightly
[Timer]
OnCalendar=*-*-* 03:30 America/New_York
Persistent=true
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable --now troonooz-update.timer troonooz-backup.timer >/dev/null

echo "== Starting troonooz =="
cd "$APP"
docker compose pull -q
docker compose up -d
sleep 15
ADDR="$(docker compose exec -T tailscale tailscale status --json 2>/dev/null | sed -n 's/.*"DNSName": *"\([^"]*\)\.".*/\1/p' | head -n1)"
echo
docker compose logs --tail 8 troonooz
echo
if [ -z "$ADDR" ]; then
  echo "Tailscale isn't signed in yet. Open this link and click Connect:"
  docker compose logs tailscale 2>&1 | grep -o 'https://login.tailscale.com/a/[A-Za-z0-9]*' | tail -n1
  echo "(If it says \"invalid key\", the Tailscale key was wrong: run"
  echo "  sed -i 's/^TS_AUTHKEY=.*/TS_AUTHKEY=/' /opt/troonooz/.env && cd /opt/troonooz && docker compose up -d --force-recreate"
  echo " and open the link it then logs: docker compose logs tailscale | grep login.tailscale.com)"
else
  echo "Done. troonooz is at: https://$ADDR"
  echo "Open it in a browser on any of your Tailscale devices."
fi
echo "Then, at login.tailscale.com -> Machines -> troonooz-cloud -> ... -> Disable key expiry."
