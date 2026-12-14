#!/usr/bin/env bash
# Gets the newest troonooz (and Tailscale) image and restarts with it, if there is one. Runs every
# 15 minutes (troonooz-update.timer), so a merge is live within about 20 minutes; run it by hand to
# update right away: /opt/troonooz/update.sh
# Running reviews finish before troonooz restarts (up to 2 minutes).
set -euo pipefail
cd /opt/troonooz
# The image each service is set to use, as it is on this server now.
local_ids() { for image in $(docker compose config --images); do docker image inspect -f '{{.Id}}' "$image" 2>/dev/null || echo none; done; }
before="$(local_ids)"
docker compose pull -q
after="$(local_ids)"
if [ "$before" != "$after" ]; then
  # troonooz shares Tailscale's network, so both are recreated together.
  docker compose up -d --force-recreate
  docker image prune -f >/dev/null
  echo "Updated."
else
  docker compose up -d
  echo "Already up to date."
fi
docker compose ps --format '{{.Service}}: {{.Status}}'
