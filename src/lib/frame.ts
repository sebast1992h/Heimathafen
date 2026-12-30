import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { framePhotos } from "@/db/schema";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { clampInt, safeSubfolder, type FrameSettings } from "./frame-core";
import { isTime } from "./dates";
import { getSetting } from "./settings";
import { within } from "./reach";
import { explain } from "./errors";
import { immichPhotos, immichState } from "./immich";

export function getFrameSettings(): FrameSettings {
  const st = getSetting("sleep_start"), en = getSetting("sleep_end"), src = getSetting("frame_source");
  return {
    frameOn: getSetting("frame_on") === "1",
    idleMin: clampInt(getSetting("frame_idle"), 1, 120, 5),
    seconds: clampInt(getSetting("frame_seconds"), 5, 300, 15),
    sleepOn: getSetting("sleep_on") === "1",
    sleepStart: st && isTime(st) ? st : "22:00",
    sleepEnd: en && isTime(en) ? en : "06:30",
    sleepMode: getSetting("sleep_mode") === "black" ? "black" : "clock",
    source: src === "folder" || src === "immich" ? src : "upload",
    folder: safeSubfolder(getSetting("frame_folder") ?? "") ?? "",
  };
}

export const listFramePhotos = (familyId: number) =>
  getDb().select().from(framePhotos).where(eq(framePhotos.familyId, familyId)).orderBy(desc(framePhotos.id)).all();

// ---- Bilderordner (z. B. Netzwerkordner, vom Server-Rechner eingebunden) ----
export const FRAME_DIR = () => process.env.FRAME_DIR || "/photos";
const IMG_EXT = /\.(jpe?g|png|webp)$/i;
const MAX_FILES = 1000, MAX_DEPTH = 5;
type Scan = { key: string; at: number; files: Map<string, string>; error: string | null };
const g = globalThis as unknown as { __frameScan?: Scan };

async function scanFolder(sub: string): Promise<Scan> {
  const files = new Map<string, string>();
  const done = (error: string | null): Scan => ({ key: sub, at: Date.now(), files, error });
  let root: string, start: string;
  try { root = await fs.promises.realpath(/*turbopackIgnore: true*/ FRAME_DIR()); } catch { return done("Der Bilderordner ist nicht eingebunden (siehe Hilfe, Stichwort „Bilderordner“)."); }
  try { start = await fs.promises.realpath(/*turbopackIgnore: true*/ path.join(root, sub)); } catch { return done(`Der Unterordner „${sub}“ wurde nicht gefunden.`); }
  if (start !== root && !start.startsWith(root + path.sep)) return done("Der Unterordner liegt außerhalb des Bilderordners.");
  const found: string[] = [];
  let unreadable = false;
  const walk = async (d: string, depth: number) => {
    let ents: fs.Dirent[];
    try { ents = await fs.promises.readdir(/*turbopackIgnore: true*/ d, { withFileTypes: true }); } catch { if (depth === 0) unreadable = true; return; }
    ents.sort((a, b) => a.name.localeCompare(b.name));
    for (const e of ents) {
      if (found.length >= MAX_FILES) return;
      if (e.name.startsWith(".")) continue; // versteckte und macOS-Nebendateien (._*)
      const full = path.join(d, e.name);
      if (e.isDirectory()) { if (depth < MAX_DEPTH) await walk(full, depth + 1); }
      else if (e.isFile() && IMG_EXT.test(e.name)) found.push(full); // Verknüpfungen werden bewusst nicht verfolgt
    }
  };
  await walk(start, 0);
  for (const f of found) files.set(crypto.createHash("sha1").update(f).digest("hex").slice(0, 16), f);
  return done(unreadable ? "Der Bilderordner kann nicht gelesen werden. Bitte die Rechte prüfen." : null);
}

/** Bilder im Ordner, 60 Sekunden zwischengespeichert (Netzwerkordner sind langsam). Blockiert nie den Server. */
export async function folderScan(sub: string, force = false): Promise<Scan> {
  const c = g.__frameScan;
  if (!force && c && c.key === sub && Date.now() - c.at < 60_000) return c;
  try {
    return (g.__frameScan = await within(`scan:${sub}`, 6000, () => scanFolder(sub)));
  } catch (e) {
    // Zuletzt bekannte Bilder weiter zeigen und die nächste Minute nicht wieder warten
    return (g.__frameScan = { key: sub, at: Date.now(), files: c?.key === sub ? c.files : new Map(), error: explain(e, "Der Bilderordner") });
  }
}

/** Pfad zu einem Bild aus dem Ordner anhand der Kennung (nur Bilder aus der aktuellen Liste). */
export async function folderFile(id: string): Promise<string | null> {
  if (!/^[a-f0-9]{16}$/.test(id)) return null;
  const sub = getFrameSettings().folder;
  return (await folderScan(sub)).files.get(id) ?? (await folderScan(sub, true)).files.get(id) ?? null;
}

/** Adressen aller Bilder des Fotorahmens (je nach Quelle) und ein Fehlertext, falls der Ordner nicht lesbar ist. */
export async function framePhotoUrls(familyId: number): Promise<{ urls: string[]; error: string | null }> {
  const s = getFrameSettings();
  if (s.source === "folder") {
    const sc = await folderScan(s.folder);
    return { urls: [...sc.files.keys()].map((id) => `/api/frame/${id}`), error: sc.error };
  }
  if (s.source === "immich") return { urls: immichPhotos().map((k) => `/api/frame/immich/${k}`), error: immichState().error };
  return { urls: listFramePhotos(familyId).map((p) => `/api/img/${p.image}`), error: null };
}
