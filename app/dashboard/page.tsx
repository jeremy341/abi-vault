import AdaptiveDashboardPage from "@/components/presentation/AdaptiveDashboardPage";
import { getFinanceOverviewSnapshot } from "@/features/finance/actions/queries";
import { getFinanceTodo } from "@/features/finance/actions/todo";

export default async function DashboardPage() {
  const [initialResult, initialTodo] = await Promise.all([
    getFinanceOverviewSnapshot().catch(() => ({ ok: false as const })),
    /* Refused for students, who see no list. */
    getFinanceTodo().catch(() => ({ ok: false as const })),
  ]);
  return <AdaptiveDashboardPage initialResult={initialResult} initialTodo={initialTodo} />;
}
