import { BankConnectionsDashboard } from "@/components/accounts/BankConnectionsDashboard";
import { isBankDataEnabled } from "@/lib/open-banking/provider";

export const dynamic = "force-dynamic";

export default function BankConnectionsPage() {
  return <BankConnectionsDashboard enabled={isBankDataEnabled()} />;
}
