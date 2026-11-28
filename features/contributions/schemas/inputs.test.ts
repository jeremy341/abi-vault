import { describe, expect, it } from "vitest";
import {
  addContributionDueSchema,
  archiveContributionPlanSchema,
  createContributionPlanSchema,
  reduceContributionDueSchema,
  recordContributionPaymentSchema,
  voidContributionPaymentSchema,
  waiveContributionDueSchema,
} from "./inputs";

describe("contribution inputs", () => {
  it("accepts a valid strict plan payload", () => {
    expect(createContributionPlanSchema.safeParse({
      title: "ZZF6 Klassenbeitrag",
      description: "",
      amountMinor: 2_500,
      dueOn: "2026-12-10",
      includeAll: true,
    }).success).toBe(true);
  });

  it("rejects extra plan fields, invalid dates, and nonpositive amounts", () => {
    expect(createContributionPlanSchema.safeParse({
      title: "ZZF6 Beitrag",
      amountMinor: 0,
      dueOn: "2026-02-29",
      includeAll: true,
      organizationId: "org_zzf6",
    }).success).toBe(false);
  });

  it("accepts a full or reasoned reduced due", () => {
    expect(addContributionDueSchema.safeParse({
      planId: "00000000-0000-4000-8000-000000000001",
      clerkUserId: "user_zzf6_student",
    }).success).toBe(true);
    expect(addContributionDueSchema.safeParse({
      planId: "00000000-0000-4000-8000-000000000001",
      clerkUserId: "user_zzf6_student",
      amountMinor: 1_000,
      waivedReason: "ZZF6 Ermäßigung",
    }).success).toBe(true);
    expect(addContributionDueSchema.safeParse({
      planId: "00000000-0000-4000-8000-000000000001",
      clerkUserId: "user_zzf6_student",
      amountMinor: -1,
    }).success).toBe(false);
  });

  it("accepts only a positive, dated payment with a supported method and UUID key", () => {
    const payment = {
      dueId: "00000000-0000-4000-8000-000000000001",
      amountMinor: 1_250,
      paidOn: "2026-11-27",
      method: "transfer",
      note: "ZZF6 Überweisung",
      idempotencyKey: "00000000-0000-4000-8000-000000000002",
    };
    expect(recordContributionPaymentSchema.safeParse(payment).success).toBe(true);
    expect(recordContributionPaymentSchema.safeParse({ ...payment, method: "card" }).success).toBe(false);
    expect(recordContributionPaymentSchema.safeParse({ ...payment, idempotencyKey: "same" }).success).toBe(false);
    expect(recordContributionPaymentSchema.safeParse({ ...payment, unexpected: true }).success).toBe(false);
  });

  it("requires a nonblank reason and a smaller nonnegative adjusted amount", () => {
    expect(voidContributionPaymentSchema.safeParse({ paymentId: "00000000-0000-4000-8000-000000000001", reason: "  " }).success).toBe(false);
    expect(waiveContributionDueSchema.safeParse({ dueId: "00000000-0000-4000-8000-000000000001", reason: "ZZF6 Erlassen" }).success).toBe(true);
    expect(reduceContributionDueSchema.safeParse({
      dueId: "00000000-0000-4000-8000-000000000001",
      amountMinor: 0,
      reason: "ZZF6 Erlassen",
    }).success).toBe(true);
    expect(archiveContributionPlanSchema.safeParse({ planId: "00000000-0000-4000-8000-000000000001" }).success).toBe(true);
  });
});
