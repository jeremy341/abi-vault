"use server";

import { requireWorkspacePermission } from "@/lib/auth/permissions-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { pipelineMoveSchema, type PipelineMoveInput } from "@/features/sponsoring/schemas/pipeline";

export async function moveCompany(input: PipelineMoveInput) {
  const context = await requireWorkspacePermission("sponsoring:edit").catch(() => null);
  if (!context) return { ok: false as const, error: "FORBIDDEN" };

  const parsed = pipelineMoveSchema.safeParse(input);
  if (!parsed.success) {
    const amountMissing = parsed.error.issues.some((issue) => issue.message === "Für eine Zusage fehlt der Betrag.");
    return { ok: false as const, error: amountMissing ? "PLEDGE_REQUIRED" : "INVALID_MOVE" };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const row = {
      status: parsed.data.status,
      ...(parsed.data.pledgedMinor === undefined ? {} : { pledged_amount_minor: parsed.data.pledgedMinor }),
    };
    const { data, error } = await supabase
      .from("sponsor_companies")
      .update(row)
      .eq("id", parsed.data.id)
      .eq("organization_id", context.organizationId)
      .is("archived_at", null)
      .select("id")
      .maybeSingle();

    if (error) return { ok: false as const, error: error.code === "23514" ? "PLEDGE_REQUIRED" : "SPONSORING_FAILED" };
    if (!data) return { ok: false as const, error: "COMPANY_NOT_FOUND" };
    return { ok: true as const, id: data.id as string };
  } catch {
    return { ok: false as const, error: "SPONSORING_FAILED" };
  }
}
