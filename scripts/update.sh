#!/usr/bin/env bash
# Neue Version einspielen (ZIP/Git-Stand liegt schon im Ordner). Daten bleiben erhalten.
set -euo pipefail
cd "$(dirname "$0")/.."
./scripts/backup.sh
# Sicherungsordner vorab anlegen, sonst legt Docker ihn als root an und die App kann nicht hineinschreiben
mkdir -p "${BACKUP_DIR:-backups}" 2>/dev/null || true
docker compose up -d --build
docker image prune -f >/dev/null
docker compose ps
