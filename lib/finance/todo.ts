/*
 * "Zu erledigen" on the overview. Every entry comes from a stored fact and names where it is fixed.
 * A source the viewer may not use, or that could not be read, produces no entry.
 */
import { formatEuro } from "@/lib/ledger/format";

export type TodoSources = {
  /** Expenses above this amount need an approved receipt; null when that rule is off or unknown. */
  receiptThresholdMinor: string | null;
  receiptsToReview: number;
  receiptsUnassigned: number;
  cashConfirmations: number;
  reimbursements: number;
  bankSuggestions: number;
  /** Months that have ended since the first booking and are still open. */
  openMonths: { count: number; oldest: { year: number; month: number } } | null;
};

export type TodoWallet = {
  id: string;
  name: string;
  lastCountAt: string | null;
  lastCountDifferenceMinor: string | null;
};

export type TodoKind = "difference" | "confirm" | "count" | "missing" | "review" | "unassigned" | "reimbursement" | "bank" | "period";

export type TodoItem = {
  id: string;
  kind: TodoKind;
  title: string;
  detail: string;
  href: string;
  tone: "warning" | "danger";
};

/** A register that has not been counted for this long is listed again. */
export const RECOUNT_AFTER_DAYS = 30;

const berlinDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" });

/** Whole calendar days in Berlin between a stored timestamp and today. */
export function daysSinceCount(countedAt: string, now: Date) {
  const counted = new Date(countedAt);
  if (Number.isNaN(counted.getTime())) return null;
  const dayStart = (date: Date) => Date.parse(`${berlinDay.format(date)}T00:00:00Z`);
  return Math.max(0, Math.round((dayStart(now) - dayStart(counted)) / 86_400_000));
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

const countHref = (walletId: string, open: boolean) => `/dashboard/funds?kasse=${encodeURIComponent(walletId)}${open ? "&zaehlen=1" : ""}`;

export function buildTodoItems({ wallets, missingReceiptCount, sources, now, canCount }: {
  wallets: ReadonlyArray<TodoWallet>;
  missingReceiptCount: number;
  sources: TodoSources | null;
  now: Date;
  canCount: boolean;
}): TodoItem[] {
  const differences: TodoItem[] = [];
  const counts: TodoItem[] = [];
  for (const wallet of wallets) {
    if (!wallet.lastCountAt) {
      if (canCount) counts.push({ id: `count-${wallet.id}`, kind: "count", title: `${wallet.name} zählen`, detail: "Noch nie gezählt", href: countHref(wallet.id, true), tone: "warning" });
      continue;
    }
    const difference = BigInt(wallet.lastCountDifferenceMinor ?? "0");
    if (difference !== BigInt(0)) {
      differences.push({ id: `difference-${wallet.id}`, kind: "difference", title: `Abweichung in ${wallet.name}`, detail: `${formatEuro(difference, { sign: "always" })} bei der letzten Zählung`, href: countHref(wallet.id, false), tone: "danger" });
      continue;
    }
    const age = daysSinceCount(wallet.lastCountAt, now);
    if (canCount && age !== null && age > RECOUNT_AFTER_DAYS) {
      counts.push({ id: `count-${wallet.id}`, kind: "count", title: `${wallet.name} zählen`, detail: `Zuletzt vor ${age} Tagen gezählt`, href: countHref(wallet.id, true), tone: "warning" });
    }
  }

  const items: TodoItem[] = [...differences];
  const add = (count: number, item: Omit<TodoItem, "tone">) => {
    if (count > 0) items.push({ ...item, tone: "warning" });
  };
  add(sources?.cashConfirmations ?? 0, {
    id: "confirm", kind: "confirm", href: "/dashboard/funds",
    title: plural(sources?.cashConfirmations ?? 0, "Kassensturz bestätigen", "Kassenstürze bestätigen"),
    detail: "Wartet auf deine Prüfung",
  });
  items.push(...counts);
  add(missingReceiptCount, {
    id: "missing", kind: "missing", href: "/dashboard/transactions?filter=receipt-missing",
    title: plural(missingReceiptCount, "Beleg fehlt", "Belege fehlen"),
    detail: sources?.receiptThresholdMinor != null
      ? `Bei Ausgaben über ${formatEuro(sources.receiptThresholdMinor)}`
      : "Pflichtbelege für Ausgaben",
  });
  add(sources?.receiptsToReview ?? 0, {
    id: "review", kind: "review", href: "/dashboard/receipts",
    title: plural(sources?.receiptsToReview ?? 0, "Beleg prüfen", "Belege prüfen"),
    detail: "Hochgeladen, noch nicht geprüft",
  });
  add(sources?.receiptsUnassigned ?? 0, {
    id: "unassigned", kind: "unassigned", href: "/dashboard/receipts",
    title: plural(sources?.receiptsUnassigned ?? 0, "Beleg ohne Buchung", "Belege ohne Buchung"),
    detail: "Noch keiner Transaktion zugeordnet",
  });
  add(sources?.reimbursements ?? 0, {
    id: "reimbursement", kind: "reimbursement", href: "/dashboard/reimbursements",
    title: plural(sources?.reimbursements ?? 0, "Erstattung offen", "Erstattungen offen"),
    detail: "Anträge warten auf Bearbeitung",
  });
  add(sources?.bankSuggestions ?? 0, {
    id: "bank", kind: "bank", href: "/dashboard/connections",
    title: plural(sources?.bankSuggestions ?? 0, "Bankvorschlag prüfen", "Bankvorschläge prüfen"),
    detail: "Noch nicht übernommen oder verworfen",
  });
  const months = sources?.openMonths;
  if (months) {
    const oldest = new Date(Date.UTC(months.oldest.year, months.oldest.month - 1, 15))
      .toLocaleDateString("de-DE", { month: "long", year: "numeric", timeZone: "UTC" });
    add(months.count, {
      id: "period", kind: "period", href: "/dashboard/periods",
      title: plural(months.count, "Monat abschließen", "Monate abschließen"),
      detail: months.count === 1 ? `${oldest} ist noch offen` : `Offen seit ${oldest}`,
    });
  }
  return items;
}

/** Ended, still open months from the first month that has a booking. Earlier months are empty. */
export function openMonthsSince(
  periods: ReadonlyArray<{ year: number; month: number; status: string; month_ended: boolean }>,
  firstBookingDate: string | null,
): TodoSources["openMonths"] {
  if (!firstBookingDate) return null;
  const first = firstBookingDate.slice(0, 7);
  const open = periods
    .filter((period) => period.status === "open" && period.month_ended && `${period.year}-${String(period.month).padStart(2, "0")}` >= first)
    .sort((a, b) => a.year - b.year || a.month - b.month);
  return open.length ? { count: open.length, oldest: { year: open[0].year, month: open[0].month } } : null;
}
