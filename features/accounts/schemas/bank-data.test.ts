import { describe, expect, it } from "vitest";
import {
  bankConsentSchema,
  bankTransactionReviewSchema,
} from "../actions/bank-data.validation";

describe("Open Banking request schemas", () => {
  it("requires an institution and rejects an off-origin callback URL", () => {
    expect(bankConsentSchema.safeParse({
      aspspName: "Sparkasse Berlin",
      country: "DE",
    }).success).toBe(true);
    expect(bankConsentSchema.safeParse({
      aspspName: "Sparkasse Berlin",
      country: "DE",
      redirectUrl: "https://evil.example/callback",
    }).success).toBe(false);
  });

  it("accepts only explicit import review decisions", () => {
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
