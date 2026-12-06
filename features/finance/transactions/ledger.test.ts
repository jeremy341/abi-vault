import { describe, expect, it } from "vitest";
import {
  amountRangeError,
  duplicateDraft,
  mergeById,
  monthSections,
  receiptMissingLabel,
  requestedBookingType,
  searchedAmount,
  type LedgerEntry,
} from "./ledger";

const entry = (id: string, date: string, type: LedgerEntry["type"], amountMinor: string): LedgerEntry => ({ id, date, type, amountMinor });

describe("monthSections", () => {
  const items = [
    entry("a", "2026-12-02", "expense", "-6950"),
    entry("b", "2026-12-01", "income", "9800"),
    entry("c", "2026-12-01", "transfer", "5000"),
    entry("d", "2026-11-30", "expense", "-5050"),
  ];

  it("sums income and expenses per month and leaves transfers out", () => {
    const [december, november] = monthSections(items, false);
    expect(december).toMatchObject({ key: "2026-12", label: "Dezember 2026", complete: true });
    expect(december.incomeMinor).toBe(BigInt(9800));
    expect(december.expenseMinor).toBe(BigInt(6950));
    expect(november.complete).toBe(true);
  });

  it("marks only the oldest loaded month as incomplete while more can be loaded", () => {
    expect(monthSections(items, true).map((section) => section.complete)).toEqual([true, false]);
  });

  it("keeps bookings without a date together", () => {
    expect(monthSections([entry("x", "", "income", "100")], false)[0]).toMatchObject({ key: "none", label: "Ohne Datum" });
  });
});

describe("mergeById", () => {
  it("lists a booking once when it shows up on two pages", () => {
    expect(mergeById([[{ id: "1" }, { id: "2" }], [{ id: "2" }, { id: "3" }]]).map((item) => item.id)).toEqual(["1", "2", "3"]);
  });
});

describe("receipt reminders", () => {
  it("counts the days only once the reminder is due", () => {
    expect(receiptMissingLabel({ receiptMissing: false })).toBeNull();
    expect(receiptMissingLabel({ receiptMissing: true, daysOpen: 3, receiptReminderDays: 7 })).toBe("Beleg fehlt");
    expect(receiptMissingLabel({ receiptMissing: true, daysOpen: 7, receiptReminderDays: 7 })).toBe("Beleg fehlt seit 7 Tagen");
    expect(receiptMissingLabel({ receiptMissing: true, daysOpen: 1, receiptReminderDays: 0 })).toBe("Beleg fehlt seit 1 Tag");
  });
});

describe("typed amounts", () => {
  it("accepts empty and comma or dot amounts and rejects the rest", () => {
    expect(amountRangeError("", "")).toBeNull();
    expect(amountRangeError("10", "12,50")).toBeNull();
    expect(amountRangeError("-5", "")).toContain("Zahl");
    expect(amountRangeError("zehn", "")).toContain("Zahl");
    expect(amountRangeError("20", "10")).toContain("größer");
  });

  it("reads a search as an amount only with a decimal comma", () => {
    expect(searchedAmount("12,50 €")).toBe("12,50");
    expect(searchedAmount("12.11")).toBeNull();
    expect(searchedAmount("Plakate")).toBeNull();
  });
});

describe("duplicateDraft", () => {
  const wallets = [{ id: "w1" }, { id: "w2" }];
  const source = { title: "Druckkosten", type: "expense" as const, amountMinor: "-123450", category: "Material", walletId: "w2", account: "Klassenkasse" };

  it("copies title, amount, type, category and register", () => {
    expect(duplicateDraft(source, wallets)).toEqual({ type: "Ausgabe", title: "Druckkosten", amount: "1234,50", category: "Material", walletId: "w2", note: null });
  });

  it("says so when the register or category cannot be chosen any more", () => {
    const draft = duplicateDraft({ ...source, walletId: "gone", category: "Reise" }, wallets);
    expect(draft).toMatchObject({ walletId: "w1", category: "Sonstiges" });
    expect(draft?.note).toContain("Klassenkasse");
    expect(draft?.note).toContain("Reise");
  });

  it("does not ask income for a category and refuses transfers", () => {
    expect(duplicateDraft({ ...source, type: "income", amountMinor: "500", category: "Verkäufe" }, wallets)).toMatchObject({ type: "Einnahme", amount: "5,00", note: null });
    expect(duplicateDraft({ ...source, type: "transfer" }, wallets)).toBeNull();
  });
});

describe("requestedBookingType", () => {
  it("understands the three create links and ignores everything else", () => {
    expect(requestedBookingType("1")).toBe("Einnahme");
    expect(requestedBookingType("einnahme")).toBe("Einnahme");
    expect(requestedBookingType("ausgabe")).toBe("Ausgabe");
    expect(requestedBookingType(null)).toBeNull();
    expect(requestedBookingType("x")).toBeNull();
  });
});
