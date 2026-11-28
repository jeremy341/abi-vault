"use server";

import { requirePermission, requireWorkspacePermission } from "@/lib/auth/permissions-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { listWalletsForCurrentOrganization } from "@/features/finance/actions/queries";
import { parseIso } from "@/lib/ui/calendar";
import {
  parseSponsorPaymentAmount,
  sponsorPaymentIdempotencyKey,
  sponsorPaymentInputSchema,
} from "@/features/sponsoring/schemas/ledger";

type BookingFailure =
  | "FORBIDDEN"
  | "OPTIONS_UNAVAILABLE"
  | "INVALID_INPUT"
  | "COMPANY_NOT_FOUND"
  | "COMPANY_NOT_PAID"
  | "PLEDGE_AMOUNT_MISSING"
  | "ALREADY_BOOKED"
  | "BOOKING_NOT_ACTIVE"
  | "WALLET_NOT_FOUND"
  | "CATEGORY_NOT_FOUND"
  | "PERIOD_NOT_FOUND"
  | "PERIOD_NOT_OPEN"
  | "BOOKING_LINK_FAILED"
  | "BOOKING_FAILED";

function failure(error: BookingFailure) {
  return { ok: false as const, error };
}

async function getExistingBooking(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  organizationId: string,
  idempotencyKey: string,
) {
  return supabase
    .from("transactions")
    .select("id, status, deleted_at, superseded_at")
    .eq("organization_id", organizationId)
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle();
}

async function linkBooking(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  organizationId: string,
  companyId: string,
  transactionId: string,
) {
  const { data: linked, error: linkError } = await supabase
    .from("sponsor_companies")
    .update({ ledger_transaction_id: transactionId })
    .eq("id", companyId)
    .eq("organization_id", organizationId)
    .eq("status", "paid")
    .is("ledger_transaction_id", null)
    .select("id")
    .maybeSingle();

  if (!linkError && linked) return { ok: true as const, id: transactionId };

  const { data: current, error: currentError } = await supabase
    .from("sponsor_companies")
    .select("status, ledger_transaction_id")
    .eq("id", companyId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (currentError) return failure("BOOKING_LINK_FAILED");
  if (!current) return failure("COMPANY_NOT_FOUND");
  if (current.ledger_transaction_id === transactionId) return { ok: true as const, id: transactionId };
  if (current.ledger_transaction_id) return failure("ALREADY_BOOKED");
  if (current.status !== "paid") return failure("COMPANY_NOT_PAID");
  return failure("BOOKING_LINK_FAILED");
}

function rpcFailureCode(code: string | undefined, message: string): BookingFailure {
  if (message.includes("PERIOD_NOT_OPEN")) return "PERIOD_NOT_OPEN";
  if (message.includes("TO_WALLET_NOT_FOUND")) return "WALLET_NOT_FOUND";
  if (message.includes("CATEGORY_NOT_FOUND") || message.includes("CATEGORY_REQUIRED") || message.includes("CATEGORY_TYPE_MISMATCH")) return "CATEGORY_NOT_FOUND";
  if (code === "42501") return "FORBIDDEN";
  return "BOOKING_FAILED";
}

/** Returns only the cash registers and active income categories needed for booking. */
export async function listBookingOptions() {
  const context = await requirePermission("createTransactions").catch(() => null);
  if (!context) return failure("FORBIDDEN");

  try {
    const supabase = await createSupabaseServerClient();
    const [walletResult, categoryResult] = await Promise.all([
      listWalletsForCurrentOrganization({ includeBalances: false }),
      supabase
        .from("categories")
        .select("id, name")
        .eq("organization_id", context.organizationId)
        .eq("kind", "income")
        .is("archived_at", null)
        .order("display_order", { ascending: true }),
    ]);

    if (!walletResult.ok || categoryResult.error) return failure("OPTIONS_UNAVAILABLE");
    return {
      ok: true as const,
      wallets: walletResult.items.map(({ id, name }) => ({ id, name })),
      categories: (categoryResult.data ?? []).map(({ id, name }) => ({ id, name })),
    };
  } catch {
    return failure("OPTIONS_UNAVAILABLE");
  }
}

/** Books a paid Sponsoring pledge into Finanzen, then links the created transaction. */
export async function bookSponsorPayment(input: unknown) {
  const [workspaceContext, financeContext] = await Promise.all([
    requireWorkspacePermission("sponsoring:edit").catch(() => null),
    requirePermission("createTransactions").catch(() => null),
  ]);
  if (!workspaceContext || !financeContext || workspaceContext.organizationId !== financeContext.organizationId) {
    return failure("FORBIDDEN");
  }

  const parsed = sponsorPaymentInputSchema.safeParse(input);
  if (!parsed.success) return failure("INVALID_INPUT");
  const amountMinor = parseSponsorPaymentAmount(parsed.data.amount);
  const bookingDate = parseIso(parsed.data.bookedAt);
  if (!amountMinor || !bookingDate) return failure("INVALID_INPUT");

  try {
    const supabase = await createSupabaseServerClient();
    const { data: company, error: companyError } = await supabase
      .from("sponsor_companies")
      .select("id, name, status, pledged_amount_minor, ledger_transaction_id")
      .eq("id", parsed.data.companyId)
      .eq("organization_id", workspaceContext.organizationId)
      .maybeSingle();

    if (companyError) return failure("BOOKING_FAILED");
    if (!company) return failure("COMPANY_NOT_FOUND");
    if (company.status !== "paid") return failure("COMPANY_NOT_PAID");
    if (company.ledger_transaction_id) return failure("ALREADY_BOOKED");
    if (company.pledged_amount_minor === null) return failure("PLEDGE_AMOUNT_MISSING");

    const idempotencyKey = sponsorPaymentIdempotencyKey(company.id);
    const existingResult = await getExistingBooking(supabase, workspaceContext.organizationId, idempotencyKey);
    if (existingResult.error) return failure("BOOKING_FAILED");
    if (existingResult.data) {
      if (existingResult.data.status !== "posted" || existingResult.data.deleted_at || existingResult.data.superseded_at) {
        return failure("BOOKING_NOT_ACTIVE");
      }
      return linkBooking(supabase, workspaceContext.organizationId, company.id, existingResult.data.id);
    }

    const [walletResult, categoryResult, periodResult] = await Promise.all([
      supabase
        .from("wallets")
        .select("id")
        .eq("organization_id", workspaceContext.organizationId)
        .eq("id", parsed.data.walletId)
        .eq("type", "cash")
        .eq("status", "active")
        .maybeSingle(),
      supabase
        .from("categories")
        .select("id")
        .eq("organization_id", workspaceContext.organizationId)
        .eq("id", parsed.data.categoryId)
        .eq("kind", "income")
        .is("archived_at", null)
        .maybeSingle(),
      supabase
        .from("accounting_periods")
        .select("id, status")
        .eq("organization_id", workspaceContext.organizationId)
        .eq("year", bookingDate.year)
        .eq("month", bookingDate.month + 1)
        .maybeSingle(),
    ]);

    if (walletResult.error || categoryResult.error || periodResult.error) return failure("BOOKING_FAILED");
    if (!walletResult.data) return failure("WALLET_NOT_FOUND");
    if (!categoryResult.data) return failure("CATEGORY_NOT_FOUND");
    if (!periodResult.data) return failure("PERIOD_NOT_FOUND");
    if (periodResult.data.status !== "open") return failure("PERIOD_NOT_OPEN");

    const { data: transactionId, error: rpcError } = await supabase.rpc("create_manual_transaction", {
      p_organization_id: workspaceContext.organizationId,
      p_amount_minor: amountMinor.toString(),
      p_type: "income",
      p_title: `Sponsoring: ${company.name}`,
      p_description: null,
      p_category_id: categoryResult.data.id,
      p_from_wallet_id: null,
      p_to_wallet_id: walletResult.data.id,
      p_period_id: periodResult.data.id,
      p_booked_at: parsed.data.bookedAt,
      p_idempotency_key: idempotencyKey,
    });

    if (rpcError) {
      const retryResult = await getExistingBooking(supabase, workspaceContext.organizationId, idempotencyKey);
      if (!retryResult.error && retryResult.data?.status === "posted" && !retryResult.data.deleted_at && !retryResult.data.superseded_at) {
        return linkBooking(supabase, workspaceContext.organizationId, company.id, retryResult.data.id);
      }
      return failure(rpcFailureCode(rpcError.code, rpcError.message));
    }
    if (!transactionId) return failure("BOOKING_FAILED");

    return linkBooking(supabase, workspaceContext.organizationId, company.id, String(transactionId));
  } catch {
    return failure("BOOKING_FAILED");
  }
}
