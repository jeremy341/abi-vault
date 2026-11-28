import type { CategoryTotal, ReceiptStatus, RegisterRollForward, TransactionType } from "./report";

export type ReportPeriodOption = {
  key: string;
  year: number;
  month: number;
  status: "open" | "locked";
};

export type ReportRegister = RegisterRollForward & {
  id: string;
  name: string;
};

export type ReportBooking = {
  id: string;
  title: string;
  type: TransactionType;
  date: string | null;
  valueDate: string | null;
  category: string;
  register: string;
  amountMinor: string;
  bookedBy: string;
  createdAt: string;
  origin: string;
  receiptStatus: ReceiptStatus;
  receiptFiles: string[];
};

export type ReportCashCount = {
  id: string;
  register: string;
  countedMinor: string;
  bookMinor: string;
  differenceMinor: string;
  countedBy: string;
  createdAt: string;
  note: string | null;
  confirmedBy: string | null;
};

export type ReportOpenItem = {
  id: string;
  kind: "pending-receipt" | "missing-receipt" | "invalid-receipt" | "unassigned-receipt";
  title: string;
  date: string | null;
  register: string;
  amountMinor: string | null;
  detail: string;
};

export type KassenberichtData = {
  className: string;
  period: {
    year: number;
    month: number;
    status: "open" | "locked";
    lockedAt: string | null;
    lockedBy: string | null;
    lockReason: string | null;
  };
  generatedAt: string;
  generatedBy: string;
  receiptRequiredAboveMinor: string | null;
  registers: ReportRegister[];
  categoryTotals: CategoryTotal[];
  bookings: ReportBooking[];
  cashCounts: ReportCashCount[];
  cashCountConfirmationAvailable: boolean;
  openItems: ReportOpenItem[];
};

export type Kassenbericht = KassenberichtData & { checksum: string };

export type KassenberichtError = "FORBIDDEN" | "DATABASE_ERROR" | "INVALID_PERIOD" | "PERIOD_NOT_FOUND";

export type KassenberichtResult =
  | { ok: true; report: Kassenbericht; periods: ReportPeriodOption[] }
  | { ok: false; error: KassenberichtError };

export type KassenberichtCsvResult =
  | { ok: true; filename: string; content: string }
  | { ok: false; error: KassenberichtError };
