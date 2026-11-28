import type { ProviderAccount } from "./types";

export function decimalToMinor(value: unknown) {
  if (typeof value !== "string" && typeof value !== "number") throw new Error("INVALID_PROVIDER_AMOUNT");
  const match = /^(-?)(\d+)(?:\.(\d{1,2})0*)?$/.exec(String(value).trim());
  if (!match) throw new Error("INVALID_PROVIDER_AMOUNT");
  const cents = Number(match[2]) * 100 + Number((match[3] ?? "").padEnd(2, "0") || "0");
  const result = match[1] === "-" ? -cents : cents;
  if (!Number.isSafeInteger(result)) throw new Error("PROVIDER_AMOUNT_OUT_OF_RANGE");
  return result;
}

export function applyCreditDebitIndicator(amountMinor: number, indicator: unknown) {
  if (indicator === "DBIT" || indicator === "debit") return -Math.abs(amountMinor);
  if (indicator === "CRDT" || indicator === "credit") return Math.abs(amountMinor);
  return amountMinor;
}

export function maskIban(value: unknown) {
  if (typeof value !== "string") return null;
  const compact = value.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]{2}[A-Z0-9]{13,32}$/.test(compact)) return null;
  return `•••• •••• •••• ${compact.slice(-4)}`;
}

export function redactSensitiveText(value: unknown, maxLength = 180) {
  if (typeof value !== "string") return "";
  return value
    /* An IBAN written in one piece, or printed in groups of four. Looser patterns swallow ordinary words. */
    /* "RF…" is a payment reference with the same shape; RF is not a country code. */
    .replace(/\b(?!RF)[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/gi, "IBAN verborgen")
    .replace(/\b(?!RF)[A-Z]{2}\d{2}(?:[ -](?=[A-Z]{0,3}\d)[A-Z0-9]{4}){2,7}(?:[ -]\d{1,3}\b)?/gi, "IBAN verborgen")
    .replace(/\b(?:\d[ -]*?){13,19}\b/g, "Kartennummer verborgen")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ").trim().slice(0, maxLength);
}

export function accountDisplayName(account: { product?: unknown; details?: unknown; cashAccountType?: unknown }) {
  for (const candidate of [account.product, account.details, account.cashAccountType]) {
    const name = redactSensitiveText(candidate, 80);
    if (name) return name;
  }
  return "Bankkonto";
}

export function normalizeAccount(input: ProviderAccount): ProviderAccount {
  return {
    ...input,
    name: redactSensitiveText(input.name, 80) || "Bankkonto",
    ibanMasked: input.ibanMasked ? maskIban(input.ibanMasked) : null,
    currency: /^[A-Z]{3}$/.test(input.currency) ? input.currency : "EUR",
  };
}
