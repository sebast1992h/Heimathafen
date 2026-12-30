# Versionen und Releases

**Nummern** (`MAJOR.MINOR.PATCH`): Patch für Fehlerbehebungen, Minor für neue Funktionen ohne Handarbeit beim Update, Major, wenn beim Update etwas zu tun ist. Bis 1.0.0 kann auch ein Minor Handarbeit verlangen; das steht dann im Änderungsprotokoll.

**Images** auf ghcr.io:

| Tag | Inhalt |
| --- | --- |
| `latest` | das letzte Release |
| `0.9.0`, `0.9` | genau diese Version bzw. die neueste 0.9.x |
| `edge` | aktueller Stand von `main`, zum Ausprobieren |

**Release erstellen** (gebündelt, wenn genug zusammengekommen ist):

1. In `package.json` (und `package-lock.json`) die neue Nummer setzen: `npm version 1.0.0 --no-git-tag-version`.
2. In `CHANGELOG.md` die Einträge unter „Unveröffentlicht“ in einen Abschnitt `## 1.0.0 – TT.MM.JJJJ` verschieben.
3. Bei neuen Funktionen in `src/lib/news.ts` oben eine kurze Erklärung für die Familie ergänzen.
4. Pull Request mergen. Der Image-Build sieht, dass es zu dieser Nummer noch keinen Tag gibt, veröffentlicht die Images samt `latest` und legt Tag und GitHub-Release an.

Schlägt der Build fehl, entsteht kein Release; nach der Korrektur (oder „Re-run“) wird es nachgeholt.

**Zurück auf eine ältere Version** geht nur mit der Datensicherung von vor dem Update, weil die Datenbank nicht rückwärts umgebaut wird. Eine Sicherung aus einer neueren Version lehnt Heimathafen beim Wiederherstellen ab.
