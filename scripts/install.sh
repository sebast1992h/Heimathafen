#!/usr/bin/env bash
# Heimathafen einrichten: .env schreiben, bauen, starten (mit oder ohne HTTPS).
# Aufruf im Projektordner:  ./scripts/install.sh
set -euo pipefail
cd "$(dirname "$0")/.."

mkdir -p backups
command -v docker >/dev/null || { echo "Docker fehlt. Installation: https://docs.docker.com/engine/install/"; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "Docker Compose (Plugin v2) fehlt."; exit 1; }

if [ -f .env ]; then
  read -r -p ".env existiert schon und wird überschrieben (alte Kopie: .env.bak). Fortfahren? [j/N] " a
  [[ "$a" =~ ^[jJyY]$ ]] || exit 0
  cp .env .env.bak
fi

echo
echo "Wie soll Heimathafen erreichbar sein?"
echo "  1) Öffentlicher Name auf einem Server (z. B. heimathafen.example.de) – echtes Zertifikat von Let's Encrypt"
echo "  2) Nur im Heimnetz mit eigenem Namen – Zertifikat der eigenen Zertifizierungsstelle (einmal aufs Handy installieren)"
echo "  3) Eigene Zertifikate (z. B. von Tailscale) in ./certs"
echo "  4) Ohne HTTPS (nur zum Ausprobieren, Push-Mitteilungen gehen dann nicht)"
read -r -p "Auswahl [1-4]: " mode

SECRET="$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')"
{
  echo "APP_SECRET=$SECRET"
  echo "HOST_PORT=3010"
} > .env

case "$mode" in
  1)
    read -r -p "Name (muss per DNS auf diesen Server zeigen): " host
    read -r -p "E-Mail für Let's Encrypt: " mail
    cat >> .env <<EOF
BASE_URL=https://$host
HOST_BIND=127.0.0.1
COMPOSE_PROFILES=https
SITE_ADDRESS=$host
TLS_ARG=$mail
ACME_EMAIL=$mail
EOF
    echo "Hinweis: Ports 80 und 443 müssen aus dem Internet erreichbar sein (Firewall/Router)."
    ;;
  2)
    read -r -p "Name im Heimnetz (z. B. heimathafen.fritz.box oder die IP): " host
    cat >> .env <<EOF
BASE_URL=https://$host
HOST_BIND=127.0.0.1
COMPOSE_PROFILES=https
SITE_ADDRESS=$host
TLS_ARG=internal
EOF
    ;;
  3)
    read -r -p "Name: " host
    read -r -p "Zertifikatsdatei in ./certs (z. B. name.crt): " crt
    read -r -p "Schlüsseldatei in ./certs (z. B. name.key): " key
    cat >> .env <<EOF
BASE_URL=https://$host
HOST_BIND=127.0.0.1
COMPOSE_PROFILES=https
SITE_ADDRESS=$host
TLS_ARG=/certs/$crt /certs/$key
EOF
    ;;
  *)
    echo "BASE_URL=http://localhost:3010" >> .env
    echo "HOST_BIND=0.0.0.0" >> .env
    ;;
esac

docker compose up -d --build
echo
echo "Fertig. Status:  docker compose ps"
echo "Logs:            docker compose logs -f"
grep -q '^BASE_URL=https' .env && echo "Aufruf:          $(grep '^BASE_URL=' .env | cut -d= -f2)" || echo "Aufruf:          http://<server>:3010"
if [ "$mode" = "2" ]; then
  echo
  echo "Heimnetz-Zertifikat: Auf jedem Gerät einmal https://$host/ca.crt öffnen (Warnung bestätigen), das Profil installieren"
  echo "und auf dem iPhone unter Einstellungen → Allgemein → Info → Zertifikatsvertrauenseinstellungen aktivieren."
fi
