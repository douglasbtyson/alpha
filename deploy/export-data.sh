#!/usr/bin/env bash
# Stops troonooz and packs its data for moving back to the PC (rollback):
#   /opt/troonooz/export-data.sh   → /opt/troonooz/troonooz-data-export.tgz
# Start it again afterwards with: cd /opt/troonooz && docker compose up -d
set -euo pipefail
cd /opt/troonooz
docker compose stop troonooz
tar -czf troonooz-data-export.tgz --exclude='*.tmp' -C /opt/troonooz data
echo "Packed /opt/troonooz/troonooz-data-export.tgz (troonooz is stopped)."
