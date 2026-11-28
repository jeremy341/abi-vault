import { describe, expect, it } from "vitest";
import { sponsorPaymentIdempotencyKey, sponsorPaymentInputSchema } from "./ledger";

const validInput = {
  companyId: "3f2b8c1e-5d44-4a8e-9f0a-1b2c3d4e5f60",
  amount: "125,50",
  bookedAt: "2026-11-27",
  walletId: "00000000-0000-4000-8000-000000000002",
  categoryId: "00000000-0000-4000-8000-000000000003",
};

describe("sponsorPaymentInputSchema", () => {
  it("accepts a positive euro amount with valid booking choices", () => {
    expect(sponsorPaymentInputSchema.safeParse(validInput).success).toBe(true);
  });

  it("rejects zero, negative, malformed, and over-precise amounts", () => {
    for (const amount of ["0", "0,00", "-1", "abc", "1,234"]) {
      expect(sponsorPaymentInputSchema.safeParse({ ...validInput, amount }).success).toBe(false);
    }
  });

  it("rejects impossible dates and non-UUID booking references", () => {
    expect(sponsorPaymentInputSchema.safeParse({ ...validInput, bookedAt: "2026-02-30" }).success).toBe(false);
    expect(sponsorPaymentInputSchema.safeParse({ ...validInput, walletId: "cash" }).success).toBe(false);
    expect(sponsorPaymentInputSchema.safeParse({ ...validInput, categoryId: "income" }).success).toBe(false);
  });
});

describe("sponsorPaymentIdempotencyKey", () => {
  it("is stable for a company and unique across company ids", () => {
    const first = sponsorPaymentIdempotencyKey(validInput.companyId);
    expect(first).toBe("sponsor-payment:3f2b8c1e-5d44-4a8e-9f0a-1b2c3d4e5f60");
    expect(sponsorPaymentIdempotencyKey(validInput.companyId)).toBe(first);
    expect(sponsorPaymentIdempotencyKey(validInput.companyId)).not.toBe(
      sponsorPaymentIdempotencyKey("00000000-0000-4000-8000-000000000004"),
    );
  });
});
