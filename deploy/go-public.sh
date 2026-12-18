#!/usr/bin/env bash
# Takes troonooz off the VPN: gives it a public address, so the app works without Tailscale.
# Run on the server, as root:  bash /opt/troonooz/go-public.sh     (go-private.sh undoes it)
#
# What changes:
#   1. troonooz stops taking a request that doesn't say who sent it as yours (TROONOOZ_PUBLIC=on):
#      from then on it wants a personal key (the app gets its own by itself) or a Tailscale identity.
#   2. Only once that is checked, Tailscale Funnel is switched on for the address troonooz already
#      has (https://<name>.<tailnet>.ts.net), so the same address answers from anywhere.
# Nothing is opened on the server's own firewall: Funnel comes in through Tailscale.
# Safe to run again. Running reviews finish before troonooz restarts (up to 2 minutes).
set -euo pipefail
cd /opt/troonooz

inside() { docker compose exec -T troonooz node -e "$1"; }
wait_for_troonooz() {
  for _ in $(seq 1 40); do
    if inside "fetch('http://127.0.0.1:8787/api/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))" 2>/dev/null; then return 0; fi
    sleep 3
  done
  return 1
}

echo "== 1. Checking that this troonooz knows about personal keys =="
wait_for_troonooz || { echo "troonooz isn't answering. Look at: docker compose logs --tail 40 troonooz"; exit 1; }
if ! inside "fetch('http://127.0.0.1:8787/api/health').then(r => r.json()).then(j => process.exit(j.keys ? 0 : 1), () => process.exit(1))"; then
  echo "This troonooz is from before personal keys, so it isn't safe to make public yet."
  echo "Merge the pull request, wait about 10 minutes for the new version to build, then run this again."
  echo "Nothing was changed."
  exit 1
fi

echo "== 2. Telling troonooz to refuse anyone it can't place =="
if ! grep -q '^TROONOOZ_PUBLIC=on' troonooz.env; then
  sed -i '/^TROONOOZ_PUBLIC=/d' troonooz.env
  printf '\n# troonooz has a public address (go-public.sh): a request with no key and no Tailscale identity is refused.\nTROONOOZ_PUBLIC=on\n' >> troonooz.env
  docker compose up -d --force-recreate
  wait_for_troonooz || { echo "troonooz didn't come back. Look at: docker compose logs --tail 40 troonooz"; exit 1; }
fi
# The check that matters: a request that says nothing about who sent it must be turned away.
if ! inside "fetch('http://127.0.0.1:8787/api/reports').then(r => process.exit(r.status === 401 ? 0 : 1), () => process.exit(1))"; then
  echo "troonooz still answers a request that doesn't say who sent it, so the public address was NOT switched on."
  echo "Nothing is exposed. Send this output to whoever helps you with troonooz."
  exit 1
fi
echo "   A request with no key is refused: good."

echo "== 3. Switching on the public address (Tailscale Funnel) =="
cp -n serve.json serve.private.json 2>/dev/null || true
cat > serve.json.new <<'JSON'
{
  "TCP": { "443": { "HTTPS": true } },
  "Web": {
    "${TS_CERT_DOMAIN}:443": {
      "Handlers": { "/": { "Proxy": "http://127.0.0.1:8787" } }
    }
  },
  "AllowFunnel": { "${TS_CERT_DOMAIN}:443": true }
}
JSON
if ! cmp -s serve.json.new serve.json; then
  mv serve.json.new serve.json
  chmod 0644 serve.json
  # troonooz shares Tailscale's network, so both are recreated together.
  docker compose up -d --force-recreate
  wait_for_troonooz || { echo "troonooz didn't come back. Look at: docker compose logs --tail 40"; exit 1; }
else
  rm -f serve.json.new
fi

NAME="$(docker compose exec -T tailscale tailscale status --json 2>/dev/null | sed -n 's/.*"DNSName": *"\([^"]*\)\.".*/\1/p' | head -n1)"
if [ -z "$NAME" ]; then echo "Couldn't read this server's Tailscale name. Look at: docker compose logs --tail 40 tailscale"; exit 1; fi

echo "== 4. Checking https://$NAME from the public internet (this can take a couple of minutes) =="
# This server itself isn't on Tailscale (only its containers are), so this request goes the public way.
public_ok() { curl -fsS --max-time 15 "https://$NAME/api/health" 2>/dev/null | grep -q '"app":"troonooz"'; }
for _ in $(seq 1 12); do
  if public_ok; then
    echo
    echo "troonooz is off the VPN. Its address is the same as before: https://$NAME"
    echo "Open troonooz on your iPhone once with Tailscale ON (so it gets its key), then you can turn Tailscale off."
    echo "To undo this: bash /opt/troonooz/go-private.sh"
    exit 0
  fi
  sleep 10
done

echo
echo "The public address isn't answering yet. troonooz still works through Tailscale, exactly as before."
echo "Most likely Funnel isn't allowed for this server in your Tailscale account yet. Tailscale says:"
timeout 25 docker compose exec -T tailscale tailscale funnel --bg --https=443 http://127.0.0.1:8787 2>&1 | tail -n 12 || true
echo
echo "If a link is shown above, open it and tap Enable. Otherwise, in Tailscale's admin console open"
echo "Access controls (https://login.tailscale.com/admin/acls/file) and add this inside the outer { }:"
echo '    "nodeAttrs": [{ "target": ["*"], "attr": ["funnel"] }],'
echo "Then run this again:  bash /opt/troonooz/go-public.sh"
exit 2
