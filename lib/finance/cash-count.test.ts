import { describe, expect, it } from "vitest";
import {
  CASH_DENOMINATIONS,
  calculateCashDenominationMinor,
  composeCountNote,
  countCashPieces,
  describeCashBreakdown,
  formatCountInput,
  parseCashCountDraft,
} from "./cash-count";
import { parseEuroToMinor } from "./money";

describe("cash count denomination arithmetic", () => {
  it("covers every euro note and coin once", () => {
    expect(CASH_DENOMINATIONS.map((item) => item.cents)).toEqual([50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5, 2, 1]);
    expect(CASH_DENOMINATIONS.filter((item) => item.kind === "note")).toHaveLength(7);
  });

  it("keeps coin totals in exact minor units", () => {
    expect(calculateCashDenominationMinor({ "10": 1, "20": 1 })).toBe(30);
    expect(calculateCashDenominationMinor({ "1": 3, "2": 2, "5": 1 })).toBe(12);
  });

  it("sums notes and coins to the cent", () => {
    const counts = { "50000": 2, "20000": 5, "1000": 1, "500": 1, "200": 2, "10": 1, "5": 1 };
    expect(calculateCashDenominationMinor(counts)).toBe(201915);
    expect(countCashPieces(counts)).toBe(13);
  });

  it("ignores values that are not a whole number of pieces", () => {
    expect(calculateCashDenominationMinor({ "100": -2, "200": 1.5, "50": Number.NaN, "999": 4 })).toBe(0);
  });

  it("round-trips a total through the amount the server parses", () => {
    for (const minor of [0, 5, 99, 100, 201915, 100000000]) {
      expect(parseEuroToMinor(formatCountInput(minor))).toBe(BigInt(minor));
    }
  });
});

describe("cash count note", () => {
  const counts = { "5000": 2, "20": 3 };

  it("names what was in the box, largest first", () => {
    expect(describeCashBreakdown(counts)).toBe("2 × 50 €, 3 × 20 ct");
  });

  it("appends the breakdown to the reader's note", () => {
    expect(composeCountNote(" Kuchenverkauf ", counts)).toBe("Kuchenverkauf · Stückelung: 2 × 50 €, 3 × 20 ct");
    expect(composeCountNote("", counts)).toBe("Stückelung: 2 × 50 €, 3 × 20 ct");
    expect(composeCountNote("Nur Notiz", null)).toBe("Nur Notiz");
  });

  it("keeps the note whole when both would exceed the stored limit", () => {
    const long = "x".repeat(990);
    expect(composeCountNote(long, counts)).toBe(long);
  });
});

describe("cash count draft", () => {
  it("restores a started count and drops anything unexpected", () => {
    expect(parseCashCountDraft(JSON.stringify({ counts: { "5000": 2, "7": 1, "100": -1 }, note: "Abiball" })))
      .toEqual({ counts: { "5000": 2 }, note: "Abiball" });
  });

  it("treats empty or broken storage as no draft", () => {
    expect(parseCashCountDraft(null)).toBeNull();
    expect(parseCashCountDraft("{")).toBeNull();
    expect(parseCashCountDraft(JSON.stringify({ counts: {}, note: "" }))).toBeNull();
  });
});
