import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import ResponsiveDashboardShell from "@/components/presentation/ResponsiveDashboardShell";
import { FinanceCacheLifecycle } from "@/components/finance-cache-lifecycle";
import { AccessProvider } from "@/components/auth/AccessProvider";
import { Page } from "@/components/kit";
import { AuthFrame, WorkspaceOpening } from "@/components/auth/AuthFrame";
import { ensureCurrentOrganizationData } from "@/lib/auth/bootstrap";
import { reimbursementsAvailable } from "@/features/reimbursements/data/access";
import { getAccess } from "@/lib/auth/access";
import { isLocalMode } from "@/lib/auth/local";
import { getMyRestriction } from "@/lib/auth/restriction";
import { requireClerkContext } from "@/lib/auth/session";
import { RestrictedScreen } from "@/components/admin/RestrictedScreen";

async function DashboardContent({ children }: Readonly<{ children: React.ReactNode }>) {
  const localMode = isLocalMode();
  const session = localMode ? null : await auth();
  if (session && !session.isAuthenticated) redirect("/sign-in");
  const orgId = session?.orgId;

  if (localMode) {
    const { organizationId } = await requireClerkContext();
    const { restriction } = await getMyRestriction(organizationId);
    if (restriction) return <RestrictedScreen restriction={restriction} canSignOut={false} />;
    /* The local account's role is read from the database like any other, so each role can be tried. */
    const access = await getAccess();
    return (
      <AccessProvider localMode role={access.role} permissions={access.permissions} workspaces={access.workspaces}>
        <ResponsiveDashboardShell showReimbursements={reimbursementsAvailable()}>
          <FinanceCacheLifecycle />
          {children}
        </ResponsiveDashboardShell>
      </AccessProvider>
    );
  }

  if (orgId) await ensureCurrentOrganizationData();
  if (orgId) {
    const { restriction } = await getMyRestriction(orgId);
    if (restriction) return <RestrictedScreen restriction={restriction} canSignOut />;
  }
  /* The role in the database decides; Clerk's role does not tell supervisors apart. */
  const access = orgId ? await getAccess() : { role: null, permissions: [], workspaces: [] };

  return (
    <AccessProvider role={access.role} permissions={access.permissions} workspaces={access.workspaces}>
      <ResponsiveDashboardShell showReimbursements={reimbursementsAvailable()}>
        <FinanceCacheLifecycle />
        {orgId ? children : (
          <Page title="Kein Arbeitsbereich ausgewählt" width="narrow" description="Tritt dem Abi-Arbeitsbereich über einen Einladungslink bei oder wähle einen aktiven Arbeitsbereich aus." />
        )}
      </ResponsiveDashboardShell>
    </AccessProvider>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<AuthFrame><WorkspaceOpening /></AuthFrame>}>
      <DashboardContent>{children}</DashboardContent>
    </Suspense>
  );
}
