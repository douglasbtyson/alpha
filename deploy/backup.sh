#!/usr/bin/env bash
# Backs up troonooz's data folder (reports, screenshots, push tokens, people, setup) to
# /opt/troonooz/backups, keeping 14 nights; and, when an rclone remote named "offsite" is set up
# (see deploy/README.md), copies each one there too, keeping 30 days. The knowledge base isn't
# backed up: troonooz rebuilds it from the reports.
set -euo pipefail
cd /opt/troonooz
name="troonooz-data-$(date +%Y-%m-%d).tgz"
tar -czf "backups/$name.tmp" --exclude='knowledge.sqlite*' --exclude='*.tmp' -C /opt/troonooz data
mv "backups/$name.tmp" "backups/$name"
ls -1t backups/troonooz-data-*.tgz | tail -n +15 | xargs -r rm -f
if rclone listremotes 2>/dev/null | grep -qx 'offsite:'; then
  rclone copy "backups/$name" offsite:troonooz-backups/
  rclone delete --min-age 30d offsite:troonooz-backups/
fi
echo "Backed up to backups/$name"
