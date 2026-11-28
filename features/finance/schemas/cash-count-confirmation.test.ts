import { describe, expect, it } from "vitest";
import { cashCountConfirmationSchema } from "./cash-count-confirmation";

const id = "00000000-0000-4000-8000-000000000001";

describe("cash count confirmation validation", () => {
  it("accepts a valid id and trims the optional note", () => {
    expect(cashCountConfirmationSchema.safeParse({ id, note: "  geprüft  " })).toEqual({
      success: true,
      data: { id, note: "geprüft" },
    });
  });

  it("accepts a confirmation without a note", () => {
    expect(cashCountConfirmationSchema.safeParse({ id })).toEqual({
      success: true,
      data: { id },
    });
  });

  it("rejects notes longer than 500 characters", () => {
    expect(cashCountConfirmationSchema.safeParse({ id, note: "x".repeat(501) }).success).toBe(false);
  });

  it("rejects an invalid id and unknown properties", () => {
    expect(cashCountConfirmationSchema.safeParse({ id: "not-a-uuid" }).success).toBe(false);
    expect(cashCountConfirmationSchema.safeParse({ id, approved: true }).success).toBe(false);
  });
});
