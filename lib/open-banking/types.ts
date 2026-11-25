export type BankInstitution = {
  name: string;
  country: string;
  logoUrl: string | null;
  services: string[];
};

export type ConsentRequest = {
  aspspName: string;
  country: string;
  redirectUrl: string;
  state: string;
  validUntil: string;
};

export type ConsentResponse = { redirectUrl: string };
export type CallbackRequest = { code: string };
export type AuthorizedSession = { sessionId: string; consentExpiresAt: string | null };

export type ProviderAccount = {
  id: string;
  institutionName: string;
  name: string;
  ibanMasked: string | null;
  currency: string;
};

export type ProviderBalance = {
  amountMinor: number;
  currency: string;
  updatedAt: string;
  balanceType: string;
};

export type ProviderTransaction = {
  externalId: string;
  amountMinor: number;
  counterparty: string | null;
  description: string;
  bookedAt: string;
};

export type TransactionRange = { dateFrom?: string; dateTo?: string };

export interface OpenBankingProvider {
  listBanks(country: string): Promise<BankInstitution[]>;
  createConsent(input: ConsentRequest): Promise<ConsentResponse>;
  handleCallback(input: CallbackRequest): Promise<AuthorizedSession>;
  getAccounts(sessionId: string): Promise<ProviderAccount[]>;
  getBalances(sessionId: string, accountId: string): Promise<ProviderBalance[]>;
  getTransactions(sessionId: string, accountId: string, range?: TransactionRange): Promise<ProviderTransaction[]>;
  revokeConsent(sessionId: string): Promise<void>;
}

export class OpenBankingProviderError extends Error {
  constructor(readonly code: string, readonly status?: number) {
    super(code);
    this.name = "OpenBankingProviderError";
  }
}
