import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { framePhotos } from "@/db/schema";
import { clampInt, type FrameSettings } from "./frame-core";
import { isTime } from "./dates";
import { getSetting } from "./settings";

export function getFrameSettings(): FrameSettings {
  const st = getSetting("sleep_start"), en = getSetting("sleep_end");
  return {
    frameOn: getSetting("frame_on") === "1",
    idleMin: clampInt(getSetting("frame_idle"), 1, 120, 5),
    seconds: clampInt(getSetting("frame_seconds"), 5, 300, 15),
    sleepOn: getSetting("sleep_on") === "1",
    sleepStart: st && isTime(st) ? st : "22:00",
    sleepEnd: en && isTime(en) ? en : "06:30",
    sleepMode: getSetting("sleep_mode") === "black" ? "black" : "clock",
  };
}

export const listFramePhotos = (familyId: number) =>
  getDb().select().from(framePhotos).where(eq(framePhotos.familyId, familyId)).orderBy(desc(framePhotos.id)).all();
