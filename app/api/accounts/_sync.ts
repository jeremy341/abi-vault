import "server-only";

import { decryptSecret } from "@/lib/security/encryption";
import { getOpenBankingProvider } from "@/lib/open-banking/provider";
import { redactSensitiveText } from "@/lib/open-banking/normalization";
import type { ProviderAccount, ProviderBalance } from "@/lib/open-banking/types";
import {
  bankErrorCode,
  bankIndexKey,
  maskedIban,
  type BankDatabaseClient,
} from "./_shared";

type SyncTrigger = "manual" | "cron" | "consent";

function currencyCode(value: string | null | undefined) {
  return value && /^[A-Z]{3}$/.test(value) ? value : "EUR";
}

function balanceTimestamp(balance: ProviderBalance | undefined, fallback: string) {
  if (!balance) return null;
  const date = new Date(balance.updatedAt);
  return Number.isNaN(date.getTime()) ? fallback : date.toISOString();
}

function bankAccountRow(
  account: ProviderAccount,
  connection: { id: string; organization_id: string },
  syncedAt: string,
) {
  return {
    organization_id: connection.organization_id,
    bank_connection_id: connection.id,
    provider_account_key: bankIndexKey(account.id),
    institution_name: redactSensitiveText(account.institutionName, 120) || "Bankkonto",
    display_name: redactSensitiveText(account.name, 80) || "Bankkonto",
    iban_masked: maskedIban(account.ibanMasked),
    currency: currencyCode(account.currency),
    updated_at: syncedAt,
  };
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
    const providerAccounts = await provider.getAccounts(sessionId);
    const accounts = providerAccounts.map((account) => bankAccountRow(account, connection, startedAt));
    if (accounts.length > 0) {
      const { error } = await input.supabase
        .from("bank_accounts")
        .upsert(accounts, { onConflict: "bank_connection_id,provider_account_key" });
      if (error) throw error;
    }

    const accountKeys = providerAccounts.map((account) => bankIndexKey(account.id));
    const accountRows = accountKeys.length > 0
      ? await input.supabase
        .from("bank_accounts")
        .select("id, provider_account_key")
        .eq("organization_id", connection.organization_id)
        .eq("bank_connection_id", connection.id)
        .in("provider_account_key", accountKeys)
      : { data: [], error: null };
    if (accountRows.error) throw accountRows.error;
    const rowIds = new Map((accountRows.data ?? []).map((row) => [row.provider_account_key, row.id]));

    const fromDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const toDate = now.toISOString().slice(0, 10);
    let transactionsSynced = 0;
    for (const account of providerAccounts) {
      const accountKey = bankIndexKey(account.id);
      const bankAccountId = rowIds.get(accountKey);
      if (!bankAccountId) continue;

      const balances = await provider.getBalances(sessionId, account.id);
      const balance = balances.find((item) => ["CLBD", "ITAV", "closingBooked", "interimAvailable"].includes(item.balanceType))
        ?? balances[0];
      const update: Record<string, string | null> = {
        updated_at: startedAt,
      };
      if (balance && Number.isSafeInteger(balance.amountMinor)) {
        update.balance_minor = String(balance.amountMinor);
        update.balance_type = redactSensitiveText(balance.balanceType, 40) || "UNKNOWN";
        update.balance_updated_at = balanceTimestamp(balance, startedAt);
      }
      const { error: balanceError } = await input.supabase
        .from("bank_accounts")
        .update(update)
        .eq("id", bankAccountId)
        .eq("organization_id", connection.organization_id);
      if (balanceError) throw balanceError;

      const transactions = await provider.getTransactions(sessionId, account.id, { dateFrom: fromDate, dateTo: toDate });
      const rows = transactions.map((transaction) => ({
        organization_id: connection.organization_id,
        bank_account_id: bankAccountId,
        provider_transaction_key: bankIndexKey(transaction.externalId),
        amount_minor: String(transaction.amountMinor),
        currency: currencyCode(account.currency),
        counterparty: transaction.counterparty ? redactSensitiveText(transaction.counterparty, 120) || null : null,
        description: redactSensitiveText(transaction.description, 500) || "Bankumsatz",
        booked_at: transaction.bookedAt,
        updated_at: startedAt,
      }));
      if (rows.length === 0) continue;
      const { error: transactionError } = await input.supabase
        .from("bank_transactions")
        .upsert(rows, { onConflict: "bank_account_id,provider_transaction_key" });
      if (transactionError) throw transactionError;
      transactionsSynced += rows.length;
    }

    const completedAt = new Date().toISOString();
    const { data: updatedConnection, error: connectionUpdateError } = await input.supabase
      .from("bank_connections")
      .update({
        status: "active",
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
      .eq("bank_connection_id", connection.id)
      .eq("organization_id", connection.organization_id);
    if (accountSyncError) throw accountSyncError;

    const { error: finishError } = await input.supabase
      .from("bank_sync_runs")
      .update({
        status: "succeeded",
        accounts_synced: providerAccounts.length,
        transactions_synced: transactionsSynced,
        completed_at: completedAt,
      })
      .eq("id", syncRun.id)
      .eq("organization_id", connection.organization_id);
    if (finishError) throw finishError;
    return { ok: true as const, accountsSynced: providerAccounts.length, transactionsSynced };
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
    return { ok: false as const, error: "SYNC_FAILED", errorCode };
  }
}
