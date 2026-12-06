import { loadSponsoringData } from "@/features/sponsoring/data";
import SponsoringCompaniesClient from "./client";

export default async function SponsoringCompaniesPage() {
  const result = await loadSponsoringData().catch(() => null);
  return <SponsoringCompaniesClient initialData={result?.ok ? result : null} />;
}
