import { describe, expect, it } from "vitest";
import { BANK_CONSENT_VERSION } from "../consent";
import { bankConsentSchema, bankSuggestionAcceptSchema } from "./bank-data.validation";

const id = "7a77f5d4-c957-4bee-9288-c3054e451e2b";

describe("bank data action validation", () => {
  it("starts a connection only with the current consent and no caller-controlled redirect", () => {
    const input = { aspspName: "Berliner Sparkasse", country: "DE", consentVersion: BANK_CONSENT_VERSION };
    expect(bankConsentSchema.safeParse(input).success).toBe(true);
    expect(bankConsentSchema.safeParse({ aspspName: input.aspspName, country: "DE" }).success).toBe(false);
    expect(bankConsentSchema.safeParse({ ...input, consentVersion: "older" }).success).toBe(false);
    expect(bankConsentSchema.safeParse({ ...input, redirectUrl: "https://evil.example/callback" }).success).toBe(false);
  });

  it("accepts a suggestion only with title, category, register and a real date", () => {
    const input = { transactionId: id, title: "Beitrag Abiball", categoryId: id, walletId: id, bookedAt: "2026-11-22" };
    expect(bankSuggestionAcceptSchema.safeParse(input).success).toBe(true);
    expect(bankSuggestionAcceptSchema.safeParse({ ...input, title: "   " }).success).toBe(false);
    expect(bankSuggestionAcceptSchema.safeParse({ ...input, bookedAt: "2026-02-30" }).success).toBe(false);
    expect(bankSuggestionAcceptSchema.safeParse({ ...input, amountMinor: 1 }).success).toBe(false);
  });
});
