/* Request and response shapes follow https://enablebanking.com/docs/api/reference/ */
import { generateKeyPairSync, verify } from "node:crypto";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { EnableBankingProvider } from "./enable-banking";
import { redactSensitiveText } from "./normalization";

vi.mock("server-only", () => ({}));

const keys = generateKeyPairSync("rsa", { modulusLength: 2048 });

beforeAll(() => {
  process.env.ENABLE_BANKING_APP_ID = "app-id-123";
  process.env.ENABLE_BANKING_PRIVATE_KEY = keys.privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  delete process.env.ENABLE_BANKING_BASE_URL;
});

afterEach(() => vi.unstubAllGlobals());

function respondWith(...replies: Array<{ status?: number; body: unknown }>) {
  const calls: Array<{ url: URL; method: string; body: unknown; authorization: string }> = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    const reply = replies[calls.length];
    if (!reply) throw new Error("unexpected request");
    calls.push({
      url: new URL(url),
      method: init.method ?? "GET",
      body: init.body ? JSON.parse(String(init.body)) : undefined,
      authorization: (init.headers as Record<string, string>).authorization,
    });
    return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200 });
  }));
  return calls;
}

const account = {
  account_id: { iban: "FI0455231152453547" },
  name: "Erika Mustermann",
  details: "string",
  usage: "PRIV",
  cash_account_type: "CACC",
  product: "Girokonto",
  currency: "EUR",
  uid: "07cc67f4-45d6-494b-adac-09b5cbc7e2b5",
  identification_hash: "stable-hash",
};

function booked(overrides: Record<string, unknown> = {}) {
  return {
    entry_reference: "5561990681",
    transaction_amount: { currency: "EUR", amount: "1.23" },
    creditor: { name: "Kreditor" },
    debtor: { name: "Debitor" },
    credit_debit_indicator: "CRDT",
    status: "BOOK",
    booking_date: "2020-01-03",
    value_date: "2020-01-02",
    remittance_information: ["RF07850352502356628678117", "Gift for Alex"],
    transaction_id: "changes-every-time",
    ...overrides,
  };
}

describe("EnableBankingProvider", () => {
  it("signs requests with the application key", async () => {
    const calls = respondWith({ body: { aspsps: [] } });
    await new EnableBankingProvider().listBanks("de");

    const [header, payload, signature] = calls[0].authorization.replace("Bearer ", "").split(".");
    expect(JSON.parse(Buffer.from(header, "base64url").toString())).toEqual({ typ: "JWT", alg: "RS256", kid: "app-id-123" });
    expect(verify("RSA-SHA256", Buffer.from(`${header}.${payload}`), keys.publicKey, Buffer.from(signature, "base64url"))).toBe(true);
  });

  it("lists banks, which carry no list of services", async () => {
    const calls = respondWith({ body: { aspsps: [{ name: "Nordea", country: "FI", logo: "https://enablebanking.com/brands/FI/Nordea/", maximum_consent_validity: 15552000, psu_types: ["personal"] }] } });

    await expect(new EnableBankingProvider().listBanks("fi")).resolves.toEqual([
      { name: "Nordea", country: "FI", logoUrl: "https://enablebanking.com/brands/FI/Nordea/", maxConsentValiditySeconds: 15552000 },
    ]);
    expect(calls[0].url.pathname).toBe("/aspsps");
    expect(Object.fromEntries(calls[0].url.searchParams)).toEqual({ country: "FI", psu_type: "personal", service: "AIS" });
  });

  it("starts a consent with the documented field names", async () => {
    const calls = respondWith({ body: { url: "https://auth.enablebanking.com/ais/start?sessionid=1", authorization_id: "1" } });

    await expect(new EnableBankingProvider().createConsent({
      aspspName: "Nordea",
      country: "fi",
      redirectUrl: "https://abi-vault.test/api/accounts/callback",
      state: "state-token",
      validUntil: "2027-02-22T10:00:00.000Z",
    })).resolves.toEqual({ redirectUrl: "https://auth.enablebanking.com/ais/start?sessionid=1" });

    expect(calls[0].method).toBe("POST");
    expect(calls[0].body).toEqual({
      access: { balances: true, transactions: true, valid_until: "2027-02-22T10:00:00.000Z" },
      aspsp: { name: "Nordea", country: "FI" },
      state: "state-token",
      redirect_url: "https://abi-vault.test/api/accounts/callback",
      psu_type: "personal",
      language: "de",
    });
  });

  it("reads the session and its accounts, with a masked IBAN and no holder name", async () => {
    respondWith({ body: {
      session_id: "session-1",
      accounts: [account, { ...account, uid: undefined, identification_hash: "no-access" }],
      aspsp: { name: "Nordea", country: "FI" },
      access: { valid_until: "2027-02-22T10:00:00+00:00" },
    } });

    await expect(new EnableBankingProvider().handleCallback({ code: "code" })).resolves.toEqual({
      sessionId: "session-1",
      consentExpiresAt: "2027-02-22T10:00:00+00:00",
      accounts: [{
        id: "07cc67f4-45d6-494b-adac-09b5cbc7e2b5",
        stableId: "stable-hash",
        institutionName: "Nordea",
        name: "Girokonto",
        ibanMasked: "•••• •••• •••• 3547",
        currency: "EUR",
      }],
    });
  });

  it("takes account ids of an existing session from accounts_data", async () => {
    respondWith({ body: {
      status: "AUTHORIZED",
      accounts: ["497f6eca-6276-4993-bfeb-53cbbbba6f08"],
      accounts_data: [{ uid: "497f6eca-6276-4993-bfeb-53cbbbba6f08", identification_hash: "stable-hash" }],
    } });

    await expect(new EnableBankingProvider().getSessionAccounts("session-1")).resolves.toEqual([
      { id: "497f6eca-6276-4993-bfeb-53cbbbba6f08", stableId: "stable-hash" },
    ]);
  });

  it("reports an expired session as such", async () => {
    respondWith({ body: { status: "EXPIRED", accounts_data: [] } });
    await expect(new EnableBankingProvider().getSessionAccounts("session-1")).rejects.toMatchObject({ code: "EXPIRED_SESSION" });
  });

  it("keeps only the error code of a failed request", async () => {
    respondWith({ status: 429, body: { error: "ASPSP_RATE_LIMIT_EXCEEDED", message: "DE89370400440532013000" } });
    await expect(new EnableBankingProvider().getBalances("a")).rejects.toMatchObject({ code: "ASPSP_RATE_LIMIT_EXCEEDED", message: "ASPSP_RATE_LIMIT_EXCEEDED" });
  });

  it("puts the booked balance first and keeps its sign", async () => {
    respondWith({ body: { balances: [
      { balance_amount: { currency: "EUR", amount: "99.00" }, balance_type: "CLAV" },
      { balance_amount: { currency: "EUR", amount: "-1.23" }, balance_type: "CLBD", reference_date: "2019-08-24" },
    ] } });

    const [first] = await new EnableBankingProvider().getBalances("a");
    expect(first).toEqual({ amountMinor: -123, currency: "EUR", updatedAt: "2019-08-24", balanceType: "CLBD" });
  });

  it("follows pages, including empty ones, and skips unbooked entries", async () => {
    const calls = respondWith(
      { body: { transactions: [booked(), booked({ entry_reference: "pending", status: "PDNG" })], continuation_key: "next" } },
      { body: { transactions: [], continuation_key: "last" } },
      { body: { transactions: [booked({ entry_reference: "2", credit_debit_indicator: "DBIT" })] } },
    );

    const result = await new EnableBankingProvider().getTransactions("a", { dateFrom: "2020-01-01", dateTo: "2020-02-01" });

    expect(calls.map((call) => call.url.searchParams.get("continuation_key"))).toEqual([null, "next", "last"]);
    expect(calls[0].url.searchParams.get("date_from")).toBe("2020-01-01");
    expect(calls[0].url.searchParams.get("date_to")).toBe("2020-02-01");
    expect(result).toEqual([
      { externalId: "ref:5561990681", amountMinor: 123, currency: "EUR", counterparty: "Debitor", description: "RF07850352502356628678117 Gift for Alex", bookedAt: "2020-01-03" },
      { externalId: "ref:2", amountMinor: -123, currency: "EUR", counterparty: "Kreditor", description: "RF07850352502356628678117 Gift for Alex", bookedAt: "2020-01-03" },
    ]);
  });

  it("keeps two identical payments apart, with ids that survive a new fetch", async () => {
    const twin = booked({ entry_reference: undefined, transaction_id: undefined });
    respondWith({ body: { transactions: [twin, twin] } }, { body: { transactions: [{ ...twin, transaction_id: "other" }, twin] } });
    const provider = new EnableBankingProvider();

    const first = (await provider.getTransactions("a")).map((item) => item.externalId);
    const second = (await provider.getTransactions("a")).map((item) => item.externalId);

    expect(new Set(first).size).toBe(2);
    expect(second).toEqual(first);
  });

  it("fails instead of silently dropping a booked entry it cannot read", async () => {
    respondWith({ body: { transactions: [booked({ credit_debit_indicator: undefined })] } });
    await expect(new EnableBankingProvider().getTransactions("a")).rejects.toMatchObject({ code: "ENABLE_BANKING_INVALID_TRANSACTION" });
  });

  it("treats an already closed session as revoked, and other failures as failures", async () => {
    const calls = respondWith(
      { status: 422, body: { error: "CLOSED_SESSION" } },
      { status: 404, body: {} },
      { status: 500, body: { error: "ASPSP_ERROR" } },
    );
    const provider = new EnableBankingProvider();

    await expect(provider.revokeConsent("session-1")).resolves.toBeUndefined();
    await expect(provider.revokeConsent("session-1")).resolves.toBeUndefined();
    await expect(provider.revokeConsent("session-1")).rejects.toMatchObject({ code: "ASPSP_ERROR" });
    expect(calls[0].method).toBe("DELETE");
  });
});

describe("redaction of bank text", () => {
  it("hides IBANs, written together or in groups", () => {
    expect(redactSensitiveText("an DE89370400440532013000 danke")).toBe("an IBAN verborgen danke");
    expect(redactSensitiveText("an DE89 3704 0044 0532 0130 00 danke")).toBe("an IBAN verborgen danke");
  });

  it("leaves ordinary purpose lines alone", () => {
    const purpose = "Ab26 Abiball Beitrag fuer Karten und Deko";
    expect(redactSensitiveText(purpose)).toBe(purpose);
  });
});
