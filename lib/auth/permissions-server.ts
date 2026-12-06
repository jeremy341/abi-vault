import "server-only";

import { AuthorizationError } from "@/lib/auth/session";
import { getRequestContext, getRequestRestriction, getRequestSupabase, getRequestWorkspaces } from "@/lib/auth/request-cache";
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
  const context = await getRequestContext();
  const supabase = await getRequestSupabase();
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
  const { failed, restriction } = await getRequestRestriction(context.organizationId);
  if (failed || restriction) throw new AuthorizationError();

  return { ...context, role };
}

/** Allows only admins or currently appointed, active student auditors into read-only audit actions. */
export async function requireAuditAccess() {
  const context = await getRequestContext();
  const supabase = await getRequestSupabase();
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

  const { failed, restriction } = await getRequestRestriction(context.organizationId);
  if (failed || restriction) throw new AuthorizationError();

  return { ...context, role, isAuditor: role === "student" };
}

/** The same check for a workspace other than Finanzen: the role inside that workspace decides. */
export async function requireWorkspacePermission(permission: WorkspacePermission) {
  const context = await getRequestContext();
  const key = permission.split(":")[0] ?? "";
  if (!isWorkspaceKey(key)) throw new AuthorizationError();

  const [workspaces, { failed, restriction }] = await Promise.all([
    getRequestWorkspaces(context.organizationId),
    getRequestRestriction(context.organizationId),
  ]);
  const { data, error } = workspaces;
  if (error) throw new AuthorizationError();
  const mine = ((data ?? []) as { key: string; role: string }[]).find((row) => row.key === key);
  if (!mine || !isWorkspaceRole(mine.role)) throw new AuthorizationError();
  if (!(WORKSPACE_PERMISSIONS[permission] as readonly string[]).includes(mine.role)) throw new AuthorizationError();

  if (failed || restriction) throw new AuthorizationError();

  return { ...context, workspaceRole: mine.role };
}
