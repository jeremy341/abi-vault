"use server";

import { requirePermission } from "@/lib/auth/permissions-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { parseEuroToMinor } from "@/lib/finance/money";
import { cashCountSchema } from "@/features/finance/schemas/cash-counts";
import { cashCountConfirmationSchema } from "@/features/finance/schemas/cash-count-confirmation";

export type CashCountConfirmationStatus =
  | "not_needed"
  | "pending"
  | "confirmed"
  | "confirmed_by_exception";

export type CashCountWithStatus = {
  id: string;
  walletId: string;
  walletName: string | null;
  countedAmountMinor: string;
  bookAmountMinor: string;
  differenceMinor: string;
  countedBy: string;
  counterName: string;
  note: string | null;
  createdAt: string;
  confirmedBy: string | null;
  confirmerName: string | null;
  confirmedAt: string | null;
  confirmationNote: string | null;
  confirmationException: boolean;
  status: CashCountConfirmationStatus;
  canConfirm: boolean;
  isCounter: boolean;
};

type CashCountStatusRow = {
  id: string;
  wallet_id: string;
  wallet_name: string | null;
  counted_amount_minor: string | number;
  book_amount_minor: string | number;
  difference_minor: string | number;
  counted_by: string;
  counter_name: string;
  note: string | null;
  created_at: string;
  confirmed_by: string | null;
  confirmer_name: string | null;
  confirmed_at: string | null;
  confirmation_note: string | null;
  confirmation_exception: boolean;
  status: string;
  can_confirm: boolean;
  is_counter: boolean;
};

type RpcError = { code?: string; message?: string };

function isConfirmationStatus(value: string): value is CashCountConfirmationStatus {
  return value === "not_needed"
    || value === "pending"
    || value === "confirmed"
    || value === "confirmed_by_exception";
}

function mapConfirmationError(error: RpcError) {
  if (error.code === "42501") return "FORBIDDEN" as const;
  if (error.code === "P0002") return "CASH_COUNT_NOT_FOUND" as const;
  if (error.code === "22023") return "INVALID_INPUT" as const;
  if (error.code === "55000") {
    if (error.message?.includes("FOUR_EYES_REQUIRED")) return "FOUR_EYES_REQUIRED" as const;
    if (error.message?.includes("NOT_CONFIRMABLE")) return "NOT_CONFIRMABLE" as const;
  }
  return "DATABASE_ERROR" as const;
}

export async function recordCashCount(input: unknown) {
  const parsed = cashCountSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_INPUT" };
  let amount: bigint;
  try { amount = parseEuroToMinor(parsed.data.countedAmount); } catch { return { ok: false as const, error: "INVALID_AMOUNT" }; }
  try {
    const context = await requirePermission("createTransactions");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("record_cash_count_v2", {
      p_organization_id: context.organizationId,
      p_wallet_id: parsed.data.walletId,
      p_counted_amount_minor: amount.toString(),
      p_counted_by_name: parsed.data.auditor ?? null,
      p_note: parsed.data.note ?? null,
      p_idempotency_key: parsed.data.idempotencyKey,
    });
    return error ? { ok: false as const, error: mapConfirmationError(error) } : { ok: true as const, id: String(data) };
  } catch {
    return { ok: false as const, error: "FORBIDDEN" as const };
  }
}

export async function listCashCountsWithStatus() {
  let context: Awaited<ReturnType<typeof requirePermission>>;
  try {
    context = await requirePermission("viewOperationalTransactions");
  } catch {
    return { ok: false as const, error: "FORBIDDEN" as const };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("list_cash_counts_with_status", {
      p_organization_id: context.organizationId,
    });
    if (error) return { ok: false as const, error: mapConfirmationError(error) };

    const rows = (data ?? []) as unknown as CashCountStatusRow[];
    const items: CashCountWithStatus[] = [];
    for (const row of rows) {
      if (!isConfirmationStatus(row.status)) return { ok: false as const, error: "DATABASE_ERROR" as const };
      items.push({
        id: row.id,
        walletId: row.wallet_id,
        walletName: row.wallet_name,
        countedAmountMinor: String(row.counted_amount_minor),
        bookAmountMinor: String(row.book_amount_minor),
        differenceMinor: String(row.difference_minor),
        countedBy: row.counted_by,
        counterName: row.counter_name,
        note: row.note,
        createdAt: row.created_at,
        confirmedBy: row.confirmed_by,
        confirmerName: row.confirmer_name,
        confirmedAt: row.confirmed_at,
        confirmationNote: row.confirmation_note,
        confirmationException: row.confirmation_exception,
        status: row.status,
        canConfirm: row.can_confirm,
        isCounter: row.is_counter,
      });
    }
    return { ok: true as const, items };
  } catch {
    return { ok: false as const, error: "DATABASE_ERROR" as const };
  }
}

export async function confirmCashCount(input: unknown) {
  const parsed = cashCountConfirmationSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_INPUT" as const };

  let context: Awaited<ReturnType<typeof requirePermission>>;
  try {
    context = await requirePermission("createTransactions");
  } catch {
    return { ok: false as const, error: "FORBIDDEN" as const };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("confirm_cash_count", {
      p_organization_id: context.organizationId,
      p_count_id: parsed.data.id,
      p_note: parsed.data.note?.trim() || null,
    });
    if (error) return { ok: false as const, error: mapConfirmationError(error) };
    return { ok: true as const, id: String(data) };
  } catch {
    return { ok: false as const, error: "DATABASE_ERROR" as const };
  }
}
