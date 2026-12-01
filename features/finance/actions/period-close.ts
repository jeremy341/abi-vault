"use server";

import { getPeriodCloseCheckSchema, lockPeriodCheckedSchema, periodCloseCheckResultSchema, unlockPeriodCheckedSchema } from "@/features/finance/schemas/period-close";
import { requirePermission } from "@/lib/auth/permissions-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type PeriodCloseErrorCode =
  | "FORBIDDEN"
  | "INVALID_PAYLOAD"
  | "NOT_FOUND"
  | "PERIOD_HAS_OPEN_ITEMS"
  | "PERIOD_NOT_OPEN"
  | "PERIOD_NOT_ENDED"
  | "PERIOD_NOT_LOCKED"
  | "LOCK_REASON_REQUIRED"
  | "UNLOCK_REASON_REQUIRED"
  | "DATABASE_ERROR";

export type PeriodCloseActionResult<T> =
  | { success: true; data: T; timestamp: string }
  | { success: false; error: { code: PeriodCloseErrorCode; message: string }; timestamp: string };

export type { PeriodCloseCheck } from "@/features/finance/schemas/period-close";

function success<T>(data: T): PeriodCloseActionResult<T> {
  return { success: true, data, timestamp: new Date().toISOString() };
}

function failure<T = never>(code: PeriodCloseErrorCode, message: string): PeriodCloseActionResult<T> {
  return { success: false, error: { code, message }, timestamp: new Date().toISOString() };
}

function databaseFailure(error: { code?: string; message?: string }, operation: "check" | "lock" | "unlock") {
  if (error.code === "42501") {
    return failure("FORBIDDEN", "Du hast keine Berechtigung, Buchungszeiträume zu verwalten.");
  }
  if (error.code === "23503" || error.message === "PERIOD_NOT_FOUND") {
    return failure("NOT_FOUND", "Der Buchungszeitraum wurde nicht gefunden.");
  }
  if (error.code === "22023" && operation === "lock" && error.message === "LOCK_REASON_REQUIRED") {
    return failure("LOCK_REASON_REQUIRED", "Der Grund muss mindestens zehn Zeichen enthalten.");
  }
  if (error.code === "22023" && operation === "unlock" && error.message === "UNLOCK_REASON_REQUIRED") {
    return failure("UNLOCK_REASON_REQUIRED", "Der Grund muss mindestens zehn Zeichen enthalten.");
  }
  if (error.code === "55000" && error.message === "PERIOD_HAS_OPEN_ITEMS") {
    return failure("PERIOD_HAS_OPEN_ITEMS", "Der Zeitraum hat noch offene Punkte und kann nicht regulär abgeschlossen werden.");
  }
  if (error.code === "55000" && error.message === "PERIOD_NOT_ENDED") {
    return failure("PERIOD_NOT_ENDED", "Der Buchungszeitraum kann erst nach Monatsende abgeschlossen werden.");
  }
  if (error.code === "55000" && error.message === "PERIOD_NOT_OPEN") {
    return failure("PERIOD_NOT_OPEN", "Der Buchungszeitraum ist nicht mehr offen.");
  }
  if (error.code === "55000" && error.message === "PERIOD_NOT_LOCKED") {
    return failure("PERIOD_NOT_LOCKED", "Der Buchungszeitraum ist nicht gesperrt.");
  }
  return failure("DATABASE_ERROR", operation === "check"
    ? "Die Abschlussprüfung konnte nicht geladen werden."
    : "Der Buchungszeitraum konnte nicht geändert werden.");
}

async function permissionFailure(permission: "lockPeriods" | "unlockPeriods") {
  try {
    return await requirePermission(permission);
  } catch {
    return null;
  }
}

export async function getPeriodCloseCheck(periodId: unknown): Promise<PeriodCloseActionResult<import("@/features/finance/schemas/period-close").PeriodCloseCheck>> {
  const parsed = getPeriodCloseCheckSchema.safeParse({ periodId });
  if (!parsed.success) return failure("INVALID_PAYLOAD", "Der Buchungszeitraum ist ungültig.");

  const context = await permissionFailure("lockPeriods");
  if (!context) return failure("FORBIDDEN", "Du hast keine Berechtigung, Buchungszeiträume zu verwalten.");

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("period_close_check", {
      p_organization_id: context.organizationId,
      p_period_id: parsed.data.periodId,
    });
    if (error) return databaseFailure(error, "check");

    const result = periodCloseCheckResultSchema.safeParse(data);
    if (!result.success) return failure("DATABASE_ERROR", "Die Abschlussprüfung lieferte ungültige Daten.");
    return success(result.data);
  } catch {
    return failure("DATABASE_ERROR", "Die Abschlussprüfung konnte nicht geladen werden.");
  }
}

export async function lockPeriodChecked(input: unknown): Promise<PeriodCloseActionResult<null>> {
  const parsed = lockPeriodCheckedSchema.safeParse(input);
  if (!parsed.success) {
    const forceReasonTooShort = parsed.error.issues.some((issue) => issue.path[0] === "reason" && issue.message.includes("zehn"));
    return failure("INVALID_PAYLOAD", forceReasonTooShort
      ? "Bei einem Abschluss mit offenen Punkten muss der Grund mindestens zehn Zeichen enthalten."
      : "Die Angaben zum Buchungszeitraum sind ungültig.");
  }

  const context = await permissionFailure("lockPeriods");
  if (!context) return failure("FORBIDDEN", "Du hast keine Berechtigung, Buchungszeiträume zu verwalten.");

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("lock_accounting_period", {
      p_organization_id: context.organizationId,
      p_period_id: parsed.data.periodId,
      p_reason: parsed.data.reason,
      p_force: parsed.data.force,
    });
    if (error) return databaseFailure(error, "lock");
    return success(null);
  } catch {
    return failure("DATABASE_ERROR", "Der Buchungszeitraum konnte nicht geändert werden.");
  }
}

export async function unlockPeriodChecked(input: unknown): Promise<PeriodCloseActionResult<null>> {
  const parsed = unlockPeriodCheckedSchema.safeParse(input);
  if (!parsed.success) return failure("INVALID_PAYLOAD", "Der Grund muss mindestens zehn Zeichen enthalten.");

  const context = await permissionFailure("unlockPeriods");
  if (!context) return failure("FORBIDDEN", "Du hast keine Berechtigung, Buchungszeiträume zu verwalten.");

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("unlock_accounting_period", {
      p_organization_id: context.organizationId,
      p_period_id: parsed.data.periodId,
      p_reason: parsed.data.reason,
    });
    if (error) return databaseFailure(error, "unlock");
    return success(null);
  } catch {
    return failure("DATABASE_ERROR", "Der Buchungszeitraum konnte nicht geändert werden.");
  }
}
