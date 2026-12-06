import { Kassenbericht } from "@/components/finance/report/Kassenbericht";
import { currentBerlinMonth } from "@/features/reports/month";
import { getKassenbericht } from "@/features/finance/report/actions";

export const dynamic = "force-dynamic";

export default async function KassenberichtPage() {
  const currentMonth = currentBerlinMonth();
  const initialResult = await getKassenbericht();
  return <Kassenbericht initialResult={initialResult} currentMonth={currentMonth} />;
}
