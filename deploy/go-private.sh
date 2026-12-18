#!/usr/bin/env bash
# Puts troonooz back on the VPN: undoes go-public.sh. Run on the server, as root:
#   bash /opt/troonooz/go-private.sh
# The public address stops answering, and troonooz is reached through Tailscale only, as before.
# Personal keys the apps already have keep working (through Tailscale); nobody's reviews are touched.
set -euo pipefail
cd /opt/troonooz
cat > serve.json <<'JSON'
{
  "TCP": { "443": { "HTTPS": true } },
  "Web": {
    "${TS_CERT_DOMAIN}:443": {
      "Handlers": { "/": { "Proxy": "http://127.0.0.1:8787" } }
    }
  }
}
JSON
chmod 0644 serve.json
# (TROONOOZ_PUBLIC stays on: with no public address it changes nothing, and it's the safe side to be on.)
docker compose up -d --force-recreate
sleep 10
# A Funnel switched on by hand (go-public.sh tries that when the first way didn't answer) is switched off too.
docker compose exec -T tailscale tailscale funnel --https=443 off 2>/dev/null || true
docker compose ps --format '{{.Service}}: {{.Status}}'
echo "troonooz is back on the VPN: only Tailscale reaches it."
