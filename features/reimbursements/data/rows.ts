import "server-only";

import type { ReimbursementReceiptMimeType, ReimbursementRequest, ReimbursementStatus } from "../schemas/types";

export type ReimbursementRow = {
  id: string;
  revision: number;
  correction_reason: string | null;
  transaction_id: string | null;
  transaction_title: string | null;
  transaction_current: boolean | null;
  amount_cents: number;
  note: string;
  status: ReimbursementStatus;
  submitted_at: string;
  completed_at: string | null;
  submitted_by_name: string | null;
  is_own: boolean;
  iban_last_four: string | null;
  receipt_name: string;
  receipt_mime_type: ReimbursementReceiptMimeType;
};

export function toReimbursementRequest(row: ReimbursementRow): ReimbursementRequest {
  return {
    id: row.id,
    revision: row.revision,
    correctionReason: row.correction_reason,
    transactionId: row.transaction_id,
    transactionTitle: row.transaction_title,
    transactionCurrent: row.transaction_current,
    amountCents: row.amount_cents,
    note: row.note,
    status: row.status,
    submittedAt: row.submitted_at,
    completedAt: row.completed_at,
    submittedByName: row.submitted_by_name,
    isOwn: row.is_own,
    ibanMasked: row.iban_last_four ? `•••• ${row.iban_last_four}` : null,
    receiptName: row.receipt_name,
    receiptMimeType: row.receipt_mime_type,
  };
}
