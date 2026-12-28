# Änderungen

Neue Einträge sammeln sich unter „Unveröffentlicht“, bis daraus ein Release wird ([Ablauf](docs/releases.md)).

## Unveröffentlicht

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
