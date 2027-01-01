/** Beschriftung und Verhalten jeder Aktion im Verlauf. Ohne Datenbank, damit testbar. */
export const AREAS = {
  aufgaben: "Aufgaben und Schätze", kalender: "Kalender", stundenplan: "Stundenplan", listen: "Listen", essen: "Essen",
  tiere: "Tiere", reisen: "Packlisten", expeditionen: "Expeditionen", familie: "Familie", einstellungen: "Einstellungen", verbindungen: "Verbindungen",
} as const;
export type Area = keyof typeof AREAS;

export type ActionMeta = {
  label: string; area: Area;
  minor?: boolean; // Kleinigkeit: standardmäßig ausgeblendet
  always?: string; // auch ohne aufgezeichnete Änderung eintragen; der Text sagt, warum es nicht zurückgeht
  blocked?: string; // nie zurücknehmbar
};

const SECRET = "Verbindungen und Schlüssel werden nur vermerkt.";
const a = (area: Area, label: string, extra: Partial<ActionMeta> = {}): ActionMeta => ({ area, label, ...extra });

export const ACTIONS = {
  saveUser: a("familie", "Profil gespeichert"), deleteUser: a("familie", "Profil gelöscht"), saveNotifyPrefs: a("familie", "Erinnerungen eingestellt", { minor: true }),
  saveEvent: a("kalender", "Termin gespeichert"), deleteEvent: a("kalender", "Termin gelöscht"),
  deleteGoogleEvent: a("kalender", "Google-Termin gelöscht", { always: "Google-Termine lassen sich hier nicht zurücknehmen." }),
  setWriteTarget: a("einstellungen", "Ziel für neue Termine geändert"),
  saveChore: a("aufgaben", "Aufgabe gespeichert"), deleteChore: a("aufgaben", "Aufgabe gelöscht"), toggleChore: a("aufgaben", "Aufgabe abgehakt oder geöffnet"),
  skipChore: a("aufgaben", "Aufgabe für heute ausgelassen"), unskipChore: a("aufgaben", "Ausgelassene Aufgabe zurückgeholt"),
  saveBacklogItem: a("aufgaben", "Backlog-Aufgabe gespeichert"), reorderBacklog: a("aufgaben", "Backlog sortiert", { minor: true }),
  assignBacklog: a("aufgaben", "Aus dem Backlog verteilt"), returnToBacklog: a("aufgaben", "Zurück ins Backlog"),
  approveAll: a("aufgaben", "Alle Erledigungen freigegeben"), approveCompletion: a("aufgaben", "Aufgabe freigegeben"), rejectCompletion: a("aufgaben", "Aufgabe abgelehnt"),
  saveChoreCategory: a("aufgaben", "Kategorie gespeichert"), deleteChoreCategory: a("aufgaben", "Kategorie gelöscht"),
  saveReward: a("aufgaben", "Schatz gespeichert"), deleteReward: a("aufgaben", "Schatz gelöscht"),
  requestRedemption: a("aufgaben", "Schatz angefragt"), resolveRedemption: a("aufgaben", "Schatz-Anfrage beantwortet"),
  saveCard: a("aufgaben", "Schatzkarte gespeichert"), deleteCard: a("aufgaben", "Schatzkarte gelöscht"),
  pauseCard: a("aufgaben", "Schatzkarte pausiert oder fortgesetzt"), redeemVoucher: a("aufgaben", "Gutschein eingelöst"),
  apiTask: a("aufgaben", "Aufgabe angelegt"), apiDone: a("aufgaben", "Aufgabe als erledigt gemeldet"),
  saveLesson: a("stundenplan", "Stunde gespeichert"), deleteLesson: a("stundenplan", "Stunde gelöscht"),
  togglePack: a("stundenplan", "Schultasche abgehakt", { minor: true }),
  addListItem: a("listen", "Eintrag hinzugefügt"), updateListItem: a("listen", "Eintrag geändert"), toggleListItem: a("listen", "Eintrag abgehakt", { minor: true }),
  deleteListItem: a("listen", "Eintrag gelöscht"), clearCheckedItems: a("listen", "Erledigte Einträge entfernt"),
  saveList: a("listen", "Liste gespeichert"), reorderListItems: a("listen", "Liste sortiert", { minor: true }), deleteList: a("listen", "Liste gelöscht"),
  pickerPrepare: a("essen", "Rezept übernommen", { minor: true }), addIngredientsToList: a("essen", "Einkauf zum Essen auf die Liste gesetzt"), setRecipeExtras: a("essen", "Gemerkten Einkauf geändert"), setItemSymbol: a("essen", "Symbol geändert", { minor: true }),
  rateRecipe: a("essen", "Gericht bewertet", { minor: true }), addPlanToList: a("essen", "Einkauf für den Essensplan auf die Liste gesetzt"),
  applySuggestions: a("essen", "Essensvorschläge übernommen"), attachRecipe: a("essen", "Rezept aus dem Web zum Gericht gespeichert"), saveMealPrefs: a("essen", "Essensvorlieben gespeichert"),
  saveMeal: a("essen", "Essen geplant"), copyMeals: a("essen", "Essensplan kopiert"), setMealCourse: a("essen", "Gang geändert", { minor: true }),
  deleteMeal: a("essen", "Essen entfernt"), deleteRecipe: a("essen", "Rezept gelöscht"),
  uploadRecipeImage: a("essen", "Rezeptbild geändert"), reloadRecipeImage: a("essen", "Rezeptbild neu geladen", { minor: true }),
  savePet: a("tiere", "Tierprofil gespeichert"), archivePet: a("tiere", "Tier archiviert oder zurückgeholt"), rainbowBridge: a("tiere", "Regenbogenbrücke"),
  deletePet: a("tiere", "Tier gelöscht"), addPetTemplates: a("tiere", "Pflegeaufgaben angelegt"), logPet: a("tiere", "Pflege eingetragen"),
  undoPetLog: a("tiere", "Pflege-Eintrag entfernt"), saveMed: a("tiere", "Medikament gespeichert"), deleteMed: a("tiere", "Medikament gelöscht"),
  toggleDose: a("tiere", "Medikament abgehakt"), saveHealth: a("tiere", "Gesundheitstermin gespeichert"), markHealthDone: a("tiere", "Gesundheitstermin erledigt"),
  deleteHealth: a("tiere", "Gesundheitstermin gelöscht"), addWeight: a("tiere", "Gewicht eingetragen"), deleteWeight: a("tiere", "Gewicht gelöscht"),
  addCost: a("tiere", "Kosten eingetragen"), deleteCost: a("tiere", "Kosten gelöscht"), addPetDoc: a("tiere", "Dokument abgelegt"), deletePetDoc: a("tiere", "Dokument gelöscht"),
  foodLow: a("tiere", "Futter auf die Liste gesetzt"), foodOpened: a("tiere", "Futterpackung angebrochen"),
  saveRule: a("einstellungen", "Terminregel gespeichert"), deleteRule: a("einstellungen", "Terminregel gelöscht"),
  saveAbsence: a("familie", "Abwesenheit eingetragen"), deleteAbsence: a("familie", "Abwesenheit gelöscht"),
  saveExpedition: a("expeditionen", "Expedition gespeichert"), archiveExpedition: a("expeditionen", "Expedition archiviert oder zurückgeholt"),
  deleteExpedition: a("expeditionen", "Expedition gelöscht"),
  saveTrip: a("reisen", "Packliste gespeichert"), deleteTrip: a("reisen", "Packliste gelöscht"), reviewTrip: a("reisen", "Rückblick gespeichert"),
  archiveTrip: a("reisen", "Packliste archiviert oder zurückgeholt"), checkTripItem: a("reisen", "Eingepackt", { minor: true }),
  addTripItem: a("reisen", "Zur Packliste ergänzt"), updateTripItem: a("reisen", "Packlisten-Eintrag geändert"), removeTripItem: a("reisen", "Packlisten-Eintrag entfernt"),
  moveToBag: a("reisen", "Gepäckstück gewechselt", { minor: true }), buyTripItem: a("reisen", "Fehlendes auf die Einkaufsliste"),
  addWeatherItems: a("reisen", "Wettervorschläge übernommen"), declineWeather: a("reisen", "Wettervorschlag abgelehnt", { minor: true }),
  saveBag: a("reisen", "Gepäckstück gespeichert"), toggleTripBag: a("reisen", "Gepäck der Reise geändert"), deleteBag: a("reisen", "Gepäckstück gelöscht"),
  startTemplates: a("reisen", "Startvorlage übernommen"), saveGear: a("reisen", "Vorlage gespeichert"), deleteGear: a("reisen", "Vorlage gelöscht"),
  bulkGear: a("reisen", "Vorlagen gesammelt geändert"), saveTripMeta: a("reisen", "Reiseart oder Kategorie gespeichert"),
  moveTripMeta: a("reisen", "Reihenfolge geändert", { minor: true }), deleteTripMeta: a("reisen", "Reiseart oder Kategorie gelöscht"), runImport: a("reisen", "Vorlagen importiert"),
  saveViewSettings: a("einstellungen", "Ansicht eingestellt"), saveMorningSettings: a("einstellungen", "Morgenansicht eingestellt"), saveEveningSettings: a("einstellungen", "„Bereit für morgen?“ eingestellt"),
  saveEffectSettings: a("einstellungen", "Effekte eingestellt"),
  saveBoardSettings: a("einstellungen", "Familien-Tafel eingestellt"),
  saveFrameSettings: a("einstellungen", "Fotorahmen eingestellt"), addFramePhoto: a("einstellungen", "Foto hinzugefügt"), deleteFramePhoto: a("einstellungen", "Foto gelöscht"),
  saveUpdateCheck: a("einstellungen", "Hinweis auf neue Versionen eingestellt"), checkUpdateNow: a("einstellungen", "Nach neuer Version gesucht", { always: "Eine Prüfung muss man nicht zurücknehmen." }),
  saveBackupSettings: a("einstellungen", "Datensicherung eingestellt"), backupNow: a("einstellungen", "Sicherung erstellt", { always: "Eine Sicherung muss man nicht zurücknehmen." }),
  saveAuditSettings: a("einstellungen", "Aufbewahrung des Verlaufs geändert"),
  saveGoogleCredentials: a("verbindungen", "Google-Zugang gespeichert", { always: SECRET, blocked: SECRET }),
  connectGoogle: a("verbindungen", "Google-Konto verbunden", { always: SECRET, blocked: SECRET }),
  saveGoogleSources: a("verbindungen", "Google-Kalender ausgewählt", { blocked: "Nach einer Änderung am Google-Abgleich bitte die Auswahl dort erneut speichern." }),
  disconnectGoogle: a("verbindungen", "Google-Konto getrennt", { always: SECRET, blocked: SECRET }),
  connectBring: a("verbindungen", "Bring! verbunden", { always: SECRET, blocked: SECRET }), disconnectBring: a("verbindungen", "Bring! getrennt", { always: SECRET, blocked: SECRET }),
  linkBringList: a("verbindungen", "Liste mit Bring! verknüpft", { blocked: "Bring!-Verknüpfungen bitte unter Verbindungen ändern." }),
  unlinkBringList: a("verbindungen", "Bring!-Verknüpfung gelöst", { always: SECRET, blocked: "Bring!-Verknüpfungen bitte unter Verbindungen ändern." }),
  saveMealieSettings: a("verbindungen", "Mealie verbunden", { always: SECRET, blocked: SECRET }), disconnectMealie: a("verbindungen", "Mealie getrennt", { always: SECRET, blocked: SECRET }),
  saveImmichSettings: a("verbindungen", "Immich verbunden", { always: SECRET, blocked: SECRET }), disconnectImmich: a("verbindungen", "Immich getrennt", { always: SECRET, blocked: SECRET }),
  saveImmichPhotos: a("einstellungen", "Fotos aus Immich ausgewählt", { blocked: "Die Auswahl bitte unter Anzeige neu treffen." }),
  applyCapture: a("einstellungen", "Aus Foto oder Text übernommen"),
  applyGoogleCapture: a("kalender", "Termine aus Foto oder Text nach Google", { always: "Google-Termine lassen sich hier nicht zurücknehmen.", blocked: "Google-Termine lassen sich hier nicht zurücknehmen." }),
  saveAiSettings: a("verbindungen", "KI-Zugang gespeichert", { always: SECRET, blocked: SECRET }),
  sendNote: a("familie", "Zettel gesendet", { always: "Zettel werden nur vermerkt, ohne den Text.", blocked: "Zettel werden nur vermerkt, ohne den Text." }),
  removeNote: a("familie", "Zettel entfernt", { always: "Zettel werden nur vermerkt, ohne den Text.", blocked: "Zettel werden nur vermerkt, ohne den Text." }),
  saveNoteSettings: a("einstellungen", "Familienpost eingestellt"),
  newApiToken: a("verbindungen", "Zugangsschlüssel erzeugt", { always: SECRET, blocked: SECRET }),
  removeApiToken: a("verbindungen", "Zugangsschlüssel widerrufen", { always: SECRET, blocked: SECRET }),
} satisfies Record<string, ActionMeta>;

export type ActionName = keyof typeof ACTIONS;
export const metaOf = (name: string): ActionMeta => (ACTIONS as Record<string, ActionMeta>)[name] ?? { label: name, area: "einstellungen" };

/** Serveraktionen, die bewusst nicht im Verlauf stehen: nur lesend, Anmeldung, Gerät oder reiner Abgleich. */
export const NOT_AUDITED = [
  "suggestMeals", "planShopping", "findRecipes",
  "dismissNews", "hideStart", "setup", "login", "logout", "setDisplayMode", "unlock", "lock", "setFilter", "searchEvents", "findPlaces", "savePushSubscription",
  "removePushSubscription", "getPushKey", "sendTestPush", "markNotificationsRead", "pickerSearch", "recipeDetails", "previewTrip", "readImport",
  "shoppingSuggestions", "restoreBackup", "syncGoogleNow", "refreshGoogleCalendars", "syncBringNow", "refreshBringLists", "undoActivity", "clearHistory", "testAi", "refreshAiModels", "aiAnalyze", "readNote", "immichChoices", "previewImmichPhotos", "syncImmichNow",
  "startCareRound", "saveCareView", "finishCareView", "reopenCareView", "acceptCareSame", "saveCareArea", "deleteCareArea", "saveCareWork", "addCareMoment", "deleteCareMoment", "thankCare", "saveCareReview", "setCareReminder", // „Alle Hände an Deck“ bleibt unter den Eltern
];
