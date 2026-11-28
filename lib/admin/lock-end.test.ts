import { describe, expect, it } from "vitest";
import { describeLockEnd, timeLeft } from "./lock-end";

const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;

describe("lock end", () => {
  it("rounds the remaining time up in the largest sensible unit", () => {
    expect(timeLeft(-5)).toBe("in 1 Minute");
    expect(timeLeft(12 * minute + 1)).toBe("in 13 Minuten");
    expect(timeLeft(hour)).toBe("in 1 Stunde");
    expect(timeLeft(day - 1000)).toBe("in 24 Stunden");
    expect(timeLeft(47 * hour)).toBe("in 47 Stunden");
    expect(timeLeft(48 * hour)).toBe("in 2 Tagen");
    expect(timeLeft(7 * day - 1000)).toBe("in 7 Tagen");
  });

  it("shows German local time and adds the year only when it differs", () => {
    const now = new Date("2026-11-26T11:00:00Z");
    expect(describeLockEnd("2026-12-03T11:00:00Z", now)).toEqual({ day: "3. Dezember", detail: "Donnerstag um 12:00 Uhr", left: "in 7 Tagen" });
    /* 23:30 UTC on New Year's Eve is already next year in Germany. */
    expect(describeLockEnd("2026-12-31T23:30:00Z", now).day).toBe("1. Januar 2027");
  });
});
