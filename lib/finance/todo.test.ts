import { describe, expect, it } from "vitest";
import { buildTodoItems, daysSinceCount, openMonthsSince, type TodoSources } from "./todo";

const now = new Date("2026-12-05T12:00:00Z");
const none: TodoSources = {
  receiptThresholdMinor: "2500", receiptsToReview: 0, receiptsUnassigned: 0, cashConfirmations: 0,
  reimbursements: 0, bankSuggestions: 0, openMonths: null,
};
const wallet = (patch: Partial<{ lastCountAt: string | null; lastCountDifferenceMinor: string | null }> = {}) =>
  ({ id: "w1", name: "Klassenkasse", lastCountAt: "2026-12-01T10:00:00Z", lastCountDifferenceMinor: "0", ...patch });

describe("overview to-do list", () => {
  it("is empty when nothing is outstanding", () => {
    expect(buildTodoItems({ wallets: [wallet()], missingReceiptCount: 0, sources: none, now, canCount: true })).toEqual([]);
  });

  it("opens the count for a register that was never counted", () => {
    const [item] = buildTodoItems({ wallets: [wallet({ lastCountAt: null, lastCountDifferenceMinor: null })], missingReceiptCount: 0, sources: none, now, canCount: true });
    expect(item).toMatchObject({ title: "Klassenkasse zählen", detail: "Noch nie gezählt", href: "/dashboard/funds?kasse=w1&zaehlen=1" });
  });

  it("offers no count to someone who may not book", () => {
    expect(buildTodoItems({ wallets: [wallet({ lastCountAt: null })], missingReceiptCount: 0, sources: none, now, canCount: false })).toEqual([]);
  });

  it("asks for a recount only after thirty days", () => {
    const build = (lastCountAt: string) => buildTodoItems({ wallets: [wallet({ lastCountAt })], missingReceiptCount: 0, sources: none, now, canCount: true });
    expect(build("2026-11-05T12:00:00Z")).toEqual([]);
    expect(build("2026-11-04T12:00:00Z")[0].detail).toBe("Zuletzt vor 31 Tagen gezählt");
  });

  it("puts a counted difference first, to the cent", () => {
    const items = buildTodoItems({ wallets: [wallet({ lastCountDifferenceMinor: "-5" })], missingReceiptCount: 2, sources: none, now, canCount: true });
    expect(items.map((item) => item.kind)).toEqual(["difference", "missing"]);
    expect(items[0].detail).toContain("−0,05");
    expect(items[0].tone).toBe("danger");
  });

  it("explains which expenses the missing receipts are about", () => {
    const [item] = buildTodoItems({ wallets: [], missingReceiptCount: 15, sources: none, now, canCount: true });
    expect(item.title).toBe("15 Belege fehlen");
    expect(item.detail).toBe("Bei Ausgaben über 25,00 €");
    expect(item.href).toBe("/dashboard/transactions?filter=receipt-missing");
  });

  it("links every other source to where it is fixed", () => {
    const items = buildTodoItems({
      wallets: [], missingReceiptCount: 0, now, canCount: true,
      sources: { ...none, receiptsToReview: 1, receiptsUnassigned: 2, cashConfirmations: 1, reimbursements: 3, bankSuggestions: 4, openMonths: { count: 2, oldest: { year: 2026, month: 10 } } },
    });
    expect(items.map((item) => [item.title, item.href])).toEqual([
      ["1 Kassensturz bestätigen", "/dashboard/funds"],
      ["1 Beleg prüfen", "/dashboard/receipts"],
      ["2 Belege ohne Buchung", "/dashboard/receipts"],
      ["3 Erstattungen offen", "/dashboard/reimbursements"],
      ["4 Bankvorschläge prüfen", "/dashboard/connections"],
      ["2 Monate abschließen", "/dashboard/periods"],
    ]);
    expect(items.at(-1)?.detail).toBe("Offen seit Oktober 2026");
  });
});

describe("open months", () => {
  const period = (month: number, status = "open", ended = true) => ({ year: 2026, month, status, month_ended: ended });

  it("counts ended open months from the first booking on", () => {
    expect(openMonthsSince([period(12, "open", false), period(11), period(10, "locked"), period(9), period(1)], "2026-09-14"))
      .toEqual({ count: 2, oldest: { year: 2026, month: 9 } });
  });

  it("lists nothing before the first booking", () => {
    expect(openMonthsSince([period(1)], null)).toBeNull();
    expect(openMonthsSince([period(1)], "2026-05-01")).toBeNull();
  });
});

describe("days since a count", () => {
  it("counts calendar days in Berlin", () => {
    expect(daysSinceCount("2026-12-04T23:30:00Z", now)).toBe(0);
    expect(daysSinceCount("2026-12-04T10:00:00Z", now)).toBe(1);
    expect(daysSinceCount("kaputt", now)).toBeNull();
  });
});
