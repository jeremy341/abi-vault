"use server";

import { z } from "zod";
import { requirePermission } from "@/lib/auth/permissions-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type GoalContributionItem = {
  id: string;
  title: string;
  date: string;
  amountMinor: number;
  /** False once the booking was deleted or replaced by a correction. */
  counts: boolean;
};

export type OpenIncome = {
  id: string;
  title: string;
  date: string;
  /** The part of the booking that no goal has claimed yet. */
  openMinor: number;
};

const INCOME_LIMIT = 200;

/** What is already allocated to a goal, and which income can still be allocated to it. */
export async function getGoalMoney(goalId: unknown) {
  const parsed = z.string().uuid().safeParse(goalId);
  if (!parsed.success) return { ok: false as const };
  const context = await requirePermission("manageGoals");
  const supabase = await createSupabaseServerClient();

  const [{ data: incomes, error: incomeError }, { data: allocations, error: allocationError }] = await Promise.all([
    supabase.from("transactions")
      .select("id, title, booked_at, amount_minor, correction_role")
      .eq("organization_id", context.organizationId)
      .eq("type", "income")
      .eq("status", "posted")
      .is("deleted_at", null)
      .is("superseded_at", null)
      .or("correction_role.is.null,correction_role.neq.reversal")
      .order("booked_at", { ascending: false })
      .limit(INCOME_LIMIT),
    supabase.from("goal_contributions")
      .select("id, goal_id, transaction_id, allocated_amount_minor")
      .eq("organization_id", context.organizationId),
  ]);
  if (incomeError || allocationError) return { ok: false as const };

  const own = (allocations ?? []).filter((item) => item.goal_id === parsed.data);
  const { data: bookings, error: bookingError } = own.length
    ? await supabase.from("transactions")
      .select("id, title, booked_at, status, deleted_at, superseded_at")
      .eq("organization_id", context.organizationId)
      .in("id", own.map((item) => item.transaction_id))
    : { data: [], error: null };
  if (bookingError) return { ok: false as const };
  const bookingById = new Map((bookings ?? []).map((booking) => [booking.id, booking]));

  const claimed = new Map<string, number>();
  for (const item of allocations ?? []) {
    claimed.set(item.transaction_id, (claimed.get(item.transaction_id) ?? 0) + Number(item.allocated_amount_minor));
  }
  /* A booking can be allocated to the same goal only once. */
  const used = new Set(own.map((item) => item.transaction_id));

  const contributions: GoalContributionItem[] = own.map((item) => {
    const booking = bookingById.get(item.transaction_id);
    return {
      id: item.id,
      title: booking?.title ?? "Buchung",
      date: booking?.booked_at ?? "",
      amountMinor: Number(item.allocated_amount_minor),
      counts: Boolean(booking && booking.status === "posted" && !booking.deleted_at && !booking.superseded_at),
    };
  });
  const open: OpenIncome[] = (incomes ?? []).flatMap((booking) => {
    const openMinor = Number(booking.amount_minor) - (claimed.get(booking.id) ?? 0);
    return openMinor > 0 && !used.has(booking.id)
      ? [{ id: booking.id, title: booking.title, date: booking.booked_at ?? "", openMinor }]
      : [];
  });
  return { ok: true as const, contributions, incomes: open };
}

export async function removeGoalContribution(contributionId: unknown) {
  const parsed = z.string().uuid().safeParse(contributionId);
  if (!parsed.success) return { ok: false as const };
  const context = await requirePermission("manageGoals");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("remove_goal_contribution", {
    p_organization_id: context.organizationId,
    p_contribution_id: parsed.data,
  });
  return { ok: !error };
}
