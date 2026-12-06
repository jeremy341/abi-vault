import { dateKey } from "@/features/audit/filter";
import type { ChangeTopic } from "@/features/admin/change-sentence";

/* Quick filters of the change log, in plain words. Pure, so "Heute" and "Diese Woche" can be tested with a fixed `now`. */

export type LogWindow = "all" | "today" | "week" | "month";

export const WINDOW_LABEL: Record<LogWindow, string> = {
  all: "Alles",
  today: "Heute",
  week: "Diese Woche",
  month: "Dieser Monat",
};

const addDays = (key: string, days: number) => {
  const date = new Date(`${key}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

/** The first day (yyyy-mm-dd, Berlin) a window covers, or "" for no limit. A week starts on Monday. */
export function windowStart(window: LogWindow, now: Date) {
  const today = dateKey(now.toISOString());
  if (window === "all") return "";
  if (window === "today") return today;
  if (window === "month") return `${today.slice(0, 8)}01`;
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  return addDays(today, -((weekday + 6) % 7));
}

export type LogEntry = { at: string; topic: ChangeTopic; actor: string; text: string };

export type LogFilter = { window: LogWindow; topic: ChangeTopic | ""; person: string; query: string; from: string; to: string };

export const NO_FILTER: LogFilter = { window: "all", topic: "", person: "", query: "", from: "", to: "" };

export function filterLog<T extends LogEntry>(entries: ReadonlyArray<T>, filter: LogFilter, now: Date) {
  const start = windowStart(filter.window, now);
  const words = filter.query.toLocaleLowerCase("de-DE").split(/\s+/).filter(Boolean);
  return entries.filter((entry) => {
    const day = dateKey(entry.at);
    if (start && day < start) return false;
    if (filter.from && day < filter.from) return false;
    if (filter.to && day > filter.to) return false;
    if (filter.topic && entry.topic !== filter.topic) return false;
    if (filter.person && entry.actor !== filter.person) return false;
    if (!words.length) return true;
    const haystack = entry.text.toLocaleLowerCase("de-DE");
    return words.every((word) => haystack.includes(word));
  });
}

/** "Heute", "Gestern" or the weekday and date, for the heading of one day. */
export function dayHeading(day: string, now: Date) {
  const today = dateKey(now.toISOString());
  if (day === today) return "Heute";
  if (day === addDays(today, -1)) return "Gestern";
  const date = new Date(`${day}T00:00:00.000Z`);
  if (Number.isNaN(date.valueOf())) return "Ohne Datum";
  return new Intl.DateTimeFormat("de-DE", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: day.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric" }).format(date);
}
