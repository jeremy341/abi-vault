/*
 * When a goal might be reached, if money keeps coming in as it has so far. This is an estimate
 * and screens must call it one. It stays silent while there is too little history to say anything.
 */

export type PaceContribution = { date: string; amountMinor: number };

export type GoalEstimate = {
  /** Average per week since the first allocated income. */
  perWeekMinor: number;
  since: string;
  count: number;
  reachedOn: string;
  beforeDeadline: boolean;
};

const MIN_CONTRIBUTIONS = 3;
const MIN_DAYS = 28;
/* Further out than this the figure would only look precise. */
const MAX_DAYS = 3 * 365;
const DAY = 24 * 60 * 60 * 1000;

const dayNumber = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / DAY;

export function estimateGoal({ contributions, remainingMinor, today, deadline }: {
  contributions: ReadonlyArray<PaceContribution>;
  remainingMinor: number;
  today: string;
  deadline: string;
}): GoalEstimate | null {
  const now = dayNumber(today);
  const past = contributions
    .filter((item) => item.amountMinor > 0 && dayNumber(item.date) <= now)
    .sort((left, right) => left.date.localeCompare(right.date));
  if (remainingMinor <= 0 || past.length < MIN_CONTRIBUTIONS) return null;
  const since = past[0].date.slice(0, 10);
  const days = now - dayNumber(since);
  if (days < MIN_DAYS) return null;
  const total = past.reduce((sum, item) => sum + item.amountMinor, 0);
  const needed = Math.ceil((remainingMinor * days) / total);
  if (needed > MAX_DAYS) return null;
  const reachedOn = new Date((now + needed) * DAY).toISOString().slice(0, 10);
  return {
    perWeekMinor: Math.floor((total * 7) / days),
    since,
    count: past.length,
    reachedOn,
    beforeDeadline: reachedOn <= deadline,
  };
}

/** "März 2027": a month is as exact as such an estimate gets. */
export function estimateMonth(estimate: Pick<GoalEstimate, "reachedOn">) {
  return new Date(`${estimate.reachedOn}T12:00:00Z`).toLocaleDateString("de-DE", { month: "long", year: "numeric", timeZone: "UTC" });
}
