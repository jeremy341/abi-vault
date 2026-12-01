import "server-only";

import { requireWorkspacePermission } from "@/lib/auth/permissions-server";
import { getRequestSupabase } from "@/lib/auth/request-cache";
import { readSponsorBookings } from "@/features/sponsoring/schemas/actual-bookings";
import type { WorkspaceRole } from "@/features/workspaces/registry";
import type { SponsorActivity, SponsorCompany, SponsorPackage, SponsorTeamMember } from "./types";

async function names(supabase: Awaited<ReturnType<typeof getRequestSupabase>>, ids: string[]) {
  const unique = [...new Set(ids.filter(Boolean))];
  const { data } = unique.length
    ? await supabase.from("profiles").select("clerk_user_id, display_name, email").in("clerk_user_id", unique)
    : { data: [] as { clerk_user_id: string; display_name: string | null; email: string | null }[] };
  return new Map((data ?? []).map((item) => [item.clerk_user_id, item.display_name || item.email || "Unbekannt"]));
}

/* Read beyond PostgREST's default row limit; otherwise the overview silently undercounts. */
async function activeCompanies(supabase: Awaited<ReturnType<typeof getRequestSupabase>>, org: string) {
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

/** Live read shared by server-seeded pages and the post-mutation refresh action. */
export async function loadSponsoringData() {
  const context = await requireWorkspacePermission("sponsoring:view");
  const supabase = await getRequestSupabase();
  const org = context.organizationId;
  const [companies, activities, packages, bookings] = await Promise.all([
    activeCompanies(supabase, org),
    supabase.from("sponsor_activities").select("id, company_id, kind, occurred_on, summary, created_by").eq("organization_id", org).order("occurred_on", { ascending: false }).order("created_at", { ascending: false }).limit(400),
    supabase.from("sponsor_packages").select("id, name, amount_minor, benefits, sort_order, archived_at").eq("organization_id", org).order("sort_order").order("created_at"),
    supabase.rpc("sponsor_actual_bookings", { p_organization_id: org }),
  ]);
  const ledger = readSponsorBookings(bookings.data, Boolean(bookings.error));
  if (companies.error || activities.error || packages.error) return { ok: false as const };

  const people = await names(supabase, [
    ...(companies.data ?? []).map((item) => item.owner_clerk_user_id ?? ""),
    ...(activities.data ?? []).map((item) => item.created_by),
  ]);
  const packageName = new Map((packages.data ?? []).map((item) => [item.id as string, item.name as string]));
  const sponsorPackages: SponsorPackage[] = (packages.data ?? []).map((item) => ({
    id: item.id,
    name: item.name,
    amountMinor: Number(item.amount_minor),
    benefits: item.benefits ?? "",
    sortOrder: item.sort_order,
    archivedAt: item.archived_at,
  }));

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
  return { ok: true as const, viewerId: context.clerkUserId, companies: items, activities: history, packages: sponsorPackages, ledgerAccess: ledger.access };
}

/** Who is in the workspace, and for leads who could be added. */
export async function loadSponsoringTeam() {
  const context = await requireWorkspacePermission("sponsoring:view");
  const supabase = await getRequestSupabase();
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
