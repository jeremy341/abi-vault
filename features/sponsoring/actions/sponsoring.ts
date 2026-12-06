"use server";

import { requireWorkspacePermission } from "@/lib/auth/permissions-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { companySchema, activitySchema, memberSchema, type ActivityInput, type CompanyInput } from "@/features/sponsoring/schemas/sponsoring";
import type { WorkspaceRole } from "@/features/workspaces/registry";
import { loadSponsoringData, loadSponsoringTeam } from "@/features/sponsoring/data";
export type { SponsorActivity, SponsorCompany, SponsorTeamMember } from "@/features/sponsoring/types";

const FAILURES = ["FORBIDDEN", "INVALID_ROLE", "SELF_CHANGE_NOT_ALLOWED", "MEMBERSHIP_NOT_FOUND", "WORKSPACE_NOT_FOUND"] as const;
const failureName = (message: string) => FAILURES.find((name) => message.includes(name)) ?? "SPONSORING_FAILED";

/** Everything the Sponsoring pages show, in one read. */
export async function getSponsoringData() {
  return loadSponsoringData();
}

/** Contact columns are a mirror of the primary contact: only a new company is written with them. */
function companyRow(data: ReturnType<typeof companySchema.parse>, isNew: boolean) {
  return {
    name: data.name,
    branch: data.branch || null,
    ...(isNew ? { contact_name: data.contactName || null, contact_email: data.contactEmail || null, contact_phone: data.contactPhone || null } : {}),
    website: data.website || null,
    status: data.status,
    owner_clerk_user_id: data.ownerId,
    asked_amount_minor: data.askedMinor,
    pledged_amount_minor: data.pledgedMinor,
    next_step: data.nextStep || null,
    next_step_on: data.nextStepOn || null,
    notes: data.notes || null,
    ...(data.packageId === undefined ? {} : { package_id: data.packageId }),
  };
}

export async function saveCompany(input: CompanyInput) {
  const parsed = companySchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_COMPANY" };
  const context = await requireWorkspacePermission("sponsoring:edit").catch(() => null);
  if (!context) return { ok: false as const, error: "FORBIDDEN" };
  const supabase = await createSupabaseServerClient();
  const row = companyRow(parsed.data, !parsed.data.id);

  if (parsed.data.id) {
    const { error } = await supabase.from("sponsor_companies").update(row).eq("id", parsed.data.id).eq("organization_id", context.organizationId);
    return error ? { ok: false as const, error: "SPONSORING_FAILED" } : { ok: true as const, id: parsed.data.id };
  }
  const { data, error } = await supabase
    .from("sponsor_companies")
    .insert({ ...row, organization_id: context.organizationId, created_by: context.clerkUserId })
    .select("id")
    .single();
  if (error || !data) return { ok: false as const, error: "SPONSORING_FAILED" };
  if (parsed.data.contactName) {
    await supabase.from("sponsor_contacts").insert({
      organization_id: context.organizationId,
      company_id: data.id,
      name: parsed.data.contactName,
      email: parsed.data.contactEmail || null,
      phone: parsed.data.contactPhone || null,
      is_primary: true,
      created_by: context.clerkUserId,
    });
  }
  return { ok: true as const, id: data.id as string };
}

export async function archiveCompany(id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return { ok: false as const, error: "INVALID_COMPANY" };
  const context = await requireWorkspacePermission("sponsoring:archive").catch(() => null);
  if (!context) return { ok: false as const, error: "FORBIDDEN" };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("sponsor_companies").update({ archived_at: new Date().toISOString() }).eq("id", id).eq("organization_id", context.organizationId);
  return error ? { ok: false as const, error: "SPONSORING_FAILED" } : { ok: true as const };
}

export async function addActivity(input: ActivityInput) {
  const parsed = activitySchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_ACTIVITY" };
  const context = await requireWorkspacePermission("sponsoring:edit").catch(() => null);
  if (!context) return { ok: false as const, error: "FORBIDDEN" };
  const supabase = await createSupabaseServerClient();
  const { companyId, kind, occurredOn, summary, newStatus, nextStep, nextStepOn } = parsed.data;

  const { error } = await supabase.from("sponsor_activities").insert({
    organization_id: context.organizationId,
    company_id: companyId,
    kind,
    occurred_on: occurredOn,
    summary,
    created_by: context.clerkUserId,
  });
  if (error) return { ok: false as const, error: "SPONSORING_FAILED" };

  const change: Record<string, string | null> = {};
  if (newStatus) change.status = newStatus;
  if (nextStep !== null) change.next_step = nextStep || null;
  if (nextStepOn !== null) change.next_step_on = nextStepOn || null;
  if (Object.keys(change).length) {
    const { error: updateError } = await supabase.from("sponsor_companies").update(change).eq("id", companyId).eq("organization_id", context.organizationId);
    if (updateError) return { ok: false as const, error: "SPONSORING_FAILED" };
  }
  return { ok: true as const };
}

export async function deleteActivity(id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return { ok: false as const, error: "INVALID_ACTIVITY" };
  const context = await requireWorkspacePermission("sponsoring:edit").catch(() => null);
  if (!context) return { ok: false as const, error: "FORBIDDEN" };
  const supabase = await createSupabaseServerClient();
  /* The database lets only the author or a lead delete; a refused delete removes nothing. */
  const { data, error } = await supabase.from("sponsor_activities").delete().eq("id", id).eq("organization_id", context.organizationId).select("id");
  return error || !data?.length ? { ok: false as const, error: "FORBIDDEN" } : { ok: true as const };
}

/** Who is in the workspace, and for leads who could be added. */
export async function getSponsoringTeam() {
  return loadSponsoringTeam();
}

export async function setSponsoringMember(input: { clerkUserId: string; role: WorkspaceRole }) {
  const parsed = memberSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_ROLE" };
  const context = await requireWorkspacePermission("sponsoring:team").catch(() => null);
  if (!context) return { ok: false as const, error: "FORBIDDEN" };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_workspace_member", {
    p_organization_id: context.organizationId,
    p_workspace_key: "sponsoring",
    p_clerk_user_id: parsed.data.clerkUserId,
    p_role: parsed.data.role,
  });
  return error ? { ok: false as const, error: failureName(error.message) } : { ok: true as const };
}

export async function removeSponsoringMember(clerkUserId: string) {
  const context = await requireWorkspacePermission("sponsoring:team").catch(() => null);
  if (!context || !clerkUserId) return { ok: false as const, error: "FORBIDDEN" };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("remove_workspace_member", {
    p_organization_id: context.organizationId,
    p_workspace_key: "sponsoring",
    p_clerk_user_id: clerkUserId,
  });
  return error ? { ok: false as const, error: failureName(error.message) } : { ok: true as const };
}
