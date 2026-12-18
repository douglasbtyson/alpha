#!/usr/bin/env bash
# The owner's cleanup of kept reviews (see "Clean up kept reviews" in deploy/README.md):
# deletes gray reviews (nothing to verify), deletes the pictures of reviews with nudity or graphic
# content, deletes reviews with illegal content whole, and prints a report.
#   bash cleanup.sh        does it
#   bash cleanup.sh dry    only reports what it would do; changes nothing
# What it deletes can't be brought back.
set -euo pipefail
cd /opt/troonooz
mode="${1:-}"
if [ ! -s cleanup.sh ] || ! docker compose exec -T troonooz test -f /app/dist/server/cleanup.js; then
  echo "This troonooz isn't new enough yet. Wait 10 minutes after merging and run the command again."
  exit 1
fi
docker compose exec -T troonooz sh -c "rm -f /data/cleanup-report.txt; printf '%s' '$mode' > /data/cleanup-request"
echo "Looking through the kept reviews. This takes a few seconds for each review..."
for _ in $(seq 1 720); do
  if ! docker compose exec -T troonooz test -e /data/cleanup-request; then
    docker compose exec -T troonooz cat /data/cleanup-report.txt
    exit 0
  fi
  sleep 5
done
echo "Still running after an hour. Run this later to see the report:"
echo "  ssh root@SERVER_IP \"cat /opt/troonooz/data/cleanup-report.txt\""
exit 1
