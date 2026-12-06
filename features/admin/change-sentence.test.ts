import { describe, expect, it } from "vitest";
import { describeChange, TOPIC_LABEL, type ChangeRow } from "./change-sentence";

const ctx = {
  names: new Map([["u1", "Anna"], ["u2", "Ben"], ["u3", "Chris"]]),
  wallets: new Map([["w1", "Klassenkasse"]]),
  workspaces: new Map([["ws1", "Sponsoring"]]),
};
const EUR = "\u00a0€";

const row = (overrides: Partial<ChangeRow>): ChangeRow => ({
  id: "1", table_name: "transactions", action: "UPDATE", old_values: null, new_values: null,
  actor_clerk_user_id: "u1", reason: null, created_at: "2026-12-05T10:00:00Z", ...overrides,
});
const say = (overrides: Partial<ChangeRow>) => describeChange(row(overrides), ctx).sentence;

describe("Buchungen", () => {
  it("names who changed which Buchung", () => {
    expect(say({ old_values: { title: "Druckkosten", amount_minor: 4500, type: "expense", status: "posted" }, new_values: { title: "Druckkosten", amount_minor: 4500, type: "expense", status: "posted", description: "neu" } }))
      .toBe("Anna hat die Buchung „Druckkosten“ geändert");
  });

  it("shows the amount when it changed", () => {
    expect(say({ old_values: { title: "Druckkosten", amount_minor: 4500 }, new_values: { title: "Druckkosten", amount_minor: 5000 } }))
      .toBe(`Anna hat die Buchung „Druckkosten“ geändert (Betrag: 45,00${EUR} → 50,00${EUR})`);
  });

  it("creating, archiving, deleting and restoring", () => {
    const base = { title: "Spende", amount_minor: 2000, type: "income" };
    expect(say({ action: "INSERT", new_values: base })).toBe(`Anna hat die Buchung „Spende“ (Einnahme, 20,00${EUR}) angelegt`);
    expect(say({ action: "SOFT_DELETE", old_values: { ...base, status: "posted" }, new_values: { ...base, status: "soft_deleted" } })).toBe(`Anna hat die Buchung „Spende“ (Einnahme, 20,00${EUR}) archiviert`);
    expect(say({ action: "DELETE", old_values: base })).toContain("gelöscht");
    expect(say({ old_values: { ...base, status: "soft_deleted" }, new_values: { ...base, status: "posted" } })).toBe("Anna hat die Buchung „Spende“ wiederhergestellt");
    expect(say({ old_values: { ...base, status: "draft" }, new_values: { ...base, status: "posted" } })).toBe("Anna hat die Buchung „Spende“ gebucht");
  });

  it("speaks of the system when nobody is recorded", () => {
    expect(say({ actor_clerk_user_id: null, action: "INSERT", new_values: { title: "Import" } })).toBe("Das System hat die Buchung „Import“ angelegt");
  });
});

describe("Belege, Kassen, Ziele", () => {
  it("receipt review", () => {
    const before = { file_name: "bon.pdf", review_status: "pending" };
    expect(say({ table_name: "receipts", action: "INSERT", new_values: before })).toBe("Anna hat den Beleg „bon.pdf“ hochgeladen");
    expect(say({ table_name: "receipts", old_values: before, new_values: { ...before, review_status: "approved" } })).toBe("Anna hat den Beleg „bon.pdf“ freigegeben");
    expect(say({ table_name: "receipts", old_values: before, new_values: { ...before, review_status: "rejected" } })).toBe("Anna hat den Beleg „bon.pdf“ abgelehnt");
  });

  it("a cash count names the Kasse and the difference", () => {
    expect(say({ table_name: "cash_counts", action: "INSERT", new_values: { wallet_id: "w1", counted_amount_minor: 12000, difference_minor: -200 } }))
      .toBe(`Anna hat Bargeld gezählt in der Kasse „Klassenkasse“: 120,00${EUR}, Unterschied −2,00${EUR}`);
    expect(say({ table_name: "cash_counts", action: "INSERT", new_values: { wallet_id: "w1", counted_amount_minor: 12000, difference_minor: 0 } })).toContain("es stimmt genau");
  });

  it("wallets and goals", () => {
    expect(say({ table_name: "wallets", old_values: { name: "Kasse", status: "active" }, new_values: { name: "Kasse", status: "archived" } })).toBe("Anna hat die Kasse „Kasse“ archiviert");
    expect(say({ table_name: "fundraising_goals", old_values: { title: "Abiball", status: "active" }, new_values: { title: "Abiball", status: "completed" } })).toBe("Anna hat das Ziel „Abiball“ als erreicht markiert");
    expect(say({ table_name: "goal_contributions", action: "INSERT", new_values: {} })).toBe("Anna hat eine Buchung einem Ziel zugeordnet");
  });
});

describe("Personen und Sperren", () => {
  const member = (before: object, after: object) => say({ table_name: "committee_memberships", actor_clerk_user_id: "u2", old_values: { clerk_user_id: "u1", ...before }, new_values: { clerk_user_id: "u1", ...after } });

  it("roles and removal", () => {
    expect(member({ role: "student", status: "active" }, { role: "admin", status: "active" })).toBe("Ben hat die Rolle von Anna geändert: von Mitglied zu Admin");
    expect(member({ role: "admin", status: "active" }, { role: "admin", status: "removed" })).toBe("Ben hat Anna entfernt");
    expect(member({ role: "supervisor", status: "invited" }, { role: "supervisor", status: "active" })).toBe("Anna hat die Einladung angenommen");
  });

  it("joining through a link", () => {
    expect(say({ table_name: "committee_memberships", actor_clerk_user_id: "u1", action: "INSERT", new_values: { clerk_user_id: "u1", role: "supervisor" } })).toBe("Anna ist dabei (Rolle: Finanzteam)");
  });

  it("locks, bans and lifting them", () => {
    expect(say({ table_name: "member_restrictions", actor_clerk_user_id: "u2", action: "INSERT", new_values: { clerk_user_id: "u3", kind: "locked", until_at: "2026-12-10T12:00:00Z" } })).toBe("Ben hat Chris bis 10.12.2026 gesperrt");
    expect(say({ table_name: "member_restrictions", actor_clerk_user_id: "u2", action: "INSERT", new_values: { clerk_user_id: "u3", kind: "banned" } })).toBe("Ben hat Chris dauerhaft gesperrt");
    expect(say({ table_name: "member_restrictions", actor_clerk_user_id: "u2", old_values: { clerk_user_id: "u3", kind: "locked", lifted_at: null }, new_values: { clerk_user_id: "u3", kind: "locked", lifted_at: "2026-12-06" } })).toBe("Ben hat die Sperre von Chris aufgehoben");
  });

  it("Kassenprüfer and workspaces", () => {
    expect(say({ table_name: "finance_auditors", action: "INSERT", new_values: { clerk_user_id: "u3" } })).toBe("Anna hat Chris zum Kassenprüfer gemacht");
    expect(say({ table_name: "finance_auditors", action: "DELETE", old_values: { clerk_user_id: "u3" } })).toBe("Anna hat Chris als Kassenprüfer entfernt");
    expect(say({ table_name: "workspace_memberships", action: "INSERT", new_values: { clerk_user_id: "u3", workspace_id: "ws1", role: "member" } })).toBe("Anna hat Chris im Bereich „Sponsoring“ hinzugefügt (Mitglied)");
  });
});

describe("Monate und Einstellungen", () => {
  it("closing and reopening a month", () => {
    expect(say({ table_name: "accounting_periods", old_values: { status: "open", month: 3, year: 2026 }, new_values: { status: "locked", month: 3, year: 2026 } })).toBe("Anna hat den Monat „03/2026“ abgeschlossen");
    expect(say({ table_name: "accounting_periods", old_values: { status: "locked", month: 3, year: 2026 }, new_values: { status: "open", month: 3, year: 2026 } })).toBe("Anna hat den Monat „03/2026“ wieder geöffnet");
  });
});

describe("every audited table reads as a sentence", () => {
  const tables = [
    "committees", "committee_memberships", "accounting_periods", "categories", "bank_connections", "wallets", "connected_accounts",
    "transactions", "receipts", "fundraising_goals", "goal_contributions", "cash_counts", "transaction_corrections",
    "transaction_archive_operations", "receipt_archive_operations", "member_restrictions", "workspace_memberships",
    "sponsor_companies", "sponsor_activities", "sponsor_packages", "sponsor_contacts", "sponsor_templates", "sponsor_documents",
    "sponsoring_settings", "finance_controls", "finance_auditors", "contribution_plans", "contribution_dues", "contribution_payments",
    "committee_settings", "something_new",
  ];

  it("never shows a table name, a code or an underscore", () => {
    for (const table of tables) {
      for (const action of ["INSERT", "UPDATE", "DELETE", "SOFT_DELETE"]) {
        const { sentence, topic } = describeChange(row({ table_name: table, action, old_values: action === "INSERT" ? null : { clerk_user_id: "u3", name: "X", status: "active" }, new_values: action === "DELETE" ? null : { clerk_user_id: "u3", name: "X", status: "archived" } }), ctx);
        expect(sentence, `${table} ${action}`).toMatch(/^(Anna|Chris|Das System)\b|^Chris/);
        expect(sentence, `${table} ${action}`).not.toMatch(/_|INSERT|UPDATE|DELETE|undefined|null|\[object/);
        expect(TOPIC_LABEL[topic]).toBeTruthy();
      }
    }
  });

  it("an unknown table still reads as a sentence, in the topic Sonstiges", () => {
    expect(describeChange(row({ table_name: "something_new", action: "INSERT" }), ctx)).toMatchObject({ sentence: "Anna hat einen Eintrag angelegt", topic: "sonstiges", details: [] });
  });
});

describe("details", () => {
  it("lists only what changed, with German labels", () => {
    const { details } = describeChange(row({ old_values: { title: "A", amount_minor: 100, status: "posted", storage_path: "geheim" }, new_values: { title: "A", amount_minor: 250, status: "posted", storage_path: "geheim2" } }), ctx);
    expect(details).toEqual([{ label: "Betrag", before: `1,00${EUR}`, after: `2,50${EUR}` }]);
  });

  it("never exposes fields that are not on the allow-list", () => {
    const { details } = describeChange(row({ table_name: "bank_connections", action: "INSERT", new_values: { iban_encrypted: "DE00", institution_name: "Bank" } }), ctx);
    expect(JSON.stringify(details)).not.toContain("DE00");
    const wallet = describeChange(row({ table_name: "connected_accounts", action: "INSERT", new_values: { iban_last4: "1234", iban_encrypted: "xyz" } }), ctx);
    expect(wallet.details).toEqual([]);
  });

  it("shows a new row's values and a deleted row's old values", () => {
    expect(describeChange(row({ action: "INSERT", new_values: { title: "Spende", type: "income", amount_minor: 100 } }), ctx).details.map((item) => item.label)).toEqual(["Titel", "Art", "Betrag"]);
    expect(describeChange(row({ action: "DELETE", old_values: { title: "Spende" } }), ctx).details).toEqual([{ label: "Titel", before: "Spende", after: null }]);
  });
});
