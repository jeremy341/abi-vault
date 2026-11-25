import "server-only";

import { createHash, sign } from "node:crypto";
import { accountDisplayName, applyCreditDebitIndicator, decimalToMinor, maskIban, redactSensitiveText } from "./normalization";
import {
  OpenBankingProviderError,
  type BankInstitution,
  type ConsentRequest,
  type OpenBankingProvider,
  type ProviderAccount,
  type ProviderBalance,
  type ProviderTransaction,
  type TransactionRange,
} from "./types";

type JsonRecord = Record<string, unknown>;

function record(value: unknown): JsonRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? value as JsonRecord : {};
}

function stringValue(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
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

export class EnableBankingProvider implements OpenBankingProvider {
  private baseUrl() {
    return (process.env.ENABLE_BANKING_BASE_URL || "https://api.enablebanking.com").replace(/\/+$/, "");
  }

  private async request(path: string, init: RequestInit = {}): Promise<unknown> {
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl()}${path}`, {
        ...init,
        headers: {
          accept: "application/json",
          authorization: `Bearer ${createEnableBankingJwt()}`,
          ...(init.body ? { "content-type": "application/json" } : {}),
          ...init.headers,
        },
        signal: init.signal ?? AbortSignal.timeout(15_000),
        cache: "no-store",
      });
    } catch (error) {
      if (error instanceof OpenBankingProviderError) throw error;
      throw new OpenBankingProviderError("ENABLE_BANKING_NETWORK_ERROR");
    }

    if (!response.ok) {
      throw new OpenBankingProviderError("ENABLE_BANKING_REQUEST_FAILED", response.status);
    }
    if (response.status === 204) return null;
    try {
      return await response.json();
    } catch {
      throw new OpenBankingProviderError("ENABLE_BANKING_INVALID_RESPONSE", response.status);
    }
  }

  async listBanks(country: string): Promise<BankInstitution[]> {
    const query = new URLSearchParams({ country: country.toUpperCase() });
    const response = record(await this.request(`/aspsps?${query.toString()}`));
    const banks = Array.isArray(response.aspsps) ? response.aspsps : [];
    return banks.flatMap((item) => {
      const bank = record(item);
      const name = stringValue(bank.name);
      const bankCountry = stringValue(bank.country).toUpperCase();
      if (!name || !bankCountry) return [];
      return [{
        name,
        country: bankCountry,
        logoUrl: typeof bank.logo === "string" ? bank.logo : null,
        services: Array.isArray(bank.services)
          ? bank.services.filter((service): service is string => typeof service === "string")
          : [],
      }];
    });
  }

  async createConsent(input: ConsentRequest) {
    const response = record(await this.request("/auth", {
      method: "POST",
      body: JSON.stringify({
        access: { balances: true, transactions: true, validUntil: input.validUntil },
        aspsp: { name: input.aspspName, country: input.country.toUpperCase() },
        psuType: "PERSONAL",
        redirectUri: input.redirectUrl,
        state: input.state,
        language: "de",
      }),
    }));
    const redirectUrl = stringValue(response.authorizationUri, response.url);
    if (!redirectUrl || !redirectUrl.startsWith("https://")) {
      throw new OpenBankingProviderError("ENABLE_BANKING_INVALID_AUTHORIZATION_URL");
    }
    return { redirectUrl };
  }

  async handleCallback(input: { code: string }) {
    const response = record(await this.request("/sessions", {
      method: "POST",
      body: JSON.stringify({ code: input.code }),
    }));
    const sessionId = stringValue(response.sessionId);
    if (!sessionId) throw new OpenBankingProviderError("ENABLE_BANKING_SESSION_MISSING");
    const expires = stringValue(record(response.access).validUntil, response.validUntil, response.expiresAt);
    return { sessionId, consentExpiresAt: expires || null };
  }

  async getAccounts(sessionId: string): Promise<ProviderAccount[]> {
    const response = record(await this.request(`/sessions/${encodeURIComponent(sessionId)}`));
    if (response.status !== "AUTHORIZED") throw new OpenBankingProviderError("ENABLE_BANKING_SESSION_NOT_AUTHORIZED");
    const aspsp = record(response.aspsp);
    const institutionName = stringValue(aspsp.name) || "Bankkonto";
    const rows = Array.isArray(response.accounts) ? response.accounts : [];
    return rows.flatMap((value) => {
      const account = record(value);
      const id = stringValue(account.accountId, account.uid);
      if (!id) return [];
      const identifications = Array.isArray(account.identifications) ? account.identifications : [];
      const iban = identifications
        .map(record)
        .find((identification) => stringValue(identification.schemeName).toUpperCase() === "IBAN")
        ?.identification;
      const balanceCurrency = stringValue(account.currency).toUpperCase();
      return [{
        id,
        institutionName,
        name: accountDisplayName(account),
        ibanMasked: maskIban(iban),
        currency: /^[A-Z]{3}$/.test(balanceCurrency) ? balanceCurrency : "EUR",
      }];
    });
  }

  async getBalances(_sessionId: string, accountId: string): Promise<ProviderBalance[]> {
    const response = record(await this.request(`/accounts/${encodeURIComponent(accountId)}/balances`));
    const rows = Array.isArray(response.balances) ? response.balances : [];
    return rows.flatMap((value) => {
      const balance = record(value);
      const amount = record(balance.balanceAmount ?? balance.balance_amount);
      const rawAmount = stringValue(amount.amount);
      if (!rawAmount) return [];
      try {
        const baseAmount = decimalToMinor(rawAmount);
        return [{
          amountMinor: applyCreditDebitIndicator(baseAmount, balance.creditDebitIndicator ?? balance.credit_debit_indicator),
          currency: stringValue(amount.currency).toUpperCase() || "EUR",
          updatedAt: stringValue(balance.referenceDate, balance.reference_date) || new Date().toISOString(),
          balanceType: stringValue(balance.balanceType, balance.balance_type) || "UNKNOWN",
        }];
      } catch {
        return [];
      }
    });
  }

  async getTransactions(_sessionId: string, accountId: string, range?: TransactionRange): Promise<ProviderTransaction[]> {
    const transactions: ProviderTransaction[] = [];
    let continuationKey: string | undefined;
    for (let page = 0; page < 10; page += 1) {
      const query = new URLSearchParams();
      if (range?.dateFrom) query.set("dateFrom", range.dateFrom);
      if (range?.dateTo) query.set("dateTo", range.dateTo);
      if (continuationKey) query.set("continuationKey", continuationKey);
      const suffix = query.size ? `?${query.toString()}` : "";
      const response = record(await this.request(`/accounts/${encodeURIComponent(accountId)}/transactions${suffix}`));
      const rows = Array.isArray(response.transactions) ? response.transactions : [];
      for (const value of rows) {
        const transaction = record(value);
        const amount = record(transaction.transactionAmount ?? transaction.transaction_amount ?? transaction.amount);
        const rawAmount = stringValue(amount.amount, transaction.amount);
        if (!rawAmount) continue;
        const bookedAt = stringValue(
          transaction.bookingDate,
          transaction.bookingDateTime,
          transaction.booking_date,
          transaction.booking_date_time,
          transaction.valueDate,
          transaction.value_date,
        ).slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(bookedAt)) continue;
        let amountMinor: number;
        try {
          amountMinor = applyCreditDebitIndicator(decimalToMinor(rawAmount), transaction.creditDebitIndicator ?? transaction.credit_debit_indicator);
        } catch {
          continue;
        }
        const remittance = transaction.remittanceInformationUnstructuredArray ?? transaction.remittance_information_unstructured_array;
        const description = redactSensitiveText(
          stringValue(transaction.transactionInformation, transaction.transaction_information, transaction.remittanceInformationUnstructured, transaction.remittance_information_unstructured)
            || (Array.isArray(remittance) ? remittance.filter((part) => typeof part === "string").join(" ") : "Bankumsatz"),
          500,
        ) || "Bankumsatz";
        const counterparty = redactSensitiveText(
          stringValue(record(transaction.creditor).name, record(transaction.debtor).name, transaction.counterparty),
          120,
        ) || null;
        const providerId = stringValue(transaction.transactionId, transaction.entryReference, transaction.transactionIdentification, transaction.transaction_id);
        const externalId = providerId || createHash("sha256").update(JSON.stringify({ bookedAt, amountMinor, description, counterparty })).digest("hex");
        transactions.push({ externalId, amountMinor, counterparty, description, bookedAt });
      }
      continuationKey = stringValue(response.continuationKey, response.continuation_key) || undefined;
      if (!continuationKey || rows.length === 0) break;
    }
    return transactions;
  }

  async revokeConsent(sessionId: string) {
    await this.request(`/sessions/${encodeURIComponent(sessionId)}`, { method: "DELETE" });
  }
}
