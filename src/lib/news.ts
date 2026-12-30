// Was ist neu? Die Texte stehen hier (nicht im CHANGELOG, das liegt nicht im Image) und sind für die Familie geschrieben.
// Neue Funktionen mit ihrer Versionsnummer oben anfügen; reine Fehlerbehebungen brauchen keinen Eintrag.
export type NewsItem = { emoji: string; title: string; text: string; href?: string; link?: string };
export type NewsRelease = { version: string; date: string; items: NewsItem[] };

export const NEWS: NewsRelease[] = [
  { version: "0.24.0", date: "30.12.2026", items: [
    { emoji: "🔤", title: "Terminregeln können mehr", text: "Nur für bestimmte Personen, auch als Wortteil, mit mehreren Aufgaben davor und danach, Erinnerung aufs Handy und „kein Unterricht“. Beispiele zum Antippen helfen beim Start.", href: "/verwaltung?tab=regeln", link: "Zu den Regeln" },
    { emoji: "📅", title: "Regel direkt aus dem Termin", text: "Öffne einen Termin und tippe „Regel für solche Termine“." },
  ] },
  { version: "0.23.0", date: "30.12.2026", items: [
    { emoji: "🔤", title: "Terminregeln", text: "Stichwörter wie „Büro“ oder „Schwimmen“ setzen ein Symbol und eine Farbe, zeigen einen Tageshinweis, legen eine Pack-Aufgabe an oder blenden den Termin aus.", href: "/verwaltung?tab=regeln", link: "Regel anlegen" },
    { emoji: "📖", title: "Rezept direkt öffnen", text: "Beim geöffneten Essen führt ein Knopf zum Rezept. Am Wanddisplay gibt es dazu einen QR-Code fürs Handy." },
    { emoji: "🧳", title: "Abwesenheit bei der Familie", text: "Sie wird jetzt unter Verwaltung → Familie eingetragen, weil sie für alle wechselnden Aufgaben gilt.", href: "/verwaltung?tab=profile", link: "Zur Familie" },
  ] },
  { version: "0.22.0", date: "30.12.2026", items: [
    { emoji: "🔑", title: "Passwort vergessen", text: "Ein anderes Elternteil setzt unter Verwaltung → Familie ein neues Passwort. Kommt niemand mehr hinein, hilft die Anleitung auf der Anmeldeseite.", href: "/verwaltung?tab=profile", link: "Zur Familie" },
    { emoji: "📝", title: "Formulare verzeihen mehr", text: "Ein Tipp daneben verwirft nichts mehr ohne Rückfrage, Speichern bleibt sichtbar, und Termine dürfen über Nacht gehen." },
    { emoji: "✅", title: "Freigaben", text: "Alles auf einmal freigeben. Wird etwas abgelehnt, steht an der Aufgabe, dass sie noch einmal angesehen werden soll." },
  ] },
  { version: "0.21.0", date: "30.12.2026", items: [
    { emoji: "📣", title: "Neuigkeiten in Heimathafen", text: "Nach einem Update bekommen Eltern einen Hinweis. Hier steht dann, was neu ist und wo du es findest." },
    { emoji: "📅", title: "Alle paar Tage", text: "Aufgaben gehen jetzt auch alle 3, 10 oder beliebig viele Tage: beim Wann „Andere …“, dann „Anderer Abstand“ und „Tage“." },
    { emoji: "⏰", title: "Überfälliges am Morgen", text: "Die Morgenansicht zeigt auch, was liegen geblieben ist, damit es gleich erledigt werden kann." },
    { emoji: "🧹", title: "Aufgabenliste bleibt kurz", text: "Einmalige Aufgaben verschwinden unter Verwaltung → Aufgaben, sobald sie erledigt sind.", href: "/verwaltung?tab=aufgaben", link: "Zu den Aufgaben" },
  ] },
  { version: "0.20.0", date: "29.12.2026", items: [
    { emoji: "🐾", title: "Tieraufgaben beim Haustier", text: "Aufgaben für ein Tier ohne zuständige Person stehen zusammen mit den Medikamenten beim Tier.", href: "/aufgaben", link: "Zu den Aufgaben" },
  ] },
  { version: "0.19.0", date: "29.12.2026", items: [
    { emoji: "⇄", title: "Aufgaben wechseln sich ab", text: "Wähle beim Anlegen mehrere Personen. Die nächste ist dran, sobald die Aufgabe abgehakt ist. Wer abwesend ist, wird übersprungen." },
    { emoji: "🏷️", title: "Kategorien", text: "Ordne Aufgaben nach Haushalt, Schule, Tiere oder eigenen Kategorien und filtere die Liste.", href: "/verwaltung?tab=aufgaben", link: "Kategorien ansehen" },
    { emoji: "✏️", title: "Aufgaben schneller anlegen", text: "Neue Aufgaben entstehen in drei kurzen Schritten. Nicht Erledigtes bleibt als überfällig stehen." },
  ] },
  { version: "0.18.0", date: "29.12.2026", items: [
    { emoji: "🖼️", title: "Fotos aus Immich", text: "Der Fotorahmen kann Alben, Favoriten oder Personen aus deinem Immich zeigen.", href: "/verwaltung?tab=verbindungen", link: "Immich verbinden" },
  ] },
  { version: "0.17.0", date: "29.12.2026", items: [
    { emoji: "📋", title: "Familien-Tafel", text: "Das Wanddisplay startet mit Terminen, Aufgaben je Person und dem Essen von heute.", href: "/verwaltung?tab=anzeige", link: "Tafel einstellen" },
  ] },
];
