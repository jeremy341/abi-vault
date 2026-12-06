import { formatAuditMoney } from "./format";
import { parseEuroToMinor } from "@/lib/finance/money";

/* "Kassenprüfung in 5 Schritten": the steps, and the one sum the person does on the way.
   Nothing here is saved. The person types what they counted; the rest comes from the same figures as the overview. */

export const CHECK_STEPS = [
  { id: "count", title: "Bargeld zählen", short: "Zählen" },
  { id: "compare", title: "Mit den Buchungen vergleichen", short: "Vergleichen" },
  { id: "receipts", title: "Belege ansehen", short: "Belege" },
  { id: "changes", title: "Änderungen ansehen", short: "Änderungen" },
  { id: "sign", title: "Abschließen und drucken", short: "Abschluss" },
] as const;

export const CHECK_STEP_COUNT = CHECK_STEPS.length;

/** The step from the address (?schritt=3). Anything unusable starts at step 1. */
export function parseStep(value: string | undefined | null) {
  const step = Number(value);
  return Number.isInteger(step) && step >= 1 && step <= CHECK_STEP_COUNT ? step : 1;
}

/** An amount typed by a person, in cents; null when empty or not an amount. */
export function parseTypedAmount(text: string | undefined | null): bigint | null {
  if (!text || !text.trim()) return null;
  try {
    return parseEuroToMinor(text);
  } catch {
    return null;
  }
}

export type CashComparison =
  | { kind: "incomplete" }
  | { kind: "match"; differenceMinor: bigint }
  | { kind: "more" | "less"; differenceMinor: bigint };

/** Counted money against the money the books say should be there. Difference = counted minus book. */
export function compareCash(counted: string | undefined | null, book: string | undefined | null): CashComparison {
  const countedMinor = parseTypedAmount(counted);
  const bookMinor = parseTypedAmount(book);
  if (countedMinor === null || bookMinor === null) return { kind: "incomplete" };
  const differenceMinor = countedMinor - bookMinor;
  if (differenceMinor === BigInt(0)) return { kind: "match", differenceMinor };
  return { kind: differenceMinor > BigInt(0) ? "more" : "less", differenceMinor };
}

/** The result in words a student can read out loud. */
export function describeComparison(comparison: CashComparison) {
  switch (comparison.kind) {
    case "incomplete":
      return "Trage beide Beträge ein, dann siehst du hier das Ergebnis.";
    case "match":
      return "Es stimmt genau. Im Kasten liegt so viel Geld, wie die Buchungen sagen.";
    case "more":
      return `Im Kasten liegen ${formatAuditMoney(comparison.differenceMinor.toString())} mehr, als die Buchungen sagen. Zähle noch einmal nach und suche nach einer Einnahme, die nicht gebucht wurde.`;
    case "less":
      return `Im Kasten fehlen ${formatAuditMoney((-comparison.differenceMinor).toString())}. Zähle noch einmal nach und suche nach einer Ausgabe, die nicht gebucht wurde.`;
  }
}

/** What goes into the address so a returning person finds their place and numbers again. */
export function stepQuery(state: { step: number; counted?: string; book?: string }) {
  const params = new URLSearchParams();
  params.set("schritt", String(state.step));
  if (state.counted?.trim()) params.set("gezaehlt", state.counted.trim().slice(0, 14));
  if (state.book?.trim()) params.set("buchbestand", state.book.trim().slice(0, 14));
  return params.toString();
}
