import { describe, expect, it } from "vitest";
import type { ContributionDue, ContributionPayment } from "./actions/contributions";
import { personStatement } from "./statement";

const today = "2026-12-06";
const plain = (text: string) => text.replace(/ /g, " ");

function due(input: Partial<ContributionDue> & Pick<ContributionDue, "dueId">): ContributionDue {
  return {
    planId: input.dueId,
    planTitle: "Abiball",
    planDescription: null,
    planAmountMinor: 3500,
    clerkUserId: "u1",
    personName: "Max Mustermann",
    dueAmountMinor: 3500,
    dueOn: "2026-12-01",
    waivedReason: null,
    paidAmountMinor: 0,
    openAmountMinor: 3500,
    status: "überfällig",
    ...input,
  };
}

const payment = (input: Partial<ContributionPayment> & Pick<ContributionPayment, "id" | "dueId" | "amountMinor">): ContributionPayment => ({
  paidOn: "2026-11-05",
  method: "cash",
  note: "interne Notiz",
  recordedBy: "u9",
  createdAt: "2026-11-05T10:00:00Z",
  voidedAt: null,
  voidedBy: null,
  voidReason: null,
  ...input,
});

describe("personStatement", () => {
  it("is empty without contributions", () => {
    expect(personStatement({ dues: [], payments: [], today })).toBe("");
  });

  it("lists contributions with payments, open amounts and totals", () => {
    const text = plain(personStatement({
      today,
      dues: [
        due({ dueId: "ball", paidAmountMinor: 1000, openAmountMinor: 2500, planDescription: "Bar bei Frau Lang" }),
        due({ dueId: "pulli", planTitle: "Pulli", dueOn: "2027-01-10", dueAmountMinor: 2000, paidAmountMinor: 2000, openAmountMinor: 0, status: "bezahlt" }),
      ],
      payments: [
        payment({ id: "p1", dueId: "ball", amountMinor: 1000 }),
        payment({ id: "p2", dueId: "ball", amountMinor: 500, voidedAt: "2026-11-06T10:00:00Z", voidReason: "Fehler" }),
        payment({ id: "p3", dueId: "pulli", amountMinor: 2000, paidOn: "2026-11-20", method: "transfer" }),
      ],
    }));
    expect(text).toBe([
      "Beitragsübersicht für Max Mustermann",
      "Stand: 06.12.2026",
      "",
      "Abiball",
      "Beitrag: 35,00 €, fällig am 01.12.2026",
      "Bezahlt: 10,00 €",
      "  • 05.11.2026, Bar: 10,00 €",
      "Noch offen: 25,00 €. Der Beitrag war am 01.12.2026 fällig.",
      "Hinweis zur Zahlung: Bar bei Frau Lang",
      "",
      "Pulli",
      "Beitrag: 20,00 €, fällig am 10.01.2027",
      "Bezahlt: 20,00 €",
      "  • 20.11.2026, Überweisung: 20,00 €",
      "Alles bezahlt.",
      "",
      "Zusammen: 30,00 € bezahlt, 25,00 € offen.",
    ].join("\n"));
  });

  it("keeps internal notes and waiver reasons out", () => {
    const text = plain(personStatement({
      today,
      dues: [due({ dueId: "a", dueAmountMinor: 0, openAmountMinor: 0, status: "erlassen", waivedReason: "Familie in Not" }), due({ dueId: "b", paidAmountMinor: 3500, openAmountMinor: 0, status: "bezahlt" })],
      payments: [payment({ id: "p", dueId: "b", amountMinor: 3500 })],
    }));
    expect(text).toContain("Erlassen: Dafür muss nichts bezahlt werden.");
    expect(text).not.toContain("Familie in Not");
    expect(text).not.toContain("interne Notiz");
  });

  it("says when more was paid than needed", () => {
    const text = plain(personStatement({ today, dues: [due({ dueId: "a", paidAmountMinor: 4000, openAmountMinor: 0, status: "bezahlt" })], payments: [] }));
    expect(text).toContain("Mehr bezahlt als nötig: 5,00 €");
  });
});
