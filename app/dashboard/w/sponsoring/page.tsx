import { getSponsoringGoal } from "@/features/sponsoring/actions/goal";
import { listSponsorTemplates } from "@/features/sponsoring/actions/templates";
import { loadSponsoringData } from "@/features/sponsoring/data";
import { SponsoringOverview } from "@/components/sponsoring/overview/Overview";

export default async function SponsoringOverviewPage() {
  const [data, goal, templates] = await Promise.all([
    loadSponsoringData().catch(() => null),
    getSponsoringGoal().catch(() => null),
    listSponsorTemplates().catch(() => null),
  ]);
  return (
    <SponsoringOverview
      initialData={data?.ok ? data : null}
      initialGoal={goal?.ok ? goal : { ok: false, error: "SPONSORING_FAILED" }}
      templateCount={templates?.ok ? templates.templates.length : null}
    />
  );
}
