import { Kassenbericht } from "@/components/finance/report/Kassenbericht";
import { getKassenbericht } from "@/features/finance/report/actions";

export const dynamic = "force-dynamic";

export default async function KassenberichtPage() {
  const initialResult = await getKassenbericht();
  return <Kassenbericht initialResult={initialResult} />;
}
