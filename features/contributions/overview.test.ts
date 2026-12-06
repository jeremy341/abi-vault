import { describe, expect, it } from "vitest";
import type { ContributionDue } from "./actions/contributions";
import { filterDues, peopleWithOpenDues, summarizeDues } from "./overview";
import { classReminder, openList, personReminder } from "./reminders";

function due(input: Partial<ContributionDue> & Pick<ContributionDue, "dueId" | "personName">): ContributionDue {
  return {
    planId: "ball",
    planTitle: "Abiball",
    planDescription: "Bar bei der Kassenwartin",
    planAmountMinor: 3500,
    clerkUserId: input.personName,
    dueAmountMinor: 3500,
    dueOn: "2026-12-01",
    waivedReason: null,
    paidAmountMinor: 0,
    openAmountMinor: 3500,
    status: "überfällig",
    ...input,
  };
}

const today = "2026-12-05";
const dues = [
  due({ dueId: "1", personName: "Zoe Klein", status: "offen", dueOn: "2027-01-10", planId: "pulli", planTitle: "Pulli", planAmountMinor: 2000, dueAmountMinor: 2000, openAmountMinor: 2000, planDescription: null }),
  due({ dueId: "2", personName: "Max Mustermann", paidAmountMinor: 1000, openAmountMinor: 2500 }),
  due({ dueId: "3", personName: "Anna Berg", status: "bezahlt", paidAmountMinor: 3500, openAmountMinor: 0 }),
  due({ dueId: "4", personName: "Ben Ost", status: "erlassen", dueAmountMinor: 0, openAmountMinor: 0 }),
];

describe("who still owes what", () => {
  it("leaves waived dues out of what is expected", () => {
    expect(summarizeDues(dues)).toMatchObject({ expectedMinor: 9000, paidMinor: 4500, openMinor: 4500, overdueMinor: 2500, openCount: 2, expectedCount: 3, percent: 50 });
  });

  it("lists overdue first, then open, and filters by name", () => {
    expect(filterDues(dues, "open").map((item) => item.dueId)).toEqual(["2", "1"]);
    expect(filterDues(dues, "done").map((item) => item.dueId)).toEqual(["3", "4"]);
    expect(filterDues(dues, "all", "anna").map((item) => item.dueId)).toEqual(["3"]);
  });

  it("adds up one line per person across plans", () => {
    const people = peopleWithOpenDues([...dues, due({ dueId: "5", personName: "Max Mustermann", openAmountMinor: 500 })]);
    expect(people[0]).toMatchObject({ personName: "Max Mustermann", openMinor: 3000, overdueMinor: 3000 });
    expect(people).toHaveLength(2);
  });
});

describe("payment reminders", () => {
  it("tells one person what is open and what was already paid", () => {
    const text = personReminder([dues[1]], today);
    expect(text).toContain("Hallo Max,");
    expect(text).toContain("„Abiball“: Bei dir sind noch 25,00");
    expect(text).toContain("war am 01.12.2026 fällig");
    expect(text).toContain("Bereits bezahlt: 10,00");
    expect(text).toContain("Hinweis: Bar bei der Kassenwartin");
  });

  it("sums several dues of one person", () => {
    expect(personReminder([dues[1], { ...dues[0], clerkUserId: "Max Mustermann" }], today)).toContain("Zusammen: 45,00");
  });

  it("names nobody in the text for the class chat", () => {
    const text = classReminder(dues, today);
    expect(text).toContain("„Abiball“");
    expect(text).toContain("ist am 10.01.2027 fällig");
    for (const item of dues) expect(text).not.toContain(item.personName.split(" ")[0]);
    expect(text).not.toContain("25,00");
  });

  it("lists names and amounts only in the version for the finance team", () => {
    const text = openList(dues, today);
    expect(text).toContain("• Max Mustermann: 25,00");
    expect(text).not.toContain("Anna Berg");
    expect(text).toContain("Zusammen: 45,00");
  });

  it("writes nothing when nothing is open", () => {
    expect([personReminder([dues[2]], today), classReminder([dues[2]], today), openList([dues[3]], today)]).toEqual(["", "", ""]);
  });
});
