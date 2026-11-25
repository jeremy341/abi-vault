import { NextResponse } from "next/server";
import { bankCallbackSchema } from "@/features/accounts/actions/bank-data.validation";
import { encryptSecret } from "@/lib/security/encryption";
import { getOpenBankingProvider, isBankDataEnabled } from "@/lib/open-banking/provider";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { appUrl, bankErrorCode } from "../_shared";
import { isValidConsentState, hashConsentValue } from "../callback-state";
import { syncBankConnection } from "../_sync";

export const dynamic = "force-dynamic";

function resultRedirect(outcome: "connected" | "failed", syncFailed = false) {
  let target: URL;
  try {
    target = appUrl("/dashboard/connections");
  } catch {
    return NextResponse.json({ error: "APP_URL_NOT_CONFIGURED" }, { status: 500 });
  }
  target.searchParams.set(outcome === "connected" ? "bank_connected" : "bank_error", "1");
  if (syncFailed) target.searchParams.set("bank_sync", "failed");
  return NextResponse.redirect(target, 303);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const state = url.searchParams.get("state") ?? "";
  const code = url.searchParams.get("code") ?? "";
  if (!isBankDataEnabled()) return resultRedirect("failed");
  if (state.length !== 87) return resultRedirect("failed");

  const stateHash = hashConsentValue(state);
  const admin = createSupabaseAdminClient();
  const { data: pending, error: pendingError } = await admin
    .from("bank_connections")
    .select("id, organization_id, created_by, pending_state_hash, pending_nonce_hash, pending_state_expires_at")
    .eq("provider", "enable_banking")
    .eq("pending_state_hash", stateHash)
    .maybeSingle();
  const expiresAt = pending?.pending_state_expires_at ? new Date(pending.pending_state_expires_at).getTime() : 0;
  if (pendingError || !pending || expiresAt <= Date.now()
    || !isValidConsentState(state, pending.pending_state_hash, pending.pending_nonce_hash)) {
    return resultRedirect("failed");
  }

  const { data: consumed, error: consumeError } = await admin
    .from("bank_connections")
    .update({
      pending_state_hash: null,
      pending_nonce_hash: null,
      pending_state_expires_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", pending.id)
    .eq("organization_id", pending.organization_id)
    .eq("pending_state_hash", stateHash)
    .gt("pending_state_expires_at", new Date().toISOString())
    .select("id, organization_id, created_by, institution_name")
    .maybeSingle();
  if (consumeError || !consumed) return resultRedirect("failed");

  const providerError = url.searchParams.get("error");
  const parsed = bankCallbackSchema.safeParse({ code, state });
  if (providerError || !parsed.success) {
    await admin.from("bank_connections").update({
      status: "failed",
      last_error_code: providerError ? "CONSENT_DENIED" : "INVALID_CALLBACK",
      updated_at: new Date().toISOString(),
    }).eq("id", consumed.id).eq("organization_id", consumed.organization_id);
    return resultRedirect("failed");
  }

  try {
    const authorized = await getOpenBankingProvider().handleCallback({ code: parsed.data.code });
    const consentExpiresAt = authorized.consentExpiresAt
      && !Number.isNaN(new Date(authorized.consentExpiresAt).getTime())
      ? new Date(authorized.consentExpiresAt).toISOString()
      : null;
    const { error: updateError } = await admin.from("bank_connections").update({
      status: "active",
      session_id_encrypted: encryptSecret(authorized.sessionId),
      consent_expires_at: consentExpiresAt,
      last_error_code: null,
      last_error_message: null,
      updated_at: new Date().toISOString(),
    }).eq("id", consumed.id).eq("organization_id", consumed.organization_id);
    if (updateError) throw updateError;

    const sync = await syncBankConnection({
      supabase: admin,
      connectionId: consumed.id,
      organizationId: consumed.organization_id,
      initiatedBy: consumed.created_by,
      trigger: "consent",
    });
    return resultRedirect("connected", !sync.ok);
  } catch (error) {
    await admin.from("bank_connections").update({
      status: "failed",
      session_id_encrypted: null,
      last_error_code: bankErrorCode(error),
      last_error_message: null,
      updated_at: new Date().toISOString(),
    }).eq("id", consumed.id).eq("organization_id", consumed.organization_id);
    return resultRedirect("failed");
  }
}
