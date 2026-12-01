export type ReimbursementStatus = "pending" | "completed";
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
  receiptName: string;
  receiptMimeType: ReimbursementReceiptMimeType;
};

export type ReimbursementReview = ReimbursementRequest & { iban: string | null };
export type ReimbursementField = "amount" | "note" | "iban" | "receipt";
export type ReimbursementFieldErrors = Partial<Record<ReimbursementField, string>>;
export type ReimbursementActionResult =
  | { ok: true }
  | { ok: false; error: string; fieldErrors?: ReimbursementFieldErrors };
