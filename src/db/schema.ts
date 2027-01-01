import { sqliteTable, text, integer, real, uniqueIndex, index, primaryKey } from "drizzle-orm/sqlite-core";

const pk = () => integer("id").primaryKey({ autoIncrement: true });
const createdAt = () =>
  integer("created_at")
    .notNull()
    .$defaultFn(() => Date.now());

export const families = sqliteTable("families", {
  id: pk(),
  name: text("name").notNull(),
  timezone: text("timezone").notNull().default("Europe/Berlin"),
  createdAt: createdAt(),
});

export const users = sqliteTable("users", {
  id: pk(),
  familyId: integer("family_id").notNull(),
  name: text("name").notNull(),
  role: text("role", { enum: ["admin", "parent", "child"] }).notNull().default("child"),
  colorKey: text("color_key").notNull().default("teal"),
  emoji: text("emoji"),
  email: text("email").unique(),
  passwordHash: text("password_hash"),
  pinHash: text("pin_hash"),
  photoName: text("photo_name"), // Profilfoto (Dateiname im Bilderordner)
  aliases: text("aliases"), // weitere Namen, unter denen die Person im Google-Kalender vorkommt
  remEventMin: integer("rem_event_min").notNull().default(30), // Termine: so viele Minuten vorher erinnern, 0 = aus
  remApprovals: integer("rem_approvals", { mode: "boolean" }).notNull().default(true), // Eltern: Freigaben und Schatz-Anfragen melden
  birthday: text("birthday"), // JJJJ-MM-TT, nur für die Altersgruppe in Packlisten (nur Eltern sehen es)
  inSchool: integer("in_school", { mode: "boolean" }).notNull().default(false), // Schulkind: Stundenplan und Schultasche werden angezeigt
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: createdAt(),
});

export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(), // SHA-256 des Cookie-Tokens
  userId: integer("user_id").notNull(),
  isDisplay: integer("is_display", { mode: "boolean" }).notNull().default(false),
  expiresAt: integer("expires_at").notNull(),
});

// Termine: Datum/Uhrzeit sind "Wanduhrzeit" in der Zeitzone der Familie (kein UTC).
export const events = sqliteTable("events", {
  id: pk(),
  familyId: integer("family_id").notNull(),
  title: text("title").notNull(),
  emoji: text("emoji"),
  personId: integer("person_id"), // veraltet, nur noch Spiegel des ersten Eintrags
  personIds: text("person_ids").notNull().default(""), // "1,3" – leer = ganze Familie
  date: text("date").notNull(), // YYYY-MM-DD
  endDate: text("end_date"), // nur ganztägig, mehrtägig
  startTime: text("start_time"), // HH:mm
  endTime: text("end_time"),
  allDay: integer("all_day", { mode: "boolean" }).notNull().default(false),
  repeat: text("repeat", { enum: ["none", "daily", "weekly", "monthly", "yearly"] })
    .notNull()
    .default("none"),
  location: text("location"),
  createdBy: integer("created_by"),
  petId: integer("pet_id"), // Termin gehört zu einem Haustier (z. B. Tierarzt)
  noSchool: integer("no_school", { mode: "boolean" }).notNull().default(false), // ganztägig: kein Unterricht/Kita zu (Stundenplan und Schultasche entfallen)
  skipDates: text("skip_dates").notNull().default(""), // Serie: Tage ohne Termin, "2027-01-05,2027-01-12"
  remindMin: integer("remind_min"), // leer = Standard der Person, -1 = keine Erinnerung, sonst Minuten vorher (0 = bei Beginn)
});

export const chores = sqliteTable("chores", {
  id: pk(),
  familyId: integer("family_id").notNull(),
  title: text("title").notNull(),
  emoji: text("emoji"),
  assigneeId: integer("assignee_id"), // leer = "Allgemein"
  days: text("days").notNull().default(""), // "1,3,5" (Mo=1 … So=7), leer = täglich
  timeOfDay: text("time_of_day", { enum: ["morning", "day", "evening"] }).notNull().default("day"),
  points: integer("points").notNull().default(1),
  needsApproval: integer("needs_approval", { mode: "boolean" }).notNull().default(true),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  startsOn: text("starts_on").notNull(),
  onceDate: text("once_date"), // gesetzt = einmalige Aufgabe an genau diesem Tag
  overdueSince: text("overdue_since"), // ursprünglicher Tag einer liegen gebliebenen einmaligen Aufgabe
  estimateMinutes: integer("estimate_minutes"), // geschätzte Dauer, optional
  remindTime: text("remind_time"), // "HH:MM": erinnert die Person, wenn die Aufgabe dann noch offen ist
  backlog: integer("backlog", { mode: "boolean" }).notNull().default(false), // true = ohne Tag im Backlog (nur Eltern)
  sortOrder: integer("sort_order").notNull().default(0), // Reihenfolge im Backlog (per Ziehen)
  candidateIds: text("candidate_ids").notNull().default(""), // Backlog: mögliche Personen "1,3", entschieden wird beim Zuweisen
  petId: integer("pet_id"), // Pflegeaufgabe für ein Haustier
  expeditionId: integer("expedition_id"), // gehört zu einer Expedition (größeres Vorhaben)
  tripId: integer("trip_id"), // Aufgabe „Koffer packen“ zu einer Packliste
  ruleKey: text("rule_key"), // Pack-Aufgabe aus einer Terminregel: Regel, Tag, Titel, Person
  petKind: text("pet_kind"), // Art der Pflege (fed, water, walk, …): erledigen trägt ins Tier-Protokoll ein
  rotateIds: text("rotate_ids").notNull().default(""), // "2,3": abwechselnd in dieser Reihenfolge, weiter erst nach Erledigung (ersetzt die feste Person)
  categoryId: integer("category_id"), // Kategorie für die Übersicht in der Verwaltung
  repeatUnit: text("repeat_unit", { enum: ["day", "week", "month"] }).notNull().default("week"),
  repeatEvery: integer("repeat_every").notNull().default(1), // alle N Tage, Wochen oder Monate
  monthRule: text("month_rule").notNull().default(""), // "day:15", "day:last", "nth:1:6" (1. Samstag), "nth:-1:5" (letzter Freitag)
  repeatSince: text("repeat_since"), // seit wann der größere Abstand gilt; Älteres wird nie als überfällig gezeigt
});

export const choreCategories = sqliteTable("chore_categories", {
  id: pk(),
  familyId: integer("family_id").notNull(),
  name: text("name").notNull(),
  emoji: text("emoji"),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const choreCompletions = sqliteTable(
  "chore_completions",
  {
    id: pk(),
    choreId: integer("chore_id").notNull(),
    date: text("date").notNull(),
    doneBy: integer("done_by"),
    pointsUserId: integer("points_user_id"),
    points: integer("points").notNull().default(0),
    status: text("status", { enum: ["pending", "approved"] }).notNull(),
    approvedBy: integer("approved_by"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("completion_unique").on(t.choreId, t.date)],
);

// „Für heute auslassen“: An diesem Tag ist die Aufgabe nicht fällig und bleibt danach auch nicht als überfällig stehen.
export const choreSkips = sqliteTable(
  "chore_skips",
  {
    id: pk(),
    choreId: integer("chore_id").notNull(),
    date: text("date").notNull(),
    skippedBy: integer("skipped_by"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("chore_skip_unique").on(t.choreId, t.date)],
);

// Nur anhängen, nie ändern. Guthaben = Summe der Einträge.
export const pointLedger = sqliteTable("point_ledger", {
  id: pk(),
  userId: integer("user_id").notNull(),
  delta: integer("delta").notNull(),
  reason: text("reason").notNull(),
  refType: text("ref_type"),
  refId: integer("ref_id"),
  createdAt: createdAt(),
});

export const rewards = sqliteTable("rewards", {
  id: pk(),
  familyId: integer("family_id").notNull(),
  title: text("title").notNull(),
  emoji: text("emoji"),
  cost: integer("cost").notNull(),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
});

export const redemptions = sqliteTable("redemptions", {
  id: pk(),
  rewardId: integer("reward_id").notNull(),
  userId: integer("user_id").notNull(),
  cost: integer("cost").notNull(),
  decidedAt: integer("decided_at"), // Zeitpunkt der Freigabe (ms), für die Truhen-Animation
  status: text("status", { enum: ["voucher", "requested", "approved", "rejected"] }).notNull().default("requested"),
  createdAt: createdAt(),
});

// Schatzkarten: ein Ziel über mehrere Tage am Stück, am Ende wartet ein Schatz
export const treasureCards = sqliteTable("treasure_cards", {
  id: pk(),
  familyId: integer("family_id").notNull(),
  title: text("title").notNull(),
  emoji: text("emoji"),
  mode: text("mode", { enum: ["each", "team"] }).notNull().default("each"),
  days: integer("days").notNull(),
  rewardId: integer("reward_id"), // Gratis-Schatz am Ziel
  bonus: integer("bonus").notNull().default(0), // Bonuspunkte am Ziel
  repeats: integer("repeats", { mode: "boolean" }).notNull().default(false),
  startsOn: text("starts_on").notNull(),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: createdAt(),
});

export const cardMembers = sqliteTable("card_members", {
  id: pk(),
  cardId: integer("card_id").notNull(),
  userId: integer("user_id").notNull(),
  choreIds: text("chore_ids").notNull(), // "1,2"
});

export const cardPauses = sqliteTable("card_pauses", {
  id: pk(),
  cardId: integer("card_id").notNull(),
  fromDate: text("from_date").notNull(),
  toDate: text("to_date"), // leer = läuft noch
});

export const cardWins = sqliteTable(
  "card_wins",
  {
    id: pk(),
    cardId: integer("card_id").notNull(),
    userId: integer("user_id").notNull(), // 0 = Team
    wonOn: text("won_on").notNull(),
    redemptionId: integer("redemption_id"), // Gutschein für den Gratis-Schatz
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("card_win_unique").on(t.cardId, t.userId, t.wonOn)],
);

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const googleAccounts = sqliteTable(
  "google_accounts",
  {
    id: pk(),
    familyId: integer("family_id").notNull(),
    ownerUserId: integer("owner_user_id").notNull(),
    email: text("email").notNull(),
    refreshTokenEnc: text("refresh_token_enc").notNull(),
    scope: text("scope"), // gewährte Berechtigungen; mit "calendar.events" darf Heimathafen schreiben
    status: text("status", { enum: ["ok", "reconnect"] }).notNull().default("ok"),
    lastError: text("last_error"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("google_account_email").on(t.familyId, t.email)],
);

// Ein Google-Kalender, der (de)aktiviert werden kann. mode "family": Name steht vor dem Titel.
export const calendarSources = sqliteTable(
  "calendar_sources",
  {
    id: pk(),
    accountId: integer("account_id").notNull(),
    googleCalendarId: text("google_calendar_id").notNull(),
    name: text("name").notNull(),
    accessRole: text("access_role"), // owner, writer, reader …
    color: text("color"),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(false),
    mode: text("mode", { enum: ["family", "person"] }).notNull().default("family"),
    kind: text("kind", { enum: ["regular", "birthday"] }).notNull().default("regular"),
    ownerUserId: integer("owner_user_id"),
    lastSyncedAt: integer("last_synced_at"),
    lastError: text("last_error"),
  },
  (t) => [uniqueIndex("source_unique").on(t.accountId, t.googleCalendarId)],
);

// Zwischenspeicher der Google-Termine (einzelne Vorkommen, Wiederholungen schon aufgelöst).
export const extEvents = sqliteTable(
  "ext_events",
  {
    id: pk(),
    sourceId: integer("source_id").notNull(),
    googleId: text("google_id").notNull(),
    rawTitle: text("raw_title").notNull(),
    date: text("date").notNull(),
    endDate: text("end_date"),
    startTime: text("start_time"),
    endTime: text("end_time"),
    allDay: integer("all_day", { mode: "boolean" }).notNull().default(false),
    eventType: text("event_type"),
    location: text("location"),
  },
  (t) => [index("ext_events_date").on(t.date), index("ext_events_source").on(t.sourceId)],
);

export const lists = sqliteTable("lists", {
  id: pk(),
  familyId: integer("family_id").notNull(),
  title: text("title").notNull(),
  emoji: text("emoji"),
  grouped: integer("grouped", { mode: "boolean" }).notNull().default(true), // nach Kategorien gruppieren
  sortMode: text("sort_mode", { enum: ["new", "alpha", "manual"] }).notNull().default("new"), // neueste zuerst, A–Z oder eigene Reihenfolge
  hidden: integer("hidden", { mode: "boolean" }).notNull().default(false), // versteckt: nur Eltern sehen die Liste (Geschenke)
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: createdAt(),
});

export const listItems = sqliteTable(
  "list_items",
  {
    id: pk(),
    listId: integer("list_id").notNull(),
    text: text("text").notNull(),
    spec: text("spec").notNull().default(""), // Menge oder Hinweis, z. B. "1 l"
    checked: integer("checked", { mode: "boolean" }).notNull().default(false),
    deleted: integer("deleted", { mode: "boolean" }).notNull().default(false), // gelöscht, wartet auf Abgleich mit Bring!
    bringUuid: text("bring_uuid"),
    bringState: text("bring_state", { enum: ["purchase", "recently"] }), // Stand beim letzten Abgleich
    bringSpec: text("bring_spec"), // Menge beim letzten Abgleich
    category: text("category"),
    sortOrder: integer("sort_order").notNull().default(0), // eigene Reihenfolge (nur bei sortMode "manual")
    createdAt: createdAt(),
  },
  (t) => [index("list_items_list").on(t.listId)],
);

// Ein Bring!-Konto je Familie (inoffizielle Schnittstelle, Anmeldung mit E-Mail und Passwort).
export const bringAccounts = sqliteTable("bring_accounts", {
  id: pk(),
  familyId: integer("family_id").notNull().unique(),
  email: text("email").notNull(),
  passwordEnc: text("password_enc").notNull(),
  userUuid: text("user_uuid").notNull(),
  name: text("name"),
  listsJson: text("lists_json").notNull().default("[]"),
  status: text("status", { enum: ["ok", "error"] }).notNull().default("ok"),
  lastError: text("last_error"),
  createdAt: createdAt(),
});

export const bringLinks = sqliteTable("bring_links", {
  id: pk(),
  listId: integer("list_id").notNull().unique(),
  accountId: integer("account_id").notNull(),
  bringListUuid: text("bring_list_uuid").notNull(),
  bringListName: text("bring_list_name").notNull(),
  lastSyncedAt: integer("last_synced_at"),
  lastError: text("last_error"),
});

// Rezepte: aus Mealie (Verweis), von einer Webseite (Link) oder frei eingetragen. Das Bild liegt verkleinert im Datenordner.
export const recipes = sqliteTable(
  "recipes",
  {
    id: pk(),
    familyId: integer("family_id").notNull(),
    source: text("source", { enum: ["mealie", "web", "free"] }).notNull(),
    title: text("title").notNull(),
    emoji: text("emoji"),
    imageName: text("image_name"),
    sourceUrl: text("source_url"),
    mealieId: text("mealie_id"),
    mealieSlug: text("mealie_slug"),
    ingredientsJson: text("ingredients_json").notNull().default("[]"), // [{name, spec}]
    extrasJson: text("extras_json").notNull().default("[]"), // beim Gericht gemerkter Einkauf, getrennt: Mealie überschreibt die Zutaten
    boughtJson: text("bought_json").notNull().default("[]"), // was zu diesem Gericht schon eingekauft wurde (Vorschläge)
    rating: integer("rating").notNull().default(0), // 1 Daumen hoch, -1 Daumen runter (nur Eltern)
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("recipe_mealie").on(t.familyId, t.mealieId), uniqueIndex("recipe_url").on(t.familyId, t.sourceUrl)],
);

export const mealPlan = sqliteTable(
  "meal_plan",
  {
    id: pk(),
    familyId: integer("family_id").notNull(),
    date: text("date").notNull(),
    slot: text("slot", { enum: ["breakfast", "lunch", "dinner"] }).notNull(),
    recipeId: integer("recipe_id"),
    title: text("title").notNull(),
    emoji: text("emoji"),
    leftover: integer("leftover", { mode: "boolean" }).notNull().default(false),
    course: text("course").notNull().default("Hauptgericht"), // Gang: Vorspeise, Hauptgericht … oder eigener Name
  },
  (t) => [index("meal_day").on(t.familyId, t.date, t.slot)],
);

// Gemerkte Kategorie je Artikelname (wenn jemand sie von Hand ändert), gilt künftig auch für Zutaten und Bring!-Einträge.
export const itemSymbols = sqliteTable(
  "item_symbols",
  {
    id: pk(),
    familyId: integer("family_id").notNull(),
    name: text("name").notNull(), // kleingeschrieben
    symbol: text("symbol").notNull(), // Emoji oder "icon:<id>"
  },
  (t) => [uniqueIndex("item_symbol_name").on(t.familyId, t.name)],
);

export const itemCategories = sqliteTable(
  "item_categories",
  {
    id: pk(),
    familyId: integer("family_id").notNull(),
    name: text("name").notNull(), // kleingeschrieben
    category: text("category").notNull(),
  },
  (t) => [uniqueIndex("item_category_name").on(t.familyId, t.name)],
);

export type User = typeof users.$inferSelect;
export type Family = typeof families.$inferSelect;
export type EventRow = typeof events.$inferSelect;
export type Chore = typeof chores.$inferSelect;
export type Reward = typeof rewards.$inferSelect;

// Stundenplan: eine Unterrichtsstunde pro Person und Wochentag
export const timetable = sqliteTable("timetable", {
  id: pk(),
  familyId: integer("family_id").notNull(),
  personId: integer("person_id").notNull(),
  weekday: integer("weekday").notNull(), // Mo=1 … So=7
  startTime: text("start_time").notNull(),
  endTime: text("end_time").notNull(),
  subject: text("subject").notNull(),
  emoji: text("emoji"),
  room: text("room"),
  note: text("note"),
  bring: text("bring"), // Packliste für die Schultasche, durch Komma getrennt
});
export type Lesson = typeof timetable.$inferSelect;

// Schulferien (aus OpenHolidays geladen und lokal gespeichert)
export const schoolHolidays = sqliteTable(
  "school_holidays",
  {
    id: pk(),
    state: text("state").notNull(), // Kürzel wie "SH"
    name: text("name").notNull(),
    startDate: text("start_date").notNull(),
    endDate: text("end_date").notNull(),
  },
  (t) => [uniqueIndex("school_holidays_uq").on(t.state, t.name, t.startDate)],
);

// Fotorahmen: Bilder für die Diashow am Wanddisplay
export const framePhotos = sqliteTable("frame_photos", {
  id: pk(),
  familyId: integer("family_id").notNull(),
  image: text("image").notNull(), // Dateiname im Bilderordner
  createdAt: createdAt(),
});
export type FramePhoto = typeof framePhotos.$inferSelect;

// Morgenansicht: eingepackte Dinge pro Person und Tag
export const packChecks = sqliteTable(
  "pack_checks",
  {
    id: pk(),
    personId: integer("person_id").notNull(),
    date: text("date").notNull(),
    item: text("item").notNull(),
  },
  (t) => [uniqueIndex("pack_checks_uq").on(t.personId, t.date, t.item)],
);

// Benachrichtigungen: erst als Eintrag in der App (Glocke), zusätzlich als Push auf angemeldete Geräte
export const notifications = sqliteTable(
  "notifications",
  {
    id: pk(),
    familyId: integer("family_id").notNull(),
    userId: integer("user_id").notNull(),
    kind: text("kind").notNull(), // event, chore, approval, approved, redemption, test
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    url: text("url").notNull().default("/"),
    dedupeKey: text("dedupe_key").notNull(), // verhindert doppelte Erinnerungen für dasselbe Ereignis
    createdAt: createdAt(),
    readAt: integer("read_at"),
    pushedAt: integer("pushed_at"),
  },
  (t) => [uniqueIndex("notification_unique").on(t.userId, t.dedupeKey), index("notification_user").on(t.userId, t.createdAt)],
);

export const pushSubscriptions = sqliteTable("push_subscriptions", {
  id: pk(),
  userId: integer("user_id").notNull(),
  endpoint: text("endpoint").notNull().unique(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  device: text("device"),
  createdAt: createdAt(),
});
export type NotificationRow = typeof notifications.$inferSelect;

// ---- Haustiere ----
export const pets = sqliteTable("pets", {
  id: pk(),
  familyId: integer("family_id").notNull(),
  name: text("name").notNull(),
  species: text("species").notNull().default("other"),
  breed: text("breed"),
  emoji: text("emoji"),
  colorKey: text("color_key").notNull().default("orange"),
  photoName: text("photo_name"),
  birthday: text("birthday"), // YYYY-MM-DD
  homeSince: text("home_since"),
  chip: text("chip"),
  insurance: text("insurance"),
  vetName: text("vet_name"),
  vetPhone: text("vet_phone"),
  vetAddress: text("vet_address"),
  foodItem: text("food_item"), // was auf die Einkaufsliste kommt
  foodStartedOn: text("food_started_on"), // Packung angebrochen am
  foodDays: integer("food_days"), // reicht etwa so viele Tage
  notes: text("notes"), // Allergien, Besonderheiten (nur Eltern)
  sitterNote: text("sitter_note"), // Hinweise für den Tiersitter
  sitterContact: text("sitter_contact"), // Notfallkontakt für den Tiersitter
  active: integer("active", { mode: "boolean" }).notNull().default(true), // false = archiviert
  passedOn: text("passed_on"), // gesetzt = Regenbogenbrücke (Datum des Abschieds)
  createdAt: createdAt(),
});

// Protokoll: gefüttert, Gassi, Katzenklo, Medikament gegeben …
export const petLogs = sqliteTable(
  "pet_logs",
  {
    id: pk(),
    petId: integer("pet_id").notNull(),
    kind: text("kind").notNull(),
    userId: integer("user_id"), // wer es gemacht hat
    day: text("day").notNull(), // YYYY-MM-DD
    at: integer("at").notNull(), // ms
    medId: integer("med_id"),
    slot: text("slot"), // Uhrzeit der Medikamentengabe "08:00"
  },
  (t) => [index("pet_logs_pet_day").on(t.petId, t.day)],
);

export const petHealth = sqliteTable("pet_health", {
  id: pk(),
  petId: integer("pet_id").notNull(),
  title: text("title").notNull(),
  lastOn: text("last_on"),
  everyDays: integer("every_days"), // leer = einmalig
  dueOn: text("due_on"), // nächster Termin
});

export const petMeds = sqliteTable("pet_meds", {
  id: pk(),
  petId: integer("pet_id").notNull(),
  name: text("name").notNull(),
  dose: text("dose"),
  times: text("times").notNull().default("08:00"), // "08:00,20:00"
  startsOn: text("starts_on").notNull(),
  endsOn: text("ends_on"),
  stock: integer("stock"), // Vorrat in Gaben, leer = nicht gezählt
  active: integer("active", { mode: "boolean" }).notNull().default(true),
});

export const petWeights = sqliteTable("pet_weights", {
  id: pk(),
  petId: integer("pet_id").notNull(),
  date: text("date").notNull(),
  grams: integer("grams").notNull(),
});

export const petCosts = sqliteTable("pet_costs", {
  id: pk(),
  petId: integer("pet_id").notNull(),
  date: text("date").notNull(),
  cents: integer("cents").notNull(),
  category: text("category").notNull().default("Sonstiges"),
  note: text("note"),
});

export const petDocs = sqliteTable("pet_docs", {
  id: pk(),
  petId: integer("pet_id").notNull(),
  title: text("title").notNull(),
  file: text("file").notNull(), // Dateiname im Datenordner pet-docs
  mime: text("mime").notNull(),
  createdAt: createdAt(),
});

// Wer ist wann nicht da, und wer übernimmt die Tieraufgaben?
export const absences = sqliteTable("absences", {
  id: pk(),
  familyId: integer("family_id").notNull(),
  userId: integer("user_id").notNull(),
  fromDate: text("from_date").notNull(),
  toDate: text("to_date").notNull(),
  substituteId: integer("substitute_id"),
});

export type Pet = typeof pets.$inferSelect;
export type PetLog = typeof petLogs.$inferSelect;

// ---- Expeditionen: größere Vorhaben mit vielen kleinen Aufgaben (wie ein Epic) ----
export const expeditions = sqliteTable("expeditions", {
  id: pk(),
  familyId: integer("family_id").notNull(),
  title: text("title").notNull(),
  emoji: text("emoji"),
  colorKey: text("color_key").notNull().default("sky"),
  note: text("note"),
  dueOn: text("due_on"), // Wunschtermin, optional
  active: integer("active", { mode: "boolean" }).notNull().default(true), // false = archiviert
  createdAt: createdAt(),
});
export type Expedition = typeof expeditions.$inferSelect;

// ---- Packlisten für Reisen und Ausflüge ----
// Die Namen beginnen mit "trip", weil packChecks/PackItem schon zur Schultasche gehören.
export const tripTypes = sqliteTable("trip_types", {
  id: pk(),
  familyId: integer("family_id").notNull(),
  name: text("name").notNull(),
  emoji: text("emoji"),
  sortOrder: integer("sort_order").notNull().default(0),
  sourceKey: text("source_key"), // Herkunft: "seed:strand" oder "sfc:3" (altes Tool), verhindert Doppelte
});

export const tripCategories = sqliteTable("trip_categories", {
  id: pk(),
  familyId: integer("family_id").notNull(),
  name: text("name").notNull(),
  emoji: text("emoji"),
  sortOrder: integer("sort_order").notNull().default(0),
  sourceKey: text("source_key"),
});

// Vorlagen-Eintrag: was wird bei welcher Reise für wen in welcher Menge gebraucht?
export const tripGear = sqliteTable(
  "trip_gear",
  {
    id: pk(),
    familyId: integer("family_id").notNull(),
    name: text("name").notNull(),
    categoryId: integer("category_id"),
    scope: text("scope", { enum: ["each", "once", "pet", "pet_home"] }).notNull().default("each"), // je Person, einmal für alle, je Haustier, je Haustier das zu Hause bleibt
    groups: text("groups").notNull().default(""), // Altersgruppen "baby,toddler", leer = alle (bei "once": Bedingung)
    userIds: text("user_ids").notNull().default(""), // bestimmte Personen "1,3"
    species: text("species").notNull().default(""), // Tierarten "dog,cat"
    petIds: text("pet_ids").notNull().default(""), // bestimmte Tiere "2,4", gehen vor der Tierart
    amount: real("amount").notNull().default(1),
    perDay: integer("per_day", { mode: "boolean" }).notNull().default(false),
    maxQty: integer("max_qty"), // Obergrenze, leer = keine
    phase: text("phase", { enum: ["before", "pack", "last"] }).notNull().default("pack"), // vorher erledigen, einpacken, kurz vor Abfahrt
    overnight: integer("overnight", { mode: "boolean" }).notNull().default(false), // nur bei Reisen mit Übernachtung
    always: integer("always", { mode: "boolean" }).notNull().default(false), // Grundausstattung: bei jeder Reiseart dabei
    weather: text("weather", { enum: ["rain", "cold", "hot", "snow"] }), // gesetzt = nur Vorschlag bei diesem Wetter
    sourceKey: text("source_key"),
    createdAt: createdAt(),
  },
  (t) => [index("trip_gear_family").on(t.familyId)],
);

export const tripGearTypes = sqliteTable(
  "trip_gear_types",
  { gearId: integer("gear_id").notNull(), typeId: integer("type_id").notNull() },
  (t) => [primaryKey({ columns: [t.gearId, t.typeId] })],
);

export const tripBags = sqliteTable("trip_bags", {
  id: pk(),
  familyId: integer("family_id").notNull(),
  name: text("name").notNull(),
  emoji: text("emoji"),
  userId: integer("user_id"), // gehört einer Person: deren Einträge landen zuerst hier
});

export const trips = sqliteTable("trips", {
  id: pk(),
  familyId: integer("family_id").notNull(),
  title: text("title").notNull(),
  emoji: text("emoji"),
  colorKey: text("color_key").notNull().default("sky"),
  fromDate: text("from_date").notNull(),
  toDate: text("to_date").notNull(),
  placeName: text("place_name"),
  lat: real("lat"),
  lon: real("lon"),
  typeIds: text("type_ids").notNull().default(""),
  bagIds: text("bag_ids").notNull().default(""),
  eventId: integer("event_id"), // verknüpfter eigener Termin
  // Google-Termine nie über ext_events.id verknüpfen: der Abgleich legt die Zeilen jedes Mal neu an.
  googleSourceId: integer("google_source_id"),
  googleEventId: text("google_event_id"),
  weatherOff: text("weather_off").notNull().default(""), // abgelehnte Wettervorschläge "rain,cold"
  reviewedAt: integer("reviewed_at"),
  archivedAt: integer("archived_at"),
  createdAt: createdAt(),
});

export const tripTravelers = sqliteTable(
  "trip_travelers",
  { id: pk(), tripId: integer("trip_id").notNull(), userId: integer("user_id"), petId: integer("pet_id") },
  (t) => [index("trip_travelers_trip").on(t.tripId)],
);

// Einträge sind ein Schnappschuss: spätere Änderungen an den Vorlagen verändern sie nicht.
export const tripItems = sqliteTable(
  "trip_items",
  {
    id: pk(),
    tripId: integer("trip_id").notNull(),
    gearId: integer("gear_id"),
    name: text("name").notNull(),
    categoryId: integer("category_id"),
    qty: integer("qty").notNull().default(1),
    phase: text("phase", { enum: ["before", "pack", "last"] }).notNull().default("pack"),
    userId: integer("user_id"), // beide leer = für alle
    petId: integer("pet_id"),
    bagId: integer("bag_id"),
    checkedAt: integer("checked_at"),
    checkedBy: integer("checked_by"),
    listItemId: integer("list_item_id"), // "Fehlt": Eintrag auf der Einkaufsliste
    origin: text("origin", { enum: ["template", "manual", "weather"] }).notNull().default("template"),
    edited: integer("edited", { mode: "boolean" }).notNull().default(false), // von Hand geändert: bleibt bei Änderungen der Reise unberührt
    dismissed: integer("dismissed", { mode: "boolean" }).notNull().default(false), // von Hand entfernt: kommt nicht zurück
    byChild: integer("by_child", { mode: "boolean" }).notNull().default(false), // ohne Bearbeitungsrecht ergänzt (Kind oder gesperrtes Display)
    unused: integer("unused", { mode: "boolean" }).notNull().default(false), // Rückblick: nicht gebraucht
    createdAt: createdAt(),
  },
  (t) => [index("trip_items_trip").on(t.tripId)],
);

export type TripType = typeof tripTypes.$inferSelect;
export type TripCategory = typeof tripCategories.$inferSelect;
export type TripGear = typeof tripGear.$inferSelect;
export type TripBag = typeof tripBags.$inferSelect;
export type Trip = typeof trips.$inferSelect;
export type TripItem = typeof tripItems.$inferSelect;

// ---- Verlauf: wer hat was geändert, und wie sah es vorher aus ----
export const auditActivity = sqliteTable(
  "audit_activity",
  {
    id: pk(),
    token: text("token").notNull().unique(), // verbindet die Zeilenänderungen mit der Aktivität
    familyId: integer("family_id").notNull(),
    at: integer("at").notNull(),
    userId: integer("user_id"), // leer am Wanddisplay und über die Schnittstelle
    source: text("source", { enum: ["phone", "display", "api"] }).notNull(),
    action: text("action").notNull(), // Name der Aktion, Beschriftung steht in lib/audit-actions.ts
    detail: text("detail").notNull().default(""), // z. B. Titel der Aufgabe, zum Zeitpunkt der Handlung
    blocked: text("blocked"), // gesetzt = lässt sich nicht zurücknehmen, mit Grund
    undoOf: integer("undo_of"), // diese Aktivität nimmt eine andere zurück
    undoneAt: integer("undone_at"),
    undoneBy: integer("undone_by"),
  },
  (t) => [index("audit_activity_family").on(t.familyId, t.at)],
);

export const auditChange = sqliteTable(
  "audit_change",
  {
    id: pk(),
    token: text("token").notNull(),
    tbl: text("tbl").notNull(),
    rowKey: text("row_key").notNull(), // JSON des Primärschlüssels
    op: text("op", { enum: ["I", "U", "D"] }).notNull(),
    before: text("before"),
    after: text("after"),
  },
  (t) => [index("audit_change_token").on(t.token), index("audit_change_row").on(t.tbl, t.rowKey)],
);

// ---- Familienpost: kurze Zettel; gelesen oder abgelaufen heißt gelöscht ----
export const notes = sqliteTable("notes", {
  id: pk(),
  familyId: integer("family_id").notNull(),
  fromId: integer("from_id").notNull(),
  toId: integer("to_id"), // leer = an alle
  text: text("text").notNull(),
  createdAt: createdAt(),
});
export const noteReads = sqliteTable(
  "note_reads",
  { noteId: integer("note_id").notNull(), userId: integer("user_id").notNull() },
  (t) => [primaryKey({ columns: [t.noteId, t.userId] })],
);
export type ChoreCategory = typeof choreCategories.$inferSelect;

// Terminregeln: Stichwörter im Titel bestimmen Symbol, Hervorhebung, Tageshinweis und Pack-Aufgabe.
export type RuleTask = { id: number; title: string; after: boolean; days: number; time: "morning" | "day" | "evening"; assigneeId: number | null; points: number; approval: boolean };

export const eventRules = sqliteTable("event_rules", {
  id: pk(),
  familyId: integer("family_id").notNull(),
  keywords: text("keywords").notNull(), // "büro, office"
  emoji: text("emoji"),
  colorKey: text("color_key"), // leer = nicht hervorheben
  hint: text("hint"), // Tageshinweis, z. B. „im Büro“
  personId: integer("person_id"), // gilt, wenn der Termin keine Person hat
  hideEvent: integer("hide_event", { mode: "boolean" }).notNull().default(false),
  onlyPersons: text("only_persons").notNull().default(""), // „1,2“: gilt nur für Termine dieser Personen
  partial: integer("partial", { mode: "boolean" }).notNull().default(false), // Stichwort darf auch Teil eines Worts sein
  noSchool: integer("no_school", { mode: "boolean" }).notNull().default(false),
  remindMin: integer("remind_min"),
  remindWho: text("remind_who").notNull().default("event"), // „event“, „parents“ oder eine Person
  tasks: text("tasks", { mode: "json" }).$type<RuleTask[]>().notNull().default([]),
});
export type EventRule = typeof eventRules.$inferSelect;

// ---- Alle Hände an Deck: wer denkt woran, wer macht was (nur Eltern am eigenen Gerät) ----
// Alle drei Tabellen stehen nicht im Verlauf (UNTRACKED), sonst wäre die verdeckte Einschätzung dort zu lesen.
// „who“: "3" = eine Person, "1,3" = gemeinsam, "x" = jemand anderes, leer = noch offen. Minuten gelten pro Woche.
export const careAreas = sqliteTable(
  "care_areas",
  {
    id: pk(),
    familyId: integer("family_id").notNull(),
    key: text("key"), // Bereich aus der Vorlage, leer = eigener
    title: text("title").notNull(),
    emoji: text("emoji"),
    sortOrder: integer("sort_order").notNull().default(0),
    thinkWho: text("think_who").notNull().default(""), // gemeinsamer Stand
    thinkMin: integer("think_min").notNull().default(0),
    doWho: text("do_who").notNull().default(""),
    doMin: integer("do_min").notNull().default(0),
    agreedAt: integer("agreed_at"), // leer = in dieser Runde noch nicht geeinigt
  },
  (t) => [index("care_areas_family").on(t.familyId, t.sortOrder)],
);
export type CareArea = typeof careAreas.$inferSelect;

/** Verdeckte Einschätzung je Elternteil und Bereich. */
export const careViews = sqliteTable(
  "care_views",
  {
    id: pk(),
    areaId: integer("area_id").notNull(),
    userId: integer("user_id").notNull(),
    thinkWho: text("think_who").notNull().default(""),
    thinkMin: integer("think_min").notNull().default(0),
    doWho: text("do_who").notNull().default(""),
    doMin: integer("do_min").notNull().default(0),
  },
  (t) => [uniqueIndex("care_view_unique").on(t.areaId, t.userId)],
);
export type CareView = typeof careViews.$inferSelect;

/** Wer mitmacht: Erwerbsarbeit samt Arbeitsweg pro Woche und ob die eigene Einschätzung fertig ist. */
export const carePeople = sqliteTable("care_people", {
  userId: integer("user_id").primaryKey(),
  familyId: integer("family_id").notNull(),
  workMin: integer("work_min"), // leer = keine Angabe
  readyAt: integer("ready_at"),
});

/** Momente: was sonst niemand sieht. Zählen nicht ins Wochenbild. */
export const careMoments = sqliteTable(
  "care_moments",
  {
    id: pk(),
    familyId: integer("family_id").notNull(),
    byId: integer("by_id").notNull(), // wer es festgehalten hat
    forId: integer("for_id").notNull(), // wer es getan hat
    text: text("text").notNull(),
    day: text("day").notNull(),
    thankedBy: text("thanked_by").notNull().default(""), // "1,3": wer sich schon bedankt hat
    createdAt: createdAt(),
  },
  (t) => [index("care_moments_family").on(t.familyId, t.day)],
);
export type CareMoment = typeof careMoments.$inferSelect;

/** Rückblick eines Monats je Elternteil. Verdeckt, bis alle geantwortet haben. */
export const careReviews = sqliteTable(
  "care_reviews",
  {
    id: pk(),
    familyId: integer("family_id").notNull(),
    month: text("month").notNull(), // JJJJ-MM
    userId: integer("user_id").notNull(),
    seen: text("seen").notNull().default(""), // fast übersehen
    much: text("much").notNull().default(""), // zu viel
    areaIds: text("area_ids").notNull().default(""), // Bereiche, die wandern sollen
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("care_review_unique").on(t.userId, t.month)],
);
export type CareReview = typeof careReviews.$inferSelect;
