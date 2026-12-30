# Installation und Betrieb

[Zurück zur Übersicht](../README.md)

- [Starten](#starten)
- [HTTPS und Deployment auf einem Docker-Server](#https-und-deployment-auf-einem-docker-server)
- [Wanddisplay](#wanddisplay)
- [Datensicherung](#datensicherung)
- [Benachrichtigungen (Erinnerungen und Push)](#benachrichtigungen-erinnerungen-und-push)

## Starten

Am schnellsten geht es mit dem [fertigen Image](../README.md#in-5-minuten-starten). Wer selbst aus dem Quellcode bauen will:

```bash
docker compose up -d --build
```

Dann `http://<server>:3010` öffnen. In einer `.env`-Datei neben der Compose-Datei kannst du mit `HOST_PORT=3020` einen anderen Port wählen und anschließend neu starten. Beim ersten Aufruf führt dich die Einrichtung durch
(Familienname, dein Konto, PIN). Alle Daten liegen im Docker-Volume `heimathafen-data`.

Hinweis Raspberry Pi: Das Bauen des Images ist dort langsam und braucht viel Arbeitsspeicher. Besser auf dem PC bauen:
`docker buildx build --platform linux/arm64 -t heimathafen:latest --load .` und das Image auf den Pi übertragen.

## HTTPS und Deployment auf einem Docker-Server

Push-Mitteilungen und die App-Installation auf dem iPhone brauchen HTTPS. Dafür ist ein Caddy-Container als Proxy dabei
(Zertifikate holt und erneuert er selbstständig). Voraussetzung: Docker mit Compose-Plugin.

**Schnellweg (geführt):**

```bash
unzip heimathafen.zip -d heimathafen && cd heimathafen
./scripts/install.sh
```

Das Skript fragt nach der Betriebsart, schreibt die `.env` (mit zufälligem `APP_SECRET`), baut und startet alles.

| Betriebsart | Wann | Was du brauchst |
|---|---|---|
| 1 Öffentlicher Name | V-Server | DNS-Eintrag (A/AAAA) auf den Server, Ports 80 und 443 offen. Zertifikat von Let's Encrypt, automatisch. |
| 2 Heimnetz | Heimserver, Pi | Ein Name im Heimnetz (z. B. `heimathafen.fritz.box`) oder die IP. Einmal `https://<name>/ca.crt` auf jedem Gerät öffnen und das Zertifikat installieren (iPhone: danach unter Einstellungen → Allgemein → Info → Zertifikatsvertrauenseinstellungen aktivieren). |
| 3 Eigene Zertifikate | z. B. Tailscale (`tailscale cert <name>`) | `.crt` und `.key` in den Ordner `certs/` legen. |
| 4 Ohne HTTPS | Ausprobieren | Nichts. Push geht dann nicht. |

Von Hand geht es genauso: `.env.example` nach `.env` kopieren, `COMPOSE_PROFILES=https`, `SITE_ADDRESS`, `TLS_ARG` und `BASE_URL=https://…` setzen,
`HOST_BIND=127.0.0.1` (dann ist die App nur über den Proxy erreichbar), danach `docker compose up -d --build`.

**Wichtig:** `BASE_URL` muss mit `https://` beginnen und genau der Adresse im Browser entsprechen (Cookies werden dann als „secure“ gesetzt,
und der Google-Rückkehrlink passt). Bei Google Cloud muss die Weiterleitungs-URI `https://<name>/api/google/callback` lauten, falls du den Namen änderst.
Für ein Wanddisplay den Kiosk-Start mit der https-Adresse aufrufen.

**Betrieb:**
- Update mit fertigem Image: `docker compose -f docker-compose.image.yml pull && docker compose -f docker-compose.image.yml up -d`
- Update aus dem Quellcode: neuen Stand entpacken (`.env`, `certs/` behalten), dann `./scripts/update.sh` (sichert vorher automatisch).
- Sicherung: `./scripts/backup.sh` → `backups/heimathafen-<Datum>.tar.gz` (Datenbank, Bilder, Schlüssel; die letzten 14 bleiben). Tipp: per Cron täglich, z. B. `0 3 * * * cd /pfad/heimathafen && ./scripts/backup.sh`.
- Zurückspielen: `docker compose down && ./scripts/restore.sh backups/<datei>.tar.gz && docker compose up -d`.
- Logs: `docker compose logs -f`; Zustand: `docker compose ps`.
- Firewall auf dem V-Server: nur 22, 80, 443 (und UDP 443) öffnen. Port 3010 ist bei Betriebsart 1–3 nur lokal gebunden.
- Den Ordner `backups/` und die `.env` (enthält den Schlüssel) nicht weitergeben. Ohne `APP_SECRET`/`.secret` sind gespeicherte Zugangsdaten (Google, Bring!, Mealie) nicht lesbar.

## Passwort vergessen

- **Ein anderes Elternteil** setzt unter Verwaltung → Familie → Bearbeiten ein neues Passwort, auf seinem Gerät oder am Wanddisplay nach der PIN. Dort lässt sich auch die PIN neu setzen. Eltern können so auch die Anmeldung des Admins ändern.
- **Niemand kommt mehr hinein:** `docker exec heimathafen node reset-password.mjs` zeigt die Anmeldungen, mit E-Mail-Adresse dahinter setzt der Befehl ein neues Passwort, zeigt es an und meldet die Person überall ab. In Portainer: Containers → heimathafen → Console, dort nur `node reset-password.mjs …`.
- Heimathafen verschickt keine E-Mails, deshalb gibt es keinen Link zum Zurücksetzen.

## Wanddisplay

1. Auf dem Display-Gerät mit einem Elternkonto anmelden und **„Dieses Gerät ist das Wanddisplay“** ankreuzen
   (oder später unter Verwaltung → Benachrichtigungen und Gerät).
2. Das Gerät bleibt ein Jahr angemeldet. Ansehen und Abhaken ist frei, Bearbeiten und Freigeben braucht die PIN
   eines Elternteils (Schloss in der Kopfzeile, 2 Minuten gültig; läuft sie bei offenem Formular ab, fragt Heimathafen nach).
3. Kiosk-Start auf dem Pi, zum Beispiel:
   `chromium-browser --kiosk --noerrdialogs --disable-infobars http://<server>:3010`
4. Tippen auf ein Profilbild filtert die Ansicht. Punkte für „Allgemein“-Aufgaben gehen an das gewählte Profil.

## Datensicherung

Heimathafen sichert sich selbst: jeden Tag zur eingestellten Uhrzeit (Standard 03:00) entsteht eine Datei `heimathafen-JJJJMMTT-HHMMSS.tar.gz` mit der Datenbank (konsistenter Schnappschuss, auch im laufenden Betrieb), den Bildern und Dokumenten und dem Schlüssel für die gespeicherten Zugangsdaten. Nach jeder erfolgreichen neuen Sicherung werden die ältesten gelöscht, sodass nur die eingestellte Anzahl bleibt (Standard 7). Fehlgeschlagene Sicherungen löschen nichts. Verpasst der Rechner die Uhrzeit, wird die Sicherung beim nächsten Start nachgeholt.

**Zielordner (z. B. Netzlaufwerk).** Der Ordner wird in der `.env` festgelegt, weil Docker ihn von außen in den Container legt:

```bash
# .env
BACKUP_DIR=/mnt/nas/heimathafen-backups
```

Das Netzlaufwerk muss auf dem Rechner eingebunden sein (Mac: im Finder verbinden, dann liegt es unter `/Volumes/<Name>`; Linux: per `mount`/`fstab`). Der Container schreibt als Benutzer mit der Nummer 1000, dieser braucht Schreibrechte (bei SMB/CIFS z. B. die Mount-Option `uid=1000,gid=1000`). Nach einer Änderung: `docker compose up -d`. Ohne `BACKUP_DIR` wird in den Ordner `./backups` neben der `docker-compose.yml` gesichert. Den Ordner vor dem ersten Start selbst anlegen (`mkdir backups`), sonst legt Docker ihn unter Linux als root an und die App kann nicht hineinschreiben (dann: `sudo chown 1000:1000 backups`). In der Verwaltung unter „Datensicherung“ siehst du, ob der Ordner beschreibbar ist, und bekommst eine Warnung, wenn er auf demselben Datenträger liegt wie die Daten.

**Einstellungen** (Verwaltung → Datensicherung → Ändern): ein/aus, Uhrzeit, Anzahl der aufbewahrten Sicherungen. „Jetzt sichern“ startet sofort eine Sicherung.

**Wiederherstellen.** In der Verwaltung steht hinter jeder Sicherung „Wiederherstellen“. Heimathafen prüft die Datei (kein unzulässiger Inhalt, Datenbank heil), legt eine Sicherheitskopie des jetzigen Stands an (`heimathafen-vor-restore-…`, die letzten 3 bleiben), spielt die Sicherung beim Neustart ein und startet sich dazu neu (`restart: unless-stopped` im Compose). Der bisherige Stand liegt zusätzlich im Datenordner unter `.restore-old`. Läuft die App nicht (Notfall), geht es weiterhin per Skript: `docker compose down; ./scripts/restore.sh <datei>` (die Dateien haben dasselbe Format).

**Gut zu wissen:**
- Im Archiv liegt auch der Schlüssel (`.secret`), mit dem die Zugangsdaten (Google, Bring!, Mealie) verschlüsselt sind. Wer die Sicherung lesen kann, kann diese entschlüsseln. Das Netzlaufwerk also nur für Berechtigte freigeben. Setzt du `APP_SECRET` in der `.env`, liegt der Schlüssel nicht im Archiv, dann bewahre ihn selbst sicher auf.
- Der Fotorahmen-Ordner und der Zwischenspeicher für verkleinerte Bilder gehören nicht dazu.
- Beim manuellen Sichern von Hand weiterhin möglich: `docker compose cp heimathafen:/data ./backup-$(date +%F)`.

## Benachrichtigungen (Erinnerungen und Push)

**Glocke (🔔):** Meldungen erscheinen immer in der App, auch ohne HTTPS. Ausgelöst werden sie durch
Termin-Erinnerungen (Standard 30 Minuten vorher, pro Person unter *Verwaltung → Benachrichtigungen und Gerät* und pro Termin einstellbar),
Aufgaben-Erinnerungen („Erinnerung um“ an der Aufgabe, nur solange sie offen ist), wartende Freigaben und Schatz-Anfragen (Eltern) sowie
die Freigabe einer Aufgabe (Kind). Jede Meldung kommt pro Ereignis genau einmal.

**Push aufs Handy:** Browser erlauben Push nur über **HTTPS** (oder `localhost`). Für das iPhone zusätzlich: Heimathafen in Safari öffnen →
Teilen → *Zum Home-Bildschirm*, die App von dort starten und dann unter *Verwaltung → Benachrichtigungen und Gerät* „Auf diesem Gerät aktivieren“ antippen (iOS 16.4 oder neuer).
Mögliche HTTPS-Wege im Heimnetz: `tailscale serve`, ein Caddy-Reverse-Proxy mit eigener Domain, oder mkcert (Zertifikat auf jedem Gerät installieren).
Die Push-Schlüssel (VAPID) werden beim ersten Gebrauch erzeugt; der private Schlüssel liegt verschlüsselt in der Datenbank.

Nur für Tests, **nie produktiv setzen:** `PUSH_MOCK_FILE` (statt zu senden in eine Datei schreiben), `REMINDER_TICK_MS` (Prüfintervall), `AI_API_BASE` (ersetzt die Adresse der KI-Anbieter).

## Versionen

Das fertige Image `latest` enthält immer das letzte Release. Welche Version läuft, steht unter **Verwaltung → Neuigkeiten**; dort lässt sich auch der Hinweis auf neue Versionen einschalten. Mehr unter [Versionen und Releases](releases.md).
