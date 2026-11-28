import { parseEuroToMinor } from "@/lib/finance/money";
import { parseIso } from "@/lib/ui/calendar";

export type ContributionStatus = "offen" | "teilweise" | "bezahlt" | "überfällig" | "erlassen";

export type ContributionStatusInput = {
  dueAmountMinor: number;
  dueOn: string;
  asOf: string;
  payments: ReadonlyArray<{ amountMinor: number; voidedAt?: string | null }>;
  waivedReason: string | null;
};

export type ContributionStatusSummary = {
  status: ContributionStatus;
  paidAmountMinor: number;
  openAmountMinor: number;
  overpaidAmountMinor: number;
};

const MAX_SAFE_MINOR = BigInt(Number.MAX_SAFE_INTEGER);

function validMinor(value: number) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error("INVALID_MINOR_AMOUNT");
  return BigInt(value);
}

export function contributionStatus(input: ContributionStatusInput): ContributionStatusSummary {
  if (!parseIso(input.dueOn) || !parseIso(input.asOf)) throw new Error("INVALID_CONTRIBUTION_DATE");
  const dueAmount = validMinor(input.dueAmountMinor);
  if (dueAmount === BigInt(0) && !input.waivedReason?.trim()) throw new Error("INVALID_DUE_AMOUNT");

  const paidAmount = input.payments.reduce((total, payment) => {
    if (payment.voidedAt) return total;
    const amount = validMinor(payment.amountMinor);
    if (amount === BigInt(0)) throw new Error("INVALID_PAYMENT_AMOUNT");
    return total + amount;
  }, BigInt(0));
  if (paidAmount > MAX_SAFE_MINOR) throw new Error("MINOR_AMOUNT_OUT_OF_RANGE");

  const openAmount = dueAmount > paidAmount ? dueAmount - paidAmount : BigInt(0);
  const overpaidAmount = paidAmount > dueAmount ? paidAmount - dueAmount : BigInt(0);
  const waived = dueAmount === BigInt(0) && Boolean(input.waivedReason?.trim());
  const overdue = input.dueOn < input.asOf;
  const status: ContributionStatus = waived
    ? "erlassen"
    : paidAmount >= dueAmount
      ? "bezahlt"
      : overdue
        ? "überfällig"
        : paidAmount > BigInt(0)
          ? "teilweise"
          : "offen";

  return {
    status,
    paidAmountMinor: Number(paidAmount),
    openAmountMinor: Number(openAmount),
    overpaidAmountMinor: Number(overpaidAmount),
  };
}

export function berlinTodayIso(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    calendar: "gregory",
    numberingSystem: "latn",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  return `${values.get("year")}-${values.get("month")}-${values.get("day")}`;
}

export function parseContributionAmountMinor(text: string, options: { allowZero?: boolean } = {}) {
  if (!text.trim()) return null;
  try {
    const amount = parseEuroToMinor(text);
    if (amount > MAX_SAFE_MINOR || amount < BigInt(0) || (!options.allowZero && amount === BigInt(0))) return null;
    return Number(amount);
  } catch {
    return null;
  }
}

export function contributionViewMode(canManageContributions: boolean) {
  return canManageContributions ? "committee" : "student";
}
