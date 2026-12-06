import { describe, expect, it } from "vitest";
import { bookingsCsv, csvAmount, csvCell, receiptsCsv } from "./csv";
import { currentBerlinMonth, previousMonth, shiftMonth, sumRegisters } from "./month";

describe("report CSV", () => {
  it("writes amounts a German spreadsheet reads as numbers", () => {
    expect(csvAmount("-123456")).toBe("-1234,56");
    expect(csvAmount(5)).toBe("0,05");
  });

  it("does not let a cell become a formula, but keeps negative amounts", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe('"\'=HYPERLINK(1)"');
    expect(csvCell("-12,50")).toBe('"-12,50"');
    expect(csvCell('Er sagte "ja"')).toBe('"Er sagte ""ja"""');
  });

  it("names types, origins and review states in German", () => {
    const bookings = bookingsCsv([["Plakate", "expense", "-8850", "EUR", "2026-12-01", null, "manual", null]]);
    expect(bookings).toContain('"Plakate";"Ausgabe";"-88,50";"EUR";"2026-12-01";"";"Manuell";""');
    expect(receiptsCsv([["a.pdf", "pending", null, "2026-12-01"]])).toContain('"a.pdf";"Zu prüfen"');
  });
});

describe("Kassenbericht months", () => {
  it("steps over the year boundary", () => {
    expect(previousMonth({ year: 2027, month: 1 })).toEqual({ year: 2026, month: 12 });
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
  });

  it("reads the month in German time", () => {
    expect(currentBerlinMonth(new Date("2026-11-30T23:30:00.000Z"))).toEqual({ year: 2026, month: 12 });
  });

  it("adds several registers up to the cent", () => {
    const register = { openingMinor: "100", incomeMinor: "50", expensesMinor: "20", transfersInMinor: "0", transfersOutMinor: "10", closingMinor: "120" };
    expect(sumRegisters([register, register])).toEqual({ openingMinor: "200", incomeMinor: "100", expensesMinor: "40", transfersInMinor: "0", transfersOutMinor: "20", closingMinor: "240" });
  });
});
