import { loadSponsoringData } from "@/features/sponsoring/data";
import { SponsoringPackagesPage } from "@/components/sponsoring/packages/SponsoringPackagesPage";

export default async function SponsoringPackagesRoute() {
  const result = await loadSponsoringData().catch(() => null);
  return <SponsoringPackagesPage initialData={result?.ok ? result : null} />;
}
