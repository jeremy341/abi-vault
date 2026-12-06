import "server-only";

import { getFinanceControls } from "@/features/finance/actions/controls";

/**
 * The amount in cents from which an expense needs an approved receipt; null when that rule is off,
 * undefined when the viewer may not read the finance controls (a student Kassenprüfer).
 */
export async function getReceiptThreshold(): Promise<string | null | undefined> {
  try {
    const result = await getFinanceControls();
    return result.success ? result.data.receiptRequiredAboveMinor : undefined;
  } catch {
    return undefined;
  }
}
