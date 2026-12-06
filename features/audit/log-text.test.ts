import { describe, expect, it } from "vitest";
import { describeLogAction, describeLogEntry, isRemoval } from "./log-text";

describe("describeLogEntry", () => {
  const entry = (action: string, tableName: string, actorName = "Anna") => describeLogEntry({ actorName, action, tableName });

  it("writes who did what for every action on bookings", () => {
    expect(entry("INSERT", "transactions")).toBe("Anna hat eine Buchung angelegt");
    expect(entry("UPDATE", "transactions")).toBe("Anna hat eine Buchung geändert");
    expect(entry("DELETE", "transactions")).toBe("Anna hat eine Buchung gelöscht");
    expect(entry("SOFT_DELETE", "transactions")).toBe("Anna hat eine Buchung archiviert");
  });

  it("names each kind of record", () => {
    expect(entry("UPDATE", "receipts")).toBe("Anna hat einen Beleg geändert");
    expect(entry("UPDATE", "finance_controls")).toBe("Anna hat die Finanzregeln geändert");
    expect(entry("UPDATE", "committee_memberships")).toBe("Anna hat eine Mitgliedschaft geändert");
    expect(entry("INSERT", "cash_counts")).toBe("Anna hat die Kasse gezählt und das Ergebnis eingetragen");
    expect(entry("INSERT", "finance_auditors")).toBe("Anna hat einen Kassenprüfer bestimmt");
    expect(entry("DELETE", "finance_auditors")).toBe("Anna hat einen Kassenprüfer entfernt");
  });

  it("does not claim a month was locked, the data cannot tell lock from unlock", () => {
    expect(entry("UPDATE", "accounting_periods")).toBe("Anna hat den Status eines Monats geändert");
  });

  it("falls back for unknown tables and actions", () => {
    expect(entry("UPDATE", "something_new")).toBe("Anna hat einen Eintrag geändert");
    expect(entry("TRUNCATE", "transactions")).toBe("Anna hat eine Buchung verändert");
    expect(describeLogAction({ action: "X", tableName: "y" })).toBe("einen Eintrag verändert");
  });

  it("says 'Jemand' when the author is unknown", () => {
    expect(entry("INSERT", "receipts", "Unbekannt")).toBe("Jemand hat einen Beleg angelegt");
    expect(entry("INSERT", "receipts", "")).toBe("Jemand hat einen Beleg angelegt");
  });
});

describe("isRemoval", () => {
  it("flags deleting and archiving", () => {
    expect(isRemoval("DELETE")).toBe(true);
    expect(isRemoval("SOFT_DELETE")).toBe(true);
    expect(isRemoval("UPDATE")).toBe(false);
  });
});
