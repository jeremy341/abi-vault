import "server-only";

import { isLocalMode } from "@/lib/auth/local";
import { requirePermission } from "@/lib/auth/permissions-server";
import { AuthorizationError } from "@/lib/auth/session";

export function reimbursementsAvailable() {
  // Public demo visitors share the synthetic admin session. Never enable private filing there.
  return !isLocalMode() || process.env.ABI_VAULT_ENABLE_LOCAL_REIMBURSEMENTS === "true";
}

export async function requireReimbursementAccess(review = false) {
  if (!reimbursementsAvailable()) throw new AuthorizationError();
  return requirePermission(review ? "reviewReimbursements" : "viewReimbursements");
}

export const REIMBURSEMENT_RECEIPT_BUCKET = "reimbursement-receipts";
export const REIMBURSEMENT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
