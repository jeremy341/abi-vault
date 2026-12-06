import { dateKey, dayLabel } from "./filter";

/* Quick filters for the Prüfung lists, and the date helpers they need.
   Nothing here reads the clock: the server page passes `today` (a Berlin day as yyyy-mm-dd) down,
   so the first render in the browser is the same as the markup the server sent. */

export type QuickChip = { key: string; label: string; hint?: string };

/** Keys the list handles itself. Every other chip key is a named check on the row (`row.findings`). */
export const QUICK_WEEK = "week";
export const QUICK_MINE = "mine";

type QuickRow = { date: string; person: string; findings?: ReadonlyArray<string> };

/** Today in Berlin as yyyy-mm-dd. Only the server page calls this with the real clock. */
export function berlinToday(now: Date = new Date()) {
  return dateKey(now.toISOString());
}

const toDay = (day: string) => new Date(`${day}T00:00:00.000Z`);
const fromDate = (date: Date) => date.toISOString().slice(0, 10);

/** Monday to Sunday of the week that contains `today`. */
export function weekBounds(today: string) {
  const date = toDay(today);
  if (Number.isNaN(date.valueOf())) return { from: "", to: "" };
  const sinceMonday = (date.getUTCDay() + 6) % 7;
  const monday = new Date(date);
  monday.setUTCDate(date.getUTCDate() - sinceMonday);
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  return { from: fromDate(monday), to: fromDate(sunday) };
}

/** Whole days from `from` to `to`; negative when `to` is earlier. */
export function daysBetween(from: string, to: string) {
  return Math.round((toDay(to).valueOf() - toDay(from).valueOf()) / 86_400_000);
}

/** "Heute", "Gestern" or the full date: what a day heading says. */
export function relativeDayLabel(day: string, today: string) {
  if (day && day === today) return "Heute";
  if (day && today && daysBetween(day, today) === 1) return "Gestern";
  return dayLabel(day);
}

/** "heute", "gestern", "vor 5 Tagen": a sentence part for how long ago a day was. */
export function daysAgoText(day: string, today: string) {
  const days = daysBetween(day, today);
  if (Number.isNaN(days)) return "";
  if (days <= 0) return "heute";
  if (days === 1) return "gestern";
  return `vor ${days} Tagen`;
}

/** Keeps the rows that match every chosen chip. Chips combine with "und". */
export function applyQuickFilters<T extends QuickRow>(
  rows: ReadonlyArray<T>,
  active: ReadonlyArray<string>,
  context: { today: string; viewer?: string },
) {
  if (!active.length) return rows;
  const week = weekBounds(context.today);
  return rows.filter((row) =>
    active.every((key) => {
      if (key === QUICK_WEEK) {
        const day = dateKey(row.date);
        return Boolean(week.from) && day >= week.from && day <= week.to;
      }
      if (key === QUICK_MINE) return Boolean(context.viewer) && row.person === context.viewer;
      return Boolean(row.findings?.includes(key));
    }),
  );
}
