import { describe, expect, it } from "vitest";
import { planGoal } from "./goal-plan";

const today = "2026-11-26";

describe("planGoal", () => {
  it("spreads what is missing over the months and weeks that are left", () => {
    const plan = planGoal({ targetMinor: 120_000, savedMinor: 30_000, deadline: "2027-05-26", today });
    expect(plan).toMatchObject({ state: "open", percent: 25, remainingMinor: 90_000, daysLeft: 181, months: 6, perMonthMinor: 15_000 });
    expect(plan.perWeekMinor! * Math.ceil(181 / 7)).toBeGreaterThanOrEqual(90_000);
  });

  it("does not stretch the pace over a month that is only a few days long", () => {
    expect(planGoal({ targetMinor: 88_000, savedMinor: 0, deadline: "2027-05-30", today })).toMatchObject({ daysLeft: 185, months: 6, perMonthMinor: 14_667 });
  });

  it("never shows 100 % while a cent is missing", () => {
    expect(planGoal({ targetMinor: 100_000, savedMinor: 99_999, deadline: "2027-01-01", today }).percent).toBe(99);
  });

  it("knows reached, overdue, due today and unfinished input", () => {
    expect(planGoal({ targetMinor: 500, savedMinor: 700, deadline: "2026-01-01", today })).toMatchObject({ state: "reached", percent: 100, remainingMinor: 0 });
    expect(planGoal({ targetMinor: 500, savedMinor: 0, deadline: "2026-11-25", today }).state).toBe("overdue");
    expect(planGoal({ targetMinor: 500, savedMinor: 0, deadline: today, today })).toMatchObject({ state: "open", daysLeft: 0, months: 1, perMonthMinor: 500 });
    expect(planGoal({ targetMinor: 0, savedMinor: 0, deadline: "", today }).state).toBe("empty");
    expect(planGoal({ targetMinor: 500, savedMinor: 0, deadline: "", today })).toMatchObject({ state: "open", perMonthMinor: null });
  });
});
