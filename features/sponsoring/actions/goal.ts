"use server";

import { sponsoringGoalSchema, type SponsoringGoal, type SponsoringGoalInput } from "@/features/sponsoring/schemas/goal";
import { requireWorkspacePermission } from "@/lib/auth/permissions-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function getSponsoringGoal() {
  let context;
  try {
    context = await requireWorkspacePermission("sponsoring:view");
  } catch {
    return { ok: false as const, error: "FORBIDDEN" };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("sponsoring_settings")
      .select("goal_amount_minor, goal_deadline")
      .eq("organization_id", context.organizationId)
      .maybeSingle();
    if (error) return { ok: false as const, error: "SPONSORING_FAILED" };
    if (!data || data.goal_amount_minor === null) return { ok: true as const, goal: null };

    const amountMinor = Number(data.goal_amount_minor);
    if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
      return { ok: false as const, error: "SPONSORING_FAILED" };
    }

    const goal: SponsoringGoal = {
      amountMinor,
      deadline: data.goal_deadline,
    };
    return { ok: true as const, goal };
  } catch {
    return { ok: false as const, error: "SPONSORING_FAILED" };
  }
}

export async function saveSponsoringGoal(input: SponsoringGoalInput) {
  let context;
  try {
    context = await requireWorkspacePermission("sponsoring:manage");
  } catch {
    return { ok: false as const, error: "FORBIDDEN" };
  }

  const parsed = sponsoringGoalSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_GOAL" };

  try {
    const goalDeadline = parsed.data.goalDeadline ?? null;
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("sponsoring_settings").upsert({
      organization_id: context.organizationId,
      goal_amount_minor: parsed.data.goalAmountMinor,
      goal_deadline: goalDeadline,
      updated_by: context.clerkUserId,
    }, { onConflict: "organization_id" });
    if (error) return { ok: false as const, error: "SPONSORING_FAILED" };

    const goal = parsed.data.goalAmountMinor === null
      ? null
      : { amountMinor: parsed.data.goalAmountMinor, deadline: goalDeadline };
    return { ok: true as const, goal };
  } catch {
    return { ok: false as const, error: "SPONSORING_FAILED" };
  }
}
