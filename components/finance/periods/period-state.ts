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
  locked: "Abgeschlossen",
  due: "Kann abgeschlossen werden",
  running: "Läuft noch",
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

export type CloseStep = {
  key: "ended" | "pendingReceipts" | "missingReceipts" | "bankSuggestions";
  /** The line in the checklist. */
  title: string;
  /** What it means and what to do, in one sentence. */
  detail: string;
  done: boolean;
  /** Where the person fixes it. Not set for the line about the month's end. */
  href?: string;
  linkLabel?: string;
};

/** The checklist before a month is closed, built only from what the check found. */
export function closeSteps(
  check: Pick<PeriodCloseCheck, "monthEnded" | "pendingReceipts" | "missingReceipts" | "pendingBankSuggestions">,
  endsOn: string,
): CloseStep[] {
  const count = (n: number) => n.toLocaleString("de-DE");
  const pending = check.pendingReceipts.count;
  const missing = check.missingReceipts.count;
  const bank = check.pendingBankSuggestions.count;
  return [
    {
      key: "ended",
      title: check.monthEnded ? "Der Monat ist zu Ende" : "Der Monat ist noch nicht zu Ende",
      detail: check.monthEnded ? `Er endete am ${endsOn}.` : `Der Monat ist erst nach seinem Ende abschließbar, also ab dem Tag nach dem ${endsOn}.`,
      done: check.monthEnded,
    },
    {
      key: "pendingReceipts",
      title: pending ? `${count(pending)} ${pending === 1 ? "hochgeladener Beleg wartet" : "hochgeladene Belege warten"} auf Prüfung` : "Alle hochgeladenen Belege sind geprüft",
      detail: pending ? "Schau dir jeden Beleg an und gib ihn frei oder lehne ihn ab." : "Nichts zu tun.",
      done: pending === 0,
      href: "/dashboard/receipts",
      linkLabel: "Belege prüfen",
    },
    {
      key: "missingReceipts",
      title: missing ? `Bei ${count(missing)} ${missing === 1 ? "Ausgabe fehlt" : "Ausgaben fehlt"} der Beleg` : "Zu jeder Ausgabe, die einen Beleg braucht, gibt es einen",
      detail: missing ? "Lade den Beleg hoch oder suche die Buchung heraus, zu der er gehört." : "Nichts zu tun.",
      done: missing === 0,
      href: "/dashboard/transactions?filter=receipt-missing",
      linkLabel: "Fehlende Belege ergänzen",
    },
    {
      key: "bankSuggestions",
      title: bank ? `${count(bank)} ${bank === 1 ? "Vorschlag" : "Vorschläge"} von der Bank ${bank === 1 ? "ist" : "sind"} noch offen` : "Alle Vorschläge von der Bank sind bearbeitet",
      detail: bank ? "Die Bank hat Umsätze gemeldet, die noch niemand als Buchung übernommen oder abgelehnt hat." : "Nichts zu tun.",
      done: bank === 0,
      href: "/dashboard/connections",
      linkLabel: "Vorschläge ansehen",
    },
  ];
}

/** The first thing that still stands in the way, so the person always knows what to do next. */
export function nextStep(steps: CloseStep[]) {
  return steps.find((step) => !step.done && step.href) ?? null;
}
