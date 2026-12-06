"use server";

import { z } from "zod";
import { requirePermission } from "@/lib/auth/permissions-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { buildKassenberichtCsv } from "./csv";
import {
  calculateRegisterRollForward,
  deriveReceiptStatus,
  getBerlinMonthBoundaries,
  getBerlinYearMonth,
  sha256ReportChecksum,
  totalsByCategory,
  type CashMovement,
  type CategoryMovement,
  type TransactionType,
} from "./report";
import type {
  Kassenbericht,
  KassenberichtCsvResult,
  KassenberichtData,
  KassenberichtResult,
  ReportBooking,
  ReportCashCount,
  ReportOpenItem,
  ReportPeriodOption,
  ReportRegister,
} from "./types";

const periodInputSchema = z.object({
  year: z.number().int().min(2000).max(2200),
  month: z.number().int().min(1).max(12),
}).strict();

type PeriodRow = {
  id: string;
  year: number;
  month: number;
  status: "open" | "locked";
  locked_at: string | null;
  locked_by: string | null;
  lock_reason: string | null;
};

type WalletRow = { id: string; name: string; opening_balance_minor: number | string };

type TransactionRow = {
  id: string;
  title: string;
  type: TransactionType;
  amount_minor: number | string;
  booked_at: string | null;
  value_at: string | null;
  created_at: string;
  category_id: string | null;
  from_wallet_id: string | null;
  to_wallet_id: string | null;
  created_by: string;
  origin: string;
  period_id: string;
};

type ReceiptRow = {
  id: string;
  transaction_id: string | null;
  file_name: string;
  review_status: string;
};

type CashCountRow = {
  id: string;
  wallet_id: string;
  counted_amount_minor: number | string;
  book_amount_minor: number | string;
  difference_minor: number | string;
  counted_by: string;
  counted_by_name: string | null;
  created_at: string;
  note: string | null;
  confirmed_by?: string | null;
};

type ProfileRow = { clerk_user_id: string; display_name: string; email: string };

const periodKey = (year: number, month: number) => `${year}-${String(month).padStart(2, "0")}`;
const toMinorText = (value: number | string | null | undefined) => String(value ?? 0);

function displayName(profile: ProfileRow | undefined) {
  return profile?.display_name || profile?.email || "Unbekannt";
}

function isMissingConfirmationColumn(message: string) {
  const normalized = message.toLowerCase();
  return normalized.includes("confirmed_by")
    && (normalized.includes("column") || normalized.includes("schema cache") || normalized.includes("does not exist"));
}

function transactionMovement(transaction: TransactionRow): CashMovement {
  return {
    type: transaction.type,
    amountMinor: transaction.amount_minor,
    fromWalletId: transaction.from_wallet_id,
    toWalletId: transaction.to_wallet_id,
  };
}

function transactionDateLabel(value: string | null) {
  return value || null;
}

function reportPeriodOptions(periods: PeriodRow[], current: { year: number; month: number }): ReportPeriodOption[] {
  const options = periods.map((period) => ({
    key: periodKey(period.year, period.month),
    year: period.year,
    month: period.month,
    status: period.status,
  }));
  const currentKey = periodKey(current.year, current.month);
  if (!options.some((period) => period.key === currentKey)) {
    options.push({ key: currentKey, ...current, status: "open" });
  }
  return options.sort((left, right) => right.year - left.year || right.month - left.month);
}

async function loadReport(input?: { year: number; month: number }): Promise<KassenberichtResult> {
  let context: Awaited<ReturnType<typeof requirePermission>>;
  try {
    context = await requirePermission("exportData");
  } catch {
    return { ok: false, error: "FORBIDDEN" };
  }

  const supabase = await createSupabaseServerClient();
  const [periodResponse, committeeResponse, walletResponse, controlsResponse] = await Promise.all([
    supabase
      .from("accounting_periods")
      .select("id, year, month, status, locked_at, locked_by, lock_reason")
      .eq("organization_id", context.organizationId)
      .order("year", { ascending: false })
      .order("month", { ascending: false }),
    supabase.from("committees").select("name").eq("organization_id", context.organizationId).maybeSingle(),
    supabase
      .from("wallets")
      .select("id, name, opening_balance_minor")
      .eq("organization_id", context.organizationId)
      .eq("type", "cash")
      .eq("status", "active")
      .order("created_at", { ascending: true }),
    /* app_private is intentionally not exposed by PostgREST; this committee-readable row has the same defaults. */
    supabase.from("finance_controls").select("receipt_required_above_minor").eq("organization_id", context.organizationId).maybeSingle(),
  ]);
  if (periodResponse.error || committeeResponse.error || walletResponse.error || controlsResponse.error || !committeeResponse.data) {
    return { ok: false, error: "DATABASE_ERROR" };
  }

  const periods = (periodResponse.data ?? []) as unknown as PeriodRow[];
  const wallets = (walletResponse.data ?? []) as unknown as WalletRow[];
  const current = getBerlinYearMonth();
  const reportPeriods = reportPeriodOptions(periods, current);
  const target = input ?? periods.find((period) => period.status === "locked") ?? current;
  const periodRow = periods.find((period) => period.year === target.year && period.month === target.month);
  const period = {
    year: target.year,
    month: target.month,
    id: periodRow?.id ?? null,
    status: periodRow?.status ?? "open" as const,
    lockedAt: periodRow?.locked_at ?? null,
    lockedById: periodRow?.locked_by ?? null,
    lockReason: periodRow?.lock_reason ?? null,
  };
  const bounds = getBerlinMonthBoundaries(period.year, period.month);
  const walletIds = wallets.map((wallet) => wallet.id);
  const walletFilter = walletIds.map((id) => `"${id}"`).join(",");

  const fetchTransactions = async (kind: "period" | "before") => {
    if (!walletIds.length) return { rows: [] as TransactionRow[], error: false };
    const rows: TransactionRow[] = [];
    for (let offset = 0; ; offset += 500) {
      let query = supabase
        .from("transactions")
        .select("id, title, type, amount_minor, booked_at, value_at, created_at, category_id, from_wallet_id, to_wallet_id, created_by, origin, period_id")
        .eq("organization_id", context.organizationId)
        .eq("status", "posted")
        .is("deleted_at", null)
        .is("superseded_at", null)
        .or("correction_role.is.null,correction_role.neq.reversal")
        .or(`from_wallet_id.in.(${walletFilter}),to_wallet_id.in.(${walletFilter})`);
      if (kind === "before") {
        const earlierPeriodIds = periods
          .filter((candidate) => candidate.year < period.year || (candidate.year === period.year && candidate.month < period.month))
          .map((candidate) => candidate.id);
        if (!earlierPeriodIds.length) return { rows, error: false };
        query = query.in("period_id", earlierPeriodIds);
      } else if (period.id) {
        query = query.eq("period_id", period.id);
      } else {
        query = query.gte("booked_at", bounds.startDate).lt("booked_at", bounds.endDateExclusive);
      }
      /* The id breaks ties: many bookings share a date, and without it pages can repeat and skip rows. */
      const { data, error } = await query.order("booked_at", { ascending: true }).order("id", { ascending: true }).range(offset, offset + 499);
      if (error) return { rows: [] as TransactionRow[], error: true };
      const page = (data ?? []) as unknown as TransactionRow[];
      rows.push(...page);
      if (page.length < 500) return { rows, error: false };
    }
  };

  const [currentTransactionsResult, previousTransactionsResult] = await Promise.all([
    fetchTransactions("period"),
    fetchTransactions("before"),
  ]);
  if (currentTransactionsResult.error || previousTransactionsResult.error) return { ok: false, error: "DATABASE_ERROR" };
  const currentTransactions = currentTransactionsResult.rows;
  const previousTransactions = previousTransactionsResult.rows;

  const transactionIds = currentTransactions.map((transaction) => transaction.id);
  const receiptResponses = await Promise.all(Array.from({ length: Math.ceil(transactionIds.length / 200) }, (_, index) =>
    supabase
      .from("receipts")
      .select("id, transaction_id, file_name, review_status")
      .eq("organization_id", context.organizationId)
      .is("archived_at", null)
      .in("transaction_id", transactionIds.slice(index * 200, index * 200 + 200)),
  ));
  if (receiptResponses.some((response) => response.error)) return { ok: false, error: "DATABASE_ERROR" };
  const receipts = receiptResponses.flatMap((response) => (response.data ?? []) as unknown as ReceiptRow[]);
  const receiptsByTransaction = new Map<string, ReceiptRow[]>();
  for (const receipt of receipts) {
    if (!receipt.transaction_id) continue;
    receiptsByTransaction.set(receipt.transaction_id, [...(receiptsByTransaction.get(receipt.transaction_id) ?? []), receipt]);
  }

  let cashCountConfirmationAvailable = true;
  let cashCounts: CashCountRow[] = [];
  if (walletIds.length) {
    const countsWithConfirmation = await supabase
      .from("cash_counts")
      .select("id, wallet_id, counted_amount_minor, book_amount_minor, difference_minor, counted_by, counted_by_name, created_at, note, confirmed_by")
      .eq("organization_id", context.organizationId)
      .in("wallet_id", walletIds)
      .gte("created_at", bounds.startAt)
      .lt("created_at", bounds.endAtExclusive)
      .order("created_at", { ascending: true });
    if (countsWithConfirmation.error && isMissingConfirmationColumn(countsWithConfirmation.error.message)) {
      cashCountConfirmationAvailable = false;
      const countsWithoutConfirmation = await supabase
        .from("cash_counts")
        .select("id, wallet_id, counted_amount_minor, book_amount_minor, difference_minor, counted_by, counted_by_name, created_at, note")
        .eq("organization_id", context.organizationId)
        .in("wallet_id", walletIds)
        .gte("created_at", bounds.startAt)
        .lt("created_at", bounds.endAtExclusive)
        .order("created_at", { ascending: true });
      if (countsWithoutConfirmation.error) return { ok: false, error: "DATABASE_ERROR" };
      cashCounts = (countsWithoutConfirmation.data ?? []) as unknown as CashCountRow[];
    } else if (countsWithConfirmation.error) {
      return { ok: false, error: "DATABASE_ERROR" };
    } else {
      cashCounts = (countsWithConfirmation.data ?? []) as unknown as CashCountRow[];
    }
  }

  const unassignedReceiptsResponse = await supabase
    .from("receipts")
    .select("id, file_name, review_status, created_at")
    .eq("organization_id", context.organizationId)
    .is("archived_at", null)
    .is("transaction_id", null)
    .eq("review_status", "pending")
    .gte("created_at", bounds.startAt)
    .lt("created_at", bounds.endAtExclusive);
  if (unassignedReceiptsResponse.error) return { ok: false, error: "DATABASE_ERROR" };

  const categoryIds = [...new Set(currentTransactions.map((transaction) => transaction.category_id).filter((id): id is string => Boolean(id)))];
  const profileIds = [...new Set([
    context.clerkUserId,
    period.lockedById,
    ...currentTransactions.map((transaction) => transaction.created_by),
    ...cashCounts.map((cashCount) => cashCount.counted_by),
    ...(cashCountConfirmationAvailable ? cashCounts.map((cashCount) => cashCount.confirmed_by ?? null) : []),
  ].filter((id): id is string => Boolean(id)))];
  const [categoriesResponse, profilesResponse] = await Promise.all([
    categoryIds.length
      ? supabase.from("categories").select("id, name").eq("organization_id", context.organizationId).in("id", categoryIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[], error: null }),
    profileIds.length
      ? supabase.from("profiles").select("clerk_user_id, display_name, email").in("clerk_user_id", profileIds)
      : Promise.resolve({ data: [] as ProfileRow[], error: null }),
  ]);
  if (categoriesResponse.error || profilesResponse.error) return { ok: false, error: "DATABASE_ERROR" };

  const categoryMap = new Map(((categoriesResponse.data ?? []) as unknown as Array<{ id: string; name: string }>).map((item) => [item.id, item.name]));
  const profileMap = new Map(((profilesResponse.data ?? []) as unknown as ProfileRow[]).map((profile) => [profile.clerk_user_id, profile]));
  const walletMap = new Map(wallets.map((wallet) => [wallet.id, wallet.name]));
  const receiptThreshold = controlsResponse.data?.receipt_required_above_minor === undefined
    ? "2500"
    : controlsResponse.data.receipt_required_above_minor === null
      ? null
      : String(controlsResponse.data.receipt_required_above_minor);
  const previousMovements = previousTransactions.map(transactionMovement);
  const currentMovements = currentTransactions.map(transactionMovement);
  const registers: ReportRegister[] = wallets.map((wallet) => {
    const opening = calculateRegisterRollForward(wallet.id, wallet.opening_balance_minor, previousMovements).closingMinor;
    return {
      id: wallet.id,
      name: wallet.name,
      ...calculateRegisterRollForward(wallet.id, opening, currentMovements),
    };
  });

  const bookings: ReportBooking[] = currentTransactions.map((transaction) => {
    const transactionReceipts = receiptsByTransaction.get(transaction.id) ?? [];
    const register = transaction.type === "transfer"
      ? `${transaction.from_wallet_id && walletMap.has(transaction.from_wallet_id) ? walletMap.get(transaction.from_wallet_id) : "Bankverbindung"} → ${transaction.to_wallet_id && walletMap.has(transaction.to_wallet_id) ? walletMap.get(transaction.to_wallet_id) : "Bankverbindung"}`
      : walletMap.get(transaction.type === "income" ? transaction.to_wallet_id ?? "" : transaction.from_wallet_id ?? "") ?? "Nicht zugeordnet";
    const receiptStatus = deriveReceiptStatus({
      type: transaction.type,
      amountMinor: transaction.amount_minor,
      receiptStatuses: transactionReceipts.map((receipt) => receipt.review_status),
      receiptRequiredAboveMinor: receiptThreshold,
    });
    return {
      id: transaction.id,
      title: transaction.title,
      type: transaction.type,
      date: transactionDateLabel(transaction.booked_at),
      valueDate: transactionDateLabel(transaction.value_at),
      category: transaction.category_id ? categoryMap.get(transaction.category_id) ?? "Ohne Kategorie" : "Ohne Kategorie",
      register,
      amountMinor: toMinorText(transaction.amount_minor),
      bookedBy: displayName(profileMap.get(transaction.created_by)),
      createdAt: transaction.created_at,
      origin: transaction.origin === "bank_sync" ? "Bankübernahme" : "Manuell",
      receiptStatus,
      receiptFiles: transactionReceipts.map((receipt) => receipt.file_name),
    };
  });

  const categoryMovements: CategoryMovement[] = currentTransactions.map((transaction) => ({
    category: transaction.category_id ? categoryMap.get(transaction.category_id) ?? null : null,
    type: transaction.type,
    amountMinor: transaction.amount_minor,
  }));
  const reportCashCounts: ReportCashCount[] = cashCounts.map((cashCount) => ({
    id: cashCount.id,
    register: walletMap.get(cashCount.wallet_id) ?? "Kasse",
    countedMinor: toMinorText(cashCount.counted_amount_minor),
    bookMinor: toMinorText(cashCount.book_amount_minor),
    differenceMinor: toMinorText(cashCount.difference_minor),
    countedBy: cashCount.counted_by_name || displayName(profileMap.get(cashCount.counted_by)),
    createdAt: cashCount.created_at,
    note: cashCount.note,
    confirmedBy: cashCount.confirmed_by ? displayName(profileMap.get(cashCount.confirmed_by)) : null,
  }));

  const openItems: ReportOpenItem[] = [];
  for (const booking of bookings) {
    if (booking.receiptStatus === "Zu prüfen") {
      openItems.push({ id: booking.id, kind: "pending-receipt", title: booking.title, date: booking.date, register: booking.register, amountMinor: booking.amountMinor, detail: booking.receiptFiles.join(", ") || "Beleg wartet auf Prüfung" });
    } else if (booking.receiptStatus === "Beleg fehlt") {
      openItems.push({ id: booking.id, kind: "missing-receipt", title: booking.title, date: booking.date, register: booking.register, amountMinor: booking.amountMinor, detail: "Kein Beleg hinterlegt" });
    } else if (booking.receiptStatus === "Ungültig") {
      openItems.push({ id: booking.id, kind: "invalid-receipt", title: booking.title, date: booking.date, register: booking.register, amountMinor: booking.amountMinor, detail: booking.receiptFiles.join(", ") || "Beleg als ungültig markiert" });
    }
  }
  for (const receipt of unassignedReceiptsResponse.data ?? []) {
    openItems.push({
      id: receipt.id,
      kind: "unassigned-receipt",
      title: receipt.file_name,
      date: String(receipt.created_at).slice(0, 10),
      register: "Nicht zugeordnet",
      amountMinor: null,
      detail: "Beleg wartet ohne Buchungszuordnung auf Prüfung",
    });
  }

  const generatedAt = new Date().toISOString();
  const payload: KassenberichtData = {
    className: committeeResponse.data.name,
    period: {
      year: period.year,
      month: period.month,
      status: period.status,
      lockedAt: period.lockedAt,
      lockedBy: period.lockedById ? displayName(profileMap.get(period.lockedById)) : null,
      lockReason: period.lockReason,
    },
    generatedAt,
    generatedBy: displayName(profileMap.get(context.clerkUserId)),
    receiptRequiredAboveMinor: receiptThreshold,
    registers,
    categoryTotals: totalsByCategory(categoryMovements),
    bookings,
    cashCounts: reportCashCounts,
    cashCountConfirmationAvailable,
    openItems,
  };
  const report: Kassenbericht = { ...payload, checksum: sha256ReportChecksum(payload) };
  const options = reportPeriods;
  if (!options.some((option) => option.key === periodKey(period.year, period.month))) {
    options.push({ key: periodKey(period.year, period.month), year: period.year, month: period.month, status: period.status });
    options.sort((left, right) => right.year - left.year || right.month - left.month);
  }
  return { ok: true, report, periods: options };
}

export async function getKassenbericht(input?: { year: number; month: number }): Promise<KassenberichtResult> {
  if (input !== undefined) {
    const parsed = periodInputSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "INVALID_PERIOD" };
    return loadReport(parsed.data);
  }
  return loadReport();
}

export async function exportKassenberichtCsv(input: { year: number; month: number }): Promise<KassenberichtCsvResult> {
  const parsed = periodInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "INVALID_PERIOD" };
  const result = await loadReport(parsed.data);
  if (!result.ok) return result;
  return {
    ok: true,
    filename: `kassenbericht-${periodKey(result.report.period.year, result.report.period.month)}-buchungen.csv`,
    content: buildKassenberichtCsv(result.report),
  };
}
