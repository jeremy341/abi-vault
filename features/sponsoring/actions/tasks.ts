"use server";

import { z } from "zod";
import { requireWorkspacePermission } from "@/lib/auth/permissions-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const taskChange = z.object({
  companyId: z.string().uuid(),
  step: z.string().max(300),
  date: z.iso.date().or(z.literal("")),
  dueOn: z.iso.date().nullable(),
}).strict().refine(({ step, date }) => Boolean(step || date));

/** Null dueOn completes the step. Never overwrite another editor's new task or
 * restore stale company fields from an old dashboard snapshot. */
export async function changeSponsorTask(input: unknown) {
  const parsed = taskChange.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_TASK" };
  const ctx = await requireWorkspacePermission("sponsoring:edit").catch(() => null);
  if (!ctx) return { ok: false as const, error: "FORBIDDEN" };
  const { companyId, step, date, dueOn } = parsed.data;
  const supabase = await createSupabaseServerClient();
  let query = supabase.from("sponsor_companies")
    .update(dueOn === null ? { next_step: null, next_step_on: null } : { next_step_on: dueOn })
    .eq("organization_id", ctx.organizationId).eq("id", companyId).is("archived_at", null)
    .in("status", ["idea", "contacted", "replied", "negotiating"]);
  query = step ? query.eq("next_step", step) : query.is("next_step", null);
  query = date ? query.eq("next_step_on", date) : query.is("next_step_on", null);
  const { data, error } = await query.select("id").maybeSingle();
  if (error || !data) return { ok: false as const, error: error ? "SAVE_FAILED" : "STALE_TASK" };
  return { ok: true as const };
}
