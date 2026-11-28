import "server-only";

import { createHash, sign } from "node:crypto";
import { accountDisplayName, applyCreditDebitIndicator, decimalToMinor, maskIban, redactSensitiveText } from "./normalization";
import {
  OpenBankingProviderError,
  SESSION_GONE_CODES,
  type AuthorizedSession,
  type BankInstitution,
  type ConsentRequest,
  type OpenBankingProvider,
  type ProviderAccount,
  type ProviderBalance,
  type ProviderTransaction,
  type SessionAccountRef,
  type TransactionRange,
} from "./types";

/* API reference: https://enablebanking.com/docs/api/reference/ */

type JsonRecord = Record<string, unknown>;

/* A personal login page at the bank. The free tier only covers private account holders. */
const PSU_TYPE = "personal";
const MAX_TRANSACTION_PAGES = 50;
/* Booked first, then intraday, then whatever the bank offers. */
const BALANCE_PRIORITY = ["CLBD", "ITBD", "XPCD", "ITAV", "CLAV", "OPBD"];
const SESSION_STATUS_CODES: Record<string, string> = {
  EXPIRED: "EXPIRED_SESSION",
  REVOKED: "REVOKED_SESSION",
  CLOSED: "CLOSED_SESSION",
};

function record(value: unknown): JsonRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? value as JsonRecord : {};
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function text(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function currencyCode(value: unknown) {
  const code = text(value).toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : "";
}

function base64UrlJson(value: unknown) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

export function createEnableBankingJwt(nowSeconds = Math.floor(Date.now() / 1000)) {
  const applicationId = process.env.ENABLE_BANKING_APP_ID;
  const pem = process.env.ENABLE_BANKING_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!applicationId || !pem) throw new OpenBankingProviderError("ENABLE_BANKING_NOT_CONFIGURED");

  const header = base64UrlJson({ typ: "JWT", alg: "RS256", kid: applicationId });
  const payload = base64UrlJson({
    iss: "enablebanking.com",
    aud: "api.enablebanking.com",
    iat: nowSeconds,
    exp: nowSeconds + 300,
  });
  const unsigned = `${header}.${payload}`;
  let signature: Buffer;
  try {
    signature = sign("RSA-SHA256", Buffer.from(unsigned), pem);
  } catch {
    throw new OpenBankingProviderError("ENABLE_BANKING_PRIVATE_KEY_INVALID");
  }
  return `${unsigned}.${signature.toString("base64url")}`;
}

function parseAccount(value: unknown, institutionName: string): ProviderAccount[] {
  const account = record(value);
  const id = text(account.uid);
  const stableId = text(account.identification_hash);
  /* Without a uid the bank does not let this session read the account. */
  if (!id || !stableId) return [];
  return [{
    id,
    stableId,
    institutionName,
    /* `name` is usually the account holder, so it is not used as a label. */
    name: accountDisplayName({ product: account.product, details: account.details }),
    ibanMasked: maskIban(record(account.account_id).iban),
    currency: currencyCode(account.currency) || "EUR",
  }];
}

type ParsedTransaction = Omit<ProviderTransaction, "externalId"> & { identity: string };

function parseTransaction(value: unknown): ParsedTransaction | null {
  const transaction = record(value);
  if (text(transaction.status) !== "BOOK") return null;

  const amount = record(transaction.transaction_amount);
  const currency = currencyCode(amount.currency);
  const indicator = text(transaction.credit_debit_indicator);
  const bookedAt = text(transaction.booking_date, transaction.value_date, transaction.transaction_date).slice(0, 10);
  /* A booked entry that cannot be read must fail the sync, not silently disappear. */
  if (!currency || (indicator !== "CRDT" && indicator !== "DBIT") || !/^\d{4}-\d{2}-\d{2}$/.test(bookedAt)) {
    throw new OpenBankingProviderError("ENABLE_BANKING_INVALID_TRANSACTION");
  }
  let amountMinor: number;
  try {
    amountMinor = applyCreditDebitIndicator(decimalToMinor(amount.amount), indicator);
  } catch {
    throw new OpenBankingProviderError("ENABLE_BANKING_INVALID_TRANSACTION");
  }
  if (amountMinor === 0) return null;

  const remittance = list(transaction.remittance_information)
    .filter((part): part is string => typeof part === "string" && Boolean(part.trim()))
    .join(" ");
  /* The other side of the payment: who received our money, or who sent it. */
  const otherParty = text(record(indicator === "DBIT" ? transaction.creditor : transaction.debtor).name);
  const description = redactSensitiveText(
    text(remittance, record(transaction.bank_transaction_code).description),
    500,
  ) || "Bankumsatz";

  /* `entry_reference` is stable across sessions. `transaction_id` is not, so it is never used. */
  const entryReference = text(transaction.entry_reference);
  const identity = entryReference
    ? `ref:${entryReference}`
    : `fp:${createHash("sha256").update(JSON.stringify([
      bookedAt,
      text(transaction.value_date),
      amountMinor,
      currency,
      otherParty,
      remittance,
      text(transaction.reference_number),
    ])).digest("hex")}`;

  return {
    identity,
    amountMinor,
    currency,
    counterparty: redactSensitiveText(otherParty, 120) || null,
    description,
    bookedAt,
  };
}

export class EnableBankingProvider implements OpenBankingProvider {
  private baseUrl() {
    return (process.env.ENABLE_BANKING_BASE_URL || "https://api.enablebanking.com").replace(/\/+$/, "");
  }

  private async request(path: string, init: RequestInit = {}): Promise<unknown> {
    const authorization = `Bearer ${createEnableBankingJwt()}`;
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl()}${path}`, {
        ...init,
        headers: {
          accept: "application/json",
          authorization,
          ...(init.body ? { "content-type": "application/json" } : {}),
          ...init.headers,
        },
        signal: init.signal ?? AbortSignal.timeout(30_000),
        cache: "no-store",
      });
    } catch {
      throw new OpenBankingProviderError("ENABLE_BANKING_NETWORK_ERROR");
    }

    if (!response.ok) {
      /* Only the machine-readable code is kept; messages and details may contain account data. */
      let code = "";
      try {
        code = text(record(await response.json()).error);
      } catch {
        code = "";
      }
      throw new OpenBankingProviderError(
        /^[A-Z0-9_]{1,80}$/.test(code) ? code : "ENABLE_BANKING_REQUEST_FAILED",
        response.status,
      );
    }
    if (response.status === 204) return null;
    try {
      return await response.json();
    } catch {
      throw new OpenBankingProviderError("ENABLE_BANKING_INVALID_RESPONSE", response.status);
    }
  }

  async listBanks(country: string): Promise<BankInstitution[]> {
    const query = new URLSearchParams({ country: country.toUpperCase(), psu_type: PSU_TYPE, service: "AIS" });
    const response = record(await this.request(`/aspsps?${query.toString()}`));
    return list(response.aspsps).flatMap((item) => {
      const bank = record(item);
      const name = text(bank.name);
      const bankCountry = text(bank.country).toUpperCase();
      if (!name || !bankCountry) return [];
      const maximum = bank.maximum_consent_validity;
      return [{
        name,
        country: bankCountry,
        logoUrl: text(bank.logo) || null,
        maxConsentValiditySeconds: typeof maximum === "number" && maximum > 0 ? maximum : null,
      }];
    });
  }

  async createConsent(input: ConsentRequest) {
    const response = record(await this.request("/auth", {
      method: "POST",
      body: JSON.stringify({
        access: { balances: true, transactions: true, valid_until: input.validUntil },
        aspsp: { name: input.aspspName, country: input.country.toUpperCase() },
        state: input.state,
        redirect_url: input.redirectUrl,
        psu_type: PSU_TYPE,
        language: "de",
      }),
    }));
    const redirectUrl = text(response.url);
    if (!redirectUrl.startsWith("https://")) {
      throw new OpenBankingProviderError("ENABLE_BANKING_INVALID_AUTHORIZATION_URL");
    }
    return { redirectUrl };
  }

  async handleCallback(input: { code: string }): Promise<AuthorizedSession> {
    const response = record(await this.request("/sessions", {
      method: "POST",
      body: JSON.stringify({ code: input.code }),
    }));
    const sessionId = text(response.session_id);
    if (!sessionId) throw new OpenBankingProviderError("ENABLE_BANKING_SESSION_MISSING");
    const institutionName = text(record(response.aspsp).name) || "Bankkonto";
    return {
      sessionId,
      consentExpiresAt: text(record(response.access).valid_until) || null,
      accounts: list(response.accounts).flatMap((value) => parseAccount(value, institutionName)),
    };
  }

  async getSessionAccounts(sessionId: string): Promise<SessionAccountRef[]> {
    const response = record(await this.request(`/sessions/${encodeURIComponent(sessionId)}`));
    const status = text(response.status);
    if (status !== "AUTHORIZED") {
      throw new OpenBankingProviderError(SESSION_STATUS_CODES[status] ?? "ENABLE_BANKING_SESSION_NOT_AUTHORIZED");
    }
    return list(response.accounts_data).flatMap((value) => {
      const account = record(value);
      const id = text(account.uid);
      const stableId = text(account.identification_hash);
      return id && stableId ? [{ id, stableId }] : [];
    });
  }

  async getBalances(accountId: string): Promise<ProviderBalance[]> {
    const response = record(await this.request(`/accounts/${encodeURIComponent(accountId)}/balances`));
    const balances = list(response.balances).flatMap((value) => {
      const balance = record(value);
      const amount = record(balance.balance_amount);
      const currency = currencyCode(amount.currency);
      if (!currency) return [];
      try {
        return [{
          amountMinor: decimalToMinor(amount.amount),
          currency,
          updatedAt: text(balance.last_change_date_time, balance.reference_date) || new Date().toISOString(),
          balanceType: text(balance.balance_type) || "OTHR",
        }];
      } catch {
        return [];
      }
    });
    const rank = (balance: ProviderBalance) => {
      const index = BALANCE_PRIORITY.indexOf(balance.balanceType);
      return index === -1 ? BALANCE_PRIORITY.length : index;
    };
    /* Best balance first. */
    return balances.sort((left, right) => rank(left) - rank(right));
  }

  async getTransactions(accountId: string, range?: TransactionRange): Promise<ProviderTransaction[]> {
    const parsed: ParsedTransaction[] = [];
    let continuationKey = "";
    for (let page = 0; ; page += 1) {
      if (page === MAX_TRANSACTION_PAGES) throw new OpenBankingProviderError("ENABLE_BANKING_TOO_MANY_PAGES");
      const query = new URLSearchParams();
      if (range?.dateFrom) query.set("date_from", range.dateFrom);
      if (range?.dateTo) query.set("date_to", range.dateTo);
      if (continuationKey) query.set("continuation_key", continuationKey);
      const suffix = query.size ? `?${query.toString()}` : "";
      const response = record(await this.request(`/accounts/${encodeURIComponent(accountId)}/transactions${suffix}`));
      for (const value of list(response.transactions)) {
        const transaction = parseTransaction(value);
        if (transaction) parsed.push(transaction);
      }
      /* A page can be empty and still be followed by more pages. */
      continuationKey = text(response.continuation_key);
      if (!continuationKey) break;
    }

    /* Two identical payments on one day are two payments, so repeats are numbered. */
    const seen = new Map<string, number>();
    return parsed.map(({ identity, ...transaction }) => {
      const occurrence = (seen.get(identity) ?? 0) + 1;
      seen.set(identity, occurrence);
      return { ...transaction, externalId: occurrence === 1 ? identity : `${identity}#${occurrence}` };
    });
  }

  async revokeConsent(sessionId: string) {
    try {
      await this.request(`/sessions/${encodeURIComponent(sessionId)}`, { method: "DELETE" });
    } catch (error) {
      /* Already closed, expired or revoked at the bank: nothing left to revoke. */
      if (error instanceof OpenBankingProviderError && (error.status === 404 || SESSION_GONE_CODES.has(error.code))) return;
      throw error;
    }
  }
}
