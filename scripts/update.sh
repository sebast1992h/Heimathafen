#!/usr/bin/env bash
# Neue Version einspielen (ZIP/Git-Stand liegt schon im Ordner). Daten bleiben erhalten.
set -euo pipefail
cd "$(dirname "$0")/.."
./scripts/backup.sh
docker compose up -d --build
docker image prune -f >/dev/null
docker compose ps
