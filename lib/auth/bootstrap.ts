import "server-only";

import { auth, clerkClient, currentUser } from "@clerk/nextjs/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { provisionAccountingPeriods, provisionOrganizationDefaults } from "@/lib/auth/provisioning";

function mapOrganizationRole(role: string | null | undefined, metadata?: unknown) {
  if (metadata && typeof metadata === "object") {
    const appRole = (metadata as { abiVaultRole?: unknown }).abiVaultRole;
    if (appRole === "admin" || appRole === "supervisor" || appRole === "student") {
      return appRole;
    }
  }
  if (role === "org:admin" || role === "admin") return "admin" as const;
  if (role === "org:supervisor" || role === "supervisor") return "supervisor" as const;
  return "student" as const;
}

/** Adds the current accounting year only when the live RLS read finds it missing. */
export async function ensureCurrentAccountingPeriods(organizationId: string) {
  await provisionAccountingPeriods(createSupabaseAdminClient(), organizationId);
}

/**
 * Recover a genuinely missing class membership during a signed-in dashboard request.
 * Existing rows, especially removed rows, are left to live membership and webhook state.
 */
export async function ensureCurrentOrganizationData(): Promise<boolean> {
  const session = await auth();
  if (!session.userId || !session.orgId) return false;

  const admin = createSupabaseAdminClient();
  const { data: existingMembership, error: membershipLookupError } = await admin
    .from("committee_memberships")
    .select("status")
    .eq("organization_id", session.orgId)
    .eq("clerk_user_id", session.userId)
    .maybeSingle();
  if (membershipLookupError) throw membershipLookupError;
  if (existingMembership) return existingMembership.status === "active";

  const clerk = await clerkClient();
  const memberships = await clerk.organizations.getOrganizationMembershipList({
    organizationId: session.orgId,
    userId: [session.userId],
    limit: 1,
  });
  const clerkMembership = memberships.data[0];
  if (!clerkMembership) return false;

  const [user, organization] = await Promise.all([
    currentUser(),
    clerk.organizations.getOrganization({ organizationId: session.orgId }),
  ]);
  const displayName = [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim()
    || user?.primaryEmailAddress?.emailAddress
    || "Clerk-Nutzer";
  const clerkRole = session.orgRole ?? clerkMembership.role ?? null;

  const [committee, profile] = await Promise.all([
    admin.from("committees").upsert({
      organization_id: session.orgId,
      name: organization.name,
    }, { onConflict: "organization_id", ignoreDuplicates: true }),
    admin.from("profiles").upsert({
      clerk_user_id: session.userId,
      display_name: displayName,
      email: user?.primaryEmailAddress?.emailAddress ?? "",
      status: "active",
    }, { onConflict: "clerk_user_id", ignoreDuplicates: true }),
  ]);
  if (committee.error) throw committee.error;
  if (profile.error) throw profile.error;

  /* Do required class setup before granting the new membership. A partial failure retries safely. */
  await provisionOrganizationDefaults(admin, session.orgId);

  const { error: membershipError } = await admin.from("committee_memberships").upsert({
    organization_id: session.orgId,
    clerk_user_id: session.userId,
    role: mapOrganizationRole(clerkRole, clerkMembership.publicMetadata),
    clerk_role: clerkRole,
    status: "active",
  }, { onConflict: "organization_id,clerk_user_id", ignoreDuplicates: true });
  if (membershipError) throw membershipError;

  return true;
}
