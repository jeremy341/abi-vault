import "server-only";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireClerkContext } from "@/lib/auth/session";
import { requirePermission } from "@/lib/auth/permissions-server";
import { permissionsOf, type AppRole, type Permission } from "@/features/auth/permissions";

export type Access = { role: AppRole | null; permissions: Permission[] };

/** The signed-in person's role and what it allows, read from the database. No role means no access. */
export async function getAccess(): Promise<Access> {
  try {
    const context = await requireClerkContext();
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase
      .from("committee_memberships")
      .select("role")
      .eq("organization_id", context.organizationId)
      .eq("clerk_user_id", context.clerkUserId)
      .eq("status", "active")
      .maybeSingle();
    const role = (data?.role ?? null) as AppRole | null;
    return { role, permissions: permissionsOf(role) };
  } catch {
    return { role: null, permissions: [] };
  }
}

/** For a page that some roles never see: sends everyone else back to the overview. */
export async function guardRoute(permission: Permission) {
  const allowed = await requirePermission(permission).then(() => true, () => false);
  if (!allowed) redirect("/dashboard");
}
