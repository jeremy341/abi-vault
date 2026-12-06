import { loadSponsoringData, loadSponsoringTeam } from "@/features/sponsoring/data";
import SponsoringTasksClient from "./client";

export default async function SponsoringTasksPage() {
  const [data, team] = await Promise.all([
    loadSponsoringData().catch(() => null),
    loadSponsoringTeam().catch(() => null),
  ]);
  return <SponsoringTasksClient initialData={data?.ok ? data : null} initialTeam={team?.ok ? team : null} />;
}
