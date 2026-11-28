import { createHash } from "node:crypto";

export type TransactionType = "income" | "expense" | "transfer";
export type MinorAmount = bigint | number | string;

export type CashMovement = {
  type: TransactionType;
  amountMinor: MinorAmount;
  fromWalletId: string | null;
  toWalletId: string | null;
};

export type RegisterRollForward = {
  openingMinor: string;
  incomeMinor: string;
  expensesMinor: string;
  transfersInMinor: string;
  transfersOutMinor: string;
  closingMinor: string;
};

export type CategoryMovement = {
  category: string | null;
  type: TransactionType;
  amountMinor: MinorAmount;
};

export type CategoryTotal = {
  category: string;
  type: TransactionType;
  amountMinor: string;
};

export type ReceiptStatus = "Geprüft" | "Zu prüfen" | "Ungültig" | "Beleg fehlt";

const TYPE_ORDER: Record<TransactionType, number> = { income: 0, expense: 1, transfer: 2 };
const berlinDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Berlin",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const pad = (value: number) => String(value).padStart(2, "0");
const toMinor = (value: MinorAmount) => typeof value === "bigint" ? value : BigInt(String(value));

function dateString(year: number, month: number, day: number) {
  return `${year}-${pad(month)}-${pad(day)}`;
}

function berlinMidnightIso(year: number, month: number, day: number) {
  const wallClockUtc = Date.UTC(year, month - 1, day);
  let instant = wallClockUtc;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = berlinDateFormatter.formatToParts(new Date(instant));
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    const displayedAsUtc = Date.UTC(
      Number(values.year),
      Number(values.month) - 1,
      Number(values.day),
      Number(values.hour),
      Number(values.minute),
      Number(values.second),
    );
    instant = wallClockUtc - (displayedAsUtc - instant);
  }

  return new Date(instant).toISOString();
}

/** Calendar boundaries for an accounting month, including Europe/Berlin local midnight instants. */
export function getBerlinMonthBoundaries(year: number, month: number) {
  if (!Number.isInteger(year) || year < 2000 || year > 2200 || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError("Ungültiger Abrechnungsmonat");
  }

  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const nextMonth = month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
  const endDateExclusive = dateString(nextMonth.year, nextMonth.month, 1);
  return {
    startDate: dateString(year, month, 1),
    endDate: dateString(year, month, lastDay),
    endDateExclusive,
    startAt: berlinMidnightIso(year, month, 1),
    endAtExclusive: berlinMidnightIso(nextMonth.year, nextMonth.month, 1),
  };
}

/** Reads the current calendar month by Berlin time, independent of the server's timezone. */
export function getBerlinYearMonth(now = new Date()) {
  const parts = berlinDateFormatter.formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return { year: Number(values.year), month: Number(values.month) };
}

/** Applies the same posted, non-deleted, non-superseded transaction flow used by cash balances. */
export function calculateRegisterRollForward(
  walletId: string,
  openingBalanceMinor: MinorAmount,
  movements: ReadonlyArray<CashMovement>,
): RegisterRollForward {
  let income = BigInt(0);
  let expenses = BigInt(0);
  let transfersIn = BigInt(0);
  let transfersOut = BigInt(0);

  for (const movement of movements) {
    const amount = toMinor(movement.amountMinor);
    if (movement.type === "income" && movement.toWalletId === walletId) income += amount;
    if (movement.type === "expense" && movement.fromWalletId === walletId) expenses += amount;
    if (movement.type === "transfer") {
      if (movement.toWalletId === walletId) transfersIn += amount;
      if (movement.fromWalletId === walletId) transfersOut += amount;
    }
  }

  const opening = toMinor(openingBalanceMinor);
  return {
    openingMinor: opening.toString(),
    incomeMinor: income.toString(),
    expensesMinor: expenses.toString(),
    transfersInMinor: transfersIn.toString(),
    transfersOutMinor: transfersOut.toString(),
    closingMinor: (opening + income - expenses + transfersIn - transfersOut).toString(),
  };
}

/** Adds each booking once to its category and transaction type, preserving cents exactly. */
export function totalsByCategory(movements: ReadonlyArray<CategoryMovement>): CategoryTotal[] {
  const totals = new Map<string, { category: string; type: TransactionType; amount: bigint }>();
  for (const movement of movements) {
    const category = movement.category?.trim() || "Ohne Kategorie";
    const key = `${movement.type}\u0000${category}`;
    const current = totals.get(key);
    totals.set(key, {
      category,
      type: movement.type,
      amount: (current?.amount ?? BigInt(0)) + toMinor(movement.amountMinor),
    });
  }

  return [...totals.values()]
    .sort((left, right) => TYPE_ORDER[left.type] - TYPE_ORDER[right.type] || left.category.localeCompare(right.category, "de"))
    .map(({ category, type, amount }) => ({ category, type, amountMinor: amount.toString() }));
}

/** Derives a receipt label; the configured threshold applies to expenses strictly above it. */
export function deriveReceiptStatus(input: {
  type: TransactionType;
  amountMinor: MinorAmount;
  receiptStatuses: ReadonlyArray<string>;
  receiptRequiredAboveMinor: MinorAmount | null;
}): ReceiptStatus {
  if (input.receiptStatuses.includes("rejected")) return "Ungültig";
  if (input.receiptStatuses.includes("pending")) return "Zu prüfen";
  if (input.receiptStatuses.includes("approved")) return "Geprüft";
  if (input.type === "expense" && input.receiptRequiredAboveMinor !== null
    && toMinor(input.amountMinor) > toMinor(input.receiptRequiredAboveMinor)) {
    return "Beleg fehlt";
  }
  return "Geprüft";
}

function canonicalValue(value: unknown): unknown {
  if (typeof value === "bigint") return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(canonicalValue);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, item]) => item !== undefined)
        .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
        .map(([key, item]) => [key, canonicalValue(item)]),
    );
  }
  if (typeof value === "number" && !Number.isFinite(value)) return null;
  return value;
}

/** Serializes report data without key-order or indentation differences. */
export function canonicalSerialize(value: unknown) {
  const serialized = JSON.stringify(canonicalValue(value));
  if (serialized === undefined) throw new TypeError("Berichtsdaten sind nicht serialisierbar");
  return serialized;
}

export function sha256ReportChecksum(value: unknown) {
  return createHash("sha256").update(canonicalSerialize(value), "utf8").digest("hex");
}
