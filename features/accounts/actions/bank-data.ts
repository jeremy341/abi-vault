"use server";

import { decryptSecret } from "@/lib/security/encryption";
import { getOpenBankingProvider, isBankDataEnabled } from "@/lib/open-banking/provider";
import { AuthorizationError } from "@/lib/auth/session";
import { requirePermission } from "@/lib/auth/permissions-server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  bankConnectionIdSchema,
  bankSuggestionAcceptSchema,
  bankSuggestionDismissSchema,
} from "./bank-data.validation";

/* Error names raised by accept_bank_suggestion and the booking function it calls. */
const ACCEPT_ERRORS = [
  "FORBIDDEN",
  "BANK_SUGGESTION_NOT_FOUND",
  "BANK_SUGGESTION_ALREADY_REVIEWED",
  "BANK_SUGGESTION_OUTDATED",
  "BANK_CURRENCY_UNSUPPORTED",
  "BANK_ENTRY_ALREADY_BOOKED",
  "BANK_PERIOD_MISSING",
  "PERIOD_NOT_OPEN",
  "CASH_WALLET_NOT_FOUND",
  "CATEGORY_NOT_FOUND",
  "CATEGORY_TYPE_MISMATCH",
] as const;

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

/**
 * Widerruf. Imports stop first, then the consent is ended at the provider, then the
 * stored connection is deleted together with its accounts and unaccepted bank data.
 */
export async function revokeBankConnection(input: unknown) {
  const parsed = bankConnectionIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_INPUT" };
  const access = await managerContext();
  if (!access.ok) return access;

  const supabase = await createSupabaseServerClient();
  const { data: connection, error: stopError } = await supabase
    .from("bank_connections")
    .update({
      status: "revoked",
      pending_state_hash: null,
      pending_nonce_hash: null,
      pending_state_expires_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.connectionId)
    .eq("organization_id", access.context.organizationId)
    .eq("provider", "enable_banking")
    .select("id, session_id_encrypted")
    .maybeSingle();
  if (stopError) return { ok: false as const, error: "DISCONNECT_FAILED" };
  if (!connection) return { ok: false as const, error: "CONNECTION_NOT_FOUND" };

  if (connection.session_id_encrypted) {
    try {
      await getOpenBankingProvider().revokeConsent(decryptSecret(connection.session_id_encrypted));
    } catch {
      /* The row is kept so the revocation can be sent again. */
      return { ok: false as const, error: "REVOCATION_FAILED" };
    }
  }

  /* Signed-in users may not delete bank rows, so this runs after the role check above. */
  const { error: deleteError } = await createSupabaseAdminClient()
    .from("bank_connections")
    .delete()
    .eq("id", connection.id)
    .eq("organization_id", access.context.organizationId)
    .eq("provider", "enable_banking");
  return deleteError
    ? { ok: false as const, error: "DISCONNECT_FAILED" }
    : { ok: true as const, connectionId: connection.id };
}

export async function acceptBankSuggestion(input: unknown) {
  const parsed = bankSuggestionAcceptSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_INPUT" };
  const access = await managerContext();
  if (!access.ok) return access;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("accept_bank_suggestion", {
    p_organization_id: access.context.organizationId,
    p_bank_transaction_id: parsed.data.transactionId,
    p_title: parsed.data.title,
    p_category_id: parsed.data.categoryId,
    p_wallet_id: parsed.data.walletId,
    p_booked_at: parsed.data.bookedAt,
  });
  if (error) {
    return { ok: false as const, error: ACCEPT_ERRORS.find((name) => error.message.includes(name)) ?? "ACCEPT_FAILED" };
  }
  return { ok: true as const, bookingId: String(data) };
}

export async function dismissBankSuggestion(input: unknown) {
  const parsed = bankSuggestionDismissSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_INPUT" };
  const access = await managerContext();
  if (!access.ok) return access;

  const supabase = await createSupabaseServerClient();
  const reviewedAt = new Date().toISOString();
  const { data, error } = await supabase
    .from("bank_transactions")
    .update({
      review_status: "dismissed",
      reviewed_by: access.context.clerkUserId,
      reviewed_at: reviewedAt,
      updated_at: reviewedAt,
    })
    .eq("id", parsed.data.transactionId)
    .eq("organization_id", access.context.organizationId)
    .eq("review_status", "suggested")
    .select("id")
    .maybeSingle();

  if (error) return { ok: false as const, error: "REVIEW_FAILED" };
  if (!data) return { ok: false as const, error: "BANK_SUGGESTION_ALREADY_REVIEWED" };
  return { ok: true as const, transactionId: data.id };
}
