/*
 * Plain calendar arithmetic for the date field. Days are "yyyy-mm-dd" strings throughout, so a
 * time zone can never move a booking to the day before.
 */

export type CalendarDay = { iso: string; day: number; inMonth: boolean };

export const WEEKDAYS = [
  ["Mo", "Montag"],
  ["Di", "Dienstag"],
  ["Mi", "Mittwoch"],
  ["Do", "Donnerstag"],
  ["Fr", "Freitag"],
  ["Sa", "Samstag"],
  ["So", "Sonntag"],
] as const;

const pad = (value: number) => String(value).padStart(2, "0");

export function toIso(year: number, monthIndex: number, day: number) {
  const date = new Date(Date.UTC(year, monthIndex, day));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** Year, zero-based month and day of a valid ISO day, otherwise null. */
export function parseIso(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]) - 1, Number(match[3])];
  return toIso(year, month, day) === value ? { year, month, day } : null;
}

export function todayIso(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function formatGermanDate(value: string) {
  const parts = parseIso(value);
  return parts ? `${pad(parts.day)}.${pad(parts.month + 1)}.${parts.year}` : "";
}

/** Reads what a person types: 5.3.2027, 05.03.27 or 05032027. Impossible days are rejected. */
export function parseGermanDate(text: string) {
  const input = text.trim();
  const match = /^(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{2}|\d{4})$/.exec(input) ?? /^(\d{2})(\d{2})(\d{4})$/.exec(input);
  if (!match) return null;
  const year = match[3].length === 2 ? 2000 + Number(match[3]) : Number(match[3]);
  const value = `${year}-${pad(Number(match[2]))}-${pad(Number(match[1]))}`;
  return parseIso(value) ? value : null;
}

/** The date that typed text stands for within the limits, or "" when it stands for none. */
export function typedDate(text: string, min?: string, max?: string) {
  const parsed = parseGermanDate(text);
  return parsed && (!min || parsed >= min) && (!max || parsed <= max) ? parsed : "";
}

/**
 * What the date field shows. Typed text stays on screen only while it still stands for the
 * current value; a date set from elsewhere (a quick-pick button, a reset) replaces it.
 */
export function dateFieldText(draft: string | null, value: string, min?: string, max?: string) {
  return draft !== null && typedDate(draft, min, max) === value ? draft : formatGermanDate(value);
}

export function addDays(value: string, days: number) {
  const parts = parseIso(value);
  return parts ? toIso(parts.year, parts.month, parts.day + days) : value;
}

/** Moves by whole months and stays inside the target month: 31 January + 1 is 28 or 29 February. */
export function addMonths(value: string, months: number) {
  const parts = parseIso(value);
  if (!parts) return value;
  const lastDay = new Date(Date.UTC(parts.year, parts.month + months + 1, 0)).getUTCDate();
  return toIso(parts.year, parts.month + months, Math.min(parts.day, lastDay));
}

/** Six weeks starting on a Monday, so the calendar never changes height. */
export function monthGrid(year: number, monthIndex: number): CalendarDay[][] {
  const offset = (new Date(Date.UTC(year, monthIndex, 1)).getUTCDay() + 6) % 7;
  return Array.from({ length: 6 }, (_, week) =>
    Array.from({ length: 7 }, (_, weekday) => {
      const iso = toIso(year, monthIndex, 1 - offset + week * 7 + weekday);
      const parts = parseIso(iso)!;
      return { iso, day: parts.day, inMonth: parts.month === (monthIndex + 12) % 12 };
    }),
  );
}

export function clampIso(value: string, min?: string, max?: string) {
  if (min && value < min) return min;
  if (max && value > max) return max;
  return value;
}
