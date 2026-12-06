"use server";

import { hasPermission } from "@/features/auth/permissions";
import { requirePermission } from "@/lib/auth/permissions-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { SetupCounts } from "@/components/dashboard/setup-steps";

export type SetupProgressResult = { ok: true; counts: SetupCounts } | { ok: false };

type Client = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/** A count that cannot be read becomes `null`, so its step is left out instead of guessed. */
async function count(query: PromiseLike<{ count: number | null; error: unknown }>) {
  try {
    const { count: value, error } = await query;
    return error || value === null ? null : value;
  } catch {
    return null;
  }
}

async function wallets(supabase: Client, organizationId: string) {
  try {
    const { data, error } = await supabase.from("wallets").select("opening_balance_minor")
      .eq("organization_id", organizationId).eq("type", "cash").eq("status", "active").limit(100);
    if (error || !Array.isArray(data)) return null;
    return {
      count: data.length,
      opening: data.some((wallet) => BigInt(String(wallet.opening_balance_minor ?? 0)) > BigInt(0)),
    };
  } catch {
    return null;
  }
}

/**
 * What the "Erste Schritte" checklist on the overview needs: counts and flags, never amounts,
 * names or titles. Only the committee gets an answer; a student gets nothing. A count is read
 * only if the viewer may act on the step it belongs to.
 */
export async function getSetupProgress(): Promise<SetupProgressResult> {
  let context: Awaited<ReturnType<typeof requirePermission>>;
  try {
    context = await requirePermission("viewOperationalTransactions");
  } catch {
    return { ok: false };
  }
  const { organizationId, role } = context;
  const supabase = await createSupabaseServerClient();
  const only = <T>(allowed: boolean, read: () => Promise<T | null>) => (allowed ? read() : Promise.resolve(null));

  const [register, income, receipts, goals, plans, members] = await Promise.all([
    only(hasPermission(role, "manageWallets") || hasPermission(role, "createTransactions"), () => wallets(supabase, organizationId)),
    only(hasPermission(role, "createTransactions"), () => count(supabase.from("transactions").select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId).eq("type", "income").eq("status", "posted").is("deleted_at", null).is("superseded_at", null))),
    only(hasPermission(role, "uploadReceipts"), () => count(supabase.from("receipts").select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId).is("archived_at", null))),
    only(hasPermission(role, "manageGoals"), () => count(supabase.from("fundraising_goals").select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId).neq("status", "archived"))),
    only(hasPermission(role, "manageContributions"), () => count(supabase.from("contribution_plans").select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId).is("archived_at", null))),
    only(hasPermission(role, "manageMemberships"), () => count(supabase.from("committee_memberships").select("clerk_user_id", { count: "exact", head: true })
      .eq("organization_id", organizationId).eq("status", "active"))),
  ]);

  return {
    ok: true,
    counts: {
      wallets: register?.count ?? null,
      openingBalance: register?.opening ?? null,
      income,
      receipts,
      goals,
      contributionPlans: plans,
      members,
    },
  };
}
