import { describe, expect, it } from "vitest";
import {
  bankConsentSchema,
  bankTransactionReviewSchema,
} from "./bank-data.validation";

describe("bank data action validation", () => {
  it("accepts an institution and country without a caller-controlled redirect", () => {
    expect(bankConsentSchema.safeParse({
      aspspName: "Berliner Sparkasse",
      country: "DE",
    }).success).toBe(true);
    expect(bankConsentSchema.safeParse({
      aspspName: "Berliner Sparkasse",
      country: "DE",
      redirectUrl: "https://evil.example/callback",
    }).success).toBe(false);
  });

  it("accepts only explicit review decisions", () => {
    expect(bankTransactionReviewSchema.safeParse({
      transactionId: "7a77f5d4-c957-4bee-9288-c3054e451e2b",
      decision: "approve",
    }).success).toBe(true);
    expect(bankTransactionReviewSchema.safeParse({
      transactionId: "7a77f5d4-c957-4bee-9288-c3054e451e2b",
      decision: "post-automatically",
    }).success).toBe(false);
  });
});
