/*
 * The dates a person or the committee may want in a phone calendar. Only dates that are still
 * to come are listed: a date in the past would only clutter the calendar. Names of other people
 * never go into a calendar file, because calendars are often synced to other devices.
 */
import type { ContributionDue, ContributionPlan } from "@/features/contributions/actions/contributions";
import type { CalendarEvent } from "@/features/contributions/ics";
import { formatEuro } from "@/lib/ledger/format";
import { formatGermanDate } from "@/lib/ui/calendar";

const hint = (description: string | null) => (description?.trim() ? `Hinweis: ${description.trim()}` : "");

/** What a student still has to pay: one date for each of their own open dues. */
export function studentDueEvents(dues: ReadonlyArray<ContributionDue>, today: string): CalendarEvent[] {
  return dues
    .filter((due) => due.openAmountMinor > 0 && due.dueOn >= today)
    .sort((left, right) => left.dueOn.localeCompare(right.dueOn) || left.planTitle.localeCompare(right.planTitle, "de"))
    .map((due) => ({
      uid: `beitrag-${due.dueId}@abi-vault`,
      date: due.dueOn,
      summary: `Beitrag fällig: ${due.planTitle}`,
      description: [
        `Bei dir sind noch ${formatEuro(due.openAmountMinor)} offen (Stand ${formatGermanDate(today)}).`,
        hint(due.planDescription),
      ].filter(Boolean).join("\n"),
      alarmDaysBefore: 3,
    }));
}

/** For the committee: the due date of every plan where somebody still owes money. */
export function planDueEvents(plans: ReadonlyArray<ContributionPlan>, dues: ReadonlyArray<ContributionDue>, today: string): CalendarEvent[] {
  return plans
    .filter((plan) => plan.dueOn >= today)
    .map((plan) => ({ plan, own: dues.filter((due) => due.planId === plan.id) }))
    /* A plan that is paid by everyone needs no reminder. */
    .filter(({ own }) => own.length === 0 || own.some((due) => due.openAmountMinor > 0))
    .sort((left, right) => left.plan.dueOn.localeCompare(right.plan.dueOn) || left.plan.title.localeCompare(right.plan.title, "de"))
    .map(({ plan, own }) => {
      const open = own.filter((due) => due.openAmountMinor > 0).length;
      return {
        uid: `beitragsplan-${plan.id}@abi-vault`,
        date: plan.dueOn,
        summary: `Beitrag fällig: ${plan.title}`,
        description: [
          `${formatEuro(plan.amountMinor)} pro Person.`,
          own.length ? `Noch offen: ${open} von ${own.length} ${own.length === 1 ? "Person" : "Personen"} (Stand ${formatGermanDate(today)}).` : "",
          hint(plan.description),
        ].filter(Boolean).join("\n"),
        alarmDaysBefore: 3,
      };
    });
}
