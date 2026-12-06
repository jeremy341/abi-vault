/*
 * A calendar file (.ics) with all-day dates, which every phone calendar understands. The dates
 * are plain "yyyy-mm-dd" days, so no time zone can move one to the day before. Abi Vault only
 * hands the file over: it is a snapshot, nothing stays connected.
 */
import { addDays, parseIso } from "@/lib/ui/calendar";

export type CalendarEvent = {
  /** Stable, so loading the file again updates an event instead of doubling it. */
  uid: string;
  /** The day, yyyy-mm-dd. */
  date: string;
  summary: string;
  description?: string;
  /** A reminder this many whole days before, at 9 in the morning. */
  alarmDaysBefore?: number;
};

const CRLF = "\r\n";
const MAX_OCTETS = 75;
const encoder = new TextEncoder();

export function escapeIcsText(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

/** Lines are cut after 75 bytes, never inside a character; the next line starts with a space. */
export function foldIcsLine(line: string) {
  const parts: string[] = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const width = encoder.encode(char).length;
    const limit = parts.length === 0 ? MAX_OCTETS : MAX_OCTETS - 1;
    if (size + width > limit) {
      parts.push(current);
      current = "";
      size = 0;
    }
    current += char;
    size += width;
  }
  parts.push(current);
  return parts.join(`${CRLF} `);
}

const compactDay = (iso: string) => iso.replaceAll("-", "");

/** 20261206T081500Z */
function stampText(now: Date) {
  return `${now.toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`;
}

/** The alarm fires at 9:00, so for a day that starts at 0:00 it is "15 hours into the day before". */
export function alarmTrigger(daysBefore: number) {
  if (daysBefore <= 0) return "PT9H";
  return daysBefore === 1 ? "-PT15H" : `-P${daysBefore - 1}DT15H`;
}

function eventLines(event: CalendarEvent, stamp: string) {
  const end = addDays(event.date, 1);
  const lines = [
    "BEGIN:VEVENT",
    `UID:${event.uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${compactDay(event.date)}`,
    `DTEND;VALUE=DATE:${compactDay(end)}`,
    `SUMMARY:${escapeIcsText(event.summary)}`,
    ...(event.description ? [`DESCRIPTION:${escapeIcsText(event.description)}`] : []),
    "TRANSP:TRANSPARENT",
  ];
  if (event.alarmDaysBefore !== undefined && Number.isInteger(event.alarmDaysBefore) && event.alarmDaysBefore >= 0) {
    lines.push(
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeIcsText(event.summary)}`,
      `TRIGGER:${alarmTrigger(event.alarmDaysBefore)}`,
      "END:VALARM",
    );
  }
  lines.push("END:VEVENT");
  return lines;
}

/** Events without a valid day are left out; the rest keep their order. */
export function buildIcs({ calendarName, events, now }: { calendarName: string; events: ReadonlyArray<CalendarEvent>; now: Date }) {
  const stamp = stampText(now);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Abi Vault//Kalender//DE",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
    ...events.filter((event) => parseIso(event.date)).flatMap((event) => eventLines(event, stamp)),
    "END:VCALENDAR",
  ];
  return `${lines.map(foldIcsLine).join(CRLF)}${CRLF}`;
}

/** Hands a prepared calendar file to the browser. Browser only. */
export function downloadCalendar(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  /* Safari on iPad starts the download after the click returns. */
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
