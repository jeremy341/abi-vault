/*
 * "Was wäre wenn?": when would a goal be reached if the same amount came in every month from
 * now on? Plain division of what is missing by what comes in. It is a what-if calculation,
 * not a forecast, and screens must say so. All amounts are whole cents, no decimals anywhere.
 */
import { addMonths, parseIso } from "@/lib/ui/calendar";

export type WhatIfResult = {
  /** Whole monthly payments until nothing is missing. */
  months: number;
  reachedOn: string;
  beforeDeadline: boolean;
  /** Whole calendar months between the deadline and the day it is reached; negative means earlier. */
  monthsFromDeadline: number;
};

/* Further out than this the answer would only look precise. */
const MAX_MONTHS = 120;

function monthIndex(iso: string) {
  const parts = parseIso(iso);
  return parts ? parts.year * 12 + parts.month : null;
}

export function whatIfMonthly({ remainingMinor, monthlyMinor, today, deadline }: {
  remainingMinor: number;
  monthlyMinor: number;
  today: string;
  deadline: string;
}): WhatIfResult | null {
  if (![remainingMinor, monthlyMinor].every(Number.isSafeInteger) || remainingMinor <= 0 || monthlyMinor <= 0) return null;
  if (!parseIso(today) || !parseIso(deadline)) return null;
  const months = Math.floor((remainingMinor + monthlyMinor - 1) / monthlyMinor);
  if (months > MAX_MONTHS) return null;
  const reachedOn = addMonths(today, months);
  return {
    months,
    reachedOn,
    beforeDeadline: reachedOn <= deadline,
    monthsFromDeadline: (monthIndex(reachedOn) ?? 0) - (monthIndex(deadline) ?? 0),
  };
}

/** The weekly pace as a monthly one (52 weeks over 12 months), rounded down so it never promises too much. */
export function monthlyFromWeekly(perWeekMinor: number) {
  return Math.floor((perWeekMinor * 52) / 12);
}

/** How the result compares with the deadline, in a few plain words. */
export function deadlineComparison(result: WhatIfResult) {
  const gap = Math.abs(result.monthsFromDeadline);
  const months = `${gap} ${gap === 1 ? "Monat" : "Monate"}`;
  if (result.beforeDeadline) return gap === 0 ? "Das reicht bis zur Frist." : `Das ist etwa ${months} vor der Frist.`;
  return gap === 0 ? "Das ist knapp nach der Frist." : `Das ist etwa ${months} nach der Frist.`;
}
