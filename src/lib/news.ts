// Was ist neu? Die Texte stehen hier (nicht im CHANGELOG, das liegt nicht im Image) und sind für die Familie geschrieben.
// Neue Funktionen mit ihrer Versionsnummer oben anfügen; reine Fehlerbehebungen brauchen keinen Eintrag.
export type NewsItem = { emoji: string; title: string; text: string; href?: string; link?: string };
export type NewsRelease = { version: string; date: string; items: NewsItem[] };

export const NEWS: NewsRelease[] = [
  { version: "0.31.1", date: "02.01.2027", items: [
    { emoji: "🧳", title: "Reisename wieder lesbar", text: "Im Countdown oben steht der Name der Reise jetzt über den Tagen, statt bis auf einen Buchstaben abgeschnitten zu werden." },
  ] },
  { version: "0.31.0", date: "01.01.2027", items: [
    { emoji: "🛒", title: "Einkauf passt besser zu Bring!", text: "„vegane Milch“ steht jetzt als Milch mit dem Zusatz vegan auf der Liste, und Namen werden mit dem Bring!-Katalog abgeglichen." },
  ] },
  { version: "0.30.1", date: "01.01.2027", items: [
    { emoji: "🔎", title: "Rezeptsuche nachgebessert", text: "Die Suche findet auch Seiten, die Mistral nur im Antworttext nennt. Findet sie nichts, sagt die Meldung, woran es lag." },
  ] },
  { version: "0.30.0", date: "01.01.2027", items: [
    { emoji: "🔎", title: "Rezept finden", text: "Beim Gericht sucht die KI passende Rezeptseiten und übernimmt Link, Zutaten und Bild. Nur mit Mistral, unter Verwaltung → KI einzuschalten; die Suche läuft nicht über den EU-Endpunkt." },
    { emoji: "✨", title: "Vorschläge verständlicher", text: "Für ein einzelnes Essen wählst du 1 bis 5 Ideen. Schnelle Gerichte sind nicht mehr voreingestellt.", href: "/essen", link: "Zum Essensplan" },
  ] },
  { version: "0.29.0", date: "01.01.2027", items: [
    { emoji: "✨", title: "Essen vorschlagen", text: "Die KI schlägt aus eurer bisherigen Planung eine Woche oder ein einzelnes Essen vor. Vorlieben stellst du unter Verwaltung → Essen ein.", href: "/essen", link: "Zum Essensplan" },
    { emoji: "👍", title: "Gerichte bewerten", text: "Eltern geben Daumen hoch oder runter, die Vorschläge richten sich danach." },
    { emoji: "🛒", title: "Wocheneinkauf", text: "Die Zutaten aller geplanten Gerichte kommen zusammengefasst auf die Einkaufsliste." },
  ] },
  { version: "0.28.1", date: "01.01.2027", items: [
    { emoji: "🪥", title: "Weniger „Überfällig“", text: "Was am nächsten Tag ohnehin wieder ansteht, wie Zähne putzen, wird nicht mehr als überfällig markiert." },
  ] },
  { version: "0.28.0", date: "31.12.2026", items: [
    { emoji: "💛", title: "Momente und Danke", text: "Halte bei „Alle Hände an Deck“ fest, was sonst niemand sieht. Mit einem Tipp wird daraus ein Danke-Zettel aufs Handy.", href: "/alltag", link: "Moment festhalten" },
    { emoji: "🗓️", title: "Monatsrückblick", text: "Drei kurze Fragen, jedes Elternteil für sich. Die Antworten seht ihr, wenn alle fertig sind. Auf Wunsch erinnert euch Heimathafen am ersten Sonntag im Monat." },
  ] },
  { version: "0.27.0", date: "31.12.2026", items: [
    { emoji: "💛", title: "Alle Hände an Deck", text: "Macht sichtbar, wer woran denkt und wer was macht. Jedes Elternteil schätzt für sich am eigenen Gerät, dann deckt ihr gemeinsam auf. Kinder und Wanddisplay sehen davon nichts.", href: "/alltag", link: "Loslegen" },
  ] },
  { version: "0.26.0", date: "31.12.2026", items: [
    { emoji: "🚀", title: "Silvesterfeuerwerk", text: "An Silvester steht auf jeder Seite eine Rakete zum Zünden. Um Mitternacht startet das Feuerwerk von selbst, wenn die App offen ist." },
    { emoji: "🎈", title: "Geburtstagsballons", text: "Wer Geburtstag hat, bekommt einen kleinen Ballon ans Bild. Antippen lässt die Ballons steigen." },
    { emoji: "🎉", title: "Konfetti und Schatztruhe", text: "Konfetti beim Abhaken, und nach der Freigabe öffnet sich die Schatztruhe. Jeden Effekt kannst du für Wanddisplay, Eltern und Kinder einstellen.", href: "/verwaltung?tab=anzeige", link: "Effekte einstellen" },
  ] },
  { version: "0.25.0", date: "30.12.2026", items: [
    { emoji: "❓", title: "Hilfe in der App", text: "Am Handy und am Computer erklärt das „?“ oben jede Seite. Im Hilfebereich findest du Antworten mit der Suche.", href: "/hilfe", link: "Hilfe öffnen" },
    { emoji: "🌙", title: "Bereit für morgen?", text: "Abends sehen, was noch fehlt: Schultasche, offene Aufgaben, Essen. Am Wanddisplay erscheint die Ansicht auf Wunsch von selbst.", href: "/verwaltung?tab=anzeige", link: "Einschalten" },
    { emoji: "⏭️", title: "Für heute auslassen", text: "Kind krank? Über den Stift neben der Aufgabe nimmst du sie für heute heraus, auf Wunsch alle auf einmal. Ohne Punkte, aber auch ohne „Überfällig“.", href: "/aufgaben", link: "Zu den Aufgaben" },
  ] },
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
