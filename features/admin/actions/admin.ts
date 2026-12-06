"use server";

import { z } from "zod";
import { requirePermission } from "@/lib/auth/permissions-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { describeChange, type ChangeDetail, type ChangeRow, type ChangeTopic } from "@/features/admin/change-sentence";
import { restrictSchema, liftSchema, untilFor } from "@/features/admin/schemas/restrictions";

const AUDIT_CHUNK = 1000;
const AUDIT_CAP = 5000;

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
  topic: ChangeTopic;
  /** The whole change as one German sentence, for example "Anna hat die Buchung „Druckkosten“ geändert". */
  sentence: string;
  /** What changed, field by field, from an allow-list. Shown only behind "Details anzeigen". */
  details: ChangeDetail[];
  actorId: string | null;
  actor: string;
  reason: string | null;
};

/** Everyone in the class with what they recorded and any lock or ban. */
export async function getAdminMembers() {
  const context = await requirePermission("manageMemberships");
  const supabase = await createSupabaseServerClient();
  const org = context.organizationId;

  const [memberships, restrictions, activity] = await Promise.all([
    supabase.from("committee_memberships").select("clerk_user_id, role, status, created_at").eq("organization_id", org).order("created_at"),
    supabase.from("member_restrictions").select("id, clerk_user_id, kind, reason, until_at, created_at, created_by, lifted_at, lifted_by, lift_reason").eq("organization_id", org).order("created_at", { ascending: false }),
    supabase.rpc("member_activity", { p_organization_id: org }),
  ]);
  if (memberships.error || restrictions.error || activity.error) return { ok: false as const };

  const ids = [...new Set([
    ...(memberships.data ?? []).map((item) => item.clerk_user_id),
    ...(restrictions.data ?? []).flatMap((item) => [item.created_by, item.lifted_by]).filter(Boolean) as string[],
  ])];
  const profiles = ids.length
    ? await supabase.from("profiles").select("clerk_user_id, display_name, email").in("clerk_user_id", ids)
    : { data: [], error: null };
  if (profiles.error) return { ok: false as const };
  const profileById = new Map((profiles.data ?? []).map((item) => [item.clerk_user_id, item]));
  const nameOf = (id: string | null) => (id ? profileById.get(id)?.display_name || profileById.get(id)?.email || "Unbekannt" : "System");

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

  return { ok: true as const, members };
}

/** The full change log with names and reasons, which only admins may read. */
export async function getAdminProtocol() {
  const context = await requirePermission("manageMemberships");
  const supabase = await createSupabaseServerClient();
  const org = context.organizationId;

  const rows: ChangeRow[] = [];
  for (let from = 0; rows.length <= AUDIT_CAP; from += AUDIT_CHUNK) {
    const page = await supabase
      .from("audit_logs")
      .select("id, table_name, action, old_values, new_values, actor_clerk_user_id, reason, created_at")
      .eq("organization_id", org)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + AUDIT_CHUNK - 1);
    if (page.error) return { ok: false as const };
    rows.push(...(page.data ?? []) as ChangeRow[]);
    if ((page.data ?? []).length < AUDIT_CHUNK) break;
  }

  const memberships = await supabase.from("committee_memberships").select("clerk_user_id").eq("organization_id", org);
  if (memberships.error) return { ok: false as const };
  const ids = [...new Set([
    ...(memberships.data ?? []).map((item) => item.clerk_user_id),
    ...rows.map((item) => item.actor_clerk_user_id).filter(Boolean) as string[],
  ])];
  const profiles = ids.length
    ? await supabase.from("profiles").select("clerk_user_id, display_name, email").in("clerk_user_id", ids)
    : { data: [], error: null };
  if (profiles.error) return { ok: false as const };
  const names = new Map((profiles.data ?? []).map((item) => [item.clerk_user_id, item.display_name || item.email || "Unbekannt"]));
  for (const id of ids) if (!names.has(id)) names.set(id, "Unbekannt");

  /* Only used to say which Kasse or Bereich a line is about; if they cannot be read the sentence just says "eine Kasse". */
  const [wallets, workspaces] = await Promise.all([
    supabase.from("wallets").select("id, name").eq("organization_id", org),
    supabase.from("workspaces").select("id, name").eq("organization_id", org),
  ]);
  const lookups = {
    names,
    wallets: new Map((wallets.data ?? []).map((item) => [item.id as string, item.name as string])),
    workspaces: new Map((workspaces.data ?? []).map((item) => [item.id as string, item.name as string])),
  };

  const entries: AdminAuditEntry[] = rows.slice(0, AUDIT_CAP).map((row) => {
    const { sentence, topic, details } = describeChange(row, lookups);
    return {
      id: row.id,
      at: row.created_at,
      topic,
      sentence,
      details,
      actorId: row.actor_clerk_user_id,
      actor: row.actor_clerk_user_id ? names.get(row.actor_clerk_user_id) ?? "Unbekannt" : "System",
      reason: row.reason,
    };
  });

  return { ok: true as const, entries, capped: rows.length > AUDIT_CAP };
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
