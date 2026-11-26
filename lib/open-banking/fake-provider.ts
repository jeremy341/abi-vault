import { applyCreditDebitIndicator, decimalToMinor } from "./normalization";
import type { BankInstitution, ConsentRequest, OpenBankingProvider, ProviderAccount, ProviderBalance, ProviderTransaction, TransactionRange } from "./types";

const institutions: BankInstitution[] = [
  { name: "Berliner Sparkasse", country: "DE", logoUrl: null, maxConsentValiditySeconds: 15_552_000 },
  { name: "Volksbank Berlin", country: "DE", logoUrl: null, maxConsentValiditySeconds: 15_552_000 },
  { name: "Commerzbank", country: "DE", logoUrl: null, maxConsentValiditySeconds: 7_776_000 },
];

const account: ProviderAccount = {
  id: "fake-account-berlin-001",
  stableId: "fake-account-identification-001",
  institutionName: institutions[0].name,
  name: "Abi-Konto",
  ibanMasked: "•••• •••• •••• 4821",
  currency: "EUR",
};

const balances: ProviderBalance[] = [{
  amountMinor: decimalToMinor("1248.50"),
  currency: "EUR",
  updatedAt: "2026-11-24T10:00:00.000Z",
  balanceType: "CLBD",
}];

const transactions: ProviderTransaction[] = [
  { externalId: "fake-tx-2026-11-24-001", amountMinor: applyCreditDebitIndicator(decimalToMinor("45.00"), "DBIT"), currency: "EUR", counterparty: "Buchhandlung am Markt", description: "Material für den Abschluss", bookedAt: "2026-11-24" },
  { externalId: "fake-tx-2026-11-22-001", amountMinor: applyCreditDebitIndicator(decimalToMinor("120.00"), "CRDT"), currency: "EUR", counterparty: "Abikasse Jahrgang 2027", description: "Beitrag Abschlussfeier", bookedAt: "2026-11-22" },
  { externalId: "fake-tx-2026-11-19-001", amountMinor: applyCreditDebitIndicator(decimalToMinor("18.75"), "DBIT"), currency: "EUR", counterparty: "Bäckerei Morgenrot", description: "Verpflegung Planungstreffen", bookedAt: "2026-11-19" },
];

export class FakeProvider implements OpenBankingProvider {
  async listBanks(country: string) {
    return institutions.filter((institution) => institution.country === country.toUpperCase());
  }

  async createConsent(input: ConsentRequest) {
    const redirect = new URL(input.redirectUrl);
    redirect.searchParams.set("code", "fake-authorization-code");
    redirect.searchParams.set("state", input.state);
    return { redirectUrl: redirect.toString() };
  }

  async handleCallback() {
    return {
      sessionId: "fake-session-berlin-001",
      consentExpiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
      accounts: [{ ...account }],
    };
  }

  async getSessionAccounts() { return [{ id: account.id, stableId: account.stableId }]; }
  async getBalances() { return balances.map((balance) => ({ ...balance })); }

  async getTransactions(_accountId: string, range?: TransactionRange) {
    return transactions
      .filter((transaction) => !range?.dateFrom || transaction.bookedAt >= range.dateFrom)
      .filter((transaction) => !range?.dateTo || transaction.bookedAt <= range.dateTo)
      .map((transaction) => ({ ...transaction }));
  }

  async revokeConsent() {}
}
