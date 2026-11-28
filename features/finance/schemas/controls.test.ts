import { describe, expect, it } from "vitest";
import { financeControlsSchema } from "./controls";

const base = {
  fourEyes: true,
  receiptRequiredAboveEuro: "25,00",
  cashCountConfirmAboveEuro: "50.50",
  receiptReminderDays: 7,
};

describe("finance controls validation", () => {
  it("converts euro thresholds to exact minor units", () => {
    expect(financeControlsSchema.parse(base)).toMatchObject({
      fourEyes: true,
      receiptRequiredAboveMinor: "2500",
      cashCountConfirmAboveMinor: "5050",
      receiptReminderDays: 7,
    });
  });

  it("accepts disabled thresholds as null", () => {
    expect(financeControlsSchema.parse({
      ...base,
      receiptRequiredAboveEuro: null,
      cashCountConfirmAboveEuro: null,
    })).toMatchObject({
      receiptRequiredAboveMinor: null,
      cashCountConfirmAboveMinor: null,
    });
  });

  it("rejects invalid euro precision and negative amounts", () => {
    expect(financeControlsSchema.safeParse({ ...base, receiptRequiredAboveEuro: "25,001" }).success).toBe(false);
    expect(financeControlsSchema.safeParse({ ...base, receiptRequiredAboveEuro: "-1,00" }).success).toBe(false);
  });

  it("rejects unknown fields and reminder days outside the supported range", () => {
    expect(financeControlsSchema.safeParse({ ...base, unrelated: true }).success).toBe(false);
    expect(financeControlsSchema.safeParse({ ...base, receiptReminderDays: 0 }).success).toBe(false);
    expect(financeControlsSchema.safeParse({ ...base, receiptReminderDays: 7.5 }).success).toBe(false);
  });
});
