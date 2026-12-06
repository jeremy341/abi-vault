import { describe, expect, it } from "vitest";
import { dayHeading, filterLog, NO_FILTER, windowStart, type LogEntry } from "./log-filter";

/* Wednesday 2026-12-09, 15:00 in Berlin. */
const now = new Date("2026-12-09T14:00:00Z");
const entry = (at: string, overrides: Partial<LogEntry> = {}): LogEntry => ({ at, topic: "buchungen", actor: "Anna", text: "Anna hat die Buchung „Druckkosten“ geändert", ...overrides });

describe("windowStart", () => {
  it("starts the week on Monday and the month on the 1st", () => {
    expect(windowStart("today", now)).toBe("2026-12-09");
    expect(windowStart("week", now)).toBe("2026-12-07");
    expect(windowStart("month", now)).toBe("2026-12-01");
    expect(windowStart("all", now)).toBe("");
  });

  it("a Sunday still belongs to the week that began on Monday", () => {
    expect(windowStart("week", new Date("2026-12-13T10:00:00Z"))).toBe("2026-12-07");
    expect(windowStart("week", new Date("2026-12-14T10:00:00Z"))).toBe("2026-12-14");
  });

  it("uses the Berlin day around midnight", () => {
    /* 23:30 UTC on the 8th is already the 9th in Berlin. */
    expect(windowStart("today", new Date("2026-12-08T23:30:00Z"))).toBe("2026-12-09");
  });
});

describe("filterLog", () => {
  const entries = [
    entry("2026-12-09T08:00:00Z"),
    entry("2026-12-07T08:00:00Z", { topic: "sperren", actor: "Ben", text: "Ben hat Chris bis 10.12.2026 gesperrt" }),
    entry("2026-12-02T08:00:00Z", { topic: "belege", text: "Anna hat den Beleg „bon.pdf“ hochgeladen" }),
  ];

  it("Heute and Diese Woche", () => {
    expect(filterLog(entries, { ...NO_FILTER, window: "today" }, now)).toHaveLength(1);
    expect(filterLog(entries, { ...NO_FILTER, window: "week" }, now)).toHaveLength(2);
    expect(filterLog(entries, { ...NO_FILTER, window: "month" }, now)).toHaveLength(3);
  });

  it("Nur Sperren, by person and by words", () => {
    expect(filterLog(entries, { ...NO_FILTER, topic: "sperren" }, now).map((item) => item.actor)).toEqual(["Ben"]);
    expect(filterLog(entries, { ...NO_FILTER, person: "Anna" }, now)).toHaveLength(2);
    expect(filterLog(entries, { ...NO_FILTER, query: "bon druck" }, now)).toHaveLength(0);
    expect(filterLog(entries, { ...NO_FILTER, query: "chris" }, now)).toHaveLength(1);
  });

  it("an exact date range still works", () => {
    expect(filterLog(entries, { ...NO_FILTER, from: "2026-12-02", to: "2026-12-07" }, now)).toHaveLength(2);
  });
});

describe("dayHeading", () => {
  it("says Heute and Gestern, otherwise the weekday", () => {
    expect(dayHeading("2026-12-09", now)).toBe("Heute");
    expect(dayHeading("2026-12-08", now)).toBe("Gestern");
    expect(dayHeading("2026-12-02", now)).toBe("Mittwoch, 2. Dezember");
    expect(dayHeading("2025-12-02", now)).toBe("Dienstag, 2. Dezember 2025");
  });
});
