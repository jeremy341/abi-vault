import { describe, expect, it } from "vitest";
import { alarmTrigger, buildIcs, escapeIcsText, foldIcsLine } from "./ics";

const now = new Date("2026-12-06T08:15:30Z");
const bytes = (text: string) => new TextEncoder().encode(text).length;

describe("escapeIcsText", () => {
  it("escapes the characters that have a meaning in a calendar file", () => {
    expect(escapeIcsText("a, b; c\\d\nzweite Zeile")).toBe("a\\, b\\; c\\\\d\\nzweite Zeile");
    expect(escapeIcsText("eins\r\nzwei\rdrei")).toBe("eins\\nzwei\\ndrei");
  });
});

describe("foldIcsLine", () => {
  it("keeps short lines and cuts long ones after 75 bytes without splitting a character", () => {
    expect(foldIcsLine("SUMMARY:kurz")).toBe("SUMMARY:kurz");
    const folded = foldIcsLine(`SUMMARY:${"Ä".repeat(80)}`);
    const lines = folded.split("\r\n");
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) expect(bytes(line)).toBeLessThanOrEqual(75);
    for (const line of lines.slice(1)) expect(line.startsWith(" ")).toBe(true);
    /* Unfolding gives the original line back, no character is cut in half. */
    expect(folded.replace(/\r\n /g, "")).toBe(`SUMMARY:${"Ä".repeat(80)}`);
  });
});

describe("alarmTrigger", () => {
  it("fires at 9 in the morning, whole days before a day that starts at midnight", () => {
    expect(alarmTrigger(0)).toBe("PT9H");
    expect(alarmTrigger(1)).toBe("-PT15H");
    expect(alarmTrigger(3)).toBe("-P2DT15H");
    expect(alarmTrigger(7)).toBe("-P6DT15H");
  });
});

describe("buildIcs", () => {
  const events = [
    { uid: "a@abi-vault", date: "2027-02-28", summary: "Beitrag fällig: Fahrt", description: "35,00 € pro Person.", alarmDaysBefore: 3 },
    { uid: "b@abi-vault", date: "2027-13-40", summary: "kaputt" },
  ];
  const text = buildIcs({ calendarName: "Abi Vault, Beiträge", events, now });

  it("writes all-day events with CRLF line ends and a stable id", () => {
    expect(text.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(text.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(text).not.toMatch(/[^\r]\n/);
    expect(text).toContain("UID:a@abi-vault");
    expect(text).toContain("DTSTAMP:20261206T081530Z");
    expect(text).toContain("DTSTART;VALUE=DATE:20270228");
    expect(text).toContain("DTEND;VALUE=DATE:20270301");
    expect(text).toContain("X-WR-CALNAME:Abi Vault\\, Beiträge");
    expect(text).toContain("TRIGGER:-P2DT15H");
  });

  it("leaves out an event whose day does not exist", () => {
    expect(text).not.toContain("b@abi-vault");
    expect(text).not.toContain("kaputt");
  });

  it("ends the last day of the year in the next year", () => {
    expect(buildIcs({ calendarName: "x", events: [{ uid: "c", date: "2026-12-31", summary: "s" }], now })).toContain("DTEND;VALUE=DATE:20270101");
  });

  it("never writes a line longer than 75 bytes and keeps the same id on a second run", () => {
    const long = { uid: "d@abi-vault", date: "2027-05-01", summary: "Ä".repeat(60), description: "Größe, Käse; Straße\nZeile zwei ".repeat(8) };
    const first = buildIcs({ calendarName: "x", events: [long], now });
    const later = buildIcs({ calendarName: "x", events: [long], now: new Date("2027-01-01T00:00:00Z") });
    for (const line of first.split("\r\n")) expect(bytes(line)).toBeLessThanOrEqual(75);
    expect(first.replace(/\r\n /g, "")).toContain(`SUMMARY:${"Ä".repeat(60)}`);
    expect(first.match(/UID:.*/)?.[0]).toBe(later.match(/UID:.*/)?.[0]);
  });
});
