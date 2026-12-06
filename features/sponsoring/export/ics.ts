import { berlinDay } from "@/features/sponsoring/berlin";
import { addDays, parseIso } from "@/lib/ui/calendar";

/** One planned step of one company, as it goes into a calendar. */
export type CalendarStep = {
  companyId: string;
  companyName: string;
  step: string;
  /** "yyyy-mm-dd" */
  day: string;
  ownerName: string | null;
  statusLabel: string;
};

const encoder = new TextEncoder();

/** Text values: backslash, semicolon, comma and line breaks need an escape (RFC 5545, 3.3.11). */
export function escapeIcsText(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n|\r/g, "\\n");
}

/** Lines are cut at 75 bytes, never inside a character, and continued with a leading space. */
export function foldIcsLine(line: string) {
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = "";
  let size = 0;
  for (const character of line) {
    const width = encoder.encode(character).length;
    const limit = parts.length === 0 ? 75 : 74;
    if (size + width > limit) {
      parts.push(current);
      current = "";
      size = 0;
    }
    current += character;
    size += width;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

const compact = (day: string) => day.replaceAll("-", "");

function stamp(now: Date) {
  return now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

/**
 * A calendar file with one all-day entry per step. The entry id stays the same for a company, so
 * loading the file again updates the entry instead of adding a second one. Contact details of
 * the companies stay out of the file on purpose.
 */
export function buildStepsCalendar(steps: ReadonlyArray<CalendarStep>, now: Date = new Date()) {
  const dated = steps
    .filter((item) => parseIso(item.day) !== null)
    .sort((left, right) => left.day.localeCompare(right.day) || left.companyName.localeCompare(right.companyName, "de"));
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Abi Vault//Sponsoring//DE",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Abi Vault Sponsoring",
  ];
  for (const item of dated) {
    const what = item.step.trim() || "Nächster Schritt";
    const summary = `${what} · ${item.companyName}`;
    lines.push(
      "BEGIN:VEVENT",
      `UID:sponsoring-${item.companyId}@abi-vault`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART;VALUE=DATE:${compact(item.day)}`,
      `DTEND;VALUE=DATE:${compact(addDays(item.day, 1))}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(`Firma: ${item.companyName}\nStand: ${item.statusLabel}\nZuständig: ${item.ownerName ?? "Niemand"}`)}`,
      "TRANSP:TRANSPARENT",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeIcsText(summary)}`,
      "TRIGGER:PT9H",
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return `${lines.map(foldIcsLine).join("\r\n")}\r\n`;
}

export const calendarFilename = (now: Date = new Date()) => `sponsoring-termine-${berlinDay(now)}.ics`;
