import { describe, expect, it } from "vitest";
import { estimateGoal, estimateMonth } from "./pace";

const today = "2026-12-05";
/* 30.000 cents in the 60 days since 06.10. */
const contributions = [
  { date: "2026-10-06", amountMinor: 10_000 },
  { date: "2026-11-01", amountMinor: 10_000 },
  { date: "2026-12-01", amountMinor: 10_000 },
];

describe("estimateGoal", () => {
  it("projects the average pace since the first allocated income", () => {
    const estimate = estimateGoal({ contributions, remainingMinor: 45_000, today, deadline: "2027-06-30" });
    expect(estimate).toEqual({ perWeekMinor: 3500, since: "2026-10-06", count: 3, reachedOn: "2027-03-05", beforeDeadline: true });
    expect(estimateMonth(estimate!)).toBe("März 2027");
  });

  it("says when that pace misses the deadline", () => {
    expect(estimateGoal({ contributions, remainingMinor: 45_000, today, deadline: "2027-01-31" })?.beforeDeadline).toBe(false);
  });

  it("stays silent with too little history", () => {
    expect(estimateGoal({ contributions: contributions.slice(0, 2), remainingMinor: 1000, today, deadline: "2027-01-31" })).toBeNull();
    expect(estimateGoal({ contributions: contributions.map((item) => ({ ...item, date: "2026-12-01" })), remainingMinor: 1000, today, deadline: "2027-01-31" })).toBeNull();
  });

  it("stays silent when nothing is missing or the end is years away", () => {
    expect(estimateGoal({ contributions, remainingMinor: 0, today, deadline: "2027-01-31" })).toBeNull();
    expect(estimateGoal({ contributions, remainingMinor: 10_000_000, today, deadline: "2027-01-31" })).toBeNull();
  });
});
