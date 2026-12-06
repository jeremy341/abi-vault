import { describe, expect, it } from "vitest";
import { deadlineComparison, monthlyFromWeekly, whatIfMonthly } from "./what-if";

const base = { today: "2026-12-06", deadline: "2027-06-30" };

describe("whatIfMonthly", () => {
  it("divides what is missing by the monthly amount and rounds up to whole months", () => {
    const result = whatIfMonthly({ ...base, remainingMinor: 100_000, monthlyMinor: 30_000 });
    expect(result).toEqual({ months: 4, reachedOn: "2027-04-06", beforeDeadline: true, monthsFromDeadline: -2 });
  });

  it("is exact at the edge: one cent more needs one more month", () => {
    expect(whatIfMonthly({ ...base, remainingMinor: 90_000, monthlyMinor: 30_000 })?.months).toBe(3);
    expect(whatIfMonthly({ ...base, remainingMinor: 90_001, monthlyMinor: 30_000 })?.months).toBe(4);
  });

  it("says when the deadline is missed", () => {
    const result = whatIfMonthly({ ...base, remainingMinor: 100_000, monthlyMinor: 10_000 })!;
    expect(result).toMatchObject({ months: 10, reachedOn: "2027-10-06", beforeDeadline: false, monthsFromDeadline: 4 });
    expect(deadlineComparison(result)).toBe("Das ist etwa 4 Monate nach der Frist.");
  });

  it("stays inside the month at month ends", () => {
    expect(whatIfMonthly({ today: "2026-12-31", deadline: "2027-06-30", remainingMinor: 20_000, monthlyMinor: 10_000 })?.reachedOn).toBe("2027-02-28");
  });

  it("gives no answer for nothing missing, nothing coming in or a far-off end", () => {
    expect(whatIfMonthly({ ...base, remainingMinor: 0, monthlyMinor: 100 })).toBeNull();
    expect(whatIfMonthly({ ...base, remainingMinor: 100, monthlyMinor: 0 })).toBeNull();
    expect(whatIfMonthly({ ...base, remainingMinor: 100, monthlyMinor: 12.5 })).toBeNull();
    expect(whatIfMonthly({ ...base, remainingMinor: 1_000_000, monthlyMinor: 100 })).toBeNull();
    expect(whatIfMonthly({ today: "x", deadline: base.deadline, remainingMinor: 100, monthlyMinor: 10 })).toBeNull();
  });
});

describe("deadlineComparison", () => {
  const result = (monthsFromDeadline: number, beforeDeadline: boolean) => ({ months: 1, reachedOn: "2027-01-01", beforeDeadline, monthsFromDeadline });
  it("uses plain words", () => {
    expect(deadlineComparison(result(-1, true))).toBe("Das ist etwa 1 Monat vor der Frist.");
    expect(deadlineComparison(result(0, true))).toBe("Das reicht bis zur Frist.");
    expect(deadlineComparison(result(0, false))).toBe("Das ist knapp nach der Frist.");
    expect(deadlineComparison(result(2, false))).toBe("Das ist etwa 2 Monate nach der Frist.");
  });
});

describe("monthlyFromWeekly", () => {
  it("converts with 52 weeks over 12 months, rounded down", () => {
    expect(monthlyFromWeekly(3500)).toBe(15_166);
    expect(monthlyFromWeekly(0)).toBe(0);
  });
});
