"use server";

import { requireWorkspacePermission } from "@/lib/auth/permissions-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { companySchema, activitySchema, memberSchema, type ActivityInput, type ActivityKind, type CompanyInput, type SponsorStatus } from "@/features/sponsoring/schemas/sponsoring";
import { readSponsorBookings, type SponsorBooking } from "@/features/sponsoring/schemas/actual-bookings";
import type { WorkspaceRole } from "@/features/workspaces/registry";

export type SponsorCompany = {
  id: string;
  name: string;
  branch: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  website: string;
  status: SponsorStatus;
  ownerId: string | null;
  ownerName: string | null;
  askedMinor: number | null;
  pledgedMinor: number | null;
  nextStep: string;
  nextStepOn: string;
  notes: string;
  packageId: string | null;
  packageName: string | null;
  booking: SponsorBooking | null;
  updatedAt: string;
  lastContactOn: string | null;
  activityCount: number;
};

export type SponsorActivity = {
  id: string;
  companyId: string;
  companyName: string;
  kind: ActivityKind;
  occurredOn: string;
  summary: string;
  authorId: string;
  authorName: string;
  canDelete: boolean;
};

export type SponsorTeamMember = {
  id: string;
  name: string;
  email: string;
  /** Admins of the class lead every workspace without being listed in it. */
  role: WorkspaceRole;
  viaAdmin: boolean;
  isSelf: boolean;
};

const FAILURES = ["FORBIDDEN", "INVALID_ROLE", "SELF_CHANGE_NOT_ALLOWED", "MEMBERSHIP_NOT_FOUND", "WORKSPACE_NOT_FOUND"] as const;
const failureName = (message: string) => FAILURES.find((name) => message.includes(name)) ?? "SPONSORING_FAILED";

async function names(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, ids: string[]) {
  const unique = [...new Set(ids.filter(Boolean))];
  const { data } = unique.length
    ? await supabase.from("profiles").select("clerk_user_id, display_name, email").in("clerk_user_id", unique)
    : { data: [] as { clerk_user_id: string; display_name: string | null; email: string | null }[] };
  return new Map((data ?? []).map((item) => [item.clerk_user_id, item.display_name || item.email || "Unbekannt"]));
}

// Read beyond PostgREST's default row limit; otherwise the overview silently undercounts.
async function activeCompanies(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, org: string) {
  const pageSize = 500;
  const page = (offset: number) => supabase.from("sponsor_companies").select("id, name, branch, contact_name, contact_email, contact_phone, website, status, owner_clerk_user_id, asked_amount_minor, pledged_amount_minor, next_step, next_step_on, notes, package_id, ledger_transaction_id, updated_at").eq("organization_id", org).is("archived_at", null).order("name").order("id").range(offset, offset + pageSize - 1);
  const first = await page(0);
  if (first.error || !first.data) return first;
  const items = [...first.data];
  for (let offset = pageSize; items.length === offset; offset += pageSize) {
    const next = await page(offset);
    if (next.error || !next.data) return next;
    items.push(...next.data);
  }
  return { data: items, error: null };
}

/** Everything the Sponsoring pages show, in batched reads. */
export async function getSponsoringData() {
  const context = await requireWorkspacePermission("sponsoring:view");
  const supabase = await createSupabaseServerClient();
  const org = context.organizationId;
  const [companies, activities, packages, bookings] = await Promise.all([
    activeCompanies(supabase, org),
    supabase.from("sponsor_activities").select("id, company_id, kind, occurred_on, summary, created_by").eq("organization_id", org).order("occurred_on", { ascending: false }).order("created_at", { ascending: false }).limit(400),
    supabase.from("sponsor_packages").select("id, name").eq("organization_id", org),
    supabase.rpc("sponsor_actual_bookings", { p_organization_id: org }),
  ]);
  const ledger = readSponsorBookings(bookings.data, Boolean(bookings.error));
  const packageName = new Map((packages.data ?? []).map((item) => [item.id as string, item.name as string]));
  if (companies.error || activities.error) return { ok: false as const };

  const people = await names(supabase, [
    ...(companies.data ?? []).map((item) => item.owner_clerk_user_id ?? ""),
    ...(activities.data ?? []).map((item) => item.created_by),
  ]);
  /* A note is history but not contact: only the other kinds move "last contact". */
  const byCompany = new Map<string, { last: string | null; count: number }>();
  for (const item of activities.data ?? []) {
    const entry = byCompany.get(item.company_id) ?? { last: null, count: 0 };
    entry.count += 1;
    if (item.kind !== "note" && (!entry.last || item.occurred_on > entry.last)) entry.last = item.occurred_on;
    byCompany.set(item.company_id, entry);
  }
  const lead = context.workspaceRole === "lead";

  const items: SponsorCompany[] = (companies.data ?? []).map((item) => ({
    id: item.id,
    name: item.name,
    branch: item.branch ?? "",
    contactName: item.contact_name ?? "",
    contactEmail: item.contact_email ?? "",
    contactPhone: item.contact_phone ?? "",
    website: item.website ?? "",
    status: item.status,
    ownerId: item.owner_clerk_user_id,
    ownerName: item.owner_clerk_user_id ? people.get(item.owner_clerk_user_id) ?? "Unbekannt" : null,
    askedMinor: item.asked_amount_minor === null ? null : Number(item.asked_amount_minor),
    pledgedMinor: item.pledged_amount_minor === null ? null : Number(item.pledged_amount_minor),
    nextStep: item.next_step ?? "",
    nextStepOn: item.next_step_on ?? "",
    notes: item.notes ?? "",
    packageId: item.package_id ?? null,
    packageName: item.package_id ? packageName.get(item.package_id) ?? null : null,
    booking: ledger.forCompany(item.id, item.ledger_transaction_id),
    updatedAt: item.updated_at,
    lastContactOn: byCompany.get(item.id)?.last ?? null,
    activityCount: byCompany.get(item.id)?.count ?? 0,
  }));
  const companyName = new Map(items.map((item) => [item.id, item.name]));
  const history: SponsorActivity[] = (activities.data ?? [])
    .filter((item) => companyName.has(item.company_id))
    .map((item) => ({
      id: item.id,
      companyId: item.company_id,
      companyName: companyName.get(item.company_id) ?? "",
      kind: item.kind,
      occurredOn: item.occurred_on,
      summary: item.summary,
      authorId: item.created_by,
      authorName: people.get(item.created_by) ?? "Unbekannt",
      canDelete: lead || item.created_by === context.clerkUserId,
    }));
  return { ok: true as const, companies: items, activities: history, ledgerAccess: ledger.access };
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
  const context = await requireWorkspacePermission("sponsoring:view");
  const supabase = await createSupabaseServerClient();
  const org = context.organizationId;
  const [workspace, memberships, classMembers] = await Promise.all([
    supabase.from("workspaces").select("id").eq("organization_id", org).eq("key", "sponsoring").maybeSingle(),
    supabase.from("workspace_memberships").select("clerk_user_id, role, workspace_id").eq("organization_id", org),
    supabase.from("committee_memberships").select("clerk_user_id, role").eq("organization_id", org).eq("status", "active"),
  ]);
  if (workspace.error || memberships.error || classMembers.error || !workspace.data) return { ok: false as const };

  const inWorkspace = (memberships.data ?? []).filter((item) => item.workspace_id === workspace.data?.id);
  const admins = (classMembers.data ?? []).filter((item) => item.role === "admin").map((item) => item.clerk_user_id);
  const profiles = await supabase
    .from("profiles")
    .select("clerk_user_id, display_name, email")
    .in("clerk_user_id", [...new Set([...inWorkspace.map((item) => item.clerk_user_id), ...(classMembers.data ?? []).map((item) => item.clerk_user_id)])]);
  if (profiles.error) return { ok: false as const };
  const profile = new Map((profiles.data ?? []).map((item) => [item.clerk_user_id, item]));
  const describe = (id: string) => ({ name: profile.get(id)?.display_name || profile.get(id)?.email || "Unbekannt", email: profile.get(id)?.email ?? "" });

  const team: SponsorTeamMember[] = [
    ...admins.map((id) => ({ id, ...describe(id), role: "lead" as const, viaAdmin: true, isSelf: id === context.clerkUserId })),
    ...inWorkspace.filter((item) => !admins.includes(item.clerk_user_id)).map((item) => ({ id: item.clerk_user_id, ...describe(item.clerk_user_id), role: item.role as WorkspaceRole, viaAdmin: false, isSelf: item.clerk_user_id === context.clerkUserId })),
  ];
  const taken = new Set(team.map((item) => item.id));
  const candidates = context.workspaceRole === "lead"
    ? (classMembers.data ?? []).filter((item) => !taken.has(item.clerk_user_id)).map((item) => ({ id: item.clerk_user_id, ...describe(item.clerk_user_id) }))
    : [];
  return { ok: true as const, team, candidates, canManage: context.workspaceRole === "lead" };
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
