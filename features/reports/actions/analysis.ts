"use server";

import { hasPermission } from "@/features/auth/permissions";
import { berlinTodayIso } from "@/features/contributions/status";
import { fillMonths, incomeFromRows, monthKeys, type CategoryRow, type GoalProgress, type ReportAnalysis } from "@/features/reports/series";
import { requirePermission } from "@/lib/auth/permissions-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type SnapshotPayload = {
  incomeMinor: string;
  expenseMinor: string;
  netMinor: string;
  liquidMinor: string;
  walletCount: number;
  reviewCount: number;
  reconciliationPercent: number | null;
  transactionCount: number;
  openingMinor: string;
  cashflowMinor: Array<{ monthKey: string; incomeMinor: string; expenseMinor: string }>;
  categoriesMinor: Array<{ name: string; amountMinor: string }>;
};

type Client = Awaited<ReturnType<typeof createSupabaseServerClient>>;
type IncomeRow = { date: string | null; name: string; amountMinor: string };

const PAGE = 1000;
const NO_CATEGORY = "Sonstiges";

async function readAll<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>) {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) return null;
    const next = (data ?? []) as T[];
    rows.push(...next);
    if (next.length < PAGE) return rows;
  }
}

/** Students read the public view; it holds no people, receipts or registers' internals. */
async function publicExpenses(supabase: Client, firstDay: string): Promise<CategoryRow[] | null> {
  const rows = await readAll<{ public_date: string; amount_minor: number | string; category_name: string | null }>((from, to) => supabase
    .from("transparency_transactions")
    .select("public_date, amount_minor, category_name")
    .eq("public_type", "expense")
    .gte("public_date", firstDay)
    .order("transaction_id")
    .range(from, to));
  return rows?.map((row) => ({ monthKey: row.public_date.slice(0, 7), name: row.category_name ?? NO_CATEGORY, amountMinor: String(row.amount_minor) })) ?? null;
}

/**
 * Everything the students may see about income: the public view, with no person, receipt or register.
 * Read without a date filter, because "Gesamt" counts every booking, dated or not.
 */
async function publicIncome(supabase: Client): Promise<IncomeRow[] | null> {
  const rows = await readAll<{ public_date: string | null; amount_minor: number | string; category_name: string | null }>((from, to) => supabase
    .from("transparency_transactions")
    .select("public_date, amount_minor, category_name")
    .eq("public_type", "income")
    .order("transaction_id")
    .range(from, to));
  return rows?.map((row) => ({ date: row.public_date, name: row.category_name ?? NO_CATEGORY, amountMinor: String(row.amount_minor) })) ?? null;
}

/** Savings goals the students may see. The committee reads the same view, so a shared screen shows no more than the class may see. */
async function publicGoals(supabase: Client): Promise<GoalProgress[] | null> {
  const { data, error } = await supabase
    .from("transparency_goal_progress")
    .select("id, title, target_amount_minor, saved_amount_minor, deadline")
    .order("deadline", { ascending: true })
    .order("id");
  if (error) return null;
  return ((data ?? []) as Array<{ id: string; title: string; target_amount_minor: number | string; saved_amount_minor: number | string }>)
    .map((goal) => ({ id: goal.id, name: goal.title, savedMinor: String(goal.saved_amount_minor), targetMinor: String(goal.target_amount_minor) }));
}

/* The same bookings the database counts for its report totals: in effect and on an active cash register. */
async function committeeExpenses(supabase: Client, organizationId: string, firstDay: string): Promise<CategoryRow[] | null> {
  const wallets = await supabase.from("wallets").select("id").eq("organization_id", organizationId).eq("type", "cash").eq("status", "active");
  if (wallets.error) return null;
  const ids = ((wallets.data ?? []) as { id: string }[]).map((wallet) => `"${wallet.id}"`).join(",");
  if (!ids) return [];
  const [rows, categories] = await Promise.all([
    readAll<{ booked_at: string; amount_minor: number | string; category_id: string | null }>((from, to) => supabase
      .from("transactions")
      .select("booked_at, amount_minor, category_id")
      .eq("organization_id", organizationId)
      .eq("type", "expense")
      .eq("status", "posted")
      .is("deleted_at", null)
      .is("superseded_at", null)
      .or("correction_role.is.null,correction_role.neq.reversal")
      .or(`from_wallet_id.in.(${ids}),to_wallet_id.in.(${ids})`)
      .gte("booked_at", firstDay)
      .order("id")
      .range(from, to)),
    supabase.from("categories").select("id, name").eq("organization_id", organizationId),
  ]);
  if (!rows || categories.error) return null;
  const names = new Map(((categories.data ?? []) as { id: string; name: string }[]).map((item) => [item.id, item.name]));
  return rows.map((row) => ({
    monthKey: row.booked_at.slice(0, 7),
    name: (row.category_id ? names.get(row.category_id) : null) ?? NO_CATEGORY,
    amountMinor: String(row.amount_minor),
  }));
}

async function committeeIncome(supabase: Client, organizationId: string): Promise<IncomeRow[] | null> {
  const wallets = await supabase.from("wallets").select("id").eq("organization_id", organizationId).eq("type", "cash").eq("status", "active");
  if (wallets.error) return null;
  const ids = ((wallets.data ?? []) as { id: string }[]).map((wallet) => `"${wallet.id}"`).join(",");
  if (!ids) return [];
  const [rows, categories] = await Promise.all([
    readAll<{ booked_at: string | null; amount_minor: number | string; category_id: string | null }>((from, to) => supabase
      .from("transactions")
      .select("booked_at, amount_minor, category_id")
      .eq("organization_id", organizationId)
      .eq("type", "income")
      .eq("status", "posted")
      .is("deleted_at", null)
      .is("superseded_at", null)
      .or("correction_role.is.null,correction_role.neq.reversal")
      .or(`from_wallet_id.in.(${ids}),to_wallet_id.in.(${ids})`)
      .order("id")
      .range(from, to)),
    supabase.from("categories").select("id, name").eq("organization_id", organizationId),
  ]);
  if (!rows || categories.error) return null;
  const names = new Map(((categories.data ?? []) as { id: string; name: string }[]).map((item) => [item.id, item.name]));
  return rows.map((row) => ({
    date: row.booked_at,
    name: (row.category_id ? names.get(row.category_id) : null) ?? NO_CATEGORY,
    amountMinor: String(row.amount_minor),
  }));
}

export async function getReportAnalysis(): Promise<{ ok: true; analysis: ReportAnalysis } | { ok: false }> {
  const context = await requirePermission("viewTransparency").catch(() => null);
  if (!context) return { ok: false };
  const committee = hasPermission(context.role, "viewOperationalTransactions");
  const today = berlinTodayIso();
  const keys = monthKeys(today);
  const firstDay = `${keys[0]}-01`;

  try {
    const supabase = await createSupabaseServerClient();
    /* One snapshot call covers six months, so a year takes two. */
    const snapshot = (month: string) => supabase.rpc("get_finance_report_snapshot", {
      p_organization_id: context.organizationId,
      p_first_month: `${month}-01`,
    });
    const [older, newer, categories, income, goals] = await Promise.all([
      snapshot(keys[0]),
      snapshot(keys[6]),
      committee ? committeeExpenses(supabase, context.organizationId, firstDay) : publicExpenses(supabase, firstDay),
      committee ? committeeIncome(supabase, context.organizationId) : publicIncome(supabase),
      publicGoals(supabase),
    ]);
    if (older.error || newer.error || !older.data || !newer.data || !categories || !income || !goals) return { ok: false };
    const incomeByCategory = incomeFromRows(income, keys);
    const first = older.data as SnapshotPayload;
    const latest = newer.data as SnapshotPayload;

    return {
      ok: true,
      analysis: {
        committee,
        today,
        kpis: {
          incomeMinor: latest.incomeMinor,
          expenseMinor: latest.expenseMinor,
          netMinor: latest.netMinor,
          liquidMinor: latest.liquidMinor,
          walletCount: latest.walletCount,
          reviewCount: latest.reviewCount,
          reconciliationPercent: latest.reconciliationPercent,
          transactionCount: latest.transactionCount,
        },
        openingMinor: first.openingMinor,
        months: fillMonths(keys, [...first.cashflowMinor, ...latest.cashflowMinor]),
        categories,
        allTimeCategories: latest.categoriesMinor,
        incomeCategories: incomeByCategory.months,
        allTimeIncomeCategories: incomeByCategory.allTime,
        goals,
      },
    };
  } catch {
    return { ok: false };
  }
}
