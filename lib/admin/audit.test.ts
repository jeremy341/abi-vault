import { describe, expect, it } from "vitest";
import { describeAudit, type AuditRow } from "./audit";

const names = new Map([["u1", "Anna Beispiel"]]);
const row = (overrides: Partial<AuditRow>): AuditRow => ({
  id: "1", table_name: "transactions", action: "INSERT", old_values: null, new_values: null,
  actor_clerk_user_id: "u2", reason: null, created_at: "2026-11-26T10:00:00Z", ...overrides,
});

describe("describeAudit", () => {
  it("names the thing that changed", () => {
    expect(describeAudit(row({ new_values: { title: "Spende" } }), names)).toEqual({ area: "Buchungen", title: "Buchung angelegt: Spende" });
    expect(describeAudit(row({ table_name: "receipts", action: "DELETE", old_values: { file_name: "bon.pdf" } }), names).title).toBe("Beleg gelöscht: bon.pdf");
  });

  it("tells a lock from a ban and from lifting it", () => {
    expect(describeAudit(row({ table_name: "member_restrictions", new_values: { clerk_user_id: "u1", kind: "banned" } }), names).title).toBe("Gebannt: Anna Beispiel");
    expect(describeAudit(row({
      table_name: "member_restrictions", action: "UPDATE",
      old_values: { clerk_user_id: "u1", kind: "locked", lifted_at: null },
      new_values: { clerk_user_id: "u1", kind: "locked", lifted_at: "2026-11-26" },
    }), names)).toEqual({ area: "Sperren", title: "Sperre aufgehoben: Anna Beispiel" });
  });

  it("describes role changes, removals and period locks", () => {
    const membership = (before: object, after: object) => describeAudit(row({ table_name: "committee_memberships", action: "UPDATE", old_values: { clerk_user_id: "u1", ...before }, new_values: { clerk_user_id: "u1", ...after } }), names).title;
    expect(membership({ role: "supervisor", status: "active" }, { role: "admin", status: "active" })).toBe("Rolle jetzt Administrator: Anna Beispiel");
    expect(membership({ role: "admin", status: "active" }, { role: "admin", status: "removed" })).toBe("Mitglied entfernt: Anna Beispiel");
    expect(describeAudit(row({ table_name: "accounting_periods", action: "UPDATE", old_values: { status: "open" }, new_values: { status: "locked", month: 3, year: 2026 } }), names).title).toBe("Zeitraum gesperrt: 03/2026");
  });

  it("copes with unknown tables", () => {
    expect(describeAudit(row({ table_name: "something_new" }), names)).toEqual({ area: "Sonstiges", title: "Eintrag angelegt" });
  });
});
