import { describe, expect, it } from "vitest";
import {
  calculateRegisterRollForward,
  canonicalSerialize,
  deriveReceiptStatus,
  getBerlinMonthBoundaries,
  getBerlinYearMonth,
  sha256ReportChecksum,
  totalsByCategory,
} from "./report";

describe("Kassenbericht report builders", () => {
  it("rolls a register forward across income, expenses, and both sides of transfers", () => {
    expect(calculateRegisterRollForward("kasse-a", "10000", [
      { type: "income", amountMinor: "4000", fromWalletId: null, toWalletId: "kasse-a" },
      { type: "expense", amountMinor: "1250", fromWalletId: "kasse-a", toWalletId: null },
      { type: "transfer", amountMinor: "3000", fromWalletId: "kasse-b", toWalletId: "kasse-a" },
      { type: "transfer", amountMinor: "500", fromWalletId: "kasse-a", toWalletId: "kasse-b" },
    ])).toEqual({
      openingMinor: "10000",
      incomeMinor: "4000",
      expensesMinor: "1250",
      transfersInMinor: "3000",
      transfersOutMinor: "500",
      closingMinor: "15250",
    });
  });

  it("totals category values separately by movement type", () => {
    expect(totalsByCategory([
      { category: "Verkauf", type: "income", amountMinor: 2400 },
      { category: "Material", type: "expense", amountMinor: 1250 },
      { category: "Material", type: "expense", amountMinor: 500 },
      { category: null, type: "expense", amountMinor: 75 },
    ])).toEqual([
      { category: "Verkauf", type: "income", amountMinor: "2400" },
      { category: "Material", type: "expense", amountMinor: "1750" },
      { category: "Ohne Kategorie", type: "expense", amountMinor: "75" },
    ]);
  });

  it("derives receipt status from review state and the strict expense threshold", () => {
    const control = { receiptRequiredAboveMinor: 2500 };
    expect(deriveReceiptStatus({ type: "expense", amountMinor: 2501, receiptStatuses: [], ...control })).toBe("Beleg fehlt");
    expect(deriveReceiptStatus({ type: "expense", amountMinor: 2500, receiptStatuses: [], ...control })).toBe("Geprüft");
    expect(deriveReceiptStatus({ type: "income", amountMinor: 9000, receiptStatuses: [], ...control })).toBe("Geprüft");
    expect(deriveReceiptStatus({ type: "expense", amountMinor: 9000, receiptStatuses: ["pending"], ...control })).toBe("Zu prüfen");
    expect(deriveReceiptStatus({ type: "expense", amountMinor: 9000, receiptStatuses: ["rejected"], ...control })).toBe("Ungültig");
    expect(deriveReceiptStatus({ type: "expense", amountMinor: 9000, receiptStatuses: ["approved"], ...control })).toBe("Geprüft");
  });

  it("uses Berlin month boundaries including leap February and local midnight offsets", () => {
    expect(getBerlinMonthBoundaries(2024, 2)).toEqual({
      startDate: "2024-02-01",
      endDate: "2024-02-29",
      endDateExclusive: "2024-03-01",
      startAt: "2024-01-31T23:00:00.000Z",
      endAtExclusive: "2024-02-29T23:00:00.000Z",
    });
    expect(getBerlinMonthBoundaries(2025, 4)).toMatchObject({
      startDate: "2025-04-01",
      endDate: "2025-04-30",
      endDateExclusive: "2025-05-01",
      startAt: "2025-03-31T22:00:00.000Z",
      endAtExclusive: "2025-04-30T22:00:00.000Z",
    });
    expect(getBerlinMonthBoundaries(2024, 12).endDate).toBe("2024-12-31");
    expect(getBerlinYearMonth(new Date("2024-12-31T23:30:00.000Z"))).toEqual({ year: 2025, month: 1 });
  });

  it("canonicalizes object key order and JSON indentation before hashing", () => {
    const compact = JSON.parse('{"period":{"month":2,"year":2024},"total":"1250"}');
    const pretty = JSON.parse(`{\n  "total": "1250",\n  "period": { "year": 2024, "month": 2 }\n}`);
    expect(canonicalSerialize(compact)).toBe(canonicalSerialize(pretty));
    expect(sha256ReportChecksum(compact)).toBe(sha256ReportChecksum(pretty));
    expect(sha256ReportChecksum(compact)).toMatch(/^[a-f0-9]{64}$/);
  });

  it("uses locale-independent key order for report checksums", () => {
    expect(canonicalSerialize({ z: 1, "ä": 2 })).toBe('{"z":1,"ä":2}');
    expect(canonicalSerialize({ "ä": 2, z: 1 })).toBe('{"z":1,"ä":2}');
  });
});
