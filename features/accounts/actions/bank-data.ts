"use server";

import { decryptSecret } from "@/lib/security/encryption";
import { getOpenBankingProvider, isBankDataEnabled } from "@/lib/open-banking/provider";
import { AuthorizationError } from "@/lib/auth/session";
import { requirePermission } from "@/lib/auth/permissions-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  bankConnectionIdSchema,
  bankTransactionReviewSchema,
} from "./bank-data.validation";

async function managerContext() {
  if (!isBankDataEnabled()) return { ok: false as const, error: "BANK_DATA_DISABLED" };
  try {
    return { ok: true as const, context: await requirePermission("manageWallets") };
  } catch (error) {
    return {
      ok: false as const,
      error: error instanceof AuthorizationError ? "FORBIDDEN" : "UNAUTHENTICATED",
    };
  }
}

export async function disconnectBankConnection(input: unknown) {
  const parsed = bankConnectionIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_INPUT" };
  const access = await managerContext();
  if (!access.ok) return access;

  const supabase = await createSupabaseServerClient();
  const { data: connection, error: readError } = await supabase
    .from("bank_connections")
    .select("id, status, session_id_encrypted")
    .eq("id", parsed.data.connectionId)
    .eq("organization_id", access.context.organizationId)
    .eq("provider", "enable_banking")
    .maybeSingle();
  if (readError || !connection) return { ok: false as const, error: "CONNECTION_NOT_FOUND" };

  if (connection.session_id_encrypted) {
    try {
      await getOpenBankingProvider().revokeConsent(decryptSecret(connection.session_id_encrypted));
    } catch {
      return { ok: false as const, error: "REVOCATION_FAILED" };
    }
  }

  let updateQuery = supabase
    .from("bank_connections")
    .update({
      status: "disconnected",
      session_id_encrypted: null,
      pending_state_hash: null,
      pending_nonce_hash: null,
      pending_state_expires_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", connection.id)
    .eq("organization_id", access.context.organizationId)
    .eq("status", connection.status);
  updateQuery = connection.session_id_encrypted
    ? updateQuery.eq("session_id_encrypted", connection.session_id_encrypted)
    : updateQuery.is("session_id_encrypted", null);
  const { data: disconnected, error: updateError } = await updateQuery.select("id").maybeSingle();
  return updateError || !disconnected
    ? { ok: false as const, error: "DISCONNECT_FAILED" }
    : { ok: true as const, connectionId: connection.id };
}

export async function reviewBankTransaction(input: unknown) {
  const parsed = bankTransactionReviewSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_INPUT" };
  const access = await managerContext();
  if (!access.ok) return access;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("bank_transactions")
    .update({
      review_status: parsed.data.decision === "approve" ? "approved" : "dismissed",
      reviewed_by: access.context.clerkUserId,
      reviewed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.transactionId)
    .eq("organization_id", access.context.organizationId)
    .eq("review_status", "suggested")
    .select("id")
    .maybeSingle();

  if (error) return { ok: false as const, error: "REVIEW_FAILED" };
  if (!data) return { ok: false as const, error: "SUGGESTION_NOT_FOUND_OR_ALREADY_REVIEWED" };
  return { ok: true as const, transactionId: data.id, decision: parsed.data.decision };
}
