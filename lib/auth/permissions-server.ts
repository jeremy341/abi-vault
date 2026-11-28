import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  AuthorizationError,
  requireClerkContext,
} from "@/lib/auth/session";
import { getMyRestriction } from "@/lib/auth/restriction";
import {
  WORKSPACE_PERMISSIONS,
  isWorkspaceKey,
  isWorkspaceRole,
  type WorkspacePermission,
} from "@/features/workspaces/registry";
import {
  PERMISSIONS,
  hasPermission,
  type AppRole,
} from "@/features/auth/permissions";

export async function requirePermission(
  permission: keyof typeof PERMISSIONS,
) {
  const context = await requireClerkContext();
  const supabase = await createSupabaseServerClient();
  const { data: membership, error } = await supabase
    .from("committee_memberships")
    .select("role")
    .eq("organization_id", context.organizationId)
    .eq("clerk_user_id", context.clerkUserId)
    .eq("status", "active")
    .maybeSingle();

  if (error || !membership) throw new AuthorizationError();

  const role = membership.role as AppRole;
  if (!hasPermission(role, permission)) throw new AuthorizationError();

  /* Some actions use the service role, so this check cannot rest on the database policies alone.
     If it cannot be answered, access is refused. */
  const { failed, restriction } = await getMyRestriction(context.organizationId);
  if (failed || restriction) throw new AuthorizationError();

  return { ...context, role };
}

/** Allows only admins or currently appointed, active student auditors into read-only audit actions. */
export async function requireAuditAccess() {
  const context = await requireClerkContext();
  const supabase = await createSupabaseServerClient();
  const { data: membership, error: membershipError } = await supabase
    .from("committee_memberships")
    .select("role")
    .eq("organization_id", context.organizationId)
    .eq("clerk_user_id", context.clerkUserId)
    .eq("status", "active")
    .maybeSingle();

  if (membershipError || !membership) throw new AuthorizationError();

  const role = membership.role as AppRole;
  if (role !== "admin") {
    if (role !== "student") throw new AuthorizationError();
    const { data: auditor, error: auditorError } = await supabase
      .from("finance_auditors")
      .select("clerk_user_id")
      .eq("organization_id", context.organizationId)
      .eq("clerk_user_id", context.clerkUserId)
      .maybeSingle();
    if (auditorError || !auditor) throw new AuthorizationError();
  }

  const { failed, restriction } = await getMyRestriction(context.organizationId);
  if (failed || restriction) throw new AuthorizationError();

  return { ...context, role, isAuditor: role === "student" };
}

/** The same check for a workspace other than Finanzen: the role inside that workspace decides. */
export async function requireWorkspacePermission(permission: WorkspacePermission) {
  const context = await requireClerkContext();
  const key = permission.split(":")[0] ?? "";
  if (!isWorkspaceKey(key)) throw new AuthorizationError();

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("my_workspaces", { p_organization_id: context.organizationId });
  if (error) throw new AuthorizationError();
  const mine = ((data ?? []) as { key: string; role: string }[]).find((row) => row.key === key);
  if (!mine || !isWorkspaceRole(mine.role)) throw new AuthorizationError();
  if (!(WORKSPACE_PERMISSIONS[permission] as readonly string[]).includes(mine.role)) throw new AuthorizationError();

  const { failed, restriction } = await getMyRestriction(context.organizationId);
  if (failed || restriction) throw new AuthorizationError();

  return { ...context, workspaceRole: mine.role };
}
