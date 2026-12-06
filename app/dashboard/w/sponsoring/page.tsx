import { getSponsoringGoal } from "@/features/sponsoring/actions/goal";
import { loadSponsoringData } from "@/features/sponsoring/data";
import { SponsoringOverview } from "@/components/sponsoring/overview/Overview";

export default async function SponsoringOverviewPage() {
  const [data, goal] = await Promise.all([
    loadSponsoringData().catch(() => null),
    getSponsoringGoal().catch(() => null),
  ]);
  return (
    <SponsoringOverview
      initialData={data?.ok ? data : null}
      initialGoal={goal?.ok ? goal : { ok: false, error: "SPONSORING_FAILED" }}
    />
  );
}
