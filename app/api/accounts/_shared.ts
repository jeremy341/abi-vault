import "server-only";

import { createHash, createHmac } from "node:crypto";
import { NextResponse } from "next/server";
import { AuthorizationError } from "@/lib/auth/session";
import { requirePermission } from "@/lib/auth/permissions-server";
import { isBankDataEnabled } from "@/lib/open-banking/provider";
import { OpenBankingProviderError } from "@/lib/open-banking/types";
import { redactSensitiveText, maskIban } from "@/lib/open-banking/normalization";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const ENABLE_BANKING_PROVIDER = "enable_banking";
export type BankDatabaseClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export async function requireBankDataAccess() {
  try {
    const context = await requirePermission("manageWallets");
    if (!isBankDataEnabled()) {
      return { ok: false as const, response: NextResponse.json({ error: "BANK_DATA_DISABLED" }, { status: 404 }) };
    }
    return { ok: true as const, context, supabase: await createSupabaseServerClient() };
  } catch (error) {
    const code = error instanceof AuthorizationError ? "FORBIDDEN" : "UNAUTHENTICATED";
    const status = code === "FORBIDDEN" ? 403 : 401;
    return { ok: false as const, response: NextResponse.json({ error: code }, { status }) };
  }
}

export function isSameOriginRequest(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    const configuredUrl = process.env.NEXT_PUBLIC_APP_URL;
    const expectedOrigin = configuredUrl
      ? new URL(configuredUrl).origin
      : new URL(request.url).origin;
    return new URL(origin).origin === expectedOrigin;
  } catch {
    return false;
  }
}

export function appUrl(path: string) {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!configuredUrl) throw new Error("APP_URL_NOT_CONFIGURED");
  const base = new URL(configuredUrl);
  if (process.env.NODE_ENV === "production" && base.protocol !== "https:") {
    throw new Error("APP_URL_MUST_USE_HTTPS");
  }
  return new URL(path, base.origin);
}

export function maskedIban(value: string | null | undefined) {
  if (typeof value !== "string") return null;
  if (/^•••• •••• •••• [A-Z0-9]{4}$/.test(value)) return value;
  return maskIban(value);
}

export function bankIndexKey(value: string) {
  const key = process.env.APP_ENCRYPTION_KEY;
  if (!key || !/^[0-9a-fA-F]{64}$/.test(key)) {
    throw new Error("APP_ENCRYPTION_KEY must be a 32-byte hex key");
  }
  const derivedKey = createHash("sha256").update(Buffer.from(key, "hex")).update("abi-vault-bank-index").digest();
  return createHmac("sha256", derivedKey).update(value).digest("hex");
}

export function bankErrorCode(error: unknown) {
  if (error instanceof OpenBankingProviderError && /^[A-Z0-9_]{1,80}$/.test(error.code)) return error.code;
  return "BANK_PROVIDER_REQUEST_FAILED";
}

export function safeBankText(value: string | null | undefined, maxLength: number) {
  return redactSensitiveText(value, maxLength);
}

export function jsonFailure(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}
