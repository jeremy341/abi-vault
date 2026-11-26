"use server";

import { z } from "zod";
import { requirePermission } from "@/lib/auth/permissions-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { describeAudit, type AuditRow } from "@/lib/admin/audit";
import { restrictSchema, liftSchema, untilFor } from "@/features/admin/schemas/restrictions";

const AUDIT_LIMIT = 300;

export type AdminRestriction = {
  id: string;
  kind: "locked" | "banned";
  reason: string;
  until: string | null;
  createdAt: string;
  createdBy: string;
  liftedAt: string | null;
  liftedBy: string | null;
  liftReason: string | null;
  /** In force right now: not lifted and not run out. */
  active: boolean;
};

export type AdminMember = {
  id: string;
  name: string;
  email: string;
  role: "admin" | "supervisor" | "student";
  status: "active" | "invited" | "removed";
  since: string;
  isSelf: boolean;
  bookings: number;
  receipts: number;
  cashCounts: number;
  lastActivity: string | null;
  restrictions: AdminRestriction[];
};

export type AdminAuditEntry = {
  id: string;
  at: string;
  area: string;
  title: string;
  actorId: string | null;
  actor: string;
  reason: string | null;
};

export async function getAdminOverview() {
  const context = await requirePermission("manageMemberships");
  const supabase = await createSupabaseServerClient();
  const org = context.organizationId;

  const [memberships, restrictions, activity, audit] = await Promise.all([
    supabase.from("committee_memberships").select("clerk_user_id, role, status, created_at").eq("organization_id", org).order("created_at"),
    supabase.from("member_restrictions").select("id, clerk_user_id, kind, reason, until_at, created_at, created_by, lifted_at, lifted_by, lift_reason").eq("organization_id", org).order("created_at", { ascending: false }),
    supabase.rpc("member_activity", { p_organization_id: org }),
    supabase.from("audit_logs").select("id, table_name, action, old_values, new_values, actor_clerk_user_id, reason, created_at").eq("organization_id", org).order("created_at", { ascending: false }).limit(AUDIT_LIMIT),
  ]);
  if (memberships.error || restrictions.error || activity.error || audit.error) return { ok: false as const };

  const ids = [...new Set([
    ...(memberships.data ?? []).map((item) => item.clerk_user_id),
    ...(audit.data ?? []).map((item) => item.actor_clerk_user_id).filter(Boolean) as string[],
  ])];
  const profiles = ids.length
    ? await supabase.from("profiles").select("clerk_user_id, display_name, email").in("clerk_user_id", ids)
    : { data: [], error: null };
  if (profiles.error) return { ok: false as const };
  const profileById = new Map((profiles.data ?? []).map((item) => [item.clerk_user_id, item]));
  const names = new Map(ids.map((id) => [id, profileById.get(id)?.display_name || profileById.get(id)?.email || "Unbekannt"]));
  const nameOf = (id: string | null) => (id ? names.get(id) ?? "Unbekannt" : "System");

  type Activity = { clerk_user_id: string; bookings: number; receipts: number; cash_counts: number; last_activity_at: string | null };
  const activityById = new Map(((activity.data ?? []) as Activity[]).map((item) => [item.clerk_user_id, item]));
  const now = Date.now();

  const members: AdminMember[] = (memberships.data ?? []).map((item) => {
    const done = activityById.get(item.clerk_user_id);
    return {
      id: item.clerk_user_id,
      name: nameOf(item.clerk_user_id),
      email: profileById.get(item.clerk_user_id)?.email ?? "",
      role: item.role,
      status: item.status,
      since: item.created_at,
      isSelf: item.clerk_user_id === context.clerkUserId,
      bookings: done?.bookings ?? 0,
      receipts: done?.receipts ?? 0,
      cashCounts: done?.cash_counts ?? 0,
      lastActivity: done?.last_activity_at ?? null,
      restrictions: (restrictions.data ?? []).filter((entry) => entry.clerk_user_id === item.clerk_user_id).map((entry) => ({
        id: entry.id,
        kind: entry.kind,
        reason: entry.reason,
        until: entry.until_at,
        createdAt: entry.created_at,
        createdBy: nameOf(entry.created_by),
        liftedAt: entry.lifted_at,
        liftedBy: entry.lifted_by ? nameOf(entry.lifted_by) : null,
        liftReason: entry.lift_reason,
        active: !entry.lifted_at && (!entry.until_at || new Date(entry.until_at).getTime() > now),
      })),
    };
  });

  const entries: AdminAuditEntry[] = ((audit.data ?? []) as AuditRow[]).map((row) => ({
    id: row.id,
    at: row.created_at,
    ...describeAudit(row, names),
    actorId: row.actor_clerk_user_id,
    actor: nameOf(row.actor_clerk_user_id),
    reason: row.reason,
  }));

  return { ok: true as const, members, entries, truncated: entries.length === AUDIT_LIMIT };
}

const DATABASE_ERRORS = ["FORBIDDEN", "SELF_RESTRICTION_NOT_ALLOWED", "LAST_ADMIN_REQUIRED", "MEMBERSHIP_NOT_FOUND", "INVALID_RESTRICTION", "RESTRICTION_NOT_FOUND"] as const;
const errorName = (message: string) => DATABASE_ERRORS.find((name) => message.includes(name)) ?? "ADMIN_FAILED";

export async function restrictMember(input: z.input<typeof restrictSchema>) {
  const parsed = restrictSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_RESTRICTION" };
  const context = await requirePermission("manageMemberships");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("restrict_member", {
    p_organization_id: context.organizationId,
    p_clerk_user_id: parsed.data.clerkUserId,
    p_kind: parsed.data.kind,
    p_reason: parsed.data.reason,
    p_until: parsed.data.kind === "locked" ? untilFor(parsed.data.duration, new Date()) : null,
  });
  return error ? { ok: false as const, error: errorName(error.message) } : { ok: true as const };
}

export async function liftRestriction(input: z.input<typeof liftSchema>) {
  const parsed = liftSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_RESTRICTION" };
  const context = await requirePermission("manageMemberships");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("lift_member_restriction", {
    p_organization_id: context.organizationId,
    p_clerk_user_id: parsed.data.clerkUserId,
    p_reason: parsed.data.reason,
  });
  return error ? { ok: false as const, error: errorName(error.message) } : { ok: true as const };
}
