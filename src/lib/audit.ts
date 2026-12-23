import crypto from "node:crypto";
import { getDb } from "@/db";
import { getContext } from "./auth";
import { auditStore, type AuditState } from "./audit-context";
import { metaOf, type ActionName } from "./audit-actions";
import { blockedBy, changesOf, describe } from "./audit-describe";
import { getSetting } from "./settings";
import { purgeTrash } from "./trash";

/** Gründe, die nur an den Angaben der Aktion zu erkennen sind: hier wird nichts in der Datenbank geändert. */
const external: Partial<Record<ActionName, (args: unknown[]) => string | null>> = {
  saveEvent: (args) => (String((args[0] as FormData).get("target") ?? "").startsWith("g:") ? "Google-Termine lassen sich hier nicht zurücknehmen." : null),
};

async function record<R>(state: AuditState, args: unknown[], fn: () => Promise<R>): Promise<R> {
  let failed = true;
  try {
    const result = await auditStore.run(state, fn);
    failed = !!(result && typeof result === "object" && "error" in result);
    return result;
  } finally {
    finish(state, args, failed);
  }
}

function finish(state: AuditState, args: unknown[], failed: boolean) {
  const sqlite = getDb().$client;
  const meta = metaOf(state.action);
  const outside = failed ? null : external[state.action as ActionName]?.(args) ?? null;
  const changes = changesOf(sqlite, state.token);
  if (!changes.length) {
    const reason = outside ?? (failed ? null : meta.always);
    if (reason)
      sqlite.prepare("insert into audit_activity (token, family_id, at, user_id, source, action, blocked) values (?, ?, ?, ?, ?, ?, ?)")
        .run(state.token, state.familyId, Date.now(), state.userId, state.source, state.action, meta.blocked ?? reason);
    return;
  }
  sqlite.prepare("update audit_activity set detail = ?, blocked = ? where token = ?")
    .run(describe(sqlite, changes), meta.blocked ?? blockedBy(sqlite, changes), state.token);
}

const newState = (familyId: number, userId: number | null, source: AuditState["source"], action: string, undoOf: number | null = null): AuditState =>
  ({ token: crypto.randomBytes(12).toString("hex"), familyId, userId, source, action, undoOf });

/** Umschließt eine Serveraktion, damit ihre Änderungen im Verlauf stehen. */
export function audited<A extends unknown[], R>(action: ActionName, fn: (...args: A) => Promise<R>): (...args: A) => Promise<R> {
  return async (...args: A) => {
    if (auditStore.getStore()) return fn(...args); // eine Aktion ruft eine andere auf: gehört zusammen
    const ctx = await getContext();
    if (!ctx) return fn(...args);
    return record(newState(ctx.family.id, ctx.isDisplay ? null : ctx.user.id, ctx.isDisplay ? "display" : "phone", action), args, () => fn(...args));
  };
}

/** Nur vermerken, was eine angemeldete Person außerhalb einer Serveraktion getan hat. */
export const note = (action: ActionName, familyId: number, userId: number) => record(newState(familyId, userId, "phone", action), [], async () => null);

/** Dasselbe für die Schnittstelle, die keine angemeldete Person hat. */
export const auditedApi = <R>(action: ActionName, familyId: number, fn: () => Promise<R>) => record(newState(familyId, null, "api", action), [], fn);

export const KEEP_DAYS = [30, 90, 365] as const;
export const keepDays = () => {
  const n = Number(getSetting("audit_keep_days"));
  return (KEEP_DAYS as readonly number[]).includes(n) ? n : 90;
};

function drop(before: number) {
  const sqlite = getDb().$client;
  sqlite.transaction(() => {
    sqlite.prepare("delete from audit_change where token in (select token from audit_activity where at <= ?)").run(before);
    sqlite.prepare("delete from audit_activity where at <= ?").run(before);
  })();
  purgeTrash(before);
}
/** Alte Einträge und die dazu aufgehobenen Dateien wegräumen. Schreibt nichts, wenn nichts abgelaufen ist. */
export function pruneHistory() {
  const before = Date.now() - keepDays() * 86_400_000;
  if (getDb().$client.prepare("select 1 from audit_activity where at <= ? limit 1").get(before)) drop(before);
  else purgeTrash(before);
}
export const clearAllHistory = () => drop(Date.now() + 1000);
