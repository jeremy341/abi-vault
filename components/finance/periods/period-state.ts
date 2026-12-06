import type { AccountingPeriodListItem } from "@/features/finance/actions/queries";
import type { PeriodCloseCheck } from "@/features/finance/schemas/period-close";

export type PeriodState = "locked" | "due" | "running" | "upcoming";

type Period = Pick<AccountingPeriodListItem, "status" | "year" | "month" | "monthEnded">;

/** Where a month stands. "due" has ended and still waits to be closed. */
export function periodState(period: Period, today = new Date()): PeriodState {
  if (period.status === "locked") return "locked";
  if (period.monthEnded) return "due";
  return period.year * 12 + period.month > today.getFullYear() * 12 + today.getMonth() + 1 ? "upcoming" : "running";
}

export const PERIOD_STATE_LABEL: Record<PeriodState, string> = {
  locked: "Gesperrt",
  due: "Abschluss fällig",
  running: "Läuft",
  upcoming: "Kommt noch",
};

/** What still stands between a month and its close, in one line. Empty when nothing does. */
export function openPoints(check: Pick<PeriodCloseCheck, "pendingReceipts" | "missingReceipts" | "pendingBankSuggestions">) {
  const parts: string[] = [];
  const add = (count: number, one: string, many: string) => {
    if (count) parts.push(`${count.toLocaleString("de-DE")} ${count === 1 ? one : many}`);
  };
  add(check.pendingReceipts.count, "Beleg ungeprüft", "Belege ungeprüft");
  add(check.missingReceipts.count, "Beleg fehlt", "Belege fehlen");
  add(check.pendingBankSuggestions.count, "Bankvorschlag offen", "Bankvorschläge offen");
  return parts.join(" · ");
}
