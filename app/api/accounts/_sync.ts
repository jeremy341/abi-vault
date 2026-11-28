import "server-only";

import { decryptSecret } from "@/lib/security/encryption";
import { getOpenBankingProvider } from "@/lib/open-banking/provider";
import { redactSensitiveText } from "@/lib/open-banking/normalization";
import { OpenBankingProviderError, SESSION_GONE_CODES } from "@/lib/open-banking/types";
import { bankErrorCode, bankIndexKey, type BankDatabaseClient } from "./_shared";

type SyncTrigger = "manual" | "cron" | "consent";

const HISTORY_DAYS = 90;
/* A run left "running" by a crashed request would otherwise block every later sync. */
const STALE_RUN_MS = 10 * 60 * 1000;
const KEY_BATCH = 100;

function balanceTimestamp(value: string, fallback: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? fallback : date.toISOString();
}

/** Closes suggestions whose bank entry was already accepted through an earlier connection. */
async function closeAlreadyBooked(
  supabase: BankDatabaseClient,
  organizationId: string,
  bankAccountId: string,
  bookingKeys: string[],
) {
  for (let start = 0; start < bookingKeys.length; start += KEY_BATCH) {
    const { data: bookings, error } = await supabase
      .from("transactions")
      .select("id, idempotency_key")
      .eq("organization_id", organizationId)
      .in("idempotency_key", bookingKeys.slice(start, start + KEY_BATCH));
    if (error) throw error;
    for (const booking of bookings ?? []) {
      const { error: closeError } = await supabase
        .from("bank_transactions")
        .update({ review_status: "approved", booking_transaction_id: booking.id })
        .eq("organization_id", organizationId)
        .eq("bank_account_id", bankAccountId)
        .eq("booking_key", booking.idempotency_key)
        .eq("review_status", "suggested");
      if (closeError) throw closeError;
    }
  }
}

export async function syncBankConnection(input: {
  supabase: BankDatabaseClient;
  connectionId: string;
  organizationId: string;
  initiatedBy: string | null;
  trigger: SyncTrigger;
}) {
  const { data: connection, error: connectionError } = await input.supabase
    .from("bank_connections")
    .select("id, organization_id, status, session_id_encrypted, consent_expires_at")
    .eq("id", input.connectionId)
    .eq("organization_id", input.organizationId)
    .eq("provider", "enable_banking")
    .maybeSingle();

  if (connectionError || !connection) return { ok: false as const, error: "CONNECTION_NOT_FOUND" };
  if (connection.status !== "active" || !connection.session_id_encrypted) {
    return { ok: false as const, error: "CONNECTION_NOT_ACTIVE" };
  }

  const now = new Date();
  if (connection.consent_expires_at && new Date(connection.consent_expires_at).getTime() <= now.getTime()) {
    await input.supabase.from("bank_connections")
      .update({ status: "needs_reauthorization" })
      .eq("id", connection.id)
      .eq("organization_id", input.organizationId);
    return { ok: false as const, error: "CONSENT_EXPIRED" };
  }

  const startedAt = now.toISOString();
  await input.supabase.from("bank_sync_runs")
    .update({ status: "failed", error_code: "SYNC_INTERRUPTED", completed_at: startedAt })
    .eq("bank_connection_id", connection.id)
    .eq("organization_id", connection.organization_id)
    .eq("status", "running")
    .lt("started_at", new Date(now.getTime() - STALE_RUN_MS).toISOString());
  const { data: syncRun, error: runError } = await input.supabase
    .from("bank_sync_runs")
    .insert({
      organization_id: connection.organization_id,
      bank_connection_id: connection.id,
      initiated_by: input.initiatedBy,
      trigger: input.trigger,
      status: "running",
      started_at: startedAt,
    })
    .select("id")
    .single();
  if (runError || !syncRun) return { ok: false as const, error: "SYNC_RUN_CREATE_FAILED" };

  await input.supabase.from("bank_connections").update({ last_attempted_at: startedAt }).eq("id", connection.id);

  try {
    const sessionId = decryptSecret(connection.session_id_encrypted);
    const provider = getOpenBankingProvider();
    const sessionAccounts = await provider.getSessionAccounts(sessionId);

    const { data: storedAccounts, error: accountsError } = await input.supabase
      .from("bank_accounts")
      .select("id, provider_account_key")
      .eq("organization_id", connection.organization_id)
      .eq("bank_connection_id", connection.id);
    if (accountsError) throw accountsError;
    const rowIds = new Map((storedAccounts ?? []).map((row) => [row.provider_account_key, row.id]));
    const matched = sessionAccounts.flatMap((account) => {
      const bankAccountId = rowIds.get(bankIndexKey(account.stableId));
      return bankAccountId ? [{ ...account, bankAccountId }] : [];
    });
    if (matched.length === 0) throw new OpenBankingProviderError("BANK_ACCOUNTS_NOT_MATCHED");

    const fromDate = new Date(now.getTime() - HISTORY_DAYS * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const toDate = now.toISOString().slice(0, 10);
    let transactionsSynced = 0;
    for (const account of matched) {
      const [balance] = await provider.getBalances(account.id);
      if (balance && Number.isSafeInteger(balance.amountMinor)) {
        const { error: balanceError } = await input.supabase
          .from("bank_accounts")
          .update({
            balance_minor: String(balance.amountMinor),
            balance_type: redactSensitiveText(balance.balanceType, 40) || "OTHR",
            balance_updated_at: balanceTimestamp(balance.updatedAt, startedAt),
            updated_at: startedAt,
          })
          .eq("id", account.bankAccountId)
          .eq("organization_id", connection.organization_id);
        if (balanceError) throw balanceError;
      }

      const transactions = await provider.getTransactions(account.id, { dateFrom: fromDate, dateTo: toDate });
      const rows = transactions.map((transaction) => ({
        organization_id: connection.organization_id,
        bank_account_id: account.bankAccountId,
        provider_transaction_key: bankIndexKey(transaction.externalId),
        /* Same account and same bank entry give the same key, also after reconnecting. */
        booking_key: `bank:${bankIndexKey(`${account.stableId}|${transaction.externalId}`)}`,
        amount_minor: String(transaction.amountMinor),
        currency: transaction.currency,
        counterparty: transaction.counterparty ? redactSensitiveText(transaction.counterparty, 120) || null : null,
        description: redactSensitiveText(transaction.description, 500) || "Bankumsatz",
        booked_at: transaction.bookedAt,
        updated_at: startedAt,
      }));
      if (rows.length === 0) continue;
      /* The review columns are not part of the row, so a decision survives later syncs. */
      const { error: transactionError } = await input.supabase
        .from("bank_transactions")
        .upsert(rows, { onConflict: "bank_account_id,provider_transaction_key" });
      if (transactionError) throw transactionError;
      await closeAlreadyBooked(input.supabase, connection.organization_id, account.bankAccountId, rows.map((row) => row.booking_key));
      transactionsSynced += rows.length;
    }

    const completedAt = new Date().toISOString();
    const { data: updatedConnection, error: connectionUpdateError } = await input.supabase
      .from("bank_connections")
      .update({
        last_attempted_at: completedAt,
        last_succeeded_at: completedAt,
        last_error_code: null,
        last_error_message: null,
        updated_at: completedAt,
      })
      .eq("id", connection.id)
      .eq("organization_id", connection.organization_id)
      .eq("status", "active")
      .eq("session_id_encrypted", connection.session_id_encrypted)
      .select("id")
      .maybeSingle();
    if (connectionUpdateError || !updatedConnection) {
      throw connectionUpdateError ?? new Error("CONNECTION_CHANGED_DURING_SYNC");
    }

    const { error: accountSyncError } = await input.supabase
      .from("bank_accounts")
      .update({ last_synced_at: completedAt, updated_at: completedAt })
      .in("id", matched.map((account) => account.bankAccountId))
      .eq("organization_id", connection.organization_id);
    if (accountSyncError) throw accountSyncError;

    const { error: finishError } = await input.supabase
      .from("bank_sync_runs")
      .update({
        status: "succeeded",
        accounts_synced: matched.length,
        transactions_synced: transactionsSynced,
        completed_at: completedAt,
      })
      .eq("id", syncRun.id)
      .eq("organization_id", connection.organization_id);
    if (finishError) throw finishError;
    return { ok: true as const, accountsSynced: matched.length, transactionsSynced };
  } catch (error) {
    const errorCode = bankErrorCode(error);
    const completedAt = new Date().toISOString();
    await Promise.all([
      input.supabase.from("bank_connections").update({
        last_attempted_at: completedAt,
        last_error_code: errorCode,
        last_error_message: null,
        updated_at: completedAt,
      }).eq("id", connection.id).eq("organization_id", connection.organization_id),
      input.supabase.from("bank_sync_runs").update({
        status: "failed",
        error_code: errorCode,
        completed_at: completedAt,
      }).eq("id", syncRun.id).eq("organization_id", connection.organization_id),
    ]);
    if (SESSION_GONE_CODES.has(errorCode)) {
      await input.supabase.from("bank_connections")
        .update({ status: "needs_reauthorization" })
        .eq("id", connection.id)
        .eq("organization_id", connection.organization_id)
        .eq("status", "active");
      return { ok: false as const, error: "CONSENT_EXPIRED", errorCode };
    }
    return {
      ok: false as const,
      error: errorCode === "ASPSP_RATE_LIMIT_EXCEEDED" ? "BANK_RATE_LIMIT" : "SYNC_FAILED",
      errorCode,
    };
  }
}
