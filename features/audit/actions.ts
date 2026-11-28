"use server";

import "server-only";
import { requireAuditAccess, requirePermission } from "@/lib/auth/permissions-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  auditLogInputSchema,
  auditReceiptsInputSchema,
  auditTransactionsInputSchema,
  setAuditorInputSchema,
} from "./schemas";

type AuditOverviewRow = {
  bookings_count: number | string;
  income_total_minor: number | string;
  expense_total_minor: number | string;
  pending_receipts_count: number | string;
  approved_receipts_count: number | string;
  rejected_receipts_count: number | string;
  bookings_without_approved_receipt_count: number | string;
  open_periods_count: number | string;
  locked_periods_count: number | string;
  cash_counts_count: number | string;
  cash_count_differences_count: number | string;
  same_person_approvals_count: number | string;
};

export type AuditOverview = {
  bookingsCount: number;
  incomeTotalMinor: string;
  expenseTotalMinor: string;
  pendingReceiptsCount: number;
  approvedReceiptsCount: number;
  rejectedReceiptsCount: number;
  bookingsWithoutApprovedReceiptCount: number;
  openPeriodsCount: number;
  lockedPeriodsCount: number;
  cashCountsCount: number;
  cashCountDifferencesCount: number;
  samePersonApprovalsCount: number;
};

export type AuditTransaction = {
  id: string;
  date: string;
  title: string;
  type: "income" | "expense" | "transfer";
  amountMinor: string;
  category: string | null;
  wallet: string | null;
  createdById: string;
  createdByName: string;
  receiptStatus: "missing" | "pending" | "approved" | "rejected";
  receiptReviewerName: string | null;
  corrected: boolean;
  archived: boolean;
  periodStatus: "open" | "locked";
};

export type AuditReceipt = {
  id: string;
  fileName: string;
  status: "pending" | "approved" | "rejected";
  uploadedByName: string;
  reviewedByName: string | null;
  uploadedAt: string;
  reviewedAt: string | null;
  archived: boolean;
  samePersonApproval: boolean;
};

export type AuditCashCount = {
  id: string;
  countedAt: string;
  walletName: string;
  bookAmountMinor: string;
  countedAmountMinor: string;
  differenceMinor: string;
  countedByName: string;
};

export type AuditLogEntry = {
  id: string;
  actorName: string;
  action: string;
  tableName: string;
  summary: string;
  reason: string | null;
  createdAt: string;
};

async function auditContext() {
  try {
    const context = await requireAuditAccess();
    const supabase = await createSupabaseServerClient();
    return { ok: true as const, organizationId: context.organizationId, supabase };
  } catch {
    return { ok: false as const };
  }
}

export async function getAuditOverview() {
  const context = await auditContext();
  if (!context.ok) return { ok: false as const, error: "FORBIDDEN" as const };
  try {
    const { data, error } = await context.supabase.rpc("audit_overview", {
      p_organization_id: context.organizationId,
    });
    const row = (data as AuditOverviewRow[] | null)?.[0];
    if (error || !row) return { ok: false as const, error: "DATABASE_ERROR" as const };
    return {
      ok: true as const,
      item: {
        bookingsCount: Number(row.bookings_count),
        incomeTotalMinor: String(row.income_total_minor),
        expenseTotalMinor: String(row.expense_total_minor),
        pendingReceiptsCount: Number(row.pending_receipts_count),
        approvedReceiptsCount: Number(row.approved_receipts_count),
        rejectedReceiptsCount: Number(row.rejected_receipts_count),
        bookingsWithoutApprovedReceiptCount: Number(row.bookings_without_approved_receipt_count),
        openPeriodsCount: Number(row.open_periods_count),
        lockedPeriodsCount: Number(row.locked_periods_count),
        cashCountsCount: Number(row.cash_counts_count),
        cashCountDifferencesCount: Number(row.cash_count_differences_count),
        samePersonApprovalsCount: Number(row.same_person_approvals_count),
      } satisfies AuditOverview,
    };
  } catch {
    return { ok: false as const, error: "DATABASE_ERROR" as const };
  }
}

export async function listAuditTransactions(input: unknown) {
  const parsed = auditTransactionsInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_INPUT" as const };
  const context = await auditContext();
  if (!context.ok) return { ok: false as const, error: "FORBIDDEN" as const };
  try {
    const { data, error } = await context.supabase.rpc("audit_transactions", {
      p_organization_id: context.organizationId,
      p_from: parsed.data.from ?? null,
      p_to: parsed.data.to ?? null,
      p_limit: parsed.data.limit,
      p_offset: parsed.data.offset,
    });
    if (error) return { ok: false as const, error: "DATABASE_ERROR" as const };
    return {
      ok: true as const,
      items: ((data ?? []) as {
        transaction_id: string;
        booked_at: string;
        title: string;
        type: AuditTransaction["type"];
        amount_minor: number | string;
        category_name: string | null;
        wallet_name: string | null;
        created_by_id: string;
        created_by_name: string;
        receipt_status: AuditTransaction["receiptStatus"];
        receipt_reviewer_name: string | null;
        corrected: boolean;
        archived: boolean;
        period_status: AuditTransaction["periodStatus"];
      }[]).map((row) => ({
        id: row.transaction_id,
        date: row.booked_at,
        title: row.title,
        type: row.type,
        amountMinor: String(row.amount_minor),
        category: row.category_name,
        wallet: row.wallet_name,
        createdById: row.created_by_id,
        createdByName: row.created_by_name,
        receiptStatus: row.receipt_status,
        receiptReviewerName: row.receipt_reviewer_name,
        corrected: row.corrected,
        archived: row.archived,
        periodStatus: row.period_status,
      } satisfies AuditTransaction)),
    };
  } catch {
    return { ok: false as const, error: "DATABASE_ERROR" as const };
  }
}

export async function listAuditReceipts(input: unknown) {
  const parsed = auditReceiptsInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_INPUT" as const };
  const context = await auditContext();
  if (!context.ok) return { ok: false as const, error: "FORBIDDEN" as const };
  try {
    const { data, error } = await context.supabase.rpc("audit_receipts", {
      p_organization_id: context.organizationId,
      p_status: parsed.data.status ?? null,
      p_limit: parsed.data.limit,
      p_offset: parsed.data.offset,
    });
    if (error) return { ok: false as const, error: "DATABASE_ERROR" as const };
    return {
      ok: true as const,
      items: ((data ?? []) as {
        receipt_id: string;
        file_name: string;
        review_status: AuditReceipt["status"];
        uploaded_by_name: string;
        reviewed_by_name: string | null;
        uploaded_at: string;
        reviewed_at: string | null;
        archived: boolean;
        same_person_approval: boolean;
      }[]).map((row) => ({
        id: row.receipt_id,
        fileName: row.file_name,
        status: row.review_status,
        uploadedByName: row.uploaded_by_name,
        reviewedByName: row.reviewed_by_name,
        uploadedAt: row.uploaded_at,
        reviewedAt: row.reviewed_at,
        archived: row.archived,
        samePersonApproval: row.same_person_approval,
      } satisfies AuditReceipt)),
    };
  } catch {
    return { ok: false as const, error: "DATABASE_ERROR" as const };
  }
}

export async function listAuditCashCounts() {
  const context = await auditContext();
  if (!context.ok) return { ok: false as const, error: "FORBIDDEN" as const };
  try {
    const { data, error } = await context.supabase.rpc("audit_cash_counts", {
      p_organization_id: context.organizationId,
    });
    if (error) return { ok: false as const, error: "DATABASE_ERROR" as const };
    return {
      ok: true as const,
      items: ((data ?? []) as {
        cash_count_id: string;
        counted_at: string;
        wallet_name: string;
        book_amount_minor: number | string;
        counted_amount_minor: number | string;
        difference_minor: number | string;
        counted_by_name: string;
      }[]).map((row) => ({
        id: row.cash_count_id,
        countedAt: row.counted_at,
        walletName: row.wallet_name,
        bookAmountMinor: String(row.book_amount_minor),
        countedAmountMinor: String(row.counted_amount_minor),
        differenceMinor: String(row.difference_minor),
        countedByName: row.counted_by_name,
      } satisfies AuditCashCount)),
    };
  } catch {
    return { ok: false as const, error: "DATABASE_ERROR" as const };
  }
}

export async function listAuditLog(input: unknown) {
  const parsed = auditLogInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_INPUT" as const };
  const context = await auditContext();
  if (!context.ok) return { ok: false as const, error: "FORBIDDEN" as const };
  try {
    const { data, error } = await context.supabase.rpc("audit_log", {
      p_organization_id: context.organizationId,
      p_limit: parsed.data.limit,
      p_before: parsed.data.before ?? null,
    });
    if (error) return { ok: false as const, error: "DATABASE_ERROR" as const };
    return {
      ok: true as const,
      items: ((data ?? []) as {
        audit_log_id: string;
        actor_name: string;
        action: string;
        table_name: string;
        summary: string;
        reason: string | null;
        created_at: string;
      }[]).map((row) => ({
        id: row.audit_log_id,
        actorName: row.actor_name,
        action: row.action,
        tableName: row.table_name,
        summary: row.summary,
        reason: row.reason,
        createdAt: row.created_at,
      } satisfies AuditLogEntry)),
    };
  } catch {
    return { ok: false as const, error: "DATABASE_ERROR" as const };
  }
}

export async function listAuditorAssignments() {
  try {
    const context = await requirePermission("manageAuditors");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("finance_auditors")
      .select("clerk_user_id")
      .eq("organization_id", context.organizationId);
    if (error) return { ok: false as const, error: "DATABASE_ERROR" as const };
    return { ok: true as const, clerkUserIds: (data ?? []).map((row) => row.clerk_user_id) };
  } catch {
    return { ok: false as const, error: "FORBIDDEN" as const };
  }
}

export async function setFinanceAuditor(input: unknown) {
  const parsed = setAuditorInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_INPUT" as const };
  try {
    const context = await requirePermission("manageAuditors");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("set_finance_auditor", {
      p_organization_id: context.organizationId,
      p_clerk_user_id: parsed.data.clerkUserId,
      p_enabled: parsed.data.enabled,
    });
    if (!error) return { ok: true as const };
    if (error.message.includes("AUDITOR_MUST_NOT_BOOK")) return { ok: false as const, error: "AUDITOR_MUST_NOT_BOOK" as const };
    if (error.message.includes("AUDITOR_SELF_APPOINTMENT")) return { ok: false as const, error: "AUDITOR_SELF_APPOINTMENT" as const };
    if (error.message.includes("FORBIDDEN")) return { ok: false as const, error: "FORBIDDEN" as const };
    return { ok: false as const, error: "DATABASE_ERROR" as const };
  } catch {
    return { ok: false as const, error: "FORBIDDEN" as const };
  }
}
