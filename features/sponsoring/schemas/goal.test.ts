import { describe, expect, it } from "vitest";
import { sponsoringGoalSchema } from "./goal";

describe("sponsoringGoalSchema", () => {
  it("accepts a positive amount with an optional valid deadline", () => {
    expect(sponsoringGoalSchema.safeParse({ goalAmountMinor: 125_000 }).success).toBe(true);
    expect(sponsoringGoalSchema.safeParse({ goalAmountMinor: 125_000, goalDeadline: "2027-06-30" }).success).toBe(true);
  });

  it("allows clearing the amount and deadline together", () => {
    expect(sponsoringGoalSchema.safeParse({ goalAmountMinor: null, goalDeadline: null }).success).toBe(true);
    expect(sponsoringGoalSchema.safeParse({ goalAmountMinor: null }).success).toBe(true);
  });

  it("rejects zero, negative, fractional, and unsafe amounts", () => {
    for (const goalAmountMinor of [0, -1, 12.5, Number.MAX_SAFE_INTEGER + 1]) {
      expect(sponsoringGoalSchema.safeParse({ goalAmountMinor }).success).toBe(false);
    }
  });

  it("rejects invalid calendar dates and a deadline without an amount", () => {
    expect(sponsoringGoalSchema.safeParse({ goalAmountMinor: 100, goalDeadline: "2026-02-29" }).success).toBe(false);
    expect(sponsoringGoalSchema.safeParse({ goalAmountMinor: 100, goalDeadline: "2026-13-01" }).success).toBe(false);
    expect(sponsoringGoalSchema.safeParse({ goalAmountMinor: null, goalDeadline: "2027-06-30" }).success).toBe(false);
  });

  it("rejects fields outside the goal contract", () => {
    expect(sponsoringGoalSchema.safeParse({ goalAmountMinor: 100, archivedAt: "2026-01-01" }).success).toBe(false);
  });
});
