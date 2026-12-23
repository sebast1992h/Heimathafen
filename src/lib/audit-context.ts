import { AsyncLocalStorage } from "node:async_hooks";

/** Wer gerade handelt. Nur innerhalb davon schreiben die Trigger mit. */
export type AuditState = { token: string; familyId: number; userId: number | null; source: "phone" | "display" | "api"; action: string; undoOf: number | null };

const g = globalThis as unknown as { __hhAudit?: AsyncLocalStorage<AuditState | null> };
export const auditStore = (g.__hhAudit ??= new AsyncLocalStorage<AuditState | null>());

/** Automatisches (Übertrag, Abgleich) gehört nicht in den Verlauf, auch wenn es während einer Handlung passiert. */
export const auditOff = <T>(fn: () => T): T => auditStore.run(null, fn);
