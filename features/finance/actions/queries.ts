"use server";

import { requireClerkContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasPermission } from "@/features/auth/permissions";
import { requirePermission } from "@/lib/auth/permissions-server";
import { applyTransactionsToBalances } from "@/lib/finance/balances";
import { needsOtherReviewer } from "@/features/receipts/logic/four-eyes";

export type TransactionListItem = {
  id: string;
  title: string;
  category: string;
  date: string;
  amountMinor: string;
  type: "income" | "expense" | "transfer";
  receipt: boolean;
  receiptId: string | null;
  receiptFile: string | null;
  receiptType: string | null;
  reviewStatus: "Geprüft" | "Zu prüfen" | "Ungültig";
  uploadedById?: string | null;
  uploadedByMe?: boolean;
  needsOtherReviewer?: boolean;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  receiptMissing?: boolean;
  daysOpen?: number | null;
  receiptReminderDays?: number;
  createdByName: string | null;
  createdAt: string;
  account: string;
  walletId: string | null;
  fromWalletId?: string | null;
  toWalletId?: string | null;
  createdBy: string | null;
  canEdit: boolean;
  canDelete: boolean;
  /** Accepted from a bank entry. This stays true after the connection is revoked. */
  fromBank?: boolean;
  canAttach?: boolean;
};

export type FinanceOverviewSnapshot = {
  role: "student" | "committee";
  wallets: Array<{
    id: string;
    name: string;
    type: "cash";
    balanceMinor: string;
    openingBalanceMinor: string;
    incomeMinor: string;
    expenseMinor: string;
    cardNumberVisual: string | null;
    cardHolderVisual: string | null;
    cardExpiryVisual: string | null;
    cardColorVisual: string | null;
    lastCountAt: string | null;
    lastCountedAmountMinor: string | null;
    lastCountDifferenceMinor: string | null;
    lastCountedByName: string | null;
    connected: { display_name: null; iban_last4: null; bic: null; account_holder: null };
    historyMovements: Array<{ date: string; type: string; amountMinor: string; fromWalletId: string | null; toWalletId: string | null }>;
  }>;
  transactions: TransactionListItem[];
  transactionCount: number;
  incomeMinor: string;
  expenseMinor: string;
  missingReceiptCount: number;
  unreviewedTransactionCount: number;
  goals: Array<{ id: string; title: string; target_amount_minor: string; saved_amount_minor: string; deadline: string | null }>;
  categories: Array<{ name: string; amountMinor: string; progress: number }>;
};

export type TransactionPageInput = {
  page: number;
  pageSize: number;
  query?: string;
  category?: string;
  direction?: "Alle" | "Einnahmen" | "Ausgaben";
  startDate?: string;
  endDate?: string;
  minAmount?: string;
  maxAmount?: string;
  receiptFilter?: "Alle" | "Vorhanden" | "Fehlt";
  missingReceiptOnly?: boolean;
  reviewFilter?: "Alle" | "Geprüft" | "Zu prüfen" | "Ungültig";
};

export type BankDuplicateSuggestion = { id: string; amountMinor: string | number; bookedAt: string };
export type BankDuplicateBooking = {
  suggestionId: string;
  booking: { id: string; title: string; amountMinor: string; date: string; fromBank: false };
};

type ReportSnapshotPayload = {
  publicOnly: boolean;
  incomeMinor: string;
  expenseMinor: string;
  netMinor: string;
  liquidMinor: string;
  walletCount: number;
  reviewCount: number;
  reviewedReceiptCount: number;
  unassignedReceiptCount: number;
  reconciliationPercent: number | null;
  transactionCount: number;
  openingMinor: string;
  cashflowMinor: Array<{ monthKey: string; incomeMinor: string; expenseMinor: string }>;
  categoriesMinor: Array<{ name: string; amountMinor: string }>;
  goalsMinor: Array<{ name: string; savedMinor: string; targetMinor: string }>;
};

function minorAmountFilter(value: string | null | undefined, rounding: "ceil" | "floor") {
  if (!value?.trim()) return null;
  const parsed = /^\d+(?:[.,]\d+)?$/.exec(value.trim());
  if (!parsed) return undefined;
  const [whole, fraction = ""] = value.trim().replace(",", ".").split(".");
  const cents = fraction.slice(0, 2).padEnd(2, "0");
  let minor = BigInt(whole) * BigInt(100) + BigInt(cents || "0");
  if (fraction.length > 2 && /[1-9]/.test(fraction.slice(2))) {
    if (rounding === "ceil") minor += BigInt(1);
  }
  return minor.toString();
}

function isIsoDate(value: string | undefined) {
  if (value === undefined) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export type CashCountListItem = {
  id: string;
  walletId: string;
  countedAmountMinor: string;
  bookAmountMinor: string;
  differenceMinor: string;
  countedByName: string | null;
  createdAt: string;
  note: string | null;
};

export type AccountingPeriodListItem = {
  id: string;
  year: number;
  month: number;
  status: "open" | "locked";
  lockedAt: string | null;
  lockedByName: string | null;
  lockReason: string | null;
  /** First instant of the following month in the committee's timezone. */
  closesAt: string;
  monthEnded: boolean;
};

type AccountingPeriodListRow = {
  id: string;
  year: number;
  month: number;
  status: AccountingPeriodListItem["status"];
  locked_at: string | null;
  locked_by: string | null;
  lock_reason: string | null;
  closes_at: string;
  month_ended: boolean;
};

type FinanceControlRpcRow = {
  four_eyes: boolean;
  receipt_required_above_minor: string | null;
  cash_count_confirm_above_minor: string | null;
  receipt_reminder_days: number;
};

type FinanceControlRules = {
  fourEyes: boolean;
  receiptRequiredAboveMinor: string | null;
  receiptReminderDays: number;
};

async function loadFinanceControlRules(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>) {
  const { data, error } = await supabase.rpc("get_finance_controls");
  const row = (data as unknown as FinanceControlRpcRow[] | null)?.[0];
  if (error || !row) return { ok: false as const };
  return {
    ok: true as const,
    data: {
      fourEyes: row.four_eyes,
      receiptRequiredAboveMinor: row.receipt_required_above_minor,
      receiptReminderDays: row.receipt_reminder_days,
    } satisfies FinanceControlRules,
  };
}

async function hasSecondEligibleReviewer(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, organizationId: string) {
  const { data, error } = await supabase.rpc("has_second_finance_reviewer", { p_organization_id: organizationId });
  return error || typeof data !== "boolean" ? { ok: false as const } : { ok: true as const, value: data };
}

function berlinDayKey(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  return `${values.get("year")}-${values.get("month")}-${values.get("day")}`;
}

function daysSince(value: string | null) {
  if (!value) return null;
  const start = berlinDayKey(value);
  const today = berlinDayKey(new Date().toISOString());
  if (!start || !today) return null;
  const startTime = Date.parse(`${start}T00:00:00Z`);
  const todayTime = Date.parse(`${today}T00:00:00Z`);
  return Math.max(0, Math.floor((todayTime - startTime) / 86_400_000));
}

export async function listTransactionsForCurrentOrganization() {
  const context = await requireClerkContext();
  const supabase = await createSupabaseServerClient();
  const { data: membership } = await supabase
    .from("committee_memberships")
    .select("role")
    .eq("organization_id", context.organizationId)
    .eq("clerk_user_id", context.clerkUserId)
    .eq("status", "active")
    .maybeSingle();
  if (!membership) return { ok: false as const, error: "FORBIDDEN" as const };

  if (membership.role === "student") {
    const { data, error } = await supabase
      .from("transparency_transactions")
      .select("transaction_id, public_title, public_type, public_date, amount_minor, category_name, wallet_label")
      .order("public_date", { ascending: false });
    if (error) return { ok: false as const, error: "DATABASE_ERROR" as const };
    return {
      ok: true as const,
      items: (data ?? []).map((item) => ({
        id: item.transaction_id,
        title: item.public_title,
        category: item.category_name ?? "Sonstiges",
        date: item.public_date ?? "",
        amountMinor: String(item.public_type === "expense" ? -item.amount_minor : item.amount_minor),
        type: item.public_type,
        receipt: false,
        receiptId: null,
        receiptFile: null,
        receiptType: null,
        reviewStatus: "Geprüft",
        createdByName: null,
        createdAt: "",
        account: item.wallet_label ?? "Nicht zugeordnet",
        walletId: null,
        fromWalletId: null,
        toWalletId: null,
        createdBy: null,
        canEdit: false,
        canDelete: false,
      })),
    };
  }

  const { data: cashWallets, error: cashWalletError } = await supabase
    .from("wallets")
    .select("id")
    .eq("organization_id", context.organizationId)
    .eq("type", "cash")
    .eq("status", "active");
  if (cashWalletError) return { ok: false as const, error: "DATABASE_ERROR" as const };
  const cashWalletIds = new Set((cashWallets ?? []).map((wallet) => wallet.id));
  if (!cashWalletIds.size) return { ok: true as const, items: [] };
  const cashWalletFilter = [...cashWalletIds].map((id) => `"${id}"`).join(",");

  const { data, error } = await supabase
    .from("transactions")
    .select("id, title, type, booked_at, amount_minor, category_id, from_wallet_id, to_wallet_id, created_by, created_at, correction_role, superseded_at, idempotency_key")
    .eq("organization_id", context.organizationId)
    .eq("status", "posted")
    .is("deleted_at", null)
    .is("superseded_at", null)
    .or("correction_role.is.null,correction_role.neq.reversal")
    .or(`from_wallet_id.in.(${cashWalletFilter}),to_wallet_id.in.(${cashWalletFilter})`)
    .order("booked_at", { ascending: false });
  if (error) return { ok: false as const, error: "DATABASE_ERROR" as const };

  const cashTransactions = data ?? [];
  const categoryIds = [...new Set(cashTransactions.map((item) => item.category_id).filter(Boolean))];
  const walletIds = [...new Set(cashTransactions.flatMap((item) => [item.from_wallet_id, item.to_wallet_id]).filter(Boolean))];
  const creatorIds = [...new Set(cashTransactions.map((item) => item.created_by).filter(Boolean))];
  const controlsResult = await loadFinanceControlRules(supabase);
  if (!controlsResult.ok) return { ok: false as const, error: "DATABASE_ERROR" as const };
  const secondReviewerResult = controlsResult.data.fourEyes
    ? await hasSecondEligibleReviewer(supabase, context.organizationId)
    : { ok: true as const, value: false };
  if (!secondReviewerResult.ok) return { ok: false as const, error: "DATABASE_ERROR" as const };
  const [
    { data: categories, error: categoryError },
    { data: wallets, error: walletError },
    { data: receipts, error: receiptError },
    { data: creators, error: creatorError },
  ] = await Promise.all([
    categoryIds.length ? supabase.from("categories").select("id, name").in("id", categoryIds) : Promise.resolve({ data: [] as { id: string; name: string }[], error: null }),
    walletIds.length ? supabase.from("wallets").select("id, name").in("id", walletIds) : Promise.resolve({ data: [] as { id: string; name: string }[], error: null }),
    supabase.from("receipts").select("id, file_name, mime_type, transaction_id, review_status, uploaded_by, reviewed_by, reviewed_at").eq("organization_id", context.organizationId).is("archived_at", null).order("created_at", { ascending: false }),
    creatorIds.length ? supabase.from("profiles").select("clerk_user_id, display_name, email").in("clerk_user_id", creatorIds) : Promise.resolve({ data: [] as { clerk_user_id: string; display_name: string; email: string }[], error: null }),
  ]);
  if (categoryError || walletError || receiptError || creatorError) return { ok: false as const, error: "DATABASE_ERROR" as const };
  const categoryMap = new Map((categories ?? []).map((item) => [item.id, item.name]));
  const walletMap = new Map((wallets ?? []).map((item) => [item.id, item.name]));
  const creatorMap = new Map((creators ?? []).map((item) => [item.clerk_user_id, item.display_name || item.email || "Unbekannt"]));
  const receiptRows = (receipts ?? []) as Array<{
    id: string;
    file_name: string;
    mime_type: string;
    transaction_id: string | null;
    review_status: string;
    uploaded_by: string;
    reviewed_by: string | null;
    reviewed_at: string | null;
  }>;
  const receiptProfileIds = new Set(receiptRows.flatMap((item) => [item.uploaded_by, item.reviewed_by]).filter((id): id is string => Boolean(id)));
  const { data: receiptPeople, error: receiptPeopleError } = receiptProfileIds.size
    ? await supabase.from("profiles").select("clerk_user_id, display_name, email").in("clerk_user_id", [...receiptProfileIds])
    : { data: [] as { clerk_user_id: string; display_name: string; email: string }[], error: null };
  if (receiptPeopleError) return { ok: false as const, error: "DATABASE_ERROR" as const };
  const receiptProfileMap = new Map((receiptPeople ?? []).map((item) => [item.clerk_user_id, item.display_name || item.email || "Unbekannt"]));
  const receiptsByTransaction = new Map<string, typeof receiptRows>();
  for (const receipt of receiptRows) {
    if (!receipt.transaction_id) continue;
    const attached = receiptsByTransaction.get(receipt.transaction_id) ?? [];
    attached.push(receipt);
    receiptsByTransaction.set(receipt.transaction_id, attached);
  }
  const receiptMap = new Map<string, (typeof receiptRows)[number]>();
  for (const [transactionId, attached] of receiptsByTransaction) {
    receiptMap.set(transactionId, attached.find((receipt) => receipt.review_status === "approved") ?? attached[0]);
  }
  const receiptThreshold = controlsResult.data.receiptRequiredAboveMinor === null
    ? null
    : BigInt(controlsResult.data.receiptRequiredAboveMinor);

  return {
    ok: true as const,
    items: cashTransactions.map((item) => {
      const receipt = receiptMap.get(item.id);
      const transactionReceipts = receiptsByTransaction.get(item.id) ?? [];
      const receiptMissing = item.type === "expense"
        && receiptThreshold !== null
        && BigInt(String(item.amount_minor)) > receiptThreshold
        && !transactionReceipts.some((attached) => attached.review_status === "approved");
      const daysOpen = receiptMissing ? daysSince(item.booked_at ?? item.created_at) : null;
      return {
        id: item.id,
        title: item.title,
        category: item.category_id ? categoryMap.get(item.category_id) ?? "Sonstiges" : "Sonstiges",
        date: item.booked_at ?? "",
        amountMinor: String(item.type === "expense" ? -item.amount_minor : item.amount_minor),
        type: item.type,
        receipt: Boolean(receipt),
        reviewStatus: receipt?.review_status === "approved" ? "Geprüft" : receipt?.review_status === "rejected" ? "Ungültig" : "Zu prüfen",
        createdByName: creatorMap.get(item.created_by) ?? null,
        createdAt: item.created_at,
        receiptId: receipt?.id ?? null,
        receiptFile: receipt?.file_name ?? null,
        receiptType: receipt?.mime_type ?? null,
        uploadedById: receipt?.uploaded_by ?? null,
        uploadedByMe: receipt?.uploaded_by === context.clerkUserId,
        needsOtherReviewer: receipt ? needsOtherReviewer({
          fourEyes: controlsResult.data.fourEyes,
          currentUserId: context.clerkUserId,
          uploadedById: receipt.uploaded_by,
          transactionCreatedById: item.created_by,
          hasSecondReviewer: secondReviewerResult.value,
        }) : false,
        reviewedByName: receipt?.review_status === "approved" && receipt.reviewed_by ? receiptProfileMap.get(receipt.reviewed_by) ?? "Unbekannt" : null,
        reviewedAt: receipt?.review_status === "approved" ? receipt.reviewed_at : null,
        receiptMissing,
        daysOpen,
        receiptReminderDays: controlsResult.data.receiptReminderDays,
        account: walletMap.get(item.type === "income" ? item.to_wallet_id : item.from_wallet_id) ?? "Nicht zugeordnet",
        walletId: item.type === "income" ? item.to_wallet_id : item.from_wallet_id,
        fromWalletId: item.from_wallet_id,
        toWalletId: item.to_wallet_id,
        createdBy: item.created_by,
        canEdit: membership.role === "admin" || item.created_by === context.clerkUserId,
        canDelete: membership.role === "admin",
        fromBank: Boolean(item.idempotency_key?.startsWith("bank:")),
        canAttach: true,
      };
    }),
  };
}

export async function listReceiptsForCurrentOrganization() {
  const context = await requirePermission("viewReceipts");
  const supabase = await createSupabaseServerClient();
  const controlsResult = await loadFinanceControlRules(supabase);
  if (!controlsResult.ok) return { ok: false as const, error: "DATABASE_ERROR" as const };
  const secondReviewerResult = controlsResult.data.fourEyes
    ? await hasSecondEligibleReviewer(supabase, context.organizationId)
    : { ok: true as const, value: false };
  if (!secondReviewerResult.ok) return { ok: false as const, error: "DATABASE_ERROR" as const };
  const { data, error } = await supabase
    .from("receipts")
    .select("id, file_name, mime_type, file_size_bytes, transaction_id, review_status, created_at, uploaded_by, reviewed_by, reviewed_at")
    .eq("organization_id", context.organizationId)
    .is("archived_at", null)
    .order("created_at", { ascending: false });
  if (error) return { ok: false as const, error: "DATABASE_ERROR" as const };

  const transactionIds = [...new Set((data ?? []).map((item) => item.transaction_id).filter(Boolean))];
  const { data: transactions, error: transactionError } = await (transactionIds.length
    ? supabase.from("transactions").select("id, title, type, booked_at, amount_minor, created_by, created_at").in("id", transactionIds)
    : Promise.resolve({ data: [] as { id: string; title: string; type: string; booked_at: string | null; amount_minor: number; created_by: string | null; created_at: string }[], error: null }));
  if (transactionError) return { ok: false as const, error: "DATABASE_ERROR" as const };
  const profileIds = [...new Set([
    ...(data ?? []).flatMap((item) => [item.uploaded_by, item.reviewed_by]),
    ...(transactions ?? []).map((item) => item.created_by),
  ].filter((id): id is string => Boolean(id)))];
  const { data: receiptProfiles, error: receiptProfileError } = await (profileIds.length
    ? supabase.from("profiles").select("clerk_user_id, display_name, email").in("clerk_user_id", profileIds)
    : Promise.resolve({ data: [] as { clerk_user_id: string; display_name: string; email: string }[], error: null }));
  if (receiptProfileError) return { ok: false as const, error: "DATABASE_ERROR" as const };
  const transactionMap = new Map((transactions ?? []).map((item) => [item.id, item]));
  const receiptProfileMap = new Map((receiptProfiles ?? []).map((item) => [item.clerk_user_id, item.display_name || item.email || "Unbekannt"]));
  return {
    ok: true as const,
    items: (data ?? []).map((item) => {
      const transaction = item.transaction_id ? transactionMap.get(item.transaction_id) : undefined;
      return {
        id: item.id,
        file: item.file_name,
        type: item.mime_type === "application/pdf" ? "PDF" : item.mime_type === "image/png" ? "PNG" : "JPG",
        sizeBytes: item.file_size_bytes,
        transaction: transaction?.title ?? "Nicht zugeordnet",
        transactionId: item.transaction_id,
        assigned: Boolean(item.transaction_id),
        date: transaction?.booked_at ?? item.created_at.slice(0, 10),
        amountMinor: transaction ? String(transaction.type === "expense" ? -transaction.amount_minor : transaction.amount_minor) : "0",
        status: item.review_status,
        uploadedById: item.uploaded_by,
        uploadedByMe: item.uploaded_by === context.clerkUserId,
        needsOtherReviewer: needsOtherReviewer({
          fourEyes: controlsResult.data.fourEyes,
          currentUserId: context.clerkUserId,
          uploadedById: item.uploaded_by,
          transactionCreatedById: transaction?.created_by ?? null,
          hasSecondReviewer: secondReviewerResult.value,
        }),
        uploadedByName: receiptProfileMap.get(item.uploaded_by) ?? "Unbekannt",
        uploadedAt: item.created_at,
        reviewedByName: item.review_status === "approved" && item.reviewed_by ? receiptProfileMap.get(item.reviewed_by) ?? "Unbekannt" : null,
        reviewedAt: item.review_status === "approved" ? item.reviewed_at : null,
        createdByName: transaction?.created_by ? receiptProfileMap.get(transaction.created_by) ?? "Unbekannt" : null,
        createdAt: transaction?.created_by ? transaction.created_at : null,
        canEdit: context.role === "admin" || item.uploaded_by === context.clerkUserId,
        canDelete: context.role === "admin",
      };
    }),
  };
}

export async function listWalletsForCurrentOrganization(options?: { includeBalances?: boolean }) {
  const context = await requireClerkContext();
  const supabase = await createSupabaseServerClient();
  const { data: wallets, error } = await supabase
    .from("wallets")
    .select("id, name, type, status, responsible_clerk_user_id, opening_balance_minor, card_number_visual, card_holder_visual, card_expiry_visual, card_color_visual")
    .eq("organization_id", context.organizationId)
    .eq("type", "cash")
    .eq("status", "active")
    .order("created_at", { ascending: true });
  if (error) return { ok: false as const, error: "DATABASE_ERROR" as const };

  const transactions = options?.includeBalances === false
    ? { data: [] as Array<{ amount_minor: number; type: string; from_wallet_id: string | null; to_wallet_id: string | null }>, error: null }
    : await supabase
      .from("transactions")
      .select("amount_minor, type, from_wallet_id, to_wallet_id, correction_role, superseded_at")
      .eq("organization_id", context.organizationId)
      .eq("status", "posted")
      .is("deleted_at", null)
      .is("superseded_at", null)
      .or("correction_role.is.null,correction_role.neq.reversal");
  if (transactions.error) return { ok: false as const, error: "DATABASE_ERROR" as const };
  const transactionRows = transactions.data ?? [];
  const activeWalletIds = new Set((wallets ?? []).map((wallet) => wallet.id));
  const effectiveTransactions = transactionRows.filter((transaction) =>
    activeWalletIds.has(transaction.from_wallet_id ?? "") || activeWalletIds.has(transaction.to_wallet_id ?? ""),
  );
  const balances = new Map((wallets ?? []).map((wallet) => [wallet.id, BigInt(String(wallet.opening_balance_minor ?? 0))]));
  for (const transaction of effectiveTransactions) {
    const amount = BigInt(String(transaction.amount_minor));
    if (transaction.type === "income" && transaction.to_wallet_id) balances.set(transaction.to_wallet_id, (balances.get(transaction.to_wallet_id) ?? BigInt(0)) + amount);
    if (transaction.type === "expense" && transaction.from_wallet_id) balances.set(transaction.from_wallet_id, (balances.get(transaction.from_wallet_id) ?? BigInt(0)) - amount);
    if (transaction.type === "transfer") {
      if (transaction.from_wallet_id) balances.set(transaction.from_wallet_id, (balances.get(transaction.from_wallet_id) ?? BigInt(0)) - amount);
      if (transaction.to_wallet_id) balances.set(transaction.to_wallet_id, (balances.get(transaction.to_wallet_id) ?? BigInt(0)) + amount);
    }
  }

  const { data: cashCounts, error: cashCountError } = await supabase
    .from("cash_counts")
    .select("wallet_id, counted_amount_minor, difference_minor, counted_by_name, created_at")
    .eq("organization_id", context.organizationId)
    .order("created_at", { ascending: false });
  if (cashCountError) return { ok: false as const, error: "DATABASE_ERROR" as const };
  const latestCounts = new Map<string, {
    countedAmountMinor: string;
    differenceMinor: string;
    countedByName: string | null;
    createdAt: string;
  }>();
  for (const cashCount of cashCounts ?? []) {
    if (!latestCounts.has(cashCount.wallet_id)) {
      latestCounts.set(cashCount.wallet_id, {
        countedAmountMinor: String(cashCount.counted_amount_minor),
        differenceMinor: String(cashCount.difference_minor),
        countedByName: cashCount.counted_by_name,
        createdAt: cashCount.created_at,
      });
    }
  }

  return {
    ok: true as const,
    items: (wallets ?? []).map((wallet) => ({
      id: wallet.id,
      name: wallet.name,
      type: wallet.type,
      balanceMinor: (balances.get(wallet.id) ?? BigInt(0)).toString(),
      openingBalanceMinor: String(wallet.opening_balance_minor ?? 0),
      cardNumberVisual: wallet.card_number_visual,
      cardHolderVisual: wallet.card_holder_visual,
      cardExpiryVisual: wallet.card_expiry_visual,
      cardColorVisual: wallet.card_color_visual,
      lastCountAt: latestCounts.get(wallet.id)?.createdAt ?? null,
      lastCountedAmountMinor: latestCounts.get(wallet.id)?.countedAmountMinor ?? null,
      lastCountDifferenceMinor: latestCounts.get(wallet.id)?.differenceMinor ?? null,
      lastCountedByName: latestCounts.get(wallet.id)?.countedByName ?? null,
      connected: {
        display_name: null,
        iban_last4: null,
        bic: null,
        account_holder: null,
      },
    })),
  };
}

export async function listGoalsForCurrentOrganization() {
  const context = await requireClerkContext();
  const supabase = await createSupabaseServerClient();
  const { data: membership } = await supabase
    .from("committee_memberships")
    .select("role")
    .eq("organization_id", context.organizationId)
    .eq("clerk_user_id", context.clerkUserId)
    .eq("status", "active")
    .maybeSingle();
  if (!membership) return { ok: false as const, error: "FORBIDDEN" as const };

  if (membership.role === "student") {
    const { data, error } = await supabase.from("transparency_goal_progress").select("id, title, target_amount_minor, saved_amount_minor, deadline").order("deadline");
    if (error) return { ok: false as const, error: "DATABASE_ERROR" as const };
    return { ok: true as const, items: data ?? [] };
  }
  const { data: goals, error } = await supabase
    .from("fundraising_goals")
    .select("id, title, target_amount_minor, deadline, status")
    .eq("organization_id", context.organizationId)
    .neq("status", "archived")
    .order("deadline");
  if (error) return { ok: false as const, error: "DATABASE_ERROR" as const };
  const ids = (goals ?? []).map((goal) => goal.id);
  const { data: contributions, error: contributionError } = ids.length
    ? await supabase.from("goal_contributions").select("goal_id, transaction_id, allocated_amount_minor").in("goal_id", ids)
    : { data: [] as { goal_id: string; transaction_id: string; allocated_amount_minor: number }[], error: null };
  /* Money only counts while its booking is in effect: not deleted, not replaced by a correction. */
  const bookingIds = [...new Set((contributions ?? []).map((contribution) => contribution.transaction_id))];
  const { data: effective, error: effectiveError } = bookingIds.length
    ? await supabase.from("transactions").select("id").in("id", bookingIds).eq("status", "posted").is("deleted_at", null).is("superseded_at", null)
    : { data: [] as { id: string }[], error: null };
  if (contributionError || effectiveError) return { ok: false as const, error: "DATABASE_ERROR" as const };
  const counting = new Set((effective ?? []).map((booking) => booking.id));
  const saved = new Map<string, bigint>();
  for (const contribution of contributions ?? []) {
    if (!counting.has(contribution.transaction_id)) continue;
    saved.set(contribution.goal_id, (saved.get(contribution.goal_id) ?? BigInt(0)) + BigInt(String(contribution.allocated_amount_minor)));
  }
  return {
    ok: true as const,
    items: (goals ?? []).map((goal) => ({
      id: goal.id,
      title: goal.title,
      target_amount_minor: String(goal.target_amount_minor),
      saved_amount_minor: (saved.get(goal.id) ?? BigInt(0)).toString(),
      deadline: goal.deadline,
    })),
  };
}

export async function getCommitteeSettingsForCurrentOrganization() {
  const context = await requireClerkContext();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("committee_settings")
    .select("school_name, graduation_year, notifications")
    .eq("organization_id", context.organizationId)
    .maybeSingle();
  if (error) return { ok: false as const, error: "DATABASE_ERROR" as const };
  return { ok: true as const, data };
}

export async function listMembersForCurrentOrganization() {
  const context = await requireClerkContext();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("committee_memberships")
    .select("clerk_user_id, role, status, profiles(display_name, email)")
    .eq("organization_id", context.organizationId)
    .order("created_at");
  if (error) return { ok: false as const, error: "DATABASE_ERROR" as const };
  return {
    ok: true as const,
    items: (data ?? []).map((item) => {
      const profile = Array.isArray(item.profiles) ? item.profiles[0] : item.profiles;
      return {
        id: item.clerk_user_id,
        name: profile?.display_name || profile?.email || "Unbekannt",
        role: item.role,
        status: item.status,
      };
    }),
  };
}

export async function getReportKpisForCurrentOrganization() {
  const result = await getReportSnapshot();
  return result.ok ? { ok: true as const, ...result.kpis } : result;
}

export async function listCashCountsForCurrentOrganization() {
  const context = await requireClerkContext();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("cash_counts")
    .select("id, wallet_id, counted_amount_minor, book_amount_minor, difference_minor, counted_by_name, created_at, note")
    .eq("organization_id", context.organizationId)
    .order("created_at", { ascending: false });
  if (error) return { ok: false as const, error: "DATABASE_ERROR" as const };
  return {
    ok: true as const,
    items: (data ?? []).map((item): CashCountListItem => ({
      id: item.id,
      walletId: item.wallet_id,
      countedAmountMinor: String(item.counted_amount_minor),
      bookAmountMinor: String(item.book_amount_minor),
      differenceMinor: String(item.difference_minor),
      countedByName: item.counted_by_name,
      createdAt: item.created_at,
      note: item.note,
    })),
  };
}

export async function listAccountingPeriodsForCurrentOrganization() {
  const context = await requirePermission("lockPeriods");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("list_accounting_periods_with_close_window", {
    p_organization_id: context.organizationId,
  });
  if (error) return { ok: false as const, error: "DATABASE_ERROR" as const };

  const periods = (data ?? []) as AccountingPeriodListRow[];
  const lockedByIds = [...new Set(periods.flatMap((period) => period.locked_by ? [period.locked_by] : []))];
  const { data: profiles, error: profileError } = lockedByIds.length
    ? await supabase.from("profiles").select("clerk_user_id, display_name, email").in("clerk_user_id", lockedByIds)
    : { data: [] as { clerk_user_id: string; display_name: string; email: string }[], error: null };
  if (profileError) return { ok: false as const, error: "DATABASE_ERROR" as const };
  const profileMap = new Map((profiles ?? []).map((profile) => [profile.clerk_user_id, profile.display_name || profile.email || "Unbekannt"]));

  return {
    ok: true as const,
    items: periods.map((period): AccountingPeriodListItem => ({
      id: period.id,
      year: period.year,
      month: period.month,
      status: period.status,
      lockedAt: period.locked_at,
      lockedByName: period.locked_by ? profileMap.get(period.locked_by) ?? "Unbekannt" : null,
      lockReason: period.lock_reason,
      closesAt: period.closes_at,
      monthEnded: period.month_ended,
    })),
  };
}

export async function getFinanceOverviewSnapshot() {
  const context = await requireClerkContext();
  const supabase = await createSupabaseServerClient();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const dateParts = new Map(parts.map((part) => [part.type, part.value]));
  const today = `${dateParts.get("year")}-${dateParts.get("month")}-${dateParts.get("day")}`;
  const { data, error } = await supabase.rpc("get_finance_overview_snapshot", {
    p_organization_id: context.organizationId,
    p_today: today,
  });
  if (error || !data || typeof data !== "object") return { ok: false as const };
  return { ok: true as const, ...(data as FinanceOverviewSnapshot) };
}

export async function getTransactionPageForCurrentOrganization(input: TransactionPageInput) {
  const context = await requireClerkContext();
  const maxMinor = BigInt("9223372036854775807");
  const parseMinor = (value: string | undefined, rounding: "ceil" | "floor") => {
    const formatted = minorAmountFilter(value, rounding);
    if (formatted === null || formatted === undefined) return formatted;
    const parsed = BigInt(formatted);
    return parsed <= maxMinor ? parsed.toString() : undefined;
  };
  const minAmount = parseMinor(input.minAmount, "ceil");
  const maxAmount = parseMinor(input.maxAmount, "floor");
  if (minAmount === undefined || maxAmount === undefined
    || !isIsoDate(input.startDate) || !isIsoDate(input.endDate)
    || !Number.isSafeInteger(input.page) || input.page < 1
    || !Number.isSafeInteger(input.pageSize) || input.pageSize < 1 || input.pageSize > 100
    || (input.query?.length ?? 0) > 500) {
    return { ok: false as const, error: "INVALID_FILTER" as const };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_finance_transaction_page", {
    p_organization_id: context.organizationId,
    p_page: input.page,
    p_page_size: input.pageSize,
    p_query: input.query?.trim() || null,
    p_category: input.category && input.category !== "Alle" ? input.category : null,
    p_direction: input.direction === "Einnahmen" ? "income" : input.direction === "Ausgaben" ? "expense" : "all",
    p_start_date: input.startDate || null,
    p_end_date: input.endDate || null,
    p_min_amount_minor: minAmount ?? null,
    p_max_amount_minor: maxAmount ?? null,
    p_receipt_filter: input.receiptFilter ?? "Alle",
    p_missing_receipt_only: Boolean(input.missingReceiptOnly),
    p_review_filter: input.reviewFilter ?? "Alle",
  });
  if (error || !data || typeof data !== "object") return { ok: false as const, error: "DATABASE_ERROR" as const };
  return { ok: true as const, ...(data as {
    items: TransactionListItem[];
    totalCount: number;
    summary: { incomeMinor: string; expenseMinor: string; netMinor: string; transactionCount: number; missingReceiptCount: number };
    wallets: Array<{ id: string; name: string }>;
  }) };
}

export async function getBankDuplicateBookingsForCurrentOrganization(suggestions: BankDuplicateSuggestion[]) {
  const context = await requireClerkContext();
  const maxMinor = BigInt("9223372036854775807");
  const minMinor = BigInt("-9223372036854775808");
  if (!Array.isArray(suggestions) || suggestions.length > 200 || suggestions.some((suggestion) => {
    if (!suggestion || typeof suggestion.id !== "string" || suggestion.id.length > 200
      || typeof suggestion.bookedAt !== "string" || !isIsoDate(suggestion.bookedAt)) return true;
    if (!/^-?\d+$/.test(String(suggestion.amountMinor))) return true;
    const amount = BigInt(String(suggestion.amountMinor));
    return amount > maxMinor || amount < minMinor;
  })) {
    return { ok: false as const, error: "INVALID_FILTER" as const };
  }
  if (!suggestions.length) return { ok: true as const, items: [] as BankDuplicateBooking[] };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_finance_duplicate_bookings", {
    p_organization_id: context.organizationId,
    p_suggestions: suggestions.map((suggestion) => ({
      id: suggestion.id,
      amountMinor: String(suggestion.amountMinor),
      bookedAt: suggestion.bookedAt,
    })),
  });
  if (error || !Array.isArray(data)) return { ok: false as const, error: "DATABASE_ERROR" as const };
  return { ok: true as const, items: data as BankDuplicateBooking[] };
}

// Match the receipt tabs, not a transaction's representative receipt. Two pending
// files attached to the same booking are two reviews; unassigned files have their own tab.
async function dashboardReceiptCounts(organizationId: string) {
  const db = await createSupabaseServerClient();
  const activeCount = (status: "pending" | "rejected") => db.from("receipts")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organizationId).is("archived_at", null).eq("review_status", status);
  const [pending, rejected] = await Promise.all([
    activeCount("pending").not("transaction_id", "is", null),
    activeCount("rejected"),
  ]);
  return { pending: pending.error ? null : pending.count, rejected: rejected.error ? null : rejected.count };
}

export async function getDashboardSnapshot() {
  const context = await requirePermission("viewTransparency");
  const [wallets, transactions, goals, receiptCounts] = await Promise.all([
    hasPermission(context.role, "viewOperationalTransactions")
      ? listWalletsForCurrentOrganization({ includeBalances: false })
      : Promise.resolve({ ok: true as const, items: [] }),
    listTransactionsForCurrentOrganization(),
    listGoalsForCurrentOrganization(),
    hasPermission(context.role, "reviewReceipts") ? dashboardReceiptCounts(context.organizationId) : null,
  ]);
  if (!wallets.ok || !transactions.ok || !goals.ok) {
    if (process.env.NODE_ENV === "development") {
      console.error("Dashboard snapshot query failed", {
        wallets: wallets.ok ? "ok" : wallets.error,
        transactions: transactions.ok ? "ok" : transactions.error,
        goals: goals.ok ? "ok" : goals.error,
      });
    }
    return { ok: false as const };
  }
  const totals = new Map<string, number>();
  let totalExpense = 0;
  for (const transaction of transactions.items) {
    if (transaction.type !== "expense") continue;
    const amount = Math.abs(Number(transaction.amountMinor));
    totals.set(transaction.category, (totals.get(transaction.category) ?? 0) + amount);
    totalExpense += amount;
  }
  const categories = [...totals.entries()].map(([name, amountMinor]) => ({
    name,
    amountMinor: String(amountMinor),
    progress: totalExpense ? Math.round((amountMinor / totalExpense) * 100) : 0,
  }));
  const balances = applyTransactionsToBalances(
    new Map(wallets.items.map((wallet) => [wallet.id, BigInt(wallet.openingBalanceMinor)])),
    transactions.items,
  );
  return { ok: true as const, wallets: wallets.items.map((wallet) => ({ ...wallet, balanceMinor: (balances.get(wallet.id) ?? BigInt(0)).toString() })), transactions: transactions.items, goals: goals.items, categories, receiptCounts };
}

export async function getReportSnapshot() {
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const label = date.toLocaleDateString("de-DE", { month: "short" }).replace(".", "");
    return { key, label, year: date.getFullYear() };
  });
  const context = await requireClerkContext();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_finance_report_snapshot", {
    p_organization_id: context.organizationId,
    p_first_month: `${months[0].key}-01`,
  });
  if (error || !data || typeof data !== "object") return { ok: false as const };

  const payload = data as ReportSnapshotPayload;
  const monthly = new Map(payload.cashflowMinor.map((item) => [item.monthKey, item]));
  const hasTransactions = payload.transactionCount > 0;
  const cashflow = hasTransactions ? months.map((month) => {
    const amounts = monthly.get(month.key);
    return {
      month: month.label,
      income: Number(BigInt(amounts?.incomeMinor ?? "0")) / 100,
      expenses: Number(BigInt(amounts?.expenseMinor ?? "0")) / 100,
    };
  }) : [];
  const categoryTotalMinor = payload.categoriesMinor.reduce((sum, item) => sum + BigInt(item.amountMinor), BigInt(0));
  const categories = payload.categoriesMinor.map((item) => {
    const amountMinor = BigInt(item.amountMinor);
    const share = categoryTotalMinor
      ? Number((amountMinor * BigInt(100) + categoryTotalMinor / BigInt(2)) / categoryTotalMinor)
      : 0;
    return { name: item.name, amount: Number(amountMinor) / 100, share };
  });
  let balanceMinor = BigInt(payload.openingMinor);
  const analysisBalance = cashflow.map((month, index) => {
    const amounts = monthly.get(months[index].key);
    balanceMinor += BigInt(amounts?.incomeMinor ?? "0") - BigInt(amounts?.expenseMinor ?? "0");
    return { month: `${month.month} ${months[index]?.year ?? now.getFullYear()}`, balance: Number(balanceMinor) / 100 };
  });
  const kpis = {
    publicOnly: payload.publicOnly,
    incomeMinor: payload.incomeMinor,
    expenseMinor: payload.expenseMinor,
    netMinor: payload.netMinor,
    liquidMinor: payload.liquidMinor,
    walletCount: payload.walletCount,
    reviewCount: payload.reviewCount,
    reviewedReceiptCount: payload.reviewedReceiptCount,
    unassignedReceiptCount: payload.unassignedReceiptCount,
    reconciliationPercent: payload.reconciliationPercent,
  };
  return {
    ok: true as const,
    cashflow,
    categories,
    goals: payload.goalsMinor.map((goal) => ({
      name: goal.name,
      saved: Number(BigInt(goal.savedMinor)) / 100,
      target: Number(BigInt(goal.targetMinor)) / 100,
    })),
    analysisBalance,
    analysisFlow: cashflow,
    reviewItems: [],
    kpis,
  };
}
