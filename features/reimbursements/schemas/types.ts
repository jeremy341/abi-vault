export type ReimbursementStatus = "pending" | "needs_correction" | "completed" | "withdrawn";
export type ReimbursementReceiptMimeType = "application/pdf" | "image/jpeg" | "image/png";

export type ReimbursementRequest = {
  id: string;
  amountCents: number;
  note: string;
  status: ReimbursementStatus;
  submittedAt: string;
  completedAt: string | null;
  submittedByName: string | null;
  isOwn: boolean;
  ibanMasked: string | null;
  revision: number;
  correctionReason: string | null;
  transactionId: string | null;
  transactionTitle: string | null;
  transactionCurrent: boolean | null;
  receiptName: string;
  receiptMimeType: ReimbursementReceiptMimeType;
};

export type ReimbursementReview = ReimbursementRequest & { iban: string | null };
export type ReimbursementField = "amount" | "note" | "iban" | "receipt";
export type ReimbursementFieldErrors = Partial<Record<ReimbursementField, string>>;
export type ReimbursementActionResult =
  | { ok: true }
  | { ok: false; error: string; fieldErrors?: ReimbursementFieldErrors };

export type ReimbursementEvent = { event: "submitted" | "completed" | "correction_requested" | "resubmitted" | "withdrawn" | "linked" | "unlinked"; happened_at: string; actor_name: string | null };
export type BookingChoice = { id: string; title: string; booked_at: string | null; amount_minor: number };
