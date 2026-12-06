import { describe, expect, it } from "vitest";
import type { AuditTransaction } from "./actions";
import { lacksReceipt, logRow, transactionRow } from "./rows";

const expense: AuditTransaction = {
  id: "t", date: "2026-12-02", title: "Plakate", type: "expense", amountMinor: "2500", category: null, wallet: "Klassenkasse",
  createdById: "u", createdByName: "Alex", receiptStatus: "missing", receiptReviewerName: null, corrected: false, archived: false, periodStatus: "open",
};

describe("lacksReceipt", () => {
  it("counts an expense from the threshold on without an approved receipt", () => {
    expect(lacksReceipt(expense, "2500")).toBe(true);
    expect(lacksReceipt(expense, "2501")).toBe(false);
    expect(lacksReceipt({ ...expense, receiptStatus: "approved" }, "2500")).toBe(false);
    expect(lacksReceipt({ ...expense, type: "income" }, "2500")).toBe(false);
    expect(lacksReceipt({ ...expense, archived: true }, "2500")).toBe(false);
  });

  it("follows a switched-off rule and counts every amount when the rule cannot be read", () => {
    expect(lacksReceipt(expense, null)).toBe(false);
    expect(lacksReceipt({ ...expense, amountMinor: "1" }, undefined)).toBe(true);
  });
});

describe("transactionRow", () => {
  it("marks the gap only when the threshold is known", () => {
    expect(transactionRow(expense, "2500").status).toEqual({ label: "Beleg fehlt", tone: "warning" });
    expect(transactionRow(expense, undefined).status).toEqual({ label: "Kein Beleg" });
  });
});

describe("quick-filter keys on rows", () => {
  it("marks corrected bookings", () => {
    expect(transactionRow({ ...expense, corrected: true, receiptStatus: "approved" }, "2500").findings).toEqual(["geaendert"]);
    expect(transactionRow({ ...expense, corrected: true }, "2500").findings).toEqual(["ohne-beleg", "geaendert"]);
  });
});

describe("logRow", () => {
  const entry = { id: "l", actorName: "Anna", action: "UPDATE", tableName: "transactions", summary: "Buchungsdaten geändert", reason: "Begründung erfasst", createdAt: "2026-12-03T17:10:00Z" };
  it("reads as a sentence and keeps the technical columns for the details", () => {
    const row = logRow(entry);
    expect(row.title).toBe("Anna hat eine Buchung geändert");
    expect(row.subtitle).toBe("18:10 Uhr · mit Begründung");
    expect(row.cells).toContain("Buchungsdaten geändert");
    expect(row.cells.at(-1)).toBe("Angegeben (der Text bleibt verborgen)");
  });
  it("flags removals", () => {
    expect(logRow({ ...entry, action: "SOFT_DELETE", reason: null }).findings).toEqual(["geloescht"]);
    expect(logRow({ ...entry, reason: null }).findings).toEqual([]);
  });
});
