import { NextResponse } from "next/server";
import { bankConsentSchema } from "@/features/accounts/actions/bank-data.validation";
import { BANK_CONSENT_MAX_DAYS } from "@/features/accounts/consent";
import { getOpenBankingProvider } from "@/lib/open-banking/provider";
import { redactSensitiveText } from "@/lib/open-banking/normalization";
import {
  appUrl,
  bankErrorCode,
  isSameOriginRequest,
  requireBankDataAccess,
} from "../_shared";
import { createConsentState, hashConsentValue } from "../callback-state";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "INVALID_ORIGIN" }, { status: 403 });
  const access = await requireBankDataAccess();
  if (!access.ok) return access.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });
  }
  const parsed = bankConsentSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });

  const provider = getOpenBankingProvider();
  let maxValiditySeconds = BANK_CONSENT_MAX_DAYS * 24 * 60 * 60;
  try {
    const bank = (await provider.listBanks(parsed.data.country)).find((item) => item.name === parsed.data.aspspName);
    if (!bank) return NextResponse.json({ error: "BANK_NOT_AVAILABLE" }, { status: 400 });
    /* A minute of margin, because the limit is measured from when the request arrives. */
    if (bank.maxConsentValiditySeconds) {
      maxValiditySeconds = Math.min(maxValiditySeconds, bank.maxConsentValiditySeconds - 60);
    }
  } catch (error) {
    return NextResponse.json({ error: "CONSENT_CREATE_FAILED", code: bankErrorCode(error) }, { status: 502 });
  }

  const now = new Date();
  const state = createConsentState();
  const stateHash = hashConsentValue(state.value);
  const nonceHash = hashConsentValue(state.nonce);
  const expiresAt = new Date(now.getTime() + 15 * 60 * 1000).toISOString();
  const { data: connection, error: insertError } = await access.supabase
    .from("bank_connections")
    .insert({
      organization_id: access.context.organizationId,
      provider: "enable_banking",
      institution_name: redactSensitiveText(parsed.data.aspspName, 120),
      status: "pending",
      created_by: access.context.clerkUserId,
      consented_by: access.context.clerkUserId,
      consented_at: now.toISOString(),
      consent_text_version: parsed.data.consentVersion,
      pending_state_hash: stateHash,
      pending_nonce_hash: nonceHash,
      pending_state_expires_at: expiresAt,
    })
    .select("id")
    .single();
  if (insertError || !connection) return NextResponse.json({ error: "CONNECTION_CREATE_FAILED" }, { status: 500 });

  try {
    const redirectUrl = appUrl("/api/accounts/callback").toString();
    const consent = await provider.createConsent({
      aspspName: parsed.data.aspspName,
      country: parsed.data.country,
      redirectUrl,
      state: state.value,
      validUntil: new Date(now.getTime() + maxValiditySeconds * 1000).toISOString(),
    });
    const providerRedirect = new URL(consent.redirectUrl);
    const appOrigin = new URL(redirectUrl).origin;
    const localFakeRedirect = process.env.NODE_ENV !== "production"
      && providerRedirect.origin === appOrigin
      && providerRedirect.protocol === new URL(redirectUrl).protocol;
    if (!providerRedirect.hostname || providerRedirect.username || providerRedirect.password
      || (providerRedirect.protocol !== "https:" && !localFakeRedirect)) {
      throw new Error("INVALID_PROVIDER_REDIRECT");
    }
    if (providerRedirect.protocol === "https:" && providerRedirect.origin === "null") {
      throw new Error("INVALID_PROVIDER_REDIRECT");
    }
    return NextResponse.json({ redirectUrl: providerRedirect.toString() }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const errorCode = bankErrorCode(error);
    await access.supabase.from("bank_connections").update({
      status: "failed",
      pending_state_hash: null,
      pending_nonce_hash: null,
      pending_state_expires_at: null,
      last_error_code: errorCode,
      updated_at: new Date().toISOString(),
    }).eq("id", connection.id).eq("organization_id", access.context.organizationId);
    return NextResponse.json({ error: "CONSENT_CREATE_FAILED", code: errorCode }, { status: 502 });
  }
}
