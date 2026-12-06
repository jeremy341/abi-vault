import { loadSponsoringData } from "@/features/sponsoring/data";
import SponsoringTasksClient from "./client";

export default async function SponsoringTasksPage() {
  const result = await loadSponsoringData().catch(() => null);
  return <SponsoringTasksClient initialData={result?.ok ? result : null} />;
}
