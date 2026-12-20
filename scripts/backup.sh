#!/usr/bin/env bash
# Sicherung der Datenbank, Bilder und Schlüssel nach ./backups/heimathafen-<Datum>.tar.gz (die letzten 14 bleiben).
# Wiederherstellen:  docker compose down; ./scripts/restore.sh backups/<datei>.tar.gz
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p backups
f="backups/heimathafen-$(date +%Y%m%d-%H%M%S).tar.gz"
VOL="$(docker volume ls -q | grep -E '(^|_)heimathafen-data$' | head -1 || true)"
[ -n "$VOL" ] || { echo "Noch kein Datenvolumen vorhanden, nichts zu sichern."; exit 0; }
docker run --rm -v "$VOL":/data:ro -v "$PWD/backups":/out alpine \
  tar czf "/out/$(basename "$f")" -C /data .
ls -1t backups/heimathafen-*.tar.gz | tail -n +15 | xargs -r rm -f
echo "Gesichert: $f"
