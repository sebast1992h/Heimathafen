# Heimathafen

Der Familienplaner für zu Hause: ein gemeinsamer Kalender, Aufgaben mit Punkten und Freigabe durch die Eltern, Schätze zum Einlösen, Essensplan, Listen und vieles mehr. Gedacht für ein Wanddisplay im Flur, dazu Handy und Tablet. Alles läuft lokal als ein einzelner Docker-Container (Next.js + SQLite), die Oberfläche ist auf Deutsch.

## Funktionen

- **Kalender:** Wochen-, Tages- und Monatsansicht, Termine mit Wiederholung und Erinnerung, Feiertage und Schulferien, Terminsuche, Anbindung an Google-Kalender.
- **Aufgaben und Schätze:** Tageszeiten, Wochentage, einmalige Aufgaben, Punkte, Freigabe durch Eltern, Fortschrittsring, Schätze zum Einlösen, Punkteverlauf.
- **Backlog und Expeditionen:** Aufgaben sammeln, mit Zeitschätzung auf Tage legen, größere Vorhaben als Expedition bündeln.
- **Essen und Listen:** Essensplan mit Rezepten (auch aus Mealie), Einkaufslisten mit Bring!-Abgleich, versteckte Geschenklisten.
- **Packlisten:** Vorlagen für Familien, daraus je Reise eine Liste mit den richtigen Mengen für jede Person, Countdown, Wettervorschläge, Rückblick.
- **Stundenplan** für Schulkinder, Schultasche in der Morgenansicht.
- **Haustiere** als eigene Mitgliedsart: Pflege, Gesundheit, Futtervorrat, Tiersitter-Seite, Regenbogenbrücke.
- **Wanddisplay:** Morgenansicht mit Wetter, Fotorahmen, Ruhemodus, Live-Aktualisierung.
- **Erinnerungen und Push** aufs Handy, Benachrichtigungen in der App.
- **Home Assistant:** Aufgaben automatisch anlegen, etwa wenn die Waschmaschine fertig ist, und den Tagesüberblick für Durchsagen und Automationen lesen.
- **Verwaltung** mit Profilen, Einstellungen und automatischer **Datensicherung** auf ein Netzlaufwerk.

## Starten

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
- Update: neuen Stand entpacken (`.env`, `certs/` behalten), dann `./scripts/update.sh` (sichert vorher automatisch).
- Sicherung: `./scripts/backup.sh` → `backups/heimathafen-<Datum>.tar.gz` (Datenbank, Bilder, Schlüssel; die letzten 14 bleiben). Tipp: per Cron täglich, z. B. `0 3 * * * cd /pfad/heimathafen && ./scripts/backup.sh`.
- Zurückspielen: `docker compose down && ./scripts/restore.sh backups/<datei>.tar.gz && docker compose up -d`.
- Logs: `docker compose logs -f`; Zustand: `docker compose ps`.
- Firewall auf dem V-Server: nur 22, 80, 443 (und UDP 443) öffnen. Port 3010 ist bei Betriebsart 1–3 nur lokal gebunden.
- Den Ordner `backups/` und die `.env` (enthält den Schlüssel) nicht weitergeben. Ohne `APP_SECRET`/`.secret` sind gespeicherte Zugangsdaten (Google, Bring!, Mealie) nicht lesbar.

## Wanddisplay

1. Auf dem Display-Gerät mit einem Elternkonto anmelden und **„Dieses Gerät ist das Wanddisplay“** ankreuzen
   (oder später unter Verwaltung → Benachrichtigungen und Gerät).
2. Das Gerät bleibt ein Jahr angemeldet. Ansehen und Abhaken ist frei, Bearbeiten und Freigeben braucht die PIN
   eines Elternteils (Schloss oben rechts, 2 Minuten gültig).
3. Kiosk-Start auf dem Pi, zum Beispiel:
   `chromium-browser --kiosk --noerrdialogs --disable-infobars http://<server>:3010`
4. Tippen auf ein Profilbild filtert die Ansicht. Punkte für „Allgemein“-Aufgaben gehen an das gewählte Profil.

## Schulferien und freie Tage

Unter Verwaltung → Ansicht und Feiertage wählst du das Bundesland und schaltest „Schulferien anzeigen“ ein oder aus (ohne schulpflichtige Kinder einfach aus).
Die Ferientermine holt der Server aus der freien Schnittstelle openholidaysapi.org (Lizenz ODbL, kein Konto, nur Bundesland und Zeitraum werden übertragen), speichert sie lokal und aktualisiert sie höchstens einmal pro Woche.
Ohne Internet bleiben die zuletzt geladenen Termine sichtbar. Sie erscheinen als mehrtägige Einträge im Kalender und in der Morgenansicht, und die Stunden samt Schultasche entfallen dann.

**Bewegliche Ferientage, Brückentage, Kita-Schließtage** legt jede Schule oder Kita selbst fest, deshalb stehen sie in keiner Datenquelle. Lege sie als ganztägigen Termin an und hake „Kein Unterricht oder Kita zu“ an
(mit den betroffenen Personen oder ohne Angabe für alle). Dann entfallen an diesen Tagen Stundenplan und Schultasche in der Morgenansicht.
Nur zum Testen, nie produktiv: `HOLIDAYS_API_BASE`.

## Live-Aktualisierung

Geöffnete Seiten (Display, Handys) aktualisieren sich nach etwa einer Sekunde von selbst, sobald irgendwo etwas gespeichert wurde. Zur Sicherheit lädt jede Seite zusätzlich alle 60 Sekunden nach.
Offene Formulare werden dabei nicht gestört. Der Proxy muss Server-Sent Events durchreichen, die mitgelieferte Caddy-Konfiguration tut das.

## Morgenansicht

Für das Wandtablet im Querformat: Eine Spalte pro Person (auch Eltern), dazu „Familie“ für Termine ohne Person, Feiertage und allgemeine Morgenaufgaben.
Pro Person: Termine heute, Aufgaben mit der Tageszeit „Morgens“ (Antippen hakt ab), Stunden aus dem Stundenplan mit Schulbeginn und die Schultasche.
Oben stehen Uhr, Datum, Wetter und ein Kleidungshinweis.

- **Einstellen:** Verwaltung → Morgenansicht (Zeitfenster, Wochenende, Ort fürs Wetter). Standard ist aus. „Ansehen“ zeigt sie jederzeit als Vorschau.
- **Automatik:** Nur das als Wanddisplay eingerichtete Gerät wechselt im Zeitfenster selbst in die Morgenansicht und danach zurück. „Morgenansicht beenden“ beendet sie für den Rest des Tages.
- **Schultasche:** Beim Stundenplan-Eintrag das Feld „Mitnehmen“ ausfüllen (z. B. „Sportbeutel, Flöte“). Die Morgenansicht fasst die Felder aller heutigen Stunden zusammen, doppelte Einträge entfallen. Abhaken gilt nur für den Tag.
- **Wetter:** Der Server fragt Open-Meteo ab (kostenlos, ohne Konto, nur Ortskoordinaten gehen raus) und speichert das Ergebnis 30 Minuten. Der Ort wird einmal gesucht und gewählt. Ohne Internet bleibt das Wetterfeld einfach weg.
- Nur zum Testen, nie produktiv: `WEATHER_API_BASE`, `GEOCODE_API_BASE`.

## Fotorahmen und Ruhemodus

Nur für das Wanddisplay (Anmeldung im Anzeigemodus). Einrichten unter **Verwaltung → Fotorahmen und Ruhemodus**.

- **Fotorahmen:** Nach einstellbarer Ruhezeit (1–120 Min, Standard 5) zeigt das Display eine Diashow (5–300 s pro Foto, Überblendung, gemischt). Jede Berührung beendet sie. Die erste Berührung bedient nichts darunter.
- **Ruhemodus:** Zeitfenster (z. B. 22:00–06:30, auch über Mitternacht). Das Display wird schwarz, wahlweise mit einer schwach leuchtenden, wandernden Uhr oder ganz schwarz. Eine Berührung weckt es für 2 Minuten.
- **Vorrang:** Morgenansicht vor Ruhemodus vor Fotorahmen. Im Zeitfenster der Morgenansicht bleibt das Display also immer an.
- **Hinweis:** Ein Browser kann die Hintergrundbeleuchtung nicht abschalten, der Bildschirm wird nur schwarz. Auf dem Raspberry Pi geht das zusätzlich per Skript, je nach System z. B. `wlr-randr --output HDMI-A-1 --off`, `vcgencmd display_power 0` oder `xset dpms force off` (per Cron zu den Ruhezeiten).

### Woher die Fotos kommen

Zwei Quellen, umschaltbar unter „Ändern“:

1. **Hochgeladene Fotos** („Fotos“-Knopf): mehrere auf einmal, JPG, PNG oder WebP, bis 8 MB je Foto, höchstens 300.
2. **Bilderordner** (z. B. ein Netzwerkordner auf dem NAS). Der Ordner muss auf dem **Rechner, auf dem Docker läuft**, eingebunden sein. Heimathafen bekommt ihn nur lesend und kann nichts daran ändern.

   1. Netzwerkordner auf dem Server-Rechner einbinden, z. B. unter Linux per SMB in `/etc/fstab`:
      `//nas/Familienfotos /mnt/familienfotos cifs ro,credentials=/root/.smb,uid=1000,iocharset=utf8,vers=3.0 0 0`
      (auf dem Mac: im Finder verbinden, der Ordner liegt dann unter `/Volumes/Familienfotos`).
   2. In `.env` eintragen: `FRAME_PHOTOS_DIR=/mnt/familienfotos`
   3. `docker compose up -d` (der Ordner wird als `/photos` nur lesend eingehängt).
   4. In der Verwaltung als Quelle „Bilderordner“ wählen, optional einen Unterordner angeben (z. B. `Familie/2025`).

   Es werden JPG, PNG und WebP gefunden, in Unterordnern bis 5 Ebenen tief, höchstens 1000 Bilder. Versteckte Dateien und Verknüpfungen werden ignoriert. Neue Bilder erscheinen nach spätestens einer Minute. Beschädigte Dateien werden in der Diashow übersprungen.

In beiden Fällen werden die Bilder auf 1920×1200 verkleinert und alle Metadaten (auch Ortsangaben) entfernt. Verkleinerte Ordnerbilder liegen im Datenordner (`frame-cache`), damit der Raspberry Pi sie nicht jedes Mal neu berechnen muss. Alle Bilder sind nur nach der Anmeldung abrufbar. Ohne eingebundenen Ordner zeigt die Verwaltung einen Hinweis.

## Haustiere

Haustiere sind Mitglieder ohne Anmeldung. Sie stehen unter **Tiere** (links in der Leiste). Anlegen, ändern und alles Vertrauliche braucht entsperrte Eltern, das Eintragen von Füttern, Gassi und Medikamenten dürfen alle.

- **Profil:** Name, Tierart, Rasse, Foto, Farbe, Geburtstag und „Zuhause seit“ (beides erscheint als jährlicher Eintrag im Kalender), Chip, Versicherung, Tierarzt, Futter, Notizen und Hinweise für den Tiersitter. Archivieren statt Löschen bewahrt alles auf und schaltet die Aufgaben ab. **Regenbogenbrücke:** Beim Abschied „🌈 Regenbogenbrücke“ wählen (mit Datum). Das Profil bleibt mit Fotos und Verlauf als Erinnerung in einem eigenen Bereich auf der Tiere-Seite, Aufgaben, Medikamente und Erinnerungen enden. „Wieder aktivieren“ nimmt es zurück.
- **Pflege-Routinen:** „Aufgaben aus Vorlage“ legt je nach Tierart die üblichen Aufgaben an (Hund: Gassi, Füttern, Fell; Katze: Füttern, Katzenklo, Spielen; Kleintiere, Vögel, Fische, Pferde ebenso). Person fest oder **wöchentlich abwechselnd**, mit Punkten und optionaler Freigabe wie jede Aufgabe. Normale Aufgaben können auch einem Tier und einer Pflegeart zugeordnet werden (Aufgabenformular).
- **„Schon gefüttert?“:** Ein Tipp trägt Pflege mit Uhrzeit und Person ein und erledigt die passende offene Aufgabe gleich mit. Wurde dasselbe in den letzten 4 Stunden schon eingetragen, wird nachgefragt. Umgekehrt trägt das Abhaken einer Tieraufgabe automatisch ins Protokoll ein. Die Tageskarte und der Verlauf der letzten 7 Tage stehen beim Tier.
- **Medikamente:** Dosis, Uhrzeiten, Zeitraum, optional ein Vorrat, der bei jeder Gabe heruntergezählt wird. Abhaken auf der Tierkarte und in der Morgenansicht.
- **Gesundheit (nur Eltern):** Impfung, Entwurmung, Zeckenschutz und eigene Einträge mit Abstand in Tagen. „Erledigt“ setzt die nächste Fälligkeit. Dazu Gewichtsverlauf, Kosten (Jahressumme) und Dokumente (Impfpass als PDF oder Foto, nur für entsperrte Eltern abrufbar und nie zwischengespeichert).
- **Erinnerungen:** Die Eltern bekommen in der Glocke (und per Push) eine Meldung 14 Tage, 3 Tage vor und am Tag der Fälligkeit, wenn eine Medikamentengabe nach der Uhrzeit offen ist, und wenn das Futter nur noch 5 Tage reicht.
- **Einkauf:** „Futter fast leer“ setzt das Futter auf die Einkaufsliste (die mit Bring! verbundene, sonst „Einkauf“) ohne Doppelte. „Neue Packung angebrochen“ startet den Vorrat neu.
- **Termine:** Im Terminformular kann ein Tier gewählt werden (Tierarzt). Der Termin erscheint dann auch auf der Tierkarte und in der Tierspalte.
- **Wanddisplay und Morgenansicht:** Jedes Tier hat eine eigene Spalte mit Schnelleinträgen, Medikamenten und Terminen. Die Pflegeaufgaben stehen in der Spalte der zuständigen Person.
- **Abwesenheit und Vertretung:** Unter Tiere eintragen, wer wann nicht da ist und wer die Tieraufgaben übernimmt. Das gilt in der Aufgabenliste, in den Punkten und in den Erinnerungen, nur für Tieraufgaben.
- **Tiersitter:** Beim Tier „Tiersitter-Seite“ öffnen und drucken oder als PDF speichern. Sie enthält nur das Tier (Tagesablauf, Futter, Medikamente, Tierarzt, Notfallkontakt, Hinweise), keine Kosten, Dokumente oder Familiendaten. Es gibt bewusst keinen öffentlichen Link.

## Ablauf Aufgaben und Punkte

Kind hakt ab, Aufgabe steht auf „Wartet auf Freigabe“. Ein Elternteil entsperrt und gibt unter „Freigaben“ frei,
erst dann werden Punkte gebucht. Einlösen von Schätzen funktioniert genauso (Anfrage, Bestätigung, Abzug).
Eltern, die mit eigenem Konto auf dem Handy angemeldet sind, brauchen für ihre eigenen Aufgaben keine Freigabe.

Bleibt eine **einmalige Aufgabe** offen, wandert sie auf den nächsten Tag mit und steht dort als „⏰ Überfällig seit …“, bis sie erledigt oder von den Eltern gelöscht wird. Wiederkehrende Aufgaben werden nicht mitgenommen. „Koffer packen“ aus einer Packliste bleibt nur bis zum Abreisetag stehen.

## Home Assistant: Aufgaben anlegen

Home Assistant (oder jedes andere Programm) kann eine einmalige Aufgabe für heute anlegen, etwa „Wäsche aufhängen“, wenn die Waschmaschine fertig ist.

1. Unter **Verwaltung → Verbindungen → Home Assistant** auf **Schlüssel erzeugen** tippen und den Schlüssel kopieren. Er wird nur einmal angezeigt. Er darf Aufgaben anlegen und den Tagesüberblick lesen (siehe unten), sonst nichts, und lässt sich jederzeit widerrufen.
2. In Home Assistant in `secrets.yaml` eintragen: `heimathafen_token: "Bearer hh_…"`
3. In `configuration.yaml` ergänzen (Adresse anpassen) und Home Assistant neu starten:

```yaml
rest_command:
  heimathafen_aufgabe:
    url: "http://192.168.1.20:3010/api/v1/aufgaben"
    method: post
    headers:
      authorization: !secret heimathafen_token
    content_type: "application/json"
    payload: >-
      {"titel": {{ titel | to_json }},
       "person": {{ person | default("") | to_json }},
       "emoji": {{ emoji | default("") | to_json }},
       "schaetze": {{ schaetze | default(1) | to_json }},
       "tageszeit": {{ tageszeit | default("tagsueber") | to_json }},
       "freigabe": {{ freigabe | default(true) | to_json }}}
```

4. Beispiel für eine Automation mit einer Steckdose, die den Verbrauch misst (Name des Sensors anpassen):

```yaml
automation:
  - alias: "Waschmaschine fertig"
    triggers:
      - trigger: numeric_state
        entity_id: sensor.waschmaschine_leistung
        below: 5
        for: "00:03:00"
    actions:
      - action: rest_command.heimathafen_aufgabe
        data:
          titel: "Wäsche aufhängen"
          emoji: "🧺"
```

Manche Maschinen ziehen mitten im Programm kurz wenig Strom. Dann die Wartezeit verlängern.

| Feld | Bedeutung | ohne Angabe |
| --- | --- | --- |
| `titel` | Name der Aufgabe (Pflicht, bis 100 Zeichen) | |
| `person` | Name wie im Profil | Allgemein |
| `emoji` | Symbol | keines |
| `schaetze` | 0 bis 100 | 1 |
| `tageszeit` | `morgens`, `tagsueber`, `abends` | `tagsueber` |
| `freigabe` | Eltern müssen freigeben | `true` |

Ist eine Aufgabe mit demselben Titel heute schon offen, entsteht keine zweite (mit `person` zählen nur die Aufgaben dieser Person). Antworten: `201` angelegt, `200` war schon offen, `400` Angaben falsch (mit Erklärung), `401` Schlüssel ungültig.

Home Assistant muss Heimathafen im Netzwerk erreichen. Läuft nur noch HTTPS mit selbst signiertem Zertifikat, `https://…` eintragen und `verify_ssl: false` ergänzen.

## Home Assistant: Tagesüberblick lesen

`GET /api/v1/uebersicht` liefert den heutigen Tag, mit demselben Schlüssel wie oben. Ein Schlüssel, der vor dieser Funktion erzeugt wurde, darf nur Aufgaben anlegen: dann unter **Verwaltung → Verbindungen → Home Assistant** auf **Neuer Schlüssel** tippen und `secrets.yaml` anpassen.

In `configuration.yaml` ergänzen (Adresse und Namen anpassen):

```yaml
rest:
  - resource: "http://192.168.1.20:3010/api/v1/uebersicht"
    headers:
      authorization: !secret heimathafen_token
    scan_interval: 60
    sensor:
      - name: "Heimathafen offene Aufgaben"
        value_template: "{{ value_json.aufgaben.offen }}"
      - name: "Heimathafen Durchsage"
        value_template: "{{ value_json.datum }}"
        json_attributes:
          - ansage
    binary_sensor:
      - name: "Heimathafen Schultag"
        value_template: "{{ value_json.schultag_heute }}"
      - name: "Heimathafen Mia alles erledigt"
        value_template: >-
          {{ value_json.personen | selectattr('name', 'eq', 'Mia')
             | map(attribute='aufgaben.alles_erledigt') | first | default(false) }}
```

Beispiel für die Morgendurchsage (Lautsprecher und Sprachausgabe anpassen):

```yaml
automation:
  - alias: "Morgendurchsage"
    triggers:
      - trigger: time
        at: "07:00:00"
    actions:
      - action: tts.speak
        target:
          entity_id: tts.piper
        data:
          media_player_entity_id: media_player.kueche
          message: "{{ state_attr('sensor.heimathafen_durchsage', 'ansage') }}"
```

Die Antwort enthält außerdem:

| Feld | Inhalt |
| --- | --- |
| `datum`, `uhrzeit`, `wochentag` | Stand der Antwort |
| `schultag_heute`, `schultag_morgen` | hat mindestens ein Kind Unterricht? |
| `aufgaben` | Anzahl gesamt, offen, wartet auf Freigabe, erledigt, `alles_erledigt` und die Liste `offene` |
| `personen` | je Person Aufgaben, `schule` (Beginn, Ende, Fächer, Tasche, noch fehlende Sachen oder `frei_wegen`) und `schule_morgen` |
| `termine`, `termine_morgen` | Termine samt Feiertagen und Schulferien |
| `essen` | Gerichte je Mahlzeit (`frueh`, `mittag`, `abend`) |
| `tiere` | Pflege von heute und offene Medikamente |
| `reise` | `abreise_heute`, `laeuft`, `naechste` mit `in_tagen` |
| `ansage` | fertiger Text zum Vorlesen |

`alles_erledigt` ist erst wahr, wenn alle Aufgaben des Tages freigegeben sind. Ohne eigene Aufgaben ist es falsch.

## Google-Kalender anbinden

Heimathafen liest Google-Kalender über die Google Calendar API (lesend und schreibend) und gleicht alle 5 Minuten ab.
Einmalige Einrichtung (steht auch in der App unter Verwaltung → Google-Kalender):

1. Auf console.cloud.google.com ein Projekt anlegen und die **Google Calendar API** aktivieren.
2. In der Google Auth Platform die App anlegen (Zielgruppe: Extern) und unter „Zielgruppe“ **App veröffentlichen**.
   Bleibt sie im Status „Testing“, laufen die Verbindungen nach 7 Tagen ab.
3. Einen Client vom Typ **Webanwendung** erstellen, als Weiterleitungs-URI `http://localhost:3010/api/google/callback`
   eintragen (Port wie in `HOST_PORT`).
4. Client-ID und Secret in Heimathafen eintragen, dann **am Docker-Rechner** über `http://localhost:3010` anmelden und
   „Google-Konto verbinden“ wählen. Google erlaubt als Rücksprung-Adresse nur `localhost` oder HTTPS. Die Verbindung
   ist einmalig, danach läuft der Abgleich im Hintergrund und braucht keinen Browser.
5. Kalender auswählen und festlegen, ob es ein **Familienkalender** (Name vor dem Titel) oder ein **persönlicher Kalender** ist.

**Namen im Titel:** In einem Familienkalender wird „Papa: Einkaufen gehen“ zu „Einkaufen gehen“ für Papa. Mehrere Namen
(„Mama und Papa: …“, „Mama/Papa: …“) und „Alle:“ werden erkannt. Weitere Schreibweisen pro Person (zum Beispiel „Mami“)
trägst du im Profil unter „Weitere Namen im Google-Kalender“ ein. Steht vor dem Doppelpunkt kein bekannter Name
(„Termin: Zahnarzt“), bleibt der Titel unverändert und der Termin gilt für alle.

## Listen und Bring!

Unter „Listen“ gibt es beliebig viele Listen (Einkauf und alles andere). Jeder kann Einträge hinzufügen, abhaken und
entfernen, Listen anlegen und löschen darf nur ein Elternteil.

**Bring! verbinden** (Verwaltung → Bring!): Mit E-Mail und Passwort anmelden (nicht über Apple oder Google), dann eine
Bring!-Liste mit einer Heimathafen-Liste verknüpfen (neu anlegen oder bestehende wählen). Der Abgleich läuft in beide Richtungen:

- Neue Einträge in Heimathafen landen sofort in Bring! (mit Menge), neue Einträge aus Bring! erscheinen hier.
- Abhaken und Entfernen wirkt auf beiden Seiten. „Abgehakt“ entspricht in Bring! dem Verlauf („zuletzt gekauft“).
  Der Bring!-Verlauf selbst wird nicht übernommen.
- Abgeglichen wird jede Minute und sofort nach Änderungen. Ändern beide Seiten gleichzeitig, gilt der Stand von Bring!.
- Einträge lassen sich in Heimathafen nicht umbenennen (löschen und neu anlegen), weil Bring! Namen nicht nachträglich ändert.

Bring! hat keine offizielle Schnittstelle für eigene Apps. Heimathafen nutzt dieselbe wie die Bring!-App
(Adresse und Kopfzeilen aus den quelloffenen Bibliotheken `node-bring-api` und `bring-api`). Sie kann sich ändern; dann erscheint
ein Fehler in der Verwaltung und an der Liste, die Listen in Heimathafen funktionieren weiter. Das Passwort wird verschlüsselt
im Datenordner gespeichert (mit dem Schlüssel aus `APP_SECRET` oder `/data/.secret`).

## Packlisten

Unter „Listen“ schaltest du oben zwischen **Listen**, **Packlisten** und **Vorlagen** um. Vorlagen und das Planen von Reisen
sind Sache der Eltern (am Wanddisplay nach der PIN). Abhaken, Ergänzen und „Fehlt“ gehen für alle; Kinder ergänzen am eigenen
Gerät nur für sich selbst.

**So fängst du an**

1. Trage unter Verwaltung → Profile die **Geburtsdaten** der Kinder ein. Daraus ergibt sich, wer als Baby, Kleinkind, Kind oder
   Teenager packt. Maßgeblich ist das Alter am Abreisetag. Ohne Geburtsdatum gilt die Rolle im Profil.
2. Öffne „Vorlagen“ und übernimm die **Startvorlage** (128 Einträge, 10 Reisearten) oder importiere deine alten Einträge (siehe unten).
3. Lege eine Reise an: mit „+ Neue Packliste“ oder aus einem einmaligen Termin im Kalender (auch aus Google). Vor dem Anlegen siehst du, wie viele Einträge herauskommen.

**Vorlagen:** Jeder Eintrag gehört zu einer oder mehreren Reisearten oder ist als Grundausstattung immer dabei. Er gilt je Person,
einmal für alle, je Haustier oder je Haustier, das zu Hause bleibt. Die Menge ist fest oder pro Tag mit Obergrenze. Mehrere Einträge
lassen sich markieren und gemeinsam ändern. Bestehende Packlisten bleiben, wie sie sind; beim Speichern eines Eintrags kannst du ihn auf Wunsch dort ergänzen.

**Packen**
- Drei Zeitpunkte (vorher erledigen, einpacken, kurz vor Abfahrt) und drei Ansichten (Personen, Kategorien, Gepäck).
- **Fehlt** setzt einen Eintrag auf die Einkaufsliste (die mit Bring! verbundene, sonst „Einkauf“) ohne Doppelte.
- **Gepäckstücke** gehören der Familie. Hat eines einen Besitzer, landen dessen Sachen zuerst darin.
- **Aufgabe „Koffer packen“** je Kind: erledigt sich, sobald alles aus „Einpacken“ abgehakt ist, danach Freigabe und Punkte wie gewohnt.
- **Reise geändert?** Beim Bearbeiten werden nur unberührte Einträge angepasst. Abgehaktes, Ergänztes und von Hand Geändertes bleibt.
  Wird der verknüpfte Termin verschoben, fragt die Packliste nach.

**Rundherum:** Der Countdown steht ab 30 Tage vorher in der Kopfzeile (auf Tablets im Hochformat fehlt dafür der Platz). Eltern werden 7, 2 und 1 Tag vorher ab 17 Uhr erinnert, wenn noch
etwas offen ist. Am Abreisetag zeigt die Morgenansicht, was noch in den Koffer muss.

**Wettervorschläge:** Suche beim Ziel den Ort und wähle ihn aus. Reicht die Vorhersage bis zur Reise (höchstens 16 Tage), schlägt Heimathafen
passende Einträge vor. Hinzugefügt wird nur, was du bestätigst. An Open-Meteo gehen nur der Suchbegriff und die Koordinaten.

**Nach der Reise** lädt ein kurzer **Rückblick** ein: Was war zu viel, was hat gefehlt? Vorlagen ändern sich nur dort, wo du einen Haken setzt.
Danach, spätestens nach 14 Tagen, liegt die Liste im Archiv. „Als Kopie neu starten“ übernimmt Reisearten, Mitreisende und selbst Ergänztes.

### Umstieg von SmartFamilyChecklist

1. Öffne im Browser `http://<server>:8090/api/master-items` (Adresse deines alten Tools) und speichere die Seite als `.json`-Datei.
2. In Heimathafen: Listen → Vorlagen → „Importieren“. Personen, Urlaubsarten und Kategorien zuordnen, Vorschau prüfen, übernehmen.
   Ein zweiter Import derselben Datei legt nichts doppelt an.
3. Laufende Checklisten werden nicht übernommen, die packst du im alten Tool zu Ende.
4. Vor dem Abschalten die alte Datenbank sichern: `docker compose exec db pg_dump -U checklist checklist > checkliste.sql`

## Essensplan, Rezepte und Mealie

Unter „Essen“ planst du pro Tag Frühstück, Mittag und Abend (Reiter „Plan“) und sammelst Rezepte (Reiter „Rezepte“).
Jede Kachel kann sein:

- **Rezept aus Mealie:** Im Auswahlfenster tippst du den Namen, Heimathafen sucht live in Mealie. Titel, Bild und Zutaten kommen von dort,
  „In Mealie öffnen“ springt zum Rezept. Geplant wird nur in Heimathafen, Mealies Wochenplaner und Einkaufslisten werden nicht benutzt.
- **Rezept von einer Webseite:** Adresse in das Suchfeld einfügen. Titel, Bild und Zutaten werden aus den Rezeptdaten der Seite gelesen
  (schema.org), sonst aus dem Vorschaubild der Seite. Hat eine Seite nichts Brauchbares, bleibt ein Emoji. Ein eigenes Bild lädst du im Reiter „Rezepte“ hoch.
- **Freier Eintrag** („Spaghetti“) und **Reste**.

Beim Eintragen fragt Heimathafen: **„Zutaten auf die Einkaufsliste setzen?“** Bei „Ja“ wählst du die Liste (eine mit Bring! verbundene ist
vorausgewählt) und kannst einzelne Zutaten abwählen. Was schon offen auf der Liste steht, wird nicht doppelt eingetragen. Über Bring! landen die
Zutaten danach in der App. Dasselbe geht später noch einmal über die Kachel („Zutaten auf eine Liste setzen“).

**Mealie verbinden** (Verwaltung → Mealie, nur Admin): Adresse mit IP und Port eintragen, zum Beispiel `192.168.1.20:9925`, und einen API-Token
(in Mealie: Profilbild → Einstellungen → API-Tokens). Läuft Mealie auf demselben Rechner wie Heimathafen, nimm die Netzwerk-Adresse des Rechners,
nicht `localhost` (das wäre innerhalb des Containers Heimathafen selbst). Die Verbindung wird beim Speichern geprüft.

Bilder werden verkleinert im Datenordner (`/data/images`) gespeichert, damit das Display schnell bleibt und auch ohne Mealie oder Internet Bilder zeigt.
**Fehler 500 beim Hinzufügen eines Mealie-Rezepts:** Das kommt von Mealie selbst. Heimathafen zeigt dazu Mealies Fehlertext an, die
Server-Logs von Heimathafen enthalten die Zeile `[mealie] GET /api/recipes/… -> 500 (…)`. Steht im Mealie-Log
`no such column: ingredient_units_1.standard_quantity`, fehlt in Mealies Datenbank eine Spalte: Die Datenbank-Migration von Mealie ist nach einem
Update nicht (vollständig) durchgelaufen. Dann lässt sich das Rezept auch in Mealie selbst nicht öffnen. Abhilfe liegt in Mealie (Datenordner
sichern, Mealie neu starten und im Start-Log nach Migrationsfehlern suchen). Heimathafen speichert solche Rezepte trotzdem mit Titel und Bild und
holt die Zutaten nach, sobald Mealie sie wieder liefert.

Webadressen für Rezepte werden nur aus dem Internet geladen, nie aus dem Heimnetz (Schutz vor Missbrauch). Mealie ist davon ausgenommen.

## Wetter mit Kleidungsempfehlung

Sobald unter **Verwaltung → Anzeige → Morgenansicht** ein Ort eingestellt ist, stehen Wetter und Kleidungsempfehlung in der Kopfzeile jeder Seite, auch wenn die Morgenansicht ausgeschaltet ist. Antippen zeigt Tiefst- und Höchstwert, Regenrisiko und die ganze Empfehlung. Auf schmaleren Tablets erscheint in der Kopfzeile nur die Temperatur. Die Daten kommen von Open-Meteo und werden 30 Minuten zwischengespeichert.

## Profilfotos, Listen, Punkteverlauf, Essensplan kopieren, Google schreiben

**Profilfotos:** Beim Bearbeiten eines Profils (Verwaltung) ein Foto hochladen. Es wird quadratisch auf 256 px zugeschnitten und überall statt
der Initiale angezeigt. „Foto entfernen“ im selben Formular.

**Listen:** Einträge lassen sich durch Antippen bearbeiten (Name, Menge, Kategorie) oder entfernen. Listen können nach Kategorien gruppiert werden
(Obst & Gemüse, Milch, Vorrat …, einstellbar pro Liste). Die Kategorie wird aus dem Namen erkannt, auch bei Zutaten aus dem Essensplan und
Einträgen aus Bring!. Änderst du sie von Hand, merkt sich Heimathafen das für diesen Artikel. Bei Bring!-Listen werden Mengenänderungen
übertragen. Eine Umbenennung läuft als „alten Eintrag entfernen, neuen anlegen“, weil Bring! Namen nicht ändern kann. Die Kategorien selbst
bleiben in Heimathafen (Bring! sortiert in der App nach eigenen Kategorien).

**Punkte-Verlauf:** Unter „Schätze“ der Reiter „Verlauf“: alle Buchungen nach Tagen, filterbar nach Person, mit Stand nach jeder Buchung,
Gesamtstand und Wochensumme (+ / −).

**Mehrere Gänge je Mahlzeit:** Tippe auf eine geplante Mahlzeit → „+ Gang hinzufügen“. Als Gang stehen Vorspeise, Hauptgericht, Beilage, Dessert oder ein eigener Name zur Wahl; die Zelle zeigt alle Gänge in Essensreihenfolge. Jeder Gang lässt sich einzeln ändern, ersetzen oder entfernen. Kopieren nimmt immer die ganze Mahlzeit mit, „überschreiben“ ersetzt die ganze Zielmahlzeit.

**Essensplan kopieren:** Tippe auf eine Mahlzeit → „Kopieren …“ (anderer Tag und andere Mahlzeit möglich), auf einen Tageskopf → ganzen Tag
kopieren, oder oben „Woche kopieren …“ (die Zielwoche ergibt sich aus dem gewählten Datum). Schon geplante Mahlzeiten im Ziel werden
übersprungen, außer „überschreiben“ ist angekreuzt. Zutaten werden beim Kopieren nicht auf die Einkaufsliste gesetzt.

**Termine nach Google schreiben:** Heimathafen fragt beim Verbinden Lese- **und** Schreibzugriff auf Termine an. Bereits verbundene Konten
sind „nur lesend“: Unter Verwaltung → Google-Kalender „Schreibzugriff aktivieren“ wählen und dabei alle Häkchen gesetzt lassen. Neue Termine
speicherst du im Terminformular wahlweise nur in Heimathafen oder in einem Google-Kalender (Standard einstellbar in der Verwaltung). In einem
Familienkalender wird der Titel wie bei dir üblich geschrieben („Papa: Einkaufen gehen“, „Mama und Papa: Elternabend“), sodass die Namenserkennung
ihn wieder richtig zuordnet. Termine aus beschreibbaren Google-Kalendern lassen sich auch in Heimathafen ändern und löschen, bei Serien gilt das für den
einzelnen Termin. Kalender mit nur Leserechten (z. B. Feiertage) und Geburtstagskalender bleiben schreibgeschützt, ebenso Termine über Mitternacht.
Neue Termine mit Wiederholung werden als Google-Serie angelegt.

**Aufgaben am Handy:** Auf dem Handy (schmale Bildschirme) zeigt „Aufgaben“ eine Person: Foto, Name, Punktestand, Fortschrittsbalken („2/5“),
darunter der Umschalter Morgens / Tagsüber / Abends mit der Zahl offener Aufgaben und große Karten zum Abhaken. Angezeigt wird die Person, die oben
in der Kopfzeile angetippt ist, sonst die angemeldete. Das Auge blendet Erledigtes aus. Aufgaben „für alle“ stehen mit in der Liste, die Punkte
gehen an die angezeigte Person und zählen im Fortschritt mit, solange sie offen sind oder von dieser Person erledigt wurden. Das Plus an der
Person legt eine Aufgabe für sie an (Tageszeit passend zum gewählten Umschalter), nach links oder rechts wischen wechselt den Tag. Das Auge merkt
sich seine Einstellung auf dem Gerät, und in der Kopfzeile ist die angezeigte Person hervorgehoben. Tablets und Displays behalten die Spalten pro Person.

**Fortschrittsring:** Um jedes Profil in der Kopfzeile läuft ein Ring in der Personenfarbe, der sich im Uhrzeigersinn schließt, je mehr der
eigenen Tagesaufgaben erledigt sind (heute, nach der Zeitzone der Familie). Als erledigt zählt auch, was noch auf die Freigabe wartet. Aufgaben
„für alle“ zählen hier nicht. Wer heute keine eigenen Aufgaben hat, behält den gewohnten, einfarbigen Ring. Fahre mit der Maus über das Profil
(oder halte es gedrückt), um zu sehen, wie viele Aufgaben es genau sind. Der Ring aktualisiert sich nach dem Abhaken von selbst.

## Aufgaben-Backlog und geschätzte Zeit

- **Backlog** (nur Eltern): Auf der Aufgabenseite oben „Backlog“. Dort sammelst du einmalige Aufgaben ohne Tag. Schnell anlegen mit Titel und Enter, Details über „Bearbeiten“ (Symbol, mögliche Personen, Zeit, Tageszeit, Punkte, Freigabe).
- **Mehrere Personen** sind im Backlog möglich. Beim **Auf Tag legen** muss genau eine gewählt werden. Der Dialog zeigt je Person, wie viel an dem Tag schon geplant ist.
- Mit „Auf Tag legen“ (auch für mehrere markierte Aufgaben) wird die Aufgabe zu einer normalen einmaligen Aufgabe und verschwindet aus dem Backlog. „Rückgängig“ direkt danach oder später im Aufgabenformular „Zurück ins Backlog“ (nur solange sie nicht erledigt wurde).
- **Ziehen:** Am Griff ⠿ lässt sich eine Aufgabe (oder alle markierten) umsortieren (Sortierung „Meine Reihenfolge“, ohne Personenfilter) oder auf einen Tag im Streifen über der Liste fallen lassen. Bei genau einer möglichen Person wird sofort zugewiesen, sonst fragt ein Dialog nach der Person. Funktioniert mit Maus und Touch.
- **Geschätzte Zeit** ist bei jeder Aufgabe optional. Sie steht auf der Karte, und pro Person und Tag wird die Summe angezeigt (Desktop-Spalte und Handy-Kopf).
- Kinder sehen den Backlog nicht und können ihn auch nicht per Direktaufruf erreichen. Am Wanddisplay nur nach PIN-Entsperrung.

## Verwaltung, Schulkinder und „Mein Gerät“

- Die **Verwaltung** erreichst du nur über das Zahnrad oben rechts. Es erscheint für Eltern, am Wandtablet erst nach Eingabe der PIN. Sie ist in Reiter gegliedert: Familie, Aufgaben, Anzeige, Verbindungen (Google, Bring!, Mealie), Benachrichtigungen und Gerät, Datensicherung. Per Link geht jeder Reiter direkt, z. B. `/verwaltung?tab=sicherung`.
- Kinder sehen statt des Zahnrads ein 👤 **Mein Gerät** mit Benachrichtigungen und Abmelden.
- **Schulkind:** Im Profil jedes Kindes gibt es die Einstellung „Schulkind“. Der Menüpunkt **Stundenplan** (und die Schultasche in der Morgenansicht) erscheint nur, wenn mindestens ein Kind als Schulkind markiert ist, und zeigt nur die Schulkinder. Bestehende Kinder mit Stundenplan wurden beim Update automatisch als Schulkind markiert.

## Expeditionen (größere Vorhaben im Backlog)

Eine **Expedition** bündelt viele kleine Aufgaben zu einem Vorhaben, etwa „Kinderzimmer umgestalten“ (wie ein Epic mit seinen Teilaufgaben). Nur für Eltern bzw. entsperrt, wie der Backlog.

- **Aufgaben → 🧭 Expeditionen**: Karten mit Fortschrittsbalken, Wunschtermin, Abschnitte „Geschafft 🎉“ und Archiv.
- **Detailseite**: Aufgaben schnell eintragen (landen im Backlog), gegliedert in *Im Backlog*, *Geplant*, *Wartet auf Freigabe*, *Geschafft*. „Im Backlog planen“ öffnet den Backlog mit Filter auf die Expedition.
- **Backlog**: Filter nach Expedition („Ohne Expedition“ inklusive), Schnell-Eingabe ordnet bei aktivem Filter automatisch zu, im Formular lässt sich die Expedition wählen. Beim Einplanen auf einen Tag bleibt die Zuordnung erhalten.
- **Fortschritt**: Aufgaben, die erledigt sind und auf Freigabe warten, zählen schon als geschafft. Gelöschte Aufgaben zählen nicht mit.
- **Löschen** einer Expedition behält alle Aufgaben (sie sind danach nur ohne Expedition). Archivieren blendet sie aus den Auswahlen aus.
- Der Name steht zentral in `src/lib/expedition-core.ts` (`EXP`) und lässt sich dort ändern.

## Ansicht, Feiertage, Suche, Stundenplan, Listen

- **Verwaltung → Anzeige → Ansicht und Feiertage** (zentral, nur Eltern): Wochenansicht „Montag bis Sonntag“ oder „rollierend“ (immer 7 Tage; ein Regler legt fest, wie viele Tage vor heute links stehen, 0 bis 6, der Rest liegt nach heute), Bundesland für die Feiertage (Standard Schleswig-Holstein) und Feiertage ein oder aus.
- **Feiertage** werden ohne Internet berechnet und als ganztägige Einträge angezeigt. Teilfeiertage einzelner Gemeinden fehlen bewusst.
- **Terminsuche:** Lupe in der Kalenderleiste. Sucht in Titel, Ort, Google-Originaltitel, Personen und Feiertagen (90 Tage zurück, gut ein Jahr voraus). Serien zeigen den nächsten Termin.
- **Duplizieren:** In Termin und Aufgabe gibt es „Duplizieren“ (auch bei beschreibbaren Google-Terminen, die Kopie wird im selben Google-Kalender angelegt).
- **„+N“:** Überlappen mehr Termine als nebeneinander passen (Woche 2, Tag 4), zeigt „+N“ eine Liste der übrigen. Das gilt auch für ganztägige Einträge.
- **Stundenplan** (eigener Bereich, manuell je Person): Fach, Wochentage, Zeit, Raum, Notiz. Eltern legen an und ändern, alle sehen. Mehrere Wochentage lassen sich auf einmal anlegen.
- **Listen:** Sortierung je Liste „Neueste zuerst“, „A–Z“ oder „Eigene Reihenfolge“ (Ziehen am Griff ⠿). **Versteckte Liste** (🎁): nur Eltern sehen sie, Kinder weder in der Liste noch per Link, und am Wanddisplay nur nach PIN.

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

Nur für Tests, **nie produktiv setzen:** `PUSH_MOCK_FILE` (statt zu senden in eine Datei schreiben), `REMINDER_TICK_MS` (Prüfintervall).

## Entwicklung

```bash
npm install
npm run dev      # http://localhost:3010, Daten in ./data
npm test         # Logik-Tests (Datum, Wiederholung, Layout)
npm run db:generate   # nach Änderungen an src/db/schema.ts neue Migration erzeugen
```

## Lizenz

Heimathafen steht unter der [MIT-Lizenz](LICENSE). Die verwendeten Pakete behalten ihre eigenen Lizenzen, siehe [THIRD-PARTY-LICENSES.txt](THIRD-PARTY-LICENSES.txt)
(nach Änderungen an den Abhängigkeiten neu erzeugen mit `node scripts/licenses.mjs`).

Daten zur Laufzeit: Wetter von [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0, die freie Schnittstelle nur für nicht kommerzielle Nutzung),
Ferientermine von [OpenHolidays](https://openholidaysapi.org/) (ODbL).
