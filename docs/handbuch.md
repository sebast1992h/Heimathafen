# Handbuch

[Zurück zur Übersicht](../README.md) · Kurze Antworten: [Häufige Fragen](hilfe.md)

- [Schulferien und freie Tage](#schulferien-und-freie-tage)
- [Live-Aktualisierung](#live-aktualisierung)
- [Morgenansicht](#morgenansicht)
- [Bereit für morgen?](#bereit-für-morgen)
- [Fotorahmen und Ruhemodus](#fotorahmen-und-ruhemodus)
- [Haustiere](#haustiere)
- [Alle Hände an Deck](#alle-hände-an-deck)
- [Ablauf Aufgaben und Punkte](#ablauf-aufgaben-und-punkte)
- [Konfetti und Effekte](#konfetti-und-effekte)
- [Listen und Bring!](#listen-und-bring)
- [Packlisten](#packlisten)
- [Essensplan, Rezepte und Mealie](#essensplan-rezepte-und-mealie)
- [Wetter mit Kleidungsempfehlung](#wetter-mit-kleidungsempfehlung)
- [Profilfotos, Listen, Punkteverlauf, Essensplan kopieren, Google schreiben](#profilfotos-listen-punkteverlauf-essensplan-kopieren-google-schreiben)
- [Aufgaben-Backlog und geschätzte Zeit](#aufgaben-backlog-und-geschätzte-zeit)
- [Verwaltung, Schulkinder und „Mein Gerät“](#verwaltung-schulkinder-und-mein-gerät)
- [Expeditionen (größere Vorhaben im Backlog)](#expeditionen-größere-vorhaben-im-backlog)
- [Terminregeln](#terminregeln)
- [Ansicht, Feiertage, Suche, Stundenplan, Listen](#ansicht-feiertage-suche-stundenplan-listen)

## Am Handy

Auf dem Handy bleibt oben nur eine Zeile. Der runde Knopf mit ▾ wählt, wen du siehst. Seltene Aktionen wie Expeditionen, Backlog, Freigaben, Suche oder „Woche kopieren“ stehen unter **⋯**. Filter im Backlog und im Verlauf öffnest du über **Filter**, die Wochenleiste über **Woche**. Die Uhr zeigt das Handy selbst, deshalb fehlt sie hier. Der Plus-Knopf verschwindet beim Runterscrollen und kommt beim Hochscrollen wieder.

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

## Familien-Tafel

Die Startansicht des Wanddisplays (Anmeldung im Anzeigemodus), auf anderen Geräten gibt es sie nicht. Links die Termine von heute, morgen und den nächsten Tagen, daneben eine Karte für jeden, der heute Aufgaben hat (dazu „Allgemein“ und „Tiere“), unten Frühstück, Mittag und Abend von heute und das Essen von morgen. Aufgaben lassen sich direkt abhaken. Über „Tafel“ in der Navigation kommst du jederzeit zurück.

- **Einstellen:** Verwaltung → Anzeige → Familien-Tafel. Eingeschaltet ist sie von Anfang an.
- **Zurück zur Tafel:** nach 1 Minute ohne Berührung (0–60 Minuten einstellbar, 0 = nie). Ein offenes Formular oder die Verwaltung bleiben 10 Minuten stehen.
- **Mit Fotorahmen:** Nach dessen Ruhezeit wechseln sich Fotos und Tafel ab (je 60 Sekunden, einstellbar). Morgenansicht und Ruhemodus haben weiterhin Vorrang.

## Morgenansicht

Für das Wandtablet im Querformat: Eine Spalte pro Person (auch Eltern), dazu „Familie“ für Termine ohne Person, Feiertage und allgemeine Morgenaufgaben.
Pro Person: Termine heute, Aufgaben mit der Tageszeit „Morgens“ (Antippen hakt ab), Stunden aus dem Stundenplan mit Schulbeginn und die Schultasche.
Oben stehen Uhr, Datum, Wetter und ein Kleidungshinweis.

- **Einstellen:** Verwaltung → Morgenansicht (Zeitfenster, Wochenende, Ort fürs Wetter). Standard ist aus. „Ansehen“ zeigt sie jederzeit als Vorschau.
- **Automatik:** Nur das als Wanddisplay eingerichtete Gerät wechselt im Zeitfenster selbst in die Morgenansicht und danach zurück. „Morgenansicht beenden“ beendet sie für den Rest des Tages.
- **Schultasche:** Beim Stundenplan-Eintrag das Feld „Mitnehmen“ ausfüllen (z. B. „Sportbeutel, Flöte“). Die Morgenansicht fasst die Felder aller heutigen Stunden zusammen, doppelte Einträge entfallen. Abhaken gilt nur für den Tag.
- **Wetter:** Der Server fragt Open-Meteo ab (kostenlos, ohne Konto, nur Ortskoordinaten gehen raus) und speichert das Ergebnis 30 Minuten. Der Ort wird einmal gesucht und gewählt. Ohne Internet bleibt das Wetterfeld einfach weg.
- Nur zum Testen, nie produktiv: `WEATHER_API_BASE`, `GEOCODE_API_BASE`.

Überfällige Aufgaben stehen hier unter „⏰ Überfällig“, auch wenn sie zum Nachmittag oder Abend gehören. Abhaken zählt für heute: Eine tägliche Abendaufgabe ist damit auch für heute Abend erledigt.

## Bereit für morgen?

Das Gegenstück zur Morgenansicht für den Abend. Oben steht, was noch fehlt, darunter je Person: Schulbeginn, Termine von morgen, die Schultasche für morgen und die Aufgaben, die heute noch offen sind. Dazu kommen die Tiere (offene Aufgaben und Medikamente), eine Reise, die morgen beginnt, das Essen und das Wetter von morgen mit Kleidungshinweis.

- **Öffnen:** Aufgaben → „🌙 Bereit für morgen?“ (am Handy unter ⋯), auf der Familien-Tafel ab mittags.
- **Automatik:** Verwaltung → Anzeige → „Bereit für morgen?“. Standard ist aus, das Zeitfenster 18 bis 20 Uhr. Nur das Wanddisplay wechselt von selbst, und erst nach einer Minute ohne Berührung. Freitags und samstags bleibt sie aus, wenn du sie nicht dazuschaltest; vor einer Reise erscheint sie trotzdem.
- **„Für heute fertig“** beendet sie bis zum nächsten Abend.
- **Schultasche:** Was abends abgehakt wird, ist in der Morgenansicht schon gepackt.
- **Essen:** „Essen planen“ erscheint nur, wenn ihr den Essensplan in letzter Zeit benutzt habt und für morgen noch gar nichts eingetragen ist.
- **Vorrang:** Im Zeitfenster bleibt das Display an, Fotorahmen und Ruhemodus warten. Nur die Ruhe von Home Assistant geht vor.

## Fotorahmen und Ruhemodus

Nur für das Wanddisplay (Anmeldung im Anzeigemodus). Einrichten unter **Verwaltung → Fotorahmen und Ruhemodus**.

- **Fotorahmen:** Nach einstellbarer Ruhezeit (1–120 Min, Standard 5) zeigt das Display eine Diashow (5–300 s pro Foto, Überblendung, gemischt). Jede Berührung beendet sie. Die erste Berührung bedient nichts darunter.
- **Ruhemodus:** Zeitfenster (z. B. 22:00–06:30, auch über Mitternacht). Das Display wird schwarz, wahlweise mit einer schwach leuchtenden, wandernden Uhr oder ganz schwarz. Eine Berührung weckt es für 2 Minuten.
- **Vorrang:** Morgenansicht vor Ruhemodus vor Fotorahmen. Im Zeitfenster der Morgenansicht bleibt das Display also immer an.
- **Von Home Assistant aus:** Ist niemand zu Hause, kann Home Assistant den Ruhemodus mit wandernder Uhr einschalten ([Anleitung](home-assistant.md#home-assistant-ruhemodus-am-display)). Diese Ruhe geht auch der Morgenansicht vor und bleibt an, bis Home Assistant sie beendet oder jemand das Display berührt.
- **Hinweis:** Ein Browser kann die Hintergrundbeleuchtung nicht abschalten, der Bildschirm wird nur schwarz. Auf dem Raspberry Pi geht das zusätzlich per Skript, je nach System z. B. `wlr-randr --output HDMI-A-1 --off`, `vcgencmd display_power 0` oder `xset dpms force off` (per Cron zu den Ruhezeiten).

### Woher die Fotos kommen

Drei Quellen, umschaltbar unter „Ändern“:

1. **Hochgeladene Fotos** („Fotos“-Knopf): mehrere auf einmal, JPG, PNG oder WebP, bis 8 MB je Foto, höchstens 300.
2. **Bilderordner** (z. B. ein Netzwerkordner auf dem NAS). Der Ordner muss auf dem **Rechner, auf dem Docker läuft**, eingebunden sein. Heimathafen bekommt ihn nur lesend und kann nichts daran ändern.

   1. Netzwerkordner auf dem Server-Rechner einbinden, z. B. unter Linux per SMB in `/etc/fstab`:
      `//nas/Familienfotos /mnt/familienfotos cifs ro,credentials=/root/.smb,uid=1000,iocharset=utf8,vers=3.0 0 0`
      (auf dem Mac: im Finder verbinden, der Ordner liegt dann unter `/Volumes/Familienfotos`).
   2. In `.env` eintragen: `FRAME_PHOTOS_DIR=/mnt/familienfotos`
   3. `docker compose up -d` (der Ordner wird als `/photos` nur lesend eingehängt).
   4. In der Verwaltung als Quelle „Bilderordner“ wählen, optional einen Unterordner angeben (z. B. `Familie/2025`).

   Es werden JPG, PNG und WebP gefunden, in Unterordnern bis 5 Ebenen tief, höchstens 1000 Bilder. Versteckte Dateien und Verknüpfungen werden ignoriert. Neue Bilder erscheinen nach spätestens einer Minute. Beschädigte Dateien werden in der Diashow übersprungen.

3. **Immich** (ab Version 3.2): Alben, Favoriten oder Personen aus deinem eigenen Immich.

   1. In Immich im Browser einen API-Schlüssel erzeugen (Profilbild → Kontoeinstellungen → API-Schlüssel) und nur `album.read`, `asset.read`, `asset.view` und `person.read` anhaken. Damit kann Heimathafen nichts ändern oder löschen.
   2. In Heimathafen unter **Verwaltung → Verbindungen → Immich** Adresse (z. B. `192.168.1.20:2283`) und Schlüssel eintragen.
   3. Unter **Verwaltung → Anzeige → Fotorahmen** auf „Fotos aus Immich“ tippen und auswählen. Speichern macht Immich zur Quelle.

   - **Einzelne Fotos aussuchen:** in Immich ein Album anlegen (z. B. „Wanddisplay“), hier auswählen und am Handy füllen. In ein geteiltes Album können mehrere Personen Fotos legen.
   - Alben, Favoriten und Personen ergänzen sich. „Nie zeigen“ und der Zeitraum gelten immer. Ohne Auswahl wird nichts gezeigt, nie die ganze Mediathek. Videos werden ausgelassen, Archiviertes erscheint nur, wenn es in einem gewählten Album liegt.
   - Passen mehr Fotos als „Fotos pro Tag“ (20–500, Standard 200), wird jeden Tag neu ausgelost. Berücksichtigt werden die neuesten 20.000.
   - Abgeglichen wird stündlich und über „Jetzt abgleichen“. Was in Immich aus der Auswahl verschwindet, verschwindet dabei auch hier.
   - Die Fotos liegen verkleinert im Datenordner (`frame-cache/immich`, nicht in der Datensicherung). Ist Immich aus, läuft der Fotorahmen damit weiter.

In allen Fällen werden die Bilder auf 1920×1200 verkleinert und alle Metadaten (auch Ortsangaben) entfernt. Verkleinerte Ordnerbilder liegen im Datenordner (`frame-cache`), damit der Raspberry Pi sie nicht jedes Mal neu berechnen muss. Alle Bilder sind nur nach der Anmeldung abrufbar. Ohne eingebundenen Ordner zeigt die Verwaltung einen Hinweis.

## Haustiere

Haustiere sind Mitglieder ohne Anmeldung. Sie stehen unter **Tiere** (links in der Leiste). Anlegen, ändern und alles Vertrauliche braucht entsperrte Eltern, das Eintragen von Füttern, Gassi und Medikamenten dürfen alle.

- **Profil:** Name, Tierart, Rasse, Foto, Farbe, Geburtstag und „Zuhause seit“ (beides erscheint als jährlicher Eintrag im Kalender), Chip, Versicherung, Tierarzt, Futter, Notizen und Hinweise für den Tiersitter. Archivieren statt Löschen bewahrt alles auf und schaltet die Aufgaben ab. **Regenbogenbrücke:** Beim Abschied „🌈 Regenbogenbrücke“ wählen (mit Datum). Das Profil bleibt mit Fotos und Verlauf als Erinnerung in einem eigenen Bereich auf der Tiere-Seite, Aufgaben, Medikamente und Erinnerungen enden. „Wieder aktivieren“ nimmt es zurück.
- **Pflege-Routinen:** „Aufgaben aus Vorlage“ legt je nach Tierart die üblichen Aufgaben an (Hund: Gassi, Füttern, Fell; Katze: Füttern, Katzenklo, Spielen; Kleintiere, Vögel, Fische, Pferde ebenso). Person fest oder **abwechselnd**, mit Punkten und optionaler Freigabe wie jede Aufgabe. Normale Aufgaben können auch einem Tier und einer Pflegeart zugeordnet werden (Aufgabenformular).
- **„Schon gefüttert?“:** Ein Tipp trägt Pflege mit Uhrzeit und Person ein und erledigt die passende offene Aufgabe gleich mit. Wurde dasselbe in den letzten 4 Stunden schon eingetragen, wird nachgefragt. „↩“ nimmt den Eintrag zurück, öffnet die Aufgabe wieder und bucht ihre Punkte zurück. Umgekehrt trägt das Abhaken einer Tieraufgabe automatisch ins Protokoll ein. Die Tageskarte und der Verlauf der letzten 7 Tage stehen beim Tier.
- **Medikamente:** Dosis, Uhrzeiten, Zeitraum, optional ein Vorrat, der bei jeder Gabe heruntergezählt wird. Abhaken auf der Tierkarte, in der Morgenansicht und unter **Aufgaben**: Am großen Bildschirm hat jedes Tier mit Gaben dort eine eigene Spalte, am Handy stehen sie unter der Liste der gewählten Person. Abhaken geht nur für den heutigen Tag. Punkte gibt es dafür nicht.
- **Gesundheit (nur Eltern):** Impfung, Entwurmung, Zeckenschutz und eigene Einträge mit Abstand in Tagen. „Erledigt“ setzt die nächste Fälligkeit. Dazu Gewichtsverlauf, Kosten (Jahressumme) und Dokumente (Impfpass als PDF oder Foto, nur für entsperrte Eltern abrufbar und nie zwischengespeichert).
- **Erinnerungen:** Die Eltern bekommen in der Glocke (und per Push) eine Meldung 14 Tage, 3 Tage vor und am Tag der Fälligkeit, wenn eine Medikamentengabe nach der Uhrzeit offen ist, und wenn das Futter nur noch 5 Tage reicht.
- **Einkauf:** „Futter fast leer“ setzt das Futter auf die Einkaufsliste (die mit Bring! verbundene, sonst „Einkauf“) ohne Doppelte. „Neue Packung angebrochen“ startet den Vorrat neu.
- **Termine:** Im Terminformular kann ein Tier gewählt werden (Tierarzt). Der Termin erscheint dann auch auf der Tierkarte und in der Tierspalte.
- **Wanddisplay und Morgenansicht:** Jedes Tier hat eine eigene Spalte mit Schnelleinträgen, Medikamenten und Terminen. Die Pflegeaufgaben stehen in der Spalte der zuständigen Person.
- **Abwesenheit und Vertretung:** Unter Verwaltung → Familie eintragen, wer wann nicht da ist und wer die Tieraufgaben übernimmt. Das gilt in der Aufgabenliste, in den Punkten und in den Erinnerungen. Bei abwechselnden Aufgaben (auch ohne Tier) übernimmt die nächste Person in der Reihe; die Vertretung gilt für Tieraufgaben mit fester Person.
- **Tiersitter:** Beim Tier „Tiersitter-Seite“ öffnen und drucken oder als PDF speichern. Sie enthält nur das Tier (Tagesablauf, Futter, Medikamente, Tierarzt, Notfallkontakt, Hinweise), keine Kosten, Dokumente oder Familiendaten. Es gibt bewusst keinen öffentlichen Link.

## Aufgaben anlegen, abwechseln, ordnen

- **Tieraufgaben ohne Person** stehen beim Haustier (eigene Spalte in der Aufgabenansicht und der Morgenansicht, Karte „Tiere“ auf der Tafel), zusammen mit den Medikamenten. Mit fester oder abwechselnder Person stehen sie bei der Person.
- **Anlegen** geht in drei Schritten: Was (Titel, Symbol, Kategorie), Wer, Wann. Tageszeit, Punkte, Freigabe, Erinnerung, Dauer und Haustier stehen im letzten Schritt unter „Nach Bedarf“.
- **Bearbeiten** geht auf einer Seite. Seltenes steht unter „Weitere Optionen“.
- **Abstände:** täglich, an Wochentagen oder unter „Andere …“ alle N Tage, Wochen oder Monate. Gezählt wird ab „Ab wann“, nicht ab dem letzten Erledigen.
- **Abwechseln:** Mindestens zwei Personen in der gewünschten Reihenfolge antippen und „Abwechselnd“ wählen. Die nächste Person ist erst dran, wenn die Aufgabe abgehakt wurde. Lehnen die Eltern die Erledigung ab, ist wieder dieselbe Person dran. Einmalige Aufgaben wechseln nicht ab.
- **Kategorien** (Start: Haushalt, Schule, Tiere) filtern die Liste unter Verwaltung → Aufgaben. Dort lassen sie sich anlegen, umbenennen und löschen; beim Löschen bleiben die Aufgaben erhalten.

Einmalige Aufgaben verschwinden unter Verwaltung → Aufgaben, sobald sie erledigt (und gegebenenfalls freigegeben) sind.

## Alle Hände an Deck

Unter **Aufgaben → 💛 Alle Hände an Deck** sehen Eltern, wer woran denkt, wer was macht und wie viel Erwerbsarbeit dazukommt. Es geht ums Sehen und Wertschätzen, deshalb gibt es weder Punkte noch Rangliste.

- **Bereiche:** Eine Vorlage schlägt typische Bereiche vor, „Haustiere“ nur, wenn Tiere angelegt sind. Eigene lassen sich ergänzen.
- **Verdeckt schätzen:** Jedes Elternteil mit eigener Anmeldung gibt je Bereich an, wer daran denkt und wer es macht. Aufgedeckt wird erst, wenn alle fertig sind. Bei nur einer Person entfällt dieser Schritt.
- **Aufdecken:** Oben steht, wo ihr verschiedene Personen nennt. Unterschiedliche Zeiten allein gelten als einig, vorgeschlagen wird dann die Mitte.
- **Wochenbild:** Gemeinsames zählt zu gleichen Teilen. „Jemand anderes“ (Kinder, Großeltern, Putzhilfe) zählt nicht. Erledigte Aufgaben fließen nicht ein.
- **Momente:** Kleine Dinge festhalten, für sich oder für den anderen. Eine Meldung bekommt nur, wer von jemand anderem gesehen wurde. Löschen können beide.
- **Danke sagen:** Schickt einen Zettel über die Familienpost, für einen Moment oder einen Bereich. Er erscheint nur auf dem Handy. Der Versand ohne Text steht wie bei jedem Zettel im Verlauf. Ist die Familienpost aus oder hat die Person kein eigenes Konto, fehlt der Knopf.
- **Monatsrückblick:** Drei Fragen, verdeckt bis alle geantwortet haben. Fehlt am Monatsende eine Antwort, bleiben die Antworten dieses Monats verdeckt. **Monatlich erinnern** gilt für alle Beteiligten: am ersten Sonntag im Monat ab 19 Uhr, wenn die eigene Antwort noch fehlt.
- **Neue Runde:** Die alten Einschätzungen entfallen, abgewählte Bereiche werden gelöscht.
- **Mehr als zwei Profile mit Elternrolle:** Beim Start wählt ihr, wer mitmacht.
- **Wer es sieht:** nur Eltern am eigenen Gerät, nie das Wanddisplay. Im Verlauf steht nichts davon, Rückgängig gibt es hier also nicht. In der Datensicherung ist es enthalten.

## Konfetti und Effekte

- **Konfetti** beim Abhaken, ein großer Regen, wenn für die Person heute alles erledigt ist. Bei „Bewegung reduzieren“ am Gerät bleibt es aus.
- **Schatztruhe:** öffnet sich, wenn ein Schatz freigegeben ist.
- **Geburtstag:** ein kleiner Ballon am Bild der Person; antippen lässt die Ballons steigen. Erkannt aus dem Geburtsdatum oder einem Geburtstag im Kalender.
- **Silvester:** eine Rakete zum Zünden auf jeder Seite, um Mitternacht startet das Feuerwerk von selbst, wenn die App offen ist.

Unter **Verwaltung → Anzeige → Effekte** lässt sich jeder Effekt getrennt für Wanddisplay, Eltern und Kinder abschalten.

## Neuigkeiten und neue Versionen

Unter **Verwaltung → Neuigkeiten** stehen die laufende Version und eine kurze Erklärung der neuen Funktionen. Nach einem Update sehen Eltern auf ihrem Gerät einen Hinweis, bis sie ihn öffnen oder schließen; das Wanddisplay zeigt ihn nicht. Dort lässt sich auch die Prüfung auf neue Versionen einschalten: Heimathafen fragt dann einmal am Tag bei GitHub nach dem neuesten Release und meldet es den Eltern. Aktualisiert wird nie von selbst.

## Ablauf Aufgaben und Punkte

Unter „Freigaben“ geht auch **Alle freigeben**. Wird etwas abgelehnt, steht an der Aufgabe „Bitte noch einmal ansehen“, und wer sich anmelden kann, bekommt eine Meldung. Aufgaben ohne Freigabe lassen sich 10 Minuten lang selbst zurücknehmen, danach nur durch die Eltern.

Kind hakt ab, Aufgabe steht auf „Wartet auf Freigabe“. Ein Elternteil entsperrt und gibt unter „Freigaben“ frei,
erst dann werden Punkte gebucht. Einlösen von Schätzen funktioniert genauso (Anfrage, Bestätigung, Abzug).
Eltern, die mit eigenem Konto auf dem Handy angemeldet sind, brauchen für ihre eigenen Aufgaben keine Freigabe.

**Allgemeine Aufgaben** gehören niemandem fest. Haben sie Punkte, erscheint beim Abhaken die Frage „Wer war’s?“, und die Punkte bekommt, wer dort angetippt wird. Das gilt für die Spaltenansicht der Aufgaben und die Morgenansicht, am Wanddisplay auch für die Pflege-Knöpfe bei den Tieren. Welche Person oben ausgewählt ist, spielt dabei keine Rolle. Danach steht der Name auf der Karte. In der Handy-Ansicht der Aufgaben wird nicht gefragt, dort zählt die angezeigte Person.

**Aufgaben ändern:** Eltern tippen auf der Aufgabenseite auf den Stift neben der Karte (am Wanddisplay nach der PIN). Bei wiederkehrenden Aufgaben gilt die Änderung für alle Tage. Alle Aufgaben auf einmal stehen unter Verwaltung → Aufgaben.

**Für heute auslassen** (nur Eltern): Stift neben der Aufgabe → „Für heute auslassen“, bei Krankheit auch gleich alle offenen Aufgaben der Person. Es gibt keine Punkte, und auch Überfälliges ist damit weg. Wiederkehrende Aufgaben kommen beim nächsten Termin wieder, einmalige am nächsten Tag. Beim Abwechseln bleibt dieselbe Person dran, eine Schatzkarte wertet die Aufgabe an dem Tag wie nicht fällig. Unter den Aufgaben steht „Heute ausgelassen“ mit „Zurückholen“.

**Schätze:** Fehlen noch Punkte, zeigt die Karte „Noch 37 Punkte“ für das angemeldete Kind oder die oben gewählte Person. Offene Anfragen sind schon abgezogen, derselbe Punkt lässt sich also nicht zweimal ausgeben.

Bleibt eine **einmalige Aufgabe** offen, wandert sie auf den nächsten Tag mit und steht dort als „⏰ Überfällig seit …“, bis sie erledigt oder von den Eltern gelöscht wird. **Wiederkehrende Aufgaben** bleiben ebenso stehen, auch mehrere verpasste Termine nur als eine Aufgabe, bis sie abgehakt ist. Ausnahme: Steht die Aufgabe am nächsten Tag ohnehin wieder an (etwa täglich Zähne putzen), wird sie nicht als überfällig markiert. Bei Mo–Fr kann so nur der Freitag überfällig werden, und am Montag verschwindet die Markierung wieder. „Koffer packen“ aus einer Packliste bleibt nur bis zum Abreisetag stehen.

**Mehrere auf einmal:** Beim Anlegen (und Duplizieren) kannst du mehrere Personen und Tageszeiten wählen, etwa zwei Kinder und „Morgens“ und „Abends“. Daraus entstehen einzelne Aufgaben, die du danach auch einzeln bearbeitest und löschst. Punkte gibt es je Aufgabe.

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

   Bei der Zuordnung kannst du für eine alte „Person“ auch ein angelegtes Haustier wählen. Ihre Einträge gelten dann nur für dieses Tier. Lege die Tiere vorher an.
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

### Essen vorschlagen lassen (KI, nur Eltern)

Dafür muss die KI eingerichtet sein (siehe [Aus Foto oder Text erfassen](#aus-foto-oder-text-erfassen-ki-freiwillig)). **Vorlieben der Familie** stehen unter Verwaltung → Essen: Ernährungsform, Unverträglichkeiten, was ihr nicht mögt, feste Regeln und die Zahl der Personen.

- **Mehrere Tage:** oben im Essensplan **✨ Vorschlagen**. Du wählst Mahlzeiten, Tage, Kreativität, an welchen Tagen es schnell gehen soll, und einen Wunsch. Vorgeschlagen wird nur für leere Felder.
- **Ein einzelnes Essen:** auf ein leeres Feld tippen → **✨ Vorschlagen lassen**. Wie viele Ideen (1 bis 5) du willst, stellst du dort ein.
- **Prüfen:** Vorher wird nichts gespeichert. Du wählst ab, was nicht passt, oder holst mit ↻ Ersatz. Die KI kann sich irren, bei Allergien prüft ihr Zutaten und Packungen selbst.

An den Anbieter gehen die Vorlieben, frühere Gerichte und die gewählten Tage, keine Namen.

### Bewerten und Wocheneinkauf

Eltern bewerten ein geöffnetes Gericht mit 👍 oder 👎. Beliebtes wird eher vorgeschlagen, was nicht ankam gar nicht mehr. **Wocheneinkauf …** (am Handy unter „⋯“) fasst die Zutaten der geplanten Gerichte ab heute zusammen; du wählst ab, was ihr habt. Beides geht auch ohne KI.

### Rezept im Web finden (nur Mistral)

Unter Verwaltung → KI **Rezeptsuche im Web** einschalten (etwa 3 Cent je Suche). Dann beim Gericht **🔎 Rezept finden** antippen und bei einem Treffer **Nehmen**: Link, Zutaten und Bild werden gespeichert, der Name bleibt. Angezeigt werden nur Seiten, deren Zutaten sich lesen lassen.

**Achtung:** Die Websuche läuft nicht über den EU-Endpunkt, auch wenn „Verarbeitung in der EU“ angehakt ist. Gesendet werden der Name des Gerichts und die Essensvorlieben.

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

**Namen auf der Liste:** Zusätze wie „vegan“, „Bio“, „frisch“ oder „laktosefrei“ stehen bei der Angabe: aus „vegane Milch“ wird „Milch“ mit „vegan“. „Milch“ und „Milch (vegan)“ sind zwei Einträge. Eigene Produkte wie „Kokosmilch“ oder „passierte Tomaten“ bleiben. Ist Bring! verbunden, werden neue Einträge außerdem mit dem Bring!-Katalog abgeglichen („Zwiebel“ → „Zwiebeln“) und unter dessen Bezeichnung übertragen, damit Symbol und Abteilung in Bring! stimmen. Der Katalog wird beim Abgleich von Bring! geladen und wöchentlich erneuert. Vorhandene Einträge bleiben, wie sie sind.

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

## Terminregeln

Unter Verwaltung → Terminregeln legst du Stichwörter fest, etwa „Büro“ oder „Schwimmen“. Sie gelten für eigene und Google-Termine, standardmäßig nur für ganze Wörter, auf Wunsch auch als Wortteil („Büro“ trifft dann „Bürotag“). „Gilt nur für“ beschränkt die Regel auf Termine dieser Personen. Beispiele zum Antippen stehen unter der Liste, und an jedem Termin gibt es für Eltern „Regel für solche Termine“.

Eine Regel kann:

- ein Symbol setzen und den Termin farbig hervorheben,
- am Termintag einen Hinweis mit Uhrzeit auf Familien-Tafel und Morgenansicht zeigen,
- als „Kein Unterricht oder Kita zu“ gelten,
- bis zu acht Aufgaben anlegen, davor oder danach (Tage, Tageszeit, Person, Schätze, Freigabe),
- eine Erinnerung aufs Handy schicken (nur Termine mit Uhrzeit).

Eine Aufgabe erscheint frühestens am Vortag ihrer Fälligkeit. Aufgaben davor verschwinden nach dem Termin, wenn sie nicht abgehakt wurden; Aufgaben danach bleiben überfällig stehen. Bei mehrtägigen Terminen zählt davor der erste und danach der letzte Tag.

Mit „Termin nicht anzeigen“ fehlt der Termin im Kalender, in den Terminlisten auf Tafel und Morgenansicht und im Tagesüberblick der Schnittstelle. Tageshinweis und Pack-Aufgabe bleiben, Erinnerungen am Termin auch. Im Kalender holt ihn „Ausgeblendete anzeigen“ blass zurück, die Terminsuche findet ihn weiter.

## Ansicht, Feiertage, Suche, Stundenplan, Listen

**Termine über Nacht:** Liegt das Ende vor dem Beginn, endet der Termin am nächsten Tag. Wiederholen lassen sich solche Termine nicht. Mehrtägige Termine aus Google mit Uhrzeit änderst du im Google-Kalender.

- **Verwaltung → Anzeige → Ansicht und Feiertage** (zentral, nur Eltern): Wochenansicht „Montag bis Sonntag“ oder „rollierend“ (immer 7 Tage; ein Regler legt fest, wie viele Tage vor heute links stehen, 0 bis 6, der Rest liegt nach heute), Bundesland für die Feiertage (Standard Schleswig-Holstein) und Feiertage ein oder aus.
- **Feiertage** werden ohne Internet berechnet und als ganztägige Einträge angezeigt. Teilfeiertage einzelner Gemeinden fehlen bewusst.
- **Terminsuche:** Lupe in der Kalenderleiste. Sucht in Titel, Ort, Google-Originaltitel, Personen und Feiertagen (90 Tage zurück, gut ein Jahr voraus). Serien zeigen den nächsten Termin.
- **Duplizieren:** In Termin und Aufgabe gibt es „Duplizieren“ (auch bei beschreibbaren Google-Terminen, die Kopie wird im selben Google-Kalender angelegt).
- **Serien:** Beim Antippen eines wiederkehrenden Termins wählst du „Nur …“ (dieser eine Tag) oder „Alle Termine“. Ein einzeln geänderter Termin löst sich aus der Serie, ein einzeln gelöschter fällt nur an diesem Tag aus. Google-Serien ändern sich weiterhin nur für den angetippten Termin.
- **„+N“:** Überlappen mehr Termine als nebeneinander passen (Woche 2, Tag 4), zeigt „+N“ eine Liste der übrigen. Das gilt auch für ganztägige Einträge.
- **Stundenplan** (eigener Bereich, manuell je Person): Fach, Wochentage, Zeit, Raum, Notiz. Eltern legen an und ändern, alle sehen. Mehrere Wochentage lassen sich auf einmal anlegen.
- **Listen:** Sortierung je Liste „Neueste zuerst“, „A–Z“ oder „Eigene Reihenfolge“ (Ziehen am Griff ⠿). **Versteckte Liste** (🎁): nur Eltern sehen sie, Kinder weder in der Liste noch per Link, und am Wanddisplay nur nach PIN.

## Verlauf und Rückgängig

Unter **Verwaltung → Verlauf** sehen Eltern, wer wann was geändert hat, und nehmen einzelne Aktivitäten zurück. Kinder und das gesperrte Wanddisplay sehen den Verlauf nicht.

- Gefiltert wird nach Person, Bereich und Zeitraum. Kleinigkeiten wie Häkchen auf Listen sind ausgeblendet, bis du sie dazuschaltest.
- **Rückgängig** fragt nach und steht selbst wieder im Verlauf.
- Wurde etwas inzwischen erneut geändert, bricht das Zurücknehmen ab und nennt die spätere Aktivität. Diese zuerst zurücknehmen.
- Schätze werden per Gegenbuchung zurückgenommen. Sind sie schon eingelöst, fragt Heimathafen vorher.
- Gelöschte Fotos und Dokumente bleiben bis zum Ablauf der Aufbewahrung erhalten.

Nicht zurücknehmen lassen sich Google-Termine, Listen mit Bring!, Verbindungen und Zugangsschlüssel, Sicherungen sowie Passwörter und PINs. Ein zurückgeholtes Profil, das neu angelegt wurde, braucht ein neues Passwort. Gesendete Benachrichtigungen bleiben gesendet.

Der Verlauf bleibt 90 Tage (einstellbar: 30 Tage oder 1 Jahr) und steckt auch in den Sicherungen. Leeren darf ihn nur der Admin. Er beginnt mit dem Update, frühere Änderungen fehlen.

## Schatzkarten

Eine Schatzkarte ist ein Ziel über mehrere Tage am Stück, zum Beispiel 10 Tage lang morgens und abends Zähne putzen. Angelegt wird sie auf der Seite **Schätze** mit **+ Schatzkarte**.

- Du wählst Name, Anzahl Tage, wer mitmacht, welche Aufgaben je Person zählen und die Belohnung: ein Gratis-Schatz, Bonuspunkte oder beides. Drei Vorlagen füllen das Formular vor.
- Nur wiederkehrende Aufgaben zählen. Lege sie vorher unter **Aufgaben** an.
- Ein Tag zählt, wenn alle fälligen Aufgaben erledigt und freigegeben sind. Ein verpasster Tag setzt die Karte auf null. Tage ohne fällige Aufgabe schaden nicht.
- **Pausieren** hilft bei Krankheit oder Urlaub. Verpasste Tage schaden dann nicht, Erledigtes zählt weiter. Auch der Tag, an dem du fortsetzt, ist noch geschützt.
- Im **Team** füllt sich ein Feld erst, wenn alle ihre Aufgaben geschafft haben. Den Gratis-Schatz gibt es einmal, die Bonuspunkte für jeden.
- Der Gratis-Schatz erscheint als Gutschein. Er bleibt, auch wenn später ein Haken entfernt oder die Karte gelöscht wird.
- Eltern sehen alle Karten, Kinder nur ihre eigenen. Am gesperrten Wanddisplay erscheinen die Karten, sobald man oben auf ein Bild tippt. Die Morgenansicht zeigt jede Karte in der Spalte ihrer Person.

## Aus Foto oder Text erfassen (KI, freiwillig)

Dieselbe Einrichtung gilt für die [Essensvorschläge](#essen-vorschlagen-lassen-ki-nur-eltern). Ein Foto, ein PDF oder ein Satz wird zu Vorschlägen. Du prüfst sie und übernimmst nur, was stimmt. Die Funktion ist ausgeschaltet, bis ein Elternteil sie einrichtet.

**Einrichten** (Verwaltung → KI → Einrichten):

1. Beim Anbieter ein API-Konto anlegen, Guthaben hinterlegen und einen API-Schlüssel erzeugen. Ein Abo der Chat-App (z. B. Claude Pro) zählt dafür nicht.
2. Anbieter wählen: **Mistral** (Verarbeitung in der EU wählbar; im Mistral-Konto das Training mit deinen Daten abschalten) oder **Claude**.
3. Schlüssel eintragen, Monatslimit prüfen (voreingestellt 5 USD), speichern und „Verbindung testen“.

**Modell:** Nach dem Speichern des Schlüssels fragt Heimathafen beim Anbieter, welche Modelle es gibt (nur solche, die Bilder lesen; dabei geht nur der Schlüssel raus). Vorausgewählt ist **„Automatisch“**: bei Mistral das aktuelle Small, bei Claude das neueste Haiku. Du kannst auch fest ein Modell wählen; verschwindet es, sagt Heimathafen das und wechselt nicht von selbst. Die Liste wird vor einer Auswertung höchstens einmal am Tag erneuert, oder mit „Modelle aktualisieren“. Preise meldet die Abfrage nicht: Bei „Preis unbekannt“ rechnet Heimathafen absichtlich sehr teuer (15 USD je Million Token Eingabe, 75 USD Ausgabe), damit das Monatslimit eher zu früh greift.

**Benutzen:** Plus-Knopf → „Aus Foto oder Text“ (nur Eltern am eigenen Gerät, nicht am Wanddisplay).

| Auswahl | Eingabe | Ergebnis |
| --- | --- | --- |
| Termine, Aufgaben, Einkauf | Foto, PDF, Satz oder ganzer Brief | Termine (Heimathafen oder Google), einmalige Aufgaben, Einkaufsliste |
| Stundenplan | Foto oder PDF, dazu das Schulkind | Unterrichtsstunden |
| Rezept | Foto, PDF oder Text | Rezept mit Zutaten für den Essensplan |

- Fotos kannst du vor dem Senden zuschneiden. Schneide fremde Namen und Adressen ab. Ein PDF wird vollständig gesendet.
- Vorschläge, die es schon gibt, sind abgewählt. Unsichere sind mit „bitte prüfen“ markiert.
- Unter „Termine speichern in“ wählst du Heimathafen oder einen Google-Kalender. Vorbelegt ist dein übliches Ziel.
- Übernommenes steht im Verlauf und lässt sich zurücknehmen. Ausnahme: Google-Termine löschst du in Google oder im Kalender.
- Dateien bis 5 MB.

**Was das Haus verlässt:** die Datei bzw. der Ausschnitt oder dein Text, das heutige Datum und bei Briefen die Vornamen der Familie. Sonst nichts. Heimathafen speichert Foto und PDF nicht. Der API-Schlüssel liegt verschlüsselt in der Datenbank.

**Kosten:** Die Anzeige unter Verwaltung → KI ist eine Schätzung; maßgeblich ist die Rechnung des Anbieters.

## Familienpost

Kurze Zettel (höchstens 140 Zeichen) an ein Familienmitglied oder an alle. Es ist kein Chat: kein Verlauf, keine Antworten, kein Archiv.

**Schreiben:** Plus-Knopf → „Zettel“, Empfänger wählen, Text tippen oder einen fertigen Satz antippen, „Senden“. Am Wanddisplay heißt der Knopf bei gesperrtem Gerät „Zettel schreiben“; dort wählt ihr zuerst euer Bild.

**Lesen:** Wartet Post, steht in der Kopfzeile ein Umschlag (auch in der Morgenansicht, beim Fotorahmen klein in der Ecke, im Ruhemodus gar nicht). Am Wanddisplay antippen, sein Bild wählen, lesen, „Gelesen“. Am Handy seht ihr eure eigene Post und bekommt eine Mitteilung ohne den Text, wenn Push eingerichtet ist.

**Verschwinden:** Ein Zettel wird gelöscht, sobald ihn alle Empfänger gelesen haben, sonst nach der eingestellten Zeit (Standard 3 Tage). Höchstens drei ungelesene Zettel je Absender und Empfänger.

**Privat:** Zettel zwischen Erwachsenen erscheinen nur auf dem Handy, darauf weist das Formular hin. Wer keine Anmeldung hat, kann sie nicht bekommen. Alles andere kann am Wanddisplay jeder öffnen, Vertrauliches gehört also nicht hinein. Der Verlauf vermerkt das Senden ohne den Text.

**Einstellen** (Eltern): Verwaltung → Anzeige → Familienpost. Ein- und ausschalten, Dauer (1 bis 14 Tage), eigene fertige Sätze (einer pro Zeile). Eltern können einzelne Zettel auch „Entfernen“. Ein Zettel lässt sich nicht über den Verlauf zurückholen.

**Am Raspberry Pi:** Eigenen Text tippen geht nur mit Bildschirmtastatur. Ohne sie helfen die fertigen Sätze.
