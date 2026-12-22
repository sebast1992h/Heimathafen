#!/usr/bin/env bash
# Sicherung zurückspielen. Vorher: docker compose down
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f "${1:-}" ] || { echo "Aufruf: $0 backups/heimathafen-….tar.gz"; exit 1; }
VOL="$(docker volume ls -q | grep -E '(^|_)heimathafen-data$' | head -1 || true)"
[ -n "$VOL" ] || { docker compose create heimathafen >/dev/null; VOL="$(docker volume ls -q | grep -E '(^|_)heimathafen-data$' | head -1)"; }
docker run --rm -v "$VOL":/data -v "$PWD/$(dirname "$1")":/in:ro alpine \
  sh -c "rm -rf /data/* /data/.[!.]* 2>/dev/null; tar xzf /in/$(basename "$1") -C /data && chown -R 1000:1000 /data"
echo "Zurückgespielt. Start: docker compose up -d"
