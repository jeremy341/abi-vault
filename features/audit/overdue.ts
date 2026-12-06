import "server-only";

import { listAccountingPeriodsForCurrentOrganization } from "@/features/finance/actions/queries";

/** Ended months that are still open. Only admins may read the periods; others get undefined. */
export async function getOverdueMonthCount() {
  try {
    const result = await listAccountingPeriodsForCurrentOrganization();
    return result.ok ? result.items.filter((period) => period.status === "open" && period.monthEnded).length : undefined;
  } catch {
    return undefined;
  }
}
