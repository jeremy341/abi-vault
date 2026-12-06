"use server";

import type { PaceContribution } from "@/features/goals/pace";
import { requirePermission } from "@/lib/auth/permissions-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type GoalInsight = {
  /** Whether students see the goal in their view. */
  visibility: "private" | "students";
  /** Only money whose booking is still in effect, dated by that booking. */
  contributions: PaceContribution[];
};

const CHUNK = 200;
const PAGE = 1000;

/** For the committee: who sees each goal, and when its money came in. */
export async function getGoalInsights() {
  const context = await requirePermission("manageGoals").catch(() => null);
  if (!context) return { ok: false as const };
  const supabase = await createSupabaseServerClient();
  const goals = await supabase
    .from("fundraising_goals")
    .select("id, visibility")
    .eq("organization_id", context.organizationId)
    .neq("status", "archived");
  if (goals.error) return { ok: false as const };
  const rows = (goals.data ?? []) as { id: string; visibility: GoalInsight["visibility"] }[];
  const insights: Record<string, GoalInsight> = Object.fromEntries(rows.map((goal) => [goal.id, { visibility: goal.visibility, contributions: [] }]));
  if (!rows.length) return { ok: true as const, insights };

  /* PostgREST returns at most 1000 rows per request, so read the allocations page by page. */
  const items: { goal_id: string; transaction_id: string; allocated_amount_minor: number | string }[] = [];
  for (let from = 0; ; from += PAGE) {
    const page = await supabase
      .from("goal_contributions")
      .select("goal_id, transaction_id, allocated_amount_minor")
      .eq("organization_id", context.organizationId)
      .order("id")
      .range(from, from + PAGE - 1);
    if (page.error) return { ok: false as const };
    const rows = (page.data ?? []) as typeof items;
    items.push(...rows);
    if (rows.length < PAGE) break;
  }
  const ids = [...new Set(items.map((item) => item.transaction_id))];
  const bookings = await Promise.all(Array.from({ length: Math.ceil(ids.length / CHUNK) }, (_, index) => supabase
    .from("transactions")
    .select("id, booked_at")
    .eq("organization_id", context.organizationId)
    .eq("status", "posted")
    .is("deleted_at", null)
    .is("superseded_at", null)
    .in("id", ids.slice(index * CHUNK, (index + 1) * CHUNK))));
  if (bookings.some((result) => result.error)) return { ok: false as const };
  const bookedAt = new Map(bookings.flatMap((result) => (result.data ?? []) as { id: string; booked_at: string | null }[]).map((item) => [item.id, item.booked_at]));

  for (const item of items) {
    const date = bookedAt.get(item.transaction_id);
    if (date) insights[item.goal_id]?.contributions.push({ date: date.slice(0, 10), amountMinor: Number(item.allocated_amount_minor) });
  }
  return { ok: true as const, insights };
}
