/* The deadline of each running goal as a calendar date, for the phone calendar. */
import type { CalendarEvent } from "@/features/contributions/ics";
import { formatEuro } from "@/lib/ledger/format";
import { formatGermanDate } from "@/lib/ui/calendar";

export type DatedGoal = {
  id: string;
  title: string;
  deadline: string;
  targetMinor: number;
  plan: { state: string; remainingMinor: number };
};

/** Goals that are reached or past their deadline are left out; so are all dates in the past. */
export function goalDeadlineEvents(goals: ReadonlyArray<DatedGoal>, today: string): CalendarEvent[] {
  return goals
    .filter((goal) => goal.plan.state === "open" && goal.deadline >= today)
    .sort((left, right) => left.deadline.localeCompare(right.deadline) || left.title.localeCompare(right.title, "de"))
    .map((goal) => ({
      uid: `ziel-${goal.id}@abi-vault`,
      date: goal.deadline,
      summary: `Ziel-Frist: ${goal.title}`,
      description: `Es fehlen ${formatEuro(goal.plan.remainingMinor)} von ${formatEuro(goal.targetMinor)} (Stand ${formatGermanDate(today)}).`,
      alarmDaysBefore: 7,
    }));
}
