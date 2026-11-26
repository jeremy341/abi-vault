import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import ResponsiveDashboardShell from "@/components/presentation/ResponsiveDashboardShell";
import { FinanceCacheLifecycle } from "@/components/finance-cache-lifecycle";
import { Page } from "@/components/kit";
import { ensureCurrentOrganizationData } from "@/lib/auth/bootstrap";
import { isLocalMode } from "@/lib/auth/local";
import { requirePermission } from "@/lib/auth/permissions-server";
import { getMyRestriction } from "@/lib/auth/restriction";
import { requireClerkContext } from "@/lib/auth/session";
import { RestrictedScreen } from "@/components/admin/RestrictedScreen";

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  if (isLocalMode()) {
    const { organizationId } = await requireClerkContext();
    const { restriction } = await getMyRestriction(organizationId);
    if (restriction) return <RestrictedScreen restriction={restriction} canSignOut={false} />;
    return (
      <ResponsiveDashboardShell canManageBanking canAdmin>
        <FinanceCacheLifecycle />
        {children}
      </ResponsiveDashboardShell>
    );
  }

  const { isAuthenticated, orgId } = await auth();

  if (!isAuthenticated) {
    redirect("/sign-in");
  }
  if (orgId) await ensureCurrentOrganizationData();
  if (orgId) {
    const { restriction } = await getMyRestriction(orgId);
    if (restriction) return <RestrictedScreen restriction={restriction} canSignOut />;
  }
  /* The role in the database decides; Clerk's role does not tell supervisors apart. */
  const canManageBanking = orgId
    ? await requirePermission("manageWallets").then(() => true, () => false)
    : false;
  const canAdmin = orgId
    ? await requirePermission("manageMemberships").then(() => true, () => false)
    : false;

  return (
    <ResponsiveDashboardShell canManageBanking={canManageBanking} canAdmin={canAdmin}>
      <FinanceCacheLifecycle />
      {orgId ? children : (
        <Page title="Kein Arbeitsbereich ausgewählt" width="narrow" description="Tritt dem Abi-Arbeitsbereich über einen Einladungslink bei oder wähle einen aktiven Arbeitsbereich aus." />
      )}
    </ResponsiveDashboardShell>
  );
}
