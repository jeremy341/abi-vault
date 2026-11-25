import { describe, expect, it } from "vitest";
import { FakeProvider } from "./fake-provider";
import type { OpenBankingProvider } from "./types";

describe("Open Banking provider contract", () => {
  it("keeps the demo provider within the account-information interface", async () => {
    const provider: OpenBankingProvider = new FakeProvider();
    const banks = await provider.listBanks("DE");
    const consent = await provider.createConsent({
      aspspName: banks[0].name,
      country: "DE",
      redirectUrl: "https://abi-vault.test/api/accounts/callback",
      state: "state-token",
      validUntil: "2027-02-22T10:00:00.000Z",
    });
    const session = await provider.handleCallback({ code: "demo-code" });
    const accounts = await provider.getAccounts(session.sessionId);
    const balances = await provider.getBalances(session.sessionId, accounts[0].id);
    const transactions = await provider.getTransactions(session.sessionId, accounts[0].id);

    expect(consent.redirectUrl).toMatch(/^https:\/\//);
    expect(accounts[0].ibanMasked).toMatch(/•/);
    expect(balances[0].amountMinor).toBeTypeOf("number");
    expect(transactions[0].externalId).toBeTruthy();
    await expect(provider.revokeConsent(session.sessionId)).resolves.toBeUndefined();
  });
});
