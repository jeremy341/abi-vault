/* The booking list's own rules: month sums, receipt reminders, duplicating and links into the pages. */

export type LedgerEntry = {
  id: string;
  date: string;
  type: "income" | "expense" | "transfer";
  amountMinor: string;
};

export type MonthSection<T> = {
  key: string;
  label: string;
  items: T[];
  /** False while older bookings of this month may still be unloaded. Such a month shows no sum. */
  complete: boolean;
  incomeMinor: bigint;
  expenseMinor: bigint;
};

const monthName = new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric", timeZone: "UTC" });

function monthLabel(key: string) {
  const date = new Date(`${key}-01T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? "Ohne Datum" : monthName.format(date);
}

/** Groups bookings that arrive newest first. Transfers move money between registers and count in no sum. */
export function monthSections<T extends LedgerEntry>(items: readonly T[], hasMore: boolean): MonthSection<T>[] {
  const sections: MonthSection<T>[] = [];
  const byKey = new Map<string, MonthSection<T>>();
  for (const item of items) {
    const key = item.date.slice(0, 7);
    let section = byKey.get(key);
    if (!section) {
      section = { key: key || "none", label: monthLabel(key), items: [], complete: true, incomeMinor: BigInt(0), expenseMinor: BigInt(0) };
      byKey.set(key, section);
      sections.push(section);
    }
    section.items.push(item);
    const minor = BigInt(item.amountMinor);
    const absolute = minor < BigInt(0) ? -minor : minor;
    if (item.type === "income") section.incomeMinor += absolute;
    if (item.type === "expense") section.expenseMinor += absolute;
  }
  const last = sections.at(-1);
  if (hasMore && last) last.complete = false;
  return sections;
}

/** Joins loaded pages. A booking that moved to the next page in the meantime is listed once. */
export function mergeById<T extends { id: string }>(pages: ReadonlyArray<ReadonlyArray<T>>): T[] {
  const seen = new Map<string, T>();
  for (const page of pages) for (const item of page) seen.set(item.id, item);
  return [...seen.values()];
}

/* Receipt reminders ------------------------------------------------------ */

export type ReceiptReminder = { receiptMissing?: boolean; daysOpen?: number | null; receiptReminderDays?: number };

export function receiptReminderIsDue(item: ReceiptReminder) {
  return Boolean(item.receiptMissing) && typeof item.daysOpen === "number" && item.daysOpen >= (item.receiptReminderDays ?? 7);
}

export function receiptMissingLabel(item: ReceiptReminder) {
  if (!item.receiptMissing) return null;
  if (!receiptReminderIsDue(item)) return "Beleg fehlt";
  return `Beleg fehlt seit ${item.daysOpen} ${item.daysOpen === 1 ? "Tag" : "Tagen"}`;
}

/* Amounts typed by a person ---------------------------------------------- */

const TYPED_AMOUNT = /^\d{1,12}(?:[.,]\d{1,2})?$/;

/** Checks the two amount filters before they are sent. Empty means "no limit". */
export function amountRangeError(min: string, max: string) {
  const values = [min.trim(), max.trim()];
  if (values.some((value) => value && !TYPED_AMOUNT.test(value))) return "Beträge bitte als Zahl eingeben, zum Beispiel 12,50.";
  const [low, high] = values.map((value) => (value ? Number(value.replace(",", ".")) : null));
  if (low !== null && high !== null && low > high) return "„Betrag ab“ ist größer als „Betrag bis“.";
  return null;
}

/** A search that reads like an amount ("12,50"). Dates use dots, so only a comma counts. */
export function searchedAmount(query: string) {
  const value = query.trim().replace(/\s*€$/, "");
  return /^\d{1,12},\d{1,2}$/.test(value) ? value : null;
}

/** The amount as it is typed into the form: no sign, no grouping. */
export function plainAmount(amountMinor: string) {
  const minor = BigInt(amountMinor);
  const absolute = minor < BigInt(0) ? -minor : minor;
  return `${absolute / BigInt(100)},${String(absolute % BigInt(100)).padStart(2, "0")}`;
}

/* Duplicating and links into the create form ----------------------------- */

export const EXPENSE_CATEGORIES = ["Material", "Sonstiges", "Veranstaltung"] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export type BookingType = "Einnahme" | "Ausgabe";

export type BookingDraft = {
  type: BookingType;
  title: string;
  amount: string;
  /** Only expenses choose a category. A correction keeps the one the booking already has. */
  category: string;
  walletId: string;
  /** Set when a value of the original cannot be chosen in the form any more. */
  note: string | null;
};

export function isExpenseCategory(value: string): value is ExpenseCategory {
  return (EXPENSE_CATEGORIES as readonly string[]).includes(value);
}

export function emptyDraft(type: BookingType, walletId: string): BookingDraft {
  return { type, title: "", amount: "", category: "Sonstiges", walletId, note: null };
}

/** Fills the create form from an existing booking. Nothing is saved. Transfers cannot be copied. */
export function duplicateDraft(
  source: { title: string; type: LedgerEntry["type"]; amountMinor: string; category: string; walletId: string | null; account: string },
  wallets: ReadonlyArray<{ id: string }>,
): BookingDraft | null {
  if (source.type === "transfer") return null;
  const expense = source.type === "expense";
  const walletKnown = wallets.some((wallet) => wallet.id === source.walletId);
  const categoryKnown = !expense || isExpenseCategory(source.category);
  const notes = [
    walletKnown ? null : `Die Kasse „${source.account}“ ist nicht mehr wählbar.`,
    categoryKnown ? null : `Die Kategorie „${source.category}“ ist hier nicht wählbar.`,
  ].filter(Boolean);
  return {
    type: expense ? "Ausgabe" : "Einnahme",
    title: source.title,
    amount: plainAmount(source.amountMinor),
    category: expense && isExpenseCategory(source.category) ? source.category : "Sonstiges",
    walletId: walletKnown ? source.walletId as string : wallets[0]?.id ?? "",
    note: notes.length ? notes.join(" ") : null,
  };
}

/** What `?neu=` asks for: `1` or `einnahme` opens an income, `ausgabe` an expense. */
export function requestedBookingType(value: string | null): BookingType | null {
  if (value === "ausgabe") return "Ausgabe";
  if (value === "1" || value === "einnahme") return "Einnahme";
  return null;
}
