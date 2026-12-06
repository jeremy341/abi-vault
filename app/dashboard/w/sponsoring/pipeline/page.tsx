import { loadSponsoringData } from "@/features/sponsoring/data";
import SponsoringPipelineClient from "./client";

export default async function SponsoringPipelinePage() {
  const result = await loadSponsoringData().catch(() => null);
  return <SponsoringPipelineClient initialData={result?.ok ? result : null} />;
}
