import { describe, expect, it } from "vitest";
import { buildStepsCalendar, calendarFilename, escapeIcsText, foldIcsLine, type CalendarStep } from "./ics";

const now = new Date("2026-12-06T10:30:00Z");
const step = (overrides: Partial<CalendarStep> = {}): CalendarStep => ({
  companyId: "11111111-1111-4111-8111-111111111111",
  companyName: "Bäckerei Müller",
  step: "Nachfassen",
  day: "2026-12-10",
  ownerName: "Mia",
  statusLabel: "Im Gespräch",
  ...overrides,
});

describe("escapeIcsText", () => {
  it("escapes the characters that would break a value", () => {
    expect(escapeIcsText("a;b,c\\d\ne")).toBe("a\\;b\\,c\\\\d\\ne");
  });
});

describe("foldIcsLine", () => {
  it("leaves short lines alone", () => {
    expect(foldIcsLine("SUMMARY:kurz")).toBe("SUMMARY:kurz");
  });

  it("folds at 75 bytes and never splits an umlaut", () => {
    const folded = foldIcsLine(`SUMMARY:${"ä".repeat(60)}`);
    const parts = folded.split("\r\n ");
    expect(parts.length).toBeGreaterThan(1);
    expect(new TextEncoder().encode(parts[0]).length).toBeLessThanOrEqual(75);
    for (const part of parts.slice(1)) expect(new TextEncoder().encode(` ${part}`).length).toBeLessThanOrEqual(75);
    expect(parts.join("")).toBe(`SUMMARY:${"ä".repeat(60)}`);
  });
});

describe("buildStepsCalendar", () => {
  it("writes an all-day entry that ends on the next day, with CRLF line ends", () => {
    const text = buildStepsCalendar([step()], now);
    expect(text.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(text.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(text).toContain("DTSTART;VALUE=DATE:20261210\r\n");
    expect(text).toContain("DTEND;VALUE=DATE:20261211\r\n");
    expect(text).toContain("DTSTAMP:20261206T103000Z\r\n");
    expect(text).toContain("SUMMARY:Nachfassen · Bäckerei Müller");
    expect(text).toContain("UID:sponsoring-11111111-1111-4111-8111-111111111111@abi-vault");
    expect(text).not.toMatch(/[^\r]\n/);
  });

  it("escapes separators in company names and keeps every physical line within 75 bytes", () => {
    const text = buildStepsCalendar([step({ companyName: "Müller; Söhne, Bau & Garten GmbH mit einem sehr langen Namen für den Test", step: "Anrufen\nund Angebot besprechen" })], now);
    const unfolded = text.replace(/\r\n /g, "");
    expect(unfolded).toContain("SUMMARY:Anrufen\\nund Angebot besprechen · Müller\\; Söhne\\, Bau & Garten GmbH");
    for (const line of text.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });

  it("keeps the same UID for the same company when the file is built again", () => {
    const first = buildStepsCalendar([step()], now);
    const second = buildStepsCalendar([step({ day: "2026-12-20" })], new Date("2026-12-07T08:00:00Z"));
    const uid = (text: string) => /UID:[^\r]+/.exec(text)?.[0];
    expect(uid(first)).toBe(uid(second));
  });

  it("rolls over month and year ends", () => {
    expect(buildStepsCalendar([step({ day: "2026-12-31" })], now)).toContain("DTEND;VALUE=DATE:20270101");
  });

  it("sorts by day, skips impossible days and keeps contact data out", () => {
    const text = buildStepsCalendar([
      step({ companyId: "b", companyName: "B", day: "2026-12-12" }),
      step({ companyId: "a", companyName: "A", day: "2026-12-09" }),
      step({ companyId: "x", companyName: "X", day: "2026-02-30" }),
    ], now);
    expect(text.indexOf("sponsoring-a@")).toBeLessThan(text.indexOf("sponsoring-b@"));
    expect(text).not.toContain("sponsoring-x@");
    expect(text).not.toMatch(/mailto|@firma|TEL:/i);
  });

  it("gives an empty file a valid frame", () => {
    expect(buildStepsCalendar([], now)).toBe("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Abi Vault//Sponsoring//DE\r\nCALSCALE:GREGORIAN\r\nMETHOD:PUBLISH\r\nX-WR-CALNAME:Abi Vault Sponsoring\r\nEND:VCALENDAR\r\n");
  });

  it("names the file after the day in Berlin", () => {
    expect(calendarFilename(new Date("2026-12-06T23:30:00Z"))).toBe("sponsoring-termine-2026-12-07.ics");
  });
});
