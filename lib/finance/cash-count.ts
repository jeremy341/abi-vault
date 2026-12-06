/*
 * Counting a cash box piece by piece. Everything is whole cents: a denomination is keyed by its
 * value in cents, so no coin ever passes through a floating-point number.
 */

export type CashDenomination = { cents: number; label: string; kind: "note" | "coin" };

export const CASH_DENOMINATIONS: readonly CashDenomination[] = [
  { cents: 50000, label: "500 €", kind: "note" },
  { cents: 20000, label: "200 €", kind: "note" },
  { cents: 10000, label: "100 €", kind: "note" },
  { cents: 5000, label: "50 €", kind: "note" },
  { cents: 2000, label: "20 €", kind: "note" },
  { cents: 1000, label: "10 €", kind: "note" },
  { cents: 500, label: "5 €", kind: "note" },
  { cents: 200, label: "2 €", kind: "coin" },
  { cents: 100, label: "1 €", kind: "coin" },
  { cents: 50, label: "50 ct", kind: "coin" },
  { cents: 20, label: "20 ct", kind: "coin" },
  { cents: 10, label: "10 ct", kind: "coin" },
  { cents: 5, label: "5 ct", kind: "coin" },
  { cents: 2, label: "2 ct", kind: "coin" },
  { cents: 1, label: "1 ct", kind: "coin" },
];

/** Pieces per denomination, keyed by the denomination's value in cents. */
export type CashCounts = Readonly<Record<string, number>>;

const MAX_PIECES = 9999;
const NOTE_LIMIT = 1000;

export function piecesOf(counts: CashCounts, cents: number) {
  const pieces = counts[String(cents)];
  return Number.isSafeInteger(pieces) && pieces > 0 ? Math.min(pieces, MAX_PIECES) : 0;
}

export function calculateCashDenominationMinor(counts: CashCounts) {
  return CASH_DENOMINATIONS.reduce((sum, { cents }) => sum + cents * piecesOf(counts, cents), 0);
}

export function countCashPieces(counts: CashCounts) {
  return CASH_DENOMINATIONS.reduce((sum, { cents }) => sum + piecesOf(counts, cents), 0);
}

/** "2 × 50 €, 3 × 20 ct": what was in the box, for the audit log. */
export function describeCashBreakdown(counts: CashCounts) {
  return CASH_DENOMINATIONS
    .filter(({ cents }) => piecesOf(counts, cents) > 0)
    .map(({ cents, label }) => `${piecesOf(counts, cents)} × ${label}`)
    .join(", ");
}

/** The reader's own note comes first and is never cut off in favour of the breakdown. */
export function composeCountNote(note: string, counts: CashCounts | null) {
  const own = note.trim();
  const breakdown = counts ? describeCashBreakdown(counts) : "";
  if (!breakdown) return own;
  const combined = [own, `Stückelung: ${breakdown}`].filter(Boolean).join(" · ");
  return combined.length <= NOTE_LIMIT ? combined : own;
}

/** Cents as the amount a form field and the server accept: "2019,15". */
export function formatCountInput(minor: bigint | number) {
  const value = BigInt(minor);
  const hundred = BigInt(100);
  return `${value / hundred},${String(value % hundred).padStart(2, "0")}`;
}

export type CashCountDraft = { counts: Record<string, number>; note: string };

/** A started count read back from browser storage. Anything unexpected is dropped. */
export function parseCashCountDraft(raw: string | null): CashCountDraft | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return null;
    const { counts, note } = value as { counts?: unknown; note?: unknown };
    if (!counts || typeof counts !== "object") return null;
    const stored = counts as Record<string, number>;
    const clean: Record<string, number> = {};
    for (const { cents } of CASH_DENOMINATIONS) {
      const pieces = piecesOf(stored, cents);
      if (pieces) clean[String(cents)] = pieces;
    }
    const text = typeof note === "string" ? note.slice(0, NOTE_LIMIT) : "";
    return Object.keys(clean).length || text ? { counts: clean, note: text } : null;
  } catch {
    return null;
  }
}
