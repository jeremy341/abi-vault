/*
 * Who still owes what: sums, filters and the per-person view over all plans. Waived dues carry
 * a due amount of zero, so they never count as expected or open money.
 */
import type { ContributionDue } from "@/features/contributions/actions/contributions";

export type DueFilter = "open" | "done" | "all";

export function summarizeDues(dues: ReadonlyArray<ContributionDue>) {
  const open = dues.filter((due) => due.openAmountMinor > 0);
  const overdue = open.filter((due) => due.status === "überfällig");
  const expected = dues.filter((due) => due.status !== "erlassen");
  const total = (list: ReadonlyArray<ContributionDue>, pick: (due: ContributionDue) => number) => list.reduce((sum, due) => sum + pick(due), 0);
  const expectedMinor = total(dues, (due) => due.dueAmountMinor);
  const openMinor = total(open, (due) => due.openAmountMinor);
  return {
    expectedMinor,
    paidMinor: total(dues, (due) => due.paidAmountMinor),
    openMinor,
    overdueMinor: total(overdue, (due) => due.openAmountMinor),
    expectedCount: expected.length,
    paidCount: dues.filter((due) => due.status === "bezahlt").length,
    openCount: open.length,
    overdueCount: overdue.length,
    /* Share of the expected money that is no longer open, rounded down so 100 means all of it. */
    percent: expectedMinor ? Math.floor(((expectedMinor - openMinor) / expectedMinor) * 100) : 0,
  };
}

const byName = (left: ContributionDue, right: ContributionDue) => left.personName.localeCompare(right.personName, "de");

/** Overdue first, then what is still open, then everything that is settled; each by name. */
export function filterDues(dues: ReadonlyArray<ContributionDue>, filter: DueFilter, search = "") {
  const term = search.trim().toLocaleLowerCase("de-DE");
  const rank = (due: ContributionDue) => (due.openAmountMinor <= 0 ? 2 : due.status === "überfällig" ? 0 : 1);
  return dues
    .filter((due) =>
      (filter === "all" || (filter === "open" ? due.openAmountMinor > 0 : due.openAmountMinor <= 0))
      && (!term || due.personName.toLocaleLowerCase("de-DE").includes(term)))
    .sort((left, right) => rank(left) - rank(right) || byName(left, right));
}

export type PersonBalance = {
  clerkUserId: string;
  personName: string;
  openMinor: number;
  overdueMinor: number;
  /** Only the open ones, the oldest due date first. */
  dues: ContributionDue[];
};

/** One line per person who still owes something in any of the given dues. */
export function peopleWithOpenDues(dues: ReadonlyArray<ContributionDue>, search = ""): PersonBalance[] {
  const term = search.trim().toLocaleLowerCase("de-DE");
  const people = new Map<string, PersonBalance>();
  for (const due of dues) {
    if (due.openAmountMinor <= 0 || (term && !due.personName.toLocaleLowerCase("de-DE").includes(term))) continue;
    const person = people.get(due.clerkUserId)
      ?? { clerkUserId: due.clerkUserId, personName: due.personName, openMinor: 0, overdueMinor: 0, dues: [] };
    person.openMinor += due.openAmountMinor;
    if (due.status === "überfällig") person.overdueMinor += due.openAmountMinor;
    person.dues.push(due);
    people.set(due.clerkUserId, person);
  }
  return [...people.values()]
    .map((person) => ({ ...person, dues: person.dues.sort((left, right) => left.dueOn.localeCompare(right.dueOn)) }))
    .sort((left, right) => right.overdueMinor - left.overdueMinor
      || right.openMinor - left.openMinor
      || left.personName.localeCompare(right.personName, "de"));
}
