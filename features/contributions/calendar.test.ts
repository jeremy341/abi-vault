import { describe, expect, it } from "vitest";
import type { ContributionDue, ContributionPlan } from "./actions/contributions";
import { planDueEvents, studentDueEvents } from "./calendar";

const today = "2026-12-06";
const plain = (text = "") => text.replace(/ /g, " ");

function due(input: Partial<ContributionDue> & Pick<ContributionDue, "dueId">): ContributionDue {
  return {
    planId: "ball",
    planTitle: "Abiball",
    planDescription: null,
    planAmountMinor: 3500,
    clerkUserId: "u1",
    personName: "Max Mustermann",
    dueAmountMinor: 3500,
    dueOn: "2027-01-10",
    waivedReason: null,
    paidAmountMinor: 0,
    openAmountMinor: 3500,
    status: "offen",
    ...input,
  };
}

const plan = (input: Partial<ContributionPlan> & Pick<ContributionPlan, "id" | "title">): ContributionPlan => ({
  description: null,
  amountMinor: 3500,
  dueOn: "2027-01-10",
  createdAt: "2026-11-01T10:00:00Z",
  ...input,
});

describe("studentDueEvents", () => {
  it("lists only open dues that are still to come, earliest first, with the person's own amount", () => {
    const events = studentDueEvents([
      due({ dueId: "late", planTitle: "Pulli", dueOn: "2027-03-01", planDescription: "Bar bei Frau Lang" }),
      due({ dueId: "past", dueOn: "2026-12-01", status: "überfällig" }),
      due({ dueId: "paid", openAmountMinor: 0, paidAmountMinor: 3500, status: "bezahlt" }),
      due({ dueId: "partly", planTitle: "Fahrt", dueOn: "2027-01-10", openAmountMinor: 1500, paidAmountMinor: 2000, status: "teilweise" }),
      due({ dueId: "today", planTitle: "Heute", dueOn: today }),
    ], today);
    expect(events.map((event) => event.uid)).toEqual(["beitrag-today@abi-vault", "beitrag-partly@abi-vault", "beitrag-late@abi-vault"]);
    expect(plain(events[1].description)).toContain("noch 15,00 € offen");
    expect(events[2].description).toContain("Hinweis: Bar bei Frau Lang");
    expect(events.every((event) => event.alarmDaysBefore === 3)).toBe(true);
  });

  it("is empty when nothing is open", () => {
    expect(studentDueEvents([due({ dueId: "x", openAmountMinor: 0, status: "bezahlt" })], today)).toEqual([]);
  });
});

describe("planDueEvents", () => {
  it("names how many people are open but never a person", () => {
    const events = planDueEvents(
      [plan({ id: "ball", title: "Abiball", description: "Bar bei Frau Lang" })],
      [due({ dueId: "1" }), due({ dueId: "2", personName: "Anna Berg", openAmountMinor: 0, status: "bezahlt" })],
      today,
    );
    expect(events).toHaveLength(1);
    expect(plain(events[0].description)).toContain("35,00 € pro Person.");
    expect(plain(events[0].description)).toContain("Noch offen: 1 von 2 Personen");
    expect(JSON.stringify(events)).not.toContain("Max");
    expect(JSON.stringify(events)).not.toContain("Anna");
  });

  it("skips plans in the past and plans everyone has paid", () => {
    const events = planDueEvents(
      [plan({ id: "old", title: "Alt", dueOn: "2026-11-01" }), plan({ id: "done", title: "Fertig" }), plan({ id: "empty", title: "Leer", dueOn: "2027-02-01" })],
      [due({ dueId: "1", planId: "done", openAmountMinor: 0, status: "bezahlt" }), due({ dueId: "2", planId: "old" })],
      today,
    );
    expect(events.map((event) => event.summary)).toEqual(["Beitrag fällig: Leer"]);
  });
});
