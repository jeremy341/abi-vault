import { loadSponsoringData } from "@/features/sponsoring/data";
import SponsoringActivityClient from "./client";

export default async function SponsoringActivityPage() {
  const result = await loadSponsoringData().catch(() => null);
  return <SponsoringActivityClient initialData={result?.ok ? result : null} />;
}
