/* How the Belege page sorts, filters and queues receipts. */

export type ReceiptStatus = "Geprüft" | "Zu prüfen" | "Ungültig" | "Ohne Zuordnung";
export type ReceiptPeriod = "Alle" | "Dieser Monat" | "Letzter Monat" | "Dieses Jahr";
export type ReceiptView = "alle" | "pruefen" | "fehlt";

export const RECEIPT_STATUSES = ["Geprüft", "Zu prüfen", "Ungültig", "Ohne Zuordnung"] as const;
export const RECEIPT_PERIODS = ["Alle", "Dieser Monat", "Letzter Monat", "Dieses Jahr"] as const;

type Reviewable = { status: string; assigned: boolean };

export function receiptStatus(item: Reviewable): ReceiptStatus {
  if (item.status === "approved") return "Geprüft";
  if (item.status === "rejected") return "Ungültig";
  return item.assigned ? "Zu prüfen" : "Ohne Zuordnung";
}

/** What `?ansicht=` asks for. Anything else shows all receipts. */
export function receiptView(value: string | null): ReceiptView {
  return value === "pruefen" || value === "fehlt" ? value : "alle";
}

type Listed = Reviewable & { file: string; transaction: string; uploadedByName: string; date: string; amountMinor: string };

function periodPrefix(period: ReceiptPeriod, today: string) {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  if (period === "Dieses Jahr") return String(year);
  if (period === "Dieser Monat") return today.slice(0, 7);
  const last = month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
  return `${last.year}-${String(last.month).padStart(2, "0")}`;
}

function typedAmount(item: Listed) {
  const minor = BigInt(item.amountMinor);
  const absolute = minor < BigInt(0) ? -minor : minor;
  return item.assigned ? `${absolute / BigInt(100)},${String(absolute % BigInt(100)).padStart(2, "0")}` : "";
}

/** Matching receipts, newest booking first. `today` is yyyy-mm-dd. */
export function filterReceipts<T extends Listed>(items: readonly T[], filters: { query: string; status: "Alle" | ReceiptStatus; period: ReceiptPeriod }, today: string): T[] {
  const needle = filters.query.trim().toLowerCase();
  const prefix = filters.period === "Alle" ? "" : periodPrefix(filters.period, today);
  return items
    .filter((item) =>
      (!needle || `${item.file} ${item.transaction} ${item.uploadedByName} ${typedAmount(item)}`.toLowerCase().includes(needle))
      && (filters.status === "Alle" || receiptStatus(item) === filters.status)
      && item.date.startsWith(prefix))
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** The receipts this person can decide on now, the longest waiting first. */
export function reviewQueue<T extends Reviewable & { needsOtherReviewer: boolean; uploadedAt: string }>(items: readonly T[]): T[] {
  return items
    .filter((item) => receiptStatus(item) === "Zu prüfen" && !item.needsOtherReviewer)
    .sort((a, b) => a.uploadedAt.localeCompare(b.uploadedAt));
}
