export type BankInstitution = {
  name: string;
  country: string;
  logoUrl: string | null;
  /** Longest consent the bank accepts, in seconds. */
  maxConsentValiditySeconds: number | null;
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

export type SessionAccountRef = {
  /** Address of the account inside one consent session. It changes with every new consent. */
  id: string;
  /** Identifies the same bank account across consent sessions. */
  stableId: string;
};

export type ProviderAccount = SessionAccountRef & {
  institutionName: string;
  name: string;
  ibanMasked: string | null;
  currency: string;
};

export type AuthorizedSession = {
  sessionId: string;
  consentExpiresAt: string | null;
  /** Account details are only delivered once, when the session is created. */
  accounts: ProviderAccount[];
};

export type ProviderBalance = {
  amountMinor: number;
  currency: string;
  updatedAt: string;
  balanceType: string;
};

export type ProviderTransaction = {
  /** Stays the same when the same booked transaction is fetched again. */
  externalId: string;
  amountMinor: number;
  currency: string;
  counterparty: string | null;
  description: string;
  bookedAt: string;
};

export type TransactionRange = { dateFrom?: string; dateTo?: string };

export interface OpenBankingProvider {
  listBanks(country: string): Promise<BankInstitution[]>;
  createConsent(input: ConsentRequest): Promise<ConsentResponse>;
  handleCallback(input: CallbackRequest): Promise<AuthorizedSession>;
  getSessionAccounts(sessionId: string): Promise<SessionAccountRef[]>;
  getBalances(accountId: string): Promise<ProviderBalance[]>;
  /** Booked transactions only. Pending ones have no stable identity yet. */
  getTransactions(accountId: string, range?: TransactionRange): Promise<ProviderTransaction[]>;
  revokeConsent(sessionId: string): Promise<void>;
}

/** Provider errors that mean the consent session no longer exists at the provider. */
export const SESSION_GONE_CODES: ReadonlySet<string> = new Set([
  "SESSION_DOES_NOT_EXIST",
  "CLOSED_SESSION",
  "EXPIRED_SESSION",
  "REVOKED_SESSION",
]);

export class OpenBankingProviderError extends Error {
  constructor(readonly code: string, readonly status?: number) {
    super(code);
    this.name = "OpenBankingProviderError";
  }
}
