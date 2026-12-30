# Entwicklung

[Zurück zur Übersicht](../README.md)

## Entwicklung

```bash
npm install
npm run dev      # http://localhost:3010, Daten in ./data
npm test         # Logik-Tests (Datum, Wiederholung, Layout)
npm run hilfe    # nach Änderungen an src/lib/help-content.ts docs/hilfe.md neu schreiben
npm run db:generate   # nach Änderungen an src/db/schema.ts neue Migration erzeugen
```

## Hilfetexte

Alle Texte für das „?“, den Hilfebereich und `docs/hilfe.md` stehen in `src/lib/help-content.ts`. **Fett** steht dort genau die Beschriftung aus der App. Ein Test schlägt fehl, wenn eine Seite keine Hilfe hat, ein genannter Knopf umbenannt wurde oder `docs/hilfe.md` veraltet ist.
