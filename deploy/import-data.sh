#!/usr/bin/env bash
# Replaces troonooz's data with a copy from the PC (or a backup):
#   /opt/troonooz/import-data.sh /opt/troonooz/troonooz-data.tgz
# The copy is a .tgz of the PC's "data" folder (see deploy/README.md). The data troonooz had
# before is kept in backups/ in case it's needed.
set -euo pipefail
src="${1:?Give the .tgz file to import}"
cd /opt/troonooz
work="$(mktemp -d)"
tar -xzf "$src" -C "$work"
from="$work"; [ -d "$work/data" ] && from="$work/data"
if [ ! -d "$from/reports" ]; then echo "No reports folder in $src: is it the data folder?"; rm -rf "$work"; exit 1; fi
docker compose stop troonooz
tar -czf "backups/before-import-$(date +%Y-%m-%d-%H%M).tgz" -C /opt/troonooz data
rm -rf data && mv "$from" data && rm -rf "$work"
chown -R 1000:1000 data
docker compose up -d troonooz
echo "Imported $(ls data/reports | grep -c '\.json$') reviews. troonooz is starting; check: docker compose logs -f troonooz"
