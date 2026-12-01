import { REIMBURSEMENT_RECEIPT_TYPES } from "../schemas/submission";
import type { ReimbursementReceiptMimeType } from "../schemas/types";

export function receiptPath(org: string, id: string, token: string | null, mime: ReimbursementReceiptMimeType) {
  return `${org}/${id}${token ? "/" + token : ""}.${REIMBURSEMENT_RECEIPT_TYPES[mime]}`;
}
