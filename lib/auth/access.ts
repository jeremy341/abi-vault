import "server-only";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireClerkContext } from "@/lib/auth/session";
import { requireAuditAccess, requirePermission, requireWorkspacePermission } from "@/lib/auth/permissions-server";
import { permissionsForAccess, type AppRole, type FinancePermission, type Permission } from "@/features/auth/permissions";
import {
  WORKSPACE_NAMES,
  isWorkspaceKey,
  isWorkspaceRole,
  workspacePermissionsOf,
  type WorkspaceAccess,
  type WorkspacePermission,
} from "@/features/workspaces/registry";

export type Access = {
  /** The class role. It governs Finanzen. */
  role: AppRole | null;
  /** True only for an active student with a current Kassenprüfer assignment. */
  isAuditor: boolean;
  /** Everything the person may do, in every workspace they can enter. */
  permissions: Permission[];
  /** The workspaces they can enter. Finanzen first. */
  workspaces: WorkspaceAccess[];
};

const NO_ACCESS: Access = { role: null, isAuditor: false, permissions: [], workspaces: [] };

/** The signed-in person's role and what it allows, read from the database. No role means no access. */
export async function getAccess(): Promise<Access> {
  try {
    const context = await requireClerkContext();
    const supabase = await createSupabaseServerClient();
    const [membership, mine, auditor] = await Promise.all([
      supabase
        .from("committee_memberships")
        .select("role")
        .eq("organization_id", context.organizationId)
        .eq("clerk_user_id", context.clerkUserId)
        .eq("status", "active")
        .maybeSingle(),
      supabase.rpc("my_workspaces", { p_organization_id: context.organizationId }),
      supabase
        .from("finance_auditors")
        .select("clerk_user_id")
        .eq("organization_id", context.organizationId)
        .eq("clerk_user_id", context.clerkUserId)
        .maybeSingle(),
    ]);
    const role = (membership.data?.role ?? null) as AppRole | null;
    if (!role) return NO_ACCESS;

    const isAuditor = role === "student" && !auditor.error && auditor.data !== null;
    const permissions: Permission[] = [...permissionsForAccess(role, isAuditor) as FinancePermission[]];
    const workspaces: WorkspaceAccess[] = [{ key: "finance", name: WORKSPACE_NAMES.finance, role }];
    /* If the workspace list cannot be read, only Finanzen is offered; nothing extra is granted. */
    for (const row of (mine.error ? [] : mine.data ?? []) as { key: string; name: string; role: string }[]) {
      if (!isWorkspaceKey(row.key) || row.key === "finance" || !isWorkspaceRole(row.role)) continue;
      workspaces.push({ key: row.key, name: row.name, role: row.role });
      permissions.push(...workspacePermissionsOf(row.role));
    }
    return { role, isAuditor, permissions, workspaces };
  } catch {
    return NO_ACCESS;
  }
}

/** For a Finanzen page that some roles never see: sends everyone else back to the overview. */
export async function guardRoute(permission: FinancePermission) {
  const allowed = await (permission === "viewAuditArea" ? requireAuditAccess() : requirePermission(permission))
    .then(() => true, () => false);
  if (!allowed) redirect("/dashboard");
}

/** For a page of another workspace: sends everyone without access back to the overview. */
export async function guardWorkspaceRoute(permission: WorkspacePermission) {
  const allowed = await requireWorkspacePermission(permission).then(() => true, () => false);
  if (!allowed) redirect("/dashboard");
}
