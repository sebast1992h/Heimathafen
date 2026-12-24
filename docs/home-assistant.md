# Home Assistant und Google-Kalender

[Zurück zur Übersicht](../README.md)

- [Home Assistant: Aufgaben anlegen](#home-assistant-aufgaben-anlegen)
- [Home Assistant: Tagesüberblick lesen](#home-assistant-tagesüberblick-lesen)
- [Home Assistant: Aufgaben abhaken](#home-assistant-aufgaben-abhaken)
- [Home Assistant: Ruhemodus am Display](#home-assistant-ruhemodus-am-display)
- [Google-Kalender anbinden](#google-kalender-anbinden)

## Home Assistant: Aufgaben anlegen

Home Assistant (oder jedes andere Programm) kann eine einmalige Aufgabe für heute anlegen, etwa „Wäsche aufhängen“, wenn die Waschmaschine fertig ist.

1. Unter **Verwaltung → Verbindungen → Home Assistant** auf **Schlüssel erzeugen** tippen und den Schlüssel kopieren. Er wird nur einmal angezeigt. Er darf Aufgaben anlegen und abhaken und den Tagesüberblick lesen (siehe unten), sonst nichts, und lässt sich jederzeit widerrufen.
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

## Home Assistant: Aufgaben abhaken

Ein NFC-Sticker am Futternapf oder ein Sensor kann eine Aufgabe von heute als erledigt melden. Das wirkt wie das Antippen durch ein Kind: Aufgaben mit Freigabe warten auf die Eltern, Schätze gibt es erst danach.

Dafür braucht es einen Schlüssel, der nach dieser Funktion erzeugt wurde (sonst **Neuer Schlüssel** tippen und `secrets.yaml` anpassen). Wer den Schlüssel hat, kann auch Aufgaben ohne Freigabe abhaken und damit Schätze gutschreiben.

In `configuration.yaml` unter `rest_command:` ergänzen und Home Assistant neu starten:

```yaml
  heimathafen_erledigt:
    url: "http://192.168.1.20:3010/api/v1/erledigt"
    method: post
    headers:
      authorization: !secret heimathafen_token
    content_type: "application/json"
    payload: >-
      {"titel": {{ titel | to_json }},
       "person": {{ person | default("") | to_json }},
       "tageszeit": {{ tageszeit | default("") | to_json }}}
```

Beispiel mit NFC-Sticker (den Sticker vorher in der Home-Assistant-App unter **Einstellungen → Tags** beschreiben):

```yaml
automation:
  - alias: "Sticker am Futternapf"
    triggers:
      - trigger: tag
        tag_id: "DEINE-TAG-ID"
    actions:
      - action: rest_command.heimathafen_erledigt
        data:
          titel: "Balu füttern"
```

Für einen Sensor nur den Auslöser tauschen, zum Beispiel:

```yaml
    triggers:
      - trigger: state
        entity_id: binary_sensor.muellraum_tuer
        to: "on"
```

| Feld | Bedeutung |
| --- | --- |
| `titel` | Name der Aufgabe wie in Heimathafen (Pflicht) |
| `person` | wer es war; nötig, wenn mehrere Personen diese Aufgabe haben. Bei allgemeinen Aufgaben bekommt diese Person die Schätze |
| `tageszeit` | `morgens`, `tagsueber`, `abends`; nötig, wenn es die Aufgabe mehrmals am Tag gibt |

Erneutes Melden ändert nichts, und zurücknehmen lässt sich über die Schnittstelle nichts. Antworten: `200` gemeldet oder schon erledigt, `404` heute keine solche Aufgabe, `409` nicht eindeutig (oder Packlisten-Aufgabe), `400` Angaben falsch, `401` Schlüssel ungültig, `403` Schlüssel darf nicht abhaken.

## Home Assistant: Ruhemodus am Display

Ein Schalter in Home Assistant, der das Wanddisplay schlafen legt (schwarz mit wandernder Uhr). Dafür braucht es einen Schlüssel, der nach Einführung dieser Funktion erzeugt wurde: **Verwaltung → Verbindungen → Home Assistant → Neuer Schlüssel**, dann `secrets.yaml` anpassen.

In `configuration.yaml` ergänzen (Adresse anpassen) und Home Assistant neu starten:

```yaml
switch:
  - platform: rest
    name: Heimathafen Ruhemodus
    unique_id: heimathafen_ruhemodus
    resource: "http://192.168.1.20:3010/api/v1/display"
    headers:
      Authorization: !secret heimathafen_token
      Content-Type: application/json
    body_on: '{"ruhe": true}'
    body_off: '{"ruhe": false}'
    is_on_template: "{{ value_json.ruhe }}"
    scan_interval: 30
```

Beispiel-Automationen (Zone `home`, Personen nach Bedarf anpassen):

```yaml
automation:
  - alias: Heimathafen Ruhe, wenn alle weg sind
    triggers:
      - trigger: numeric_state
        entity_id: zone.home
        below: 1
    actions:
      - action: switch.turn_on
        target:
          entity_id: switch.heimathafen_ruhemodus
  - alias: Heimathafen wach, wenn jemand kommt
    triggers:
      - trigger: numeric_state
        entity_id: zone.home
        above: 0
    actions:
      - action: switch.turn_off
        target:
          entity_id: switch.heimathafen_ruhemodus
```

Die Automationen lösen nur beim Wechsel aus. Wer das Display berührt, beendet die Ruhe; der Schalter zeigt danach beim nächsten Abfragen „aus“ und bleibt es, bis wieder alle gegangen sind.

Statt der Zonen geht derselbe Schalter auch mit jedem anderen Auslöser. Der Bildschirm selbst bleibt beleuchtet, nur das Bild wird dunkel.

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
