/* What is still missing for a savings goal, and how fast it has to come in. */

export type GoalPlan = {
  state: "empty" | "reached" | "overdue" | "open";
  percent: number;
  remainingMinor: number;
  daysLeft: number | null;
  /** Months until the deadline, rounded to the nearest whole one, at least one. */
  months: number | null;
  perMonthMinor: number | null;
  perWeekMinor: number | null;
};

const DAY = 24 * 60 * 60 * 1000;
const DAYS_PER_MONTH = 365.25 / 12;

export function planGoal({ targetMinor, savedMinor, deadline, today }: { targetMinor: number; savedMinor: number; deadline: string; today: string }): GoalPlan {
  const target = Math.max(0, Math.round(targetMinor));
  const saved = Math.max(0, Math.round(savedMinor));
  const remainingMinor = Math.max(0, target - saved);
  /* Rounded down, so 100 % only ever means the whole amount is there. */
  const percent = target ? Math.min(100, Math.floor((saved / target) * 100)) : 0;
  const end = Date.parse(`${deadline}T00:00:00Z`);
  const start = Date.parse(`${today}T00:00:00Z`);
  const daysLeft = Number.isNaN(end) || Number.isNaN(start) ? null : Math.round((end - start) / DAY);
  const empty = { percent, remainingMinor, daysLeft, months: null, perMonthMinor: null, perWeekMinor: null };

  if (!target) return { ...empty, state: "empty" };
  if (!remainingMinor) return { ...empty, state: "reached" };
  if (daysLeft === null) return { ...empty, state: "open" };
  if (daysLeft < 0) return { ...empty, state: "overdue" };

  /* A few days more than six months are still six monthly collections, not seven. */
  const months = Math.max(1, Math.round(daysLeft / DAYS_PER_MONTH));
  const weeks = Math.max(1, Math.ceil(daysLeft / 7));
  return {
    ...empty,
    state: "open",
    months,
    /* Rounded up, so keeping to the pace really reaches the target. */
    perMonthMinor: Math.ceil(remainingMinor / months),
    perWeekMinor: Math.ceil(remainingMinor / weeks),
  };
}
