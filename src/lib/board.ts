import { clampInt } from "./frame-core";
import { getSetting } from "./settings";
import type { BoardSettings } from "./board-core";
export * from "./board-core";

export function getBoardSettings(): BoardSettings {
  return {
    on: getSetting("board_on") !== "0", // eingeschaltet, solange niemand sie abschaltet
    backMin: clampInt(getSetting("board_back"), 0, 60, 1),
    boardSec: clampInt(getSetting("board_seconds"), 10, 600, 60),
    photoSec: clampInt(getSetting("board_photo_seconds"), 10, 600, 60),
  };
}
