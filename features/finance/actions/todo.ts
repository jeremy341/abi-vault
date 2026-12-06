"use server";

import { ENABLE_BANKING_PROVIDER } from "@/app/api/accounts/_shared";
import { canManageBankData } from "@/features/accounts/permissions";
import { hasPermission } from "@/features/auth/permissions";
import { reimbursementsAvailable } from "@/features/reimbursements/data/access";
import { requirePermission } from "@/lib/auth/permissions-server";
import { openMonthsSince, type TodoSources } from "@/lib/finance/todo";
import { isBankDataEnabled } from "@/lib/open-banking/provider";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type FinanceTodoResult =
  | { ok: true; sources: TodoSources; /** At least one source could not be read. */ incomplete: boolean }
  | { ok: false };

type Client = Awaited<ReturnType<typeof createSupabaseServerClient>>;

function counted({ count, error }: { count: number | null; error: unknown }) {
  if (error || count === null) throw new Error("TODO_SOURCE_FAILED");
  return count;
}

function rows<T>({ data, error }: { data: unknown; error: unknown }) {
  if (error || !Array.isArray(data)) throw new Error("TODO_SOURCE_FAILED");
  return data as T[];
}

function receipts(supabase: Client, organizationId: string) {
  return supabase.from("receipts").select("id", { count: "exact", head: true })
    .eq("organization_id", organizationId).is("archived_at", null);
}

async function bankSuggestions(supabase: Client, organizationId: string) {
  const connections = rows<{ id: string }>(await supabase.from("bank_connections").select("id")
    .eq("organization_id", organizationId).eq("provider", ENABLE_BANKING_PROVIDER));
  if (!connections.length) return 0;
  const accounts = rows<{ id: string }>(await supabase.from("bank_accounts").select("id")
    .eq("organization_id", organizationId).in("bank_connection_id", connections.map((item) => item.id)));
  if (!accounts.length) return 0;
  return counted(await supabase.from("bank_transactions").select("id", { count: "exact", head: true })
    .eq("organization_id", organizationId).eq("review_status", "suggested").in("bank_account_id", accounts.map((item) => item.id)));
}

async function openMonths(supabase: Client, organizationId: string) {
  const periods = rows<{ year: number; month: number; status: string; month_ended: boolean }>(
    await supabase.rpc("list_accounting_periods_with_close_window", { p_organization_id: organizationId }),
  );
  const first = rows<{ booked_at: string | null }>(await supabase.from("transactions").select("booked_at")
    .eq("organization_id", organizationId).eq("status", "posted").is("deleted_at", null)
    .not("booked_at", "is", null).order("booked_at", { ascending: true }).limit(1));
  return openMonthsSince(periods, first[0]?.booked_at ?? null);
}

/** Open work for the committee's overview. Counts only; each is read only if the viewer may act on it. */
export async function getFinanceTodo(): Promise<FinanceTodoResult> {
  let context: Awaited<ReturnType<typeof requirePermission>>;
  try {
    context = await requirePermission("viewOperationalTransactions");
  } catch {
    return { ok: false };
  }
  const { organizationId, role } = context;
  const supabase = await createSupabaseServerClient();
  let incomplete = false;

  async function read<T>(allowed: boolean, fallback: T, query: () => Promise<T>) {
    if (!allowed) return fallback;
    try {
      return await query();
    } catch {
      incomplete = true;
      return fallback;
    }
  }

  const [threshold, receiptsToReview, receiptsUnassigned, cashConfirmations, reimbursements, bank, months] = await Promise.all([
    read<string | null>(true, null, async () => {
      const [control] = rows<{ receipt_required_above_minor: string | number | null }>(await supabase.rpc("get_finance_controls"));
      const value = control?.receipt_required_above_minor;
      return value === null || value === undefined ? null : String(value);
    }),
    read(hasPermission(role, "reviewReceipts"), 0, async () =>
      counted(await receipts(supabase, organizationId).eq("review_status", "pending").not("transaction_id", "is", null))),
    read(hasPermission(role, "uploadReceipts"), 0, async () =>
      counted(await receipts(supabase, organizationId).neq("review_status", "rejected").is("transaction_id", null))),
    read(hasPermission(role, "createTransactions"), 0, async () =>
      rows<{ status: string; can_confirm: boolean }>(await supabase.rpc("list_cash_counts_with_status", { p_organization_id: organizationId }))
        .filter((row) => row.status === "pending" && row.can_confirm).length),
    read(hasPermission(role, "reviewReimbursements") && reimbursementsAvailable(), 0, async () =>
      counted(await supabase.rpc("list_reimbursements", { p_organization_id: organizationId }, { count: "exact" })
        .eq("status", "pending").limit(1))),
    read(canManageBankData(role) && isBankDataEnabled(), 0, () => bankSuggestions(supabase, organizationId)),
    read<TodoSources["openMonths"]>(hasPermission(role, "lockPeriods"), null, () => openMonths(supabase, organizationId)),
  ]);

  return {
    ok: true,
    incomplete,
    sources: {
      receiptThresholdMinor: threshold,
      receiptsToReview,
      receiptsUnassigned,
      cashConfirmations,
      reimbursements,
      bankSuggestions: bank,
      openMonths: months,
    },
  };
}
