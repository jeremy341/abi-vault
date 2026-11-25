import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import ResponsiveDashboardShell from "@/components/presentation/ResponsiveDashboardShell";
import { FinanceCacheLifecycle } from "@/components/finance-cache-lifecycle";
import { Page } from "@/components/kit";
import { ensureCurrentOrganizationData } from "@/lib/auth/bootstrap";
import { isLocalMode } from "@/lib/auth/local";

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  if (isLocalMode()) {
    return (
      <ResponsiveDashboardShell>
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

  return (
    <ResponsiveDashboardShell>
      <FinanceCacheLifecycle />
      {orgId ? children : (
        <Page title="Kein Arbeitsbereich ausgewählt" width="narrow" description="Tritt dem Abi-Arbeitsbereich über einen Einladungslink bei oder wähle einen aktiven Arbeitsbereich aus." />
      )}
    </ResponsiveDashboardShell>
  );
}
