# ⚓ Heimathafen

**Der Familienplaner für euer Zuhause:** Kalender, Aufgaben mit Belohnungen, Essensplan, Einkaufs- und Packlisten an einem Ort. Gedacht für ein Wanddisplay im Flur, dazu Handy und Tablet.

Alles läuft bei euch zu Hause in Docker. Kein Konto bei einem Anbieter, keine Werbung, kein Abo. Die Oberfläche ist auf Deutsch.

![Wochenkalender auf dem Wanddisplay](docs/screenshots/kalender.png)

[In 5 Minuten starten](#in-5-minuten-starten) · [Das steckt drin](#das-steckt-drin) · [Anleitungen](#anleitungen) · [Datenschutz](#eure-daten)

## Das steckt drin

### ☀️ Morgenansicht
Jeder sieht auf einen Blick, was heute ansteht: Termine, Schulbeginn, Schultasche, Morgenaufgaben, Haustier und Wetter.

![Morgenansicht mit einer Spalte je Person](docs/screenshots/morgenansicht.png)

### ✅ Aufgaben und Schätze
Kinder haken ab, Eltern geben frei, die Punkte werden gegen selbst gewählte Schätze eingelöst. Aufgaben wiederholen sich an Wochentagen, alle paar Wochen oder monatlich.

![Aufgaben je Person](docs/screenshots/aufgaben.png)
![Schätze zum Einlösen](docs/screenshots/schaetze.png)

### 🍝 Essensplan
Die Woche auf einen Blick, mit Rezepten aus Mealie oder von Webseiten. Zutaten wandern auf die Einkaufsliste, einzeln oder als Wocheneinkauf, und beim Planen kommt gleich dazu, was sonst noch fehlt – auch ohne Rezept. Wer mag, lässt sich Essen per KI vorschlagen, wählt ab, was nicht passt, und sucht zu einem Gericht ein Rezept im Web.

![Essensplan einer Woche](docs/screenshots/essensplan.png)

<img src="docs/screenshots/handy-essensvorschlaege.png" alt="Essensvorschläge zum Abwählen auf dem Handy" width="250">

### 🧳 Packlisten
Aus Vorlagen wird für jede Reise eine Liste mit den richtigen Mengen für jede Person.

![Packliste für eine Reise](docs/screenshots/packliste.png)

### 📱 Auf dem Handy

| Kalender | Aufgaben | Einkauf |
| :---: | :---: | :---: |
| <img src="docs/screenshots/handy-kalender.png" alt="Kalender auf dem Handy" width="250"> | <img src="docs/screenshots/handy-aufgaben.png" alt="Aufgaben auf dem Handy" width="250"> | <img src="docs/screenshots/handy-einkauf.png" alt="Einkaufsliste auf dem Handy" width="250"> |

### Außerdem
- **Terminregeln:** Stichwörter im Termin heben ihn hervor, zeigen einen Tageshinweis („im Büro“) oder legen Aufgaben an
- **Konfetti und Effekte:** beim Abhaken, beim Einlösen eines Schatzes, am Geburtstag und an Silvester, abschaltbar
- **Bereit für morgen?** Abends sehen, was noch fehlt: Schultasche, offene Aufgaben, Essen
- **Schatzkarten**: mehrere Tage am Stück schaffen und einen Schatz gewinnen
- **Alle Hände an Deck**: Eltern sehen, wer woran denkt und wer was macht
- **Verlauf**: Eltern sehen, wer was geändert hat, und nehmen es zurück
- **Stundenplan**, Feiertage und Schulferien
- **Haustiere** mit Pflege, Medikamenten, Gesundheit und Tiersitter-Seite
- **Fotorahmen** und Ruhemodus für das Wanddisplay
- **Familienpost**: kurze Zettel füreinander, am Board nur als Umschlag
- **Erinnerungen** aufs Handy (dafür ist HTTPS nötig)
- **Aus Foto oder Text erfassen:** Elternbrief fotografieren, Vorschläge prüfen, übernehmen (freiwillig, mit eigenem KI-Zugang)
- **Anbindungen:** Google-Kalender, Bring!, Mealie, Immich, Home Assistant
- **Automatische Datensicherung**, auch auf ein Netzlaufwerk

*Alle Bilder zeigen eine erfundene Beispielfamilie.*

## In 5 Minuten starten

Du brauchst einen Rechner mit [Docker](https://docs.docker.com/get-started/get-docker/): PC, Mac, NAS, Server oder Raspberry Pi mit 64-Bit-System.

**1.** Lege einen Ordner an und lade die Datei [`docker-compose.image.yml`](docker-compose.image.yml) hinein.

**2.** Starte Heimathafen in diesem Ordner:

```bash
docker compose -f docker-compose.image.yml up -d
```

**3.** Öffne `http://localhost:3010` (von anderen Geräten `http://<Adresse-des-Rechners>:3010`). Beim ersten Aufruf legst du Familienname, dein Konto und eine PIN an.

**4.** Lege unter **Verwaltung** (Zahnrad) die übrigen Familienmitglieder an.

Aktualisieren: `docker compose -f docker-compose.image.yml pull`, danach Schritt 2.

Für Push-Mitteilungen und die Installation als App auf dem iPhone braucht es HTTPS, siehe [Installation](docs/installation.md#https-und-deployment-auf-einem-docker-server).

## Anleitungen

| Du möchtest … | Hier steht es |
| --- | --- |
| HTTPS, Wanddisplay, Datensicherung, Benachrichtigungen einrichten | [Installation und Betrieb](docs/installation.md) |
| schnelle Antworten auf häufige Fragen (auch in der App unter „?“) | [Häufige Fragen](docs/hilfe.md) |
| wissen, wie Morgenansicht, Fotorahmen, Haustiere, Packlisten, Bring! oder Mealie funktionieren | [Handbuch](docs/handbuch.md) |
| Home Assistant oder Google-Kalender anbinden | [Anbindungen](docs/home-assistant.md) |
| am Code mitarbeiten | [Entwicklung](docs/entwicklung.md) |

## Eure Daten

Alle Daten liegen auf eurem Rechner. Nach außen geht nur, was eine Funktion braucht, die ihr nutzt: Wetter (Ortskoordinaten), Schulferien (Bundesland) sowie die Dienste, die ihr selbst verbindet. Wenn ihr das Erfassen mit KI einschaltet, geht das jeweils gewählte Foto, PDF oder der Text an den KI-Anbieter, bei Essensvorschlägen die Vorlieben und frühere Gerichte (bei der freiwilligen Rezeptsuche der Name des Gerichts und die Essensvorlieben) ([Details](docs/handbuch.md#aus-foto-oder-text-erfassen-ki-freiwillig)).

Heimathafen ist ein Freizeitprojekt ohne Gewähr. Stellt es nicht ohne HTTPS ins Internet und macht Datensicherungen.

## Lizenz

Heimathafen steht unter der [MIT-Lizenz](LICENSE). Die verwendeten Pakete behalten ihre eigenen Lizenzen, siehe [THIRD-PARTY-LICENSES.txt](THIRD-PARTY-LICENSES.txt)
(nach Änderungen an den Abhängigkeiten neu erzeugen mit `node scripts/licenses.mjs`).

Daten zur Laufzeit: Wetter von [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0, die freie Schnittstelle nur für nicht kommerzielle Nutzung),
Ferientermine von [OpenHolidays](https://openholidaysapi.org/) (ODbL).
