import { loadSponsoringTeam } from "@/features/sponsoring/data";
import SponsoringTeamClient from "./client";

export default async function SponsoringTeamPage() {
  const result = await loadSponsoringTeam().catch(() => null);
  return <SponsoringTeamClient initialData={result?.ok ? result : null} />;
}
