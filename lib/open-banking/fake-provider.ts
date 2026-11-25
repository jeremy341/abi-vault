import { applyCreditDebitIndicator, decimalToMinor } from "./normalization";
import type { BankInstitution, ConsentRequest, OpenBankingProvider, ProviderAccount, ProviderBalance, ProviderTransaction, TransactionRange } from "./types";

const institutions: BankInstitution[] = [
  { name: "Berliner Sparkasse", country: "DE", logoUrl: null, services: ["AIS"] },
  { name: "Volksbank Berlin", country: "DE", logoUrl: null, services: ["AIS"] },
  { name: "Commerzbank", country: "DE", logoUrl: null, services: ["AIS"] },
];

const account: ProviderAccount = {
  id: "fake-account-berlin-001",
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
  { externalId: "fake-tx-2026-11-24-001", amountMinor: applyCreditDebitIndicator(decimalToMinor("45.00"), "DBIT"), counterparty: "Buchhandlung am Markt", description: "Material für den Abschluss", bookedAt: "2026-11-24" },
  { externalId: "fake-tx-2026-11-22-001", amountMinor: applyCreditDebitIndicator(decimalToMinor("120.00"), "CRDT"), counterparty: "Abikasse Jahrgang 2027", description: "Beitrag Abschlussfeier", bookedAt: "2026-11-22" },
  { externalId: "fake-tx-2026-11-19-001", amountMinor: applyCreditDebitIndicator(decimalToMinor("18.75"), "DBIT"), counterparty: "Bäckerei Morgenrot", description: "Verpflegung Planungstreffen", bookedAt: "2026-11-19" },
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
    return { sessionId: "fake-session-berlin-001", consentExpiresAt: "2027-02-22T10:00:00.000Z" };
  }

  async getAccounts() { return [{ ...account }]; }
  async getBalances() { return balances.map((balance) => ({ ...balance })); }

  async getTransactions(_sessionId: string, _accountId: string, range?: TransactionRange) {
    return transactions
      .filter((transaction) => !range?.dateFrom || transaction.bookedAt >= range.dateFrom)
      .filter((transaction) => !range?.dateTo || transaction.bookedAt <= range.dateTo)
      .map((transaction) => ({ ...transaction }));
  }

  async revokeConsent() {}
}
