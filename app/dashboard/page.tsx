import AdaptiveDashboardPage from "@/components/presentation/AdaptiveDashboardPage";
import { getFinanceOverviewSnapshot } from "@/features/finance/actions/queries";

export default async function DashboardPage() {
  let initialResult: Awaited<ReturnType<typeof getFinanceOverviewSnapshot>>;
  try {
    initialResult = await getFinanceOverviewSnapshot();
  } catch {
    initialResult = { ok: false };
  }
  return <AdaptiveDashboardPage initialResult={initialResult} />;
}
