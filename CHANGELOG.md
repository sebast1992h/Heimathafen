# Änderungen

Neue Einträge sammeln sich unter „Unveröffentlicht“, bis daraus ein Release wird ([Ablauf](docs/releases.md)).

## Unveröffentlicht

## 0.31.1 – 02.01.2027

### Behoben
- Der Reisename im Countdown oben wird auf Tablet und Wanddisplay nicht mehr bis auf einen Buchstaben abgeschnitten. Er steht jetzt über den Tagen; unter 1230 Pixel Breite erscheinen nur die Tage.

## 0.31.0 – 01.01.2027

### Geändert
- Einkauf: Zusätze wie „vegan“, „Bio“ oder „frisch“ stehen bei der Angabe statt im Namen („vegane Milch“ wird „Milch“, vegan).
- Bring!: Namen werden mit dem Bring!-Katalog abgeglichen („Zwiebel“ → „Zwiebeln“) und unter dessen Bezeichnung übertragen, damit Symbol und Abteilung stimmen.

## 0.30.1 – 01.01.2027

### Behoben
- Rezeptsuche: auch Adressen, die Mistral nur im Antworttext nennt, werden geprüft. Bleibt nichts übrig, sagt die Meldung, woran es lag.

## 0.30.0 – 01.01.2027

### Neu
- Rezeptsuche im Web: „Rezept finden“ beim Gericht übernimmt Link, Zutaten und Bild einer gefundenen Rezeptseite. Nur mit Mistral, unter Verwaltung → KI einzuschalten; die Suche läuft nicht über den EU-Endpunkt.

### Geändert
- Essensvorschläge: „Nur schnelle Gerichte“ ist nicht mehr voreingestellt; beim einzelnen Feld ein einfacher Schalter statt der Wochentage.
- Die Zahl der Ideen für ein einzelnes Feld ist wählbar (1 bis 5).
- Die Begründungen zu den Vorschlägen wiederholen die eigenen Vorgaben nicht mehr.

## 0.29.0 – 01.01.2027

### Neu
- Essensvorschläge mit KI (nur Eltern): für gewählte Tage und Mahlzeiten oder drei Ideen für ein einzelnes Feld, mit Abwählen und Ersatz, bevor etwas gespeichert wird.
- Essensvorlieben der Familie unter Verwaltung → Essen.
- Gerichte bewerten (nur Eltern): Beliebtes wird bevorzugt vorgeschlagen, was nicht ankam gar nicht mehr.
- Wocheneinkauf: die Zutaten aller geplanten Gerichte zusammengefasst auf eine Liste.

### Behoben
- „Frohes neues Jahr“ lag über den Knöpfen geöffneter Dialoge.
- Dialoge aus dem „⋯“-Menü am Handy (z. B. „Woche kopieren“) hatten eine zu kleine, blasse Schrift.

## 0.28.1 – 01.01.2027

### Geändert

- Aufgaben, die am nächsten Tag ohnehin wieder anstehen (etwa täglich Zähne putzen), werden nicht mehr als überfällig markiert. Bei Mo–Fr kann nur der Freitag überfällig werden, und am Montag verschwindet die Markierung wieder.

## 0.28.0 – 31.12.2026

### Neu

- **Alle Hände an Deck – Momente und Danke:** festhalten, was sonst niemand sieht, und sich mit einem Tipp über die Familienpost bedanken, auch direkt für einen Bereich.
- **Monatsrückblick:** drei kurze Fragen, jedes Elternteil verdeckt für sich, danach gemeinsam ansehen. Auf Wunsch erinnert Heimathafen am ersten Sonntag im Monat.
- **Bereich ganz übergeben:** Denken und Machen wechseln mit einem Tipp zusammen die Person.

### Beim Update

- Die Datenbank bekommt automatisch zwei neue Tabellen. Zurück auf eine ältere Version geht es nur mit einer Sicherung von vorher.

## 0.27.0 – 31.12.2026

### Neu

- **Alle Hände an Deck:** macht für Eltern sichtbar, wer woran denkt und wer was macht. Beide schätzen verdeckt am eigenen Gerät, dann wird gemeinsam aufgedeckt, zuerst das, was ihr verschieden seht. Daraus entsteht ein Wochenbild mit Erwerbsarbeit, Machen und Denken. Zu finden unter Aufgaben. Kinder, Wanddisplay und Verlauf zeigen nichts davon.

### Beim Update

- Die Datenbank bekommt automatisch drei neue Tabellen. Zurück auf eine ältere Version geht es nur mit einer Sicherung von vorher.

## 0.26.0 – 31.12.2026

### Neu

- **Konfetti beim Abhaken:** ein kurzer Wurf von der Aufgabe aus und ein großer Regen, wenn für die Person heute alles erledigt ist. Nicht beim Zurücknehmen und nicht bei „Bewegung reduzieren“.
- **Effekte:** Schatztruhe beim Freigeben eines Schatzes, Ballons am Geburtstag (mit kleinem Ballon am Bild der Person, Antippen wiederholt die Animation), Feuerwerk an Silvester mit einer Rakete zum selbst Zünden.
- Jeder Effekt lässt sich in der Verwaltung getrennt für Wanddisplay, Eltern und Kinder ein- und ausschalten.

## 0.25.0 – 30.12.2026

### Neu

- **Für heute auslassen:** Eltern nehmen eine Aufgabe für heute heraus, ohne Punkte und ohne dass sie überfällig wird, auf Wunsch alle offenen einer Person (z. B. bei Krankheit). Ausgelassenes steht unter den Aufgaben und lässt sich zurückholen. Schatzkarten schadet es nicht, beim Abwechseln bleibt dieselbe Person dran.
- **Bereit für morgen?** Das Gegenstück zur Morgenansicht zeigt abends je Person, was morgen ansteht und was noch fehlt: Schultasche, offene Aufgaben, Medikamente der Tiere, Packliste und Essen. Am Wanddisplay auf Wunsch von selbst (Verwaltung → Anzeige), sonst über Aufgaben → ⋯ oder die Tafel.
- Die Schultasche lässt sich schon am Vorabend abhaken. In der Morgenansicht ist sie dann schon gepackt.
- **Hilfe in der App:** Am Handy und am Computer erklärt ein „?“ oben jede Seite in wenigen Sätzen. „Alle Fragen durchsuchen“ öffnet den Hilfebereich mit Suche. Er liegt in der App und braucht kein Internet. Kinder bekommen eigene, kürzere Texte. Das Wanddisplay bleibt ohne „?“.
- **Leere Seiten erklären sich:** Schätze, Schatzkarten, Tiere, Packlisten, Rezepte und andere sagen, wozu sie gut sind, und bieten Beispiele zum Antippen.

### Beim Update

- Die Datenbank bekommt automatisch eine neue Tabelle. Zurück auf eine ältere Version geht es nur mit einer Sicherung von vorher.

## 0.24.0 – 30.12.2026

### Neu

- **Terminregeln – mehr Möglichkeiten:** nur für bestimmte Personen, auf Wunsch auch Wortteile, mehrere Aufgaben davor und danach, Erinnerung aufs Handy, „kein Unterricht“, Beispielregeln und „Regel für solche Termine“ direkt am Termin.

### Geändert

- Aus der „Pack-Aufgabe“ der Terminregeln wird allgemein eine „Aufgabe“. Bestehende Regeln werden übernommen.

## 0.23.0 – 30.12.2026

### Neu

- **Terminregeln** (Verwaltung → Terminregeln): Stichwörter im Termintitel setzen ein Symbol, heben farbig hervor, zeigen einen Tageshinweis mit Uhrzeit auf Tafel und Morgenansicht („im Büro“), legen eine Pack-Aufgabe an oder blenden den Termin aus (im Kalender über „Ausgeblendete anzeigen“ weiter erreichbar).

### Geändert

- **Abwesenheit:** Sie wird jetzt unter Verwaltung → Familie eingetragen, weil sie für alle wechselnden Aufgaben gilt.
- **Rezept öffnen:** Beim geöffneten Essen führt ein Knopf direkt zum Rezept, auch in der Übersicht mehrerer Gänge. Am Wanddisplay gibt es zusätzlich einen QR-Code fürs Handy.

### Behoben

- Am Handy war der Plus-Knopf in der Wochenansicht schon beim Öffnen versteckt. Er verschwindet jetzt nur noch, wenn man selbst runterwischt.

## 0.22.0 – 30.12.2026

### Neu

- **Passwort vergessen:** Die Anmeldeseite erklärt, wie es weitergeht. Kommt niemand mehr hinein, setzt ein Befehl auf dem Server ein neues Passwort.
- **So geht’s weiter:** Nach der Einrichtung zeigt der Kalender die nächsten Schritte.
- **Termine über Nacht:** Liegt das Ende vor dem Beginn, endet der Termin am nächsten Tag.
- **Alle freigeben:** mehrere offene Erledigungen auf einmal.

### Geändert

- Dialoge fragen nach, bevor geänderte Eingaben verworfen werden. Speichern bleibt sichtbar, die Symbolauswahl ist eingeklappt.
- Beim Termin wandert das Ende mit dem Beginn.
- Abgelehnte Aufgaben tragen den Vermerk „noch einmal ansehen“, und die Person bekommt eine Meldung.
- Ohne Freigabe verbuchte Aufgaben lassen sich 10 Minuten lang selbst zurücknehmen.
- Neue Profile bekommen eine noch freie Farbe. Backlog und Expeditionen erklären sich mit einem Satz.

## 0.21.0 – 30.12.2026

### Neu

- **Neuigkeiten:** Verwaltung → Neuigkeiten erklärt neue Funktionen. Eltern bekommen nach einem Update einen Hinweis, ebenso bei einer neuen Version auf GitHub (wenn die Prüfung eingeschaltet ist).
- **Abstände in Tagen:** Aufgaben lassen sich auch alle N Tage wiederholen (unter „Andere …“).
- **Morgenansicht:** zeigt auch Überfälliges, egal zu welcher Tageszeit es gehört.

### Behoben

- Morgenansicht: Tieraufgaben ohne Person stehen nur noch beim Tier, nicht zusätzlich bei „Familie“; zu solchen Aufgaben entfällt der doppelte Schnellknopf.

### Geändert

- Erledigte einmalige Aufgaben verschwinden sofort aus Verwaltung → Aufgaben.
- Der Reiter „Version“ heißt jetzt „Neuigkeiten“.

## 0.20.0 – 29.12.2026

### Geändert

- Tieraufgaben ohne zuständige Person stehen jetzt beim Haustier statt unter „Allgemein“: in der Aufgabenansicht in der Spalte des Tiers (am Handy unter seinem Namen), auf der Familien-Tafel in der Karte „Tiere“. Aufgaben mit Person bleiben bei der Person.

## 0.19.0 – 29.12.2026

### Neu

- **Abwechseln bei allen Aufgaben:** Die nächste Person ist erst dran, wenn die Aufgabe erledigt ist. Abwesende werden übersprungen.
- **Kategorien für Aufgaben:** Unter Verwaltung → Aufgaben nach Haushalt, Schule, Tiere oder eigenen Kategorien filtern.
- **Neuer Aufgabendialog:** Anlegen in drei Schritten, Bearbeiten auf einer Seite.

### Geändert

- Nicht erledigte wiederkehrende Aufgaben bleiben als überfällig stehen, bis sie abgehakt sind.
- Tieraufgaben wechseln nicht mehr nach Kalenderwoche, sondern nach dem Erledigen.

### Beim Update

- Überfällig wird nur, was ab dem Tag des Updates liegen bleibt. Vorhandene Aufgaben haben noch keine Kategorie.

## 0.18.0 – 29.12.2026

### Neu

- **Fotos aus Immich im Fotorahmen:** Alben, Favoriten oder Personen auswählen, einzelne Alben und Personen ausschließen, auf Wunsch nur ein Zeitraum. Einrichten unter Verwaltung → Verbindungen, auswählen unter Verwaltung → Anzeige. Braucht Immich 3.2 oder neuer.

### Behoben

- Fotorahmen: Beim Unterordner steht jetzt, dass nur der Teil innerhalb des Bilderordners gemeint ist.

## 0.17.0 – 29.12.2026

### Neu

- **Familien-Tafel:** neue Startansicht am Wanddisplay mit Terminen, Aufgaben je Person zum Abhaken und dem Essen von heute. Kehrt nach einer einstellbaren Zeit von selbst zurück und wechselt sich mit dem Fotorahmen ab.

### Beim Update

- Das Wanddisplay startet jetzt mit der Tafel. Abschalten unter Verwaltung → Anzeige.

## 0.16.0 – 29.12.2026

### Neu

- **„Wer war’s?“:** Beim Abhaken einer allgemeinen Aufgabe mit Punkten fragt Heimathafen am Wanddisplay und überall, wo die Aufgaben aller zu sehen sind, wer sie erledigt hat. Bisher gingen die Punkte an die oben gewählte Person oder, ohne Auswahl, verloren.
- Erledigte allgemeine Aufgaben zeigen, wer sie gemacht hat.
- **Serientermine einzeln ändern:** Beim Antippen wählst du „Nur diesen Termin“ oder „Alle Termine“. Die Rückfrage beim Löschen sagt genau, was verschwindet.
- **Aufgaben direkt bearbeiten:** Eltern sehen auf der Aufgabenseite neben jeder Karte einen Stift.
- **Schätze mit Sparziel:** Reichen die Punkte nicht, steht „Noch 37 Punkte“ statt „Einlösen“. Offene Anfragen sind schon abgezogen.

### Behoben

- Handy: Der Plus-Knopf verschwindet nicht mehr, wenn man in einem Dialog gescrollt hat.
- Handy: Die Tagesansicht im Kalender passt auf den Bildschirm.
- Wanddisplay: Läuft die PIN ab, während ein Formular offen ist, fragt Heimathafen sie nach und speichert dann. Die Eingaben bleiben erhalten.
- Tiere: „Zurücknehmen“ öffnet auch die miterledigte Aufgabe wieder und bucht die Punkte zurück.
- Familienpost: Vor und nach dem Senden steht, dass Zettel zwischen Erwachsenen nur auf dem Handy erscheinen.
- Verwaltung: Die Aufgabenliste zeigt die Tageszeit.

### Beim Update

- Die Datenbank bekommt automatisch eine neue Spalte für Serientermine. Zurück auf eine ältere Version geht es nur mit einer Sicherung von vorher.

## 0.15.0 – 28.12.2026

### Neu

- **Aufgaben in größeren Abständen:** alle 2 Wochen, monatlich (am Datum oder z. B. am 1. Samstag) oder alle N Wochen bzw. Monate, mit Vorschau der nächsten Termine.
- Verpasste Aufgaben mit größerem Abstand bleiben als überfällig stehen, bis sie erledigt sind oder der nächste Termin kommt.
- „Demnächst“ in der Aufgabenansicht zeigt, was davon in den nächsten 14 Tagen ansteht.
- Essensplan: Beim Kopieren eines Tages oder einer Woche wählst du aus, ob Frühstück, Mittag und/oder Abend übernommen werden.

## 0.14.0 – 28.12.2026

### Neu

- **Essen planen mit Kacheln:** Gericht antippen, dann direkt antippen, was fehlt. Die häufigsten Gerichte und „Reste“ stehen als große Kacheln bereit, die Suche bleibt darüber.
- „Was fehlt?“ zeigt Zutaten und Sachen zum Gericht als Kacheln mit Symbol, auch Eigenes über „Anderes“. 20 Symbole sind selbst gezeichnet (z. B. Mehl, Sahne, Quark), für alles andere gibt es passende Emojis.
- Lange drücken auf eine Kachel ändert ihr Symbol.
- Ein geplantes Gericht öffnet sich als ruhige Karte mit „Einkaufen“ und „Rezept und Zutaten“. Alles Weitere steckt hinter „⋯“.

## 0.13.2 – 28.12.2026

- Kalender: Kurze Termine (unter 45 Minuten) stehen in einer Zeile mit der Uhrzeit vorne, statt unten abgeschnitten zu werden.

## 0.13.1 – 28.12.2026

- Versteckte Listen (z. B. für Geschenke) stehen beim Einkaufen aus dem Essensplan nicht mehr zur Auswahl.

## 0.13.0 – 28.12.2026

### Neu

- **Einkaufen aus dem Essensplan:** Nach dem Eintragen eines Gerichts kannst du direkt Sachen auf eine Einkaufsliste setzen, auch ohne Rezept: einzeln mit Vorschlägen oder alles in einer Zeile.
- Am geplanten Gericht gibt es den Knopf „Einkaufen …“.
- „Beim Gericht merken“: Gemerktes ist beim nächsten Mal schon angehakt und lässt sich beim Gericht ändern.

## 0.12.1 – 28.12.2026

Verhalten, wenn eine angebundene Anwendung ausfällt oder anders antwortet als erwartet.

- Bring!, Google-Kalender, Schulferien und Mealie: Bei einer unerwarteten Antwort wird nichts mehr gelöscht oder überschrieben, sondern ein Fehler gemeldet.
- Wetter: Bei einem Ausfall werden keine alten Werte mehr gezeigt (heute höchstens 3 Stunden alt, Reisevorhersage höchstens 12 Stunden).
- Fehlermeldungen sind durchgehend auf Deutsch und sagen, was zu tun ist.
- Ist Heimathafen selbst nicht erreichbar, bleibt das Formular mit der Eingabe stehen. Statt der englischen Fehlerseite erscheint eine deutsche, die sich von selbst neu lädt.
- Eltern sehen oben einen Hinweis, wenn Google-Kalender, Bring!, Mealie, Datensicherung oder Benachrichtigungen nicht funktionieren.
- Push-Nachrichten werden nach einem vorübergehenden Fehler erneut verschickt.
- Lehnt Bring! die Anmeldung ab, wird nur noch stündlich probiert.
- Ein hängendes Netzlaufwerk (Fotos, Datensicherung) hält die App nicht mehr auf.
- Nach einem Wechsel von `APP_SECRET` fallen die Erinnerungen nicht mehr aus; Benachrichtigungen lassen sich pro Gerät neu aktivieren.

## 0.12.0 – 28.12.2026

- Erfassen mit KI: Die verfügbaren Modelle werden beim Anbieter abgefragt und lassen sich unter Verwaltung → KI wählen. Voreingestellt ist „Automatisch“ mit einem günstigen Modell. Bei Modellen ohne bekannten Preis rechnet das Monatslimit vorsichtshalber sehr teuer.

## 0.11.0 – 28.12.2026

- Neu: Familienpost. Kurze Zettel an ein Familienmitglied oder an alle, vom iPhone oder am Wanddisplay. Das Board zeigt nur einen Umschlag, gelesene Zettel verschwinden. Zettel zwischen Eltern bleiben auf dem Handy. Dauer und fertige Sätze stellt ihr unter Verwaltung → Anzeige ein.

## 0.10.0 – 28.12.2026

- Neu: „Aus Foto oder Text erfassen“. Elternbriefe (Foto, PDF, Text) werden zu Vorschlägen für Termine, Aufgaben und Einkauf; außerdem Stundenplan und Rezepte aus einem Foto. Freiwillig, ausgeschaltet bis zur Einrichtung unter Verwaltung → KI, mit Mistral oder Claude und eigenem API-Schlüssel. Termine lassen sich in Heimathafen oder in einen Google-Kalender speichern.

## 0.9.1 – 25.12.2026

- Packliste und Stundenplan: Einträge mit langen Namen überlappen sich in vollen Spalten nicht mehr.
- Packliste: breitere Spalten in den Ansichten „Kategorien“ und „Gepäck“.
- iPhone, iPad und Mac: Symbole werden in Safari wieder angezeigt (Apple-Emojis statt der mitgelieferten Schrift).

## 0.9.0 – 24.12.2026

Die erste Version mit Nummer.

**Seit den letzten Ständen neu**

- Schatzkarten: Ziele über mehrere Tage mit Belohnung, Pause, Team und Vorlagen.
- Handy: eine Kopfzeile, „Mehr“-Menü, eingeklappte Filter.
- Packlisten-Vorlagen und der Import aus SmartFamilyChecklist können bestimmte Haustiere treffen.
- Medikamentengaben der Tiere stehen auch unter „Aufgaben“.
- Beim Anlegen einer Aufgabe mehrere Personen und Tageszeiten wählbar.
- Home Assistant kann den Ruhemodus am Wanddisplay schalten.
- Versionsnummer in der Verwaltung und auf Wunsch ein Hinweis auf neue Versionen.

**Beim Update beachten**

- Zum Schalten des Ruhemodus braucht Home Assistant einen neuen Zugangsschlüssel.
- Das Image `latest` enthält ab jetzt nur noch Releases. Den laufenden Entwicklungsstand gibt es als `edge`.
