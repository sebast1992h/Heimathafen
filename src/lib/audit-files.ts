import type Database from "better-sqlite3";
import type { Change } from "./audit-describe";
import { trashFile, untrashFile, type FileKind } from "./trash";

// Spalten, hinter denen eine Datei liegt
const FILES: [table: string, column: string, kind: FileKind][] = [
  ["users", "photo_name", "images"], ["pets", "photo_name", "images"], ["recipes", "image_name", "images"],
  ["frame_photos", "image", "images"], ["pet_docs", "file", "pet-docs"],
];

/** Nach dem Zurücknehmen: was wieder gebraucht wird, aus dem Papierkorb holen, was niemand mehr braucht, hineinlegen. */
export function syncFiles(sqlite: Database.Database, changes: Change[]) {
  for (const c of changes) for (const [table, column, kind] of FILES) {
    if (c.tbl !== table) continue;
    for (const name of new Set([c.before?.[column], c.after?.[column]])) {
      if (typeof name !== "string" || !name) continue;
      const used = FILES.some(([t, col, k]) => k === kind && sqlite.prepare(`select 1 from "${t}" where "${col}" = ?`).get(name));
      (used ? untrashFile : trashFile)(kind, name);
    }
  }
}
