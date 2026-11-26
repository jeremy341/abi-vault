import { notFound } from "next/navigation";
import { BankConnectionsDashboard } from "@/components/accounts/BankConnectionsDashboard";
import { requirePermission } from "@/lib/auth/permissions-server";
import { isBankDataEnabled } from "@/lib/open-banking/provider";

export const dynamic = "force-dynamic";

export default async function BankConnectionsPage() {
  /* Only admins and supervisors may see this area at all. */
  const allowed = await requirePermission("manageWallets").then(() => true, () => false);
  if (!allowed) notFound();
  return <BankConnectionsDashboard enabled={isBankDataEnabled()} />;
}
