import { NextResponse } from "next/server";
import { requireBankDataAccess, ENABLE_BANKING_PROVIDER } from "./_shared";

export const dynamic = "force-dynamic";

export async function GET() {
  const access = await requireBankDataAccess();
  if (!access.ok) return access.response;

  const { data: connections, error: connectionError } = await access.supabase
    .from("bank_connections")
    .select("id, institution_name, status, consent_expires_at, consented_at, last_attempted_at, last_succeeded_at, last_error_code, created_at")
    .eq("organization_id", access.context.organizationId)
    .eq("provider", ENABLE_BANKING_PROVIDER)
    .order("created_at", { ascending: false });
  if (connectionError) return NextResponse.json({ error: "BANK_DATA_READ_FAILED" }, { status: 500 });

  const connectionIds = (connections ?? []).map((connection) => connection.id);
  if (connectionIds.length === 0) {
    return NextResponse.json({ connections: [], accounts: [], suggestions: [], wallets: [], categories: [] }, { headers: { "Cache-Control": "no-store" } });
  }

  /* What a reviewer can choose from when accepting a suggestion. */
  const [wallets, categories] = await Promise.all([
    access.supabase.from("wallets").select("id, name")
      .eq("organization_id", access.context.organizationId).eq("type", "cash").eq("status", "active").order("name"),
    access.supabase.from("categories").select("id, name, kind")
      .eq("organization_id", access.context.organizationId).in("kind", ["income", "expense"]).is("archived_at", null).order("display_order"),
  ]);
  if (wallets.error || categories.error) return NextResponse.json({ error: "BANK_DATA_READ_FAILED" }, { status: 500 });

  const { data: accounts, error: accountsError } = await access.supabase
    .from("bank_accounts")
    .select("id, bank_connection_id, institution_name, display_name, iban_masked, currency, balance_minor, balance_type, balance_updated_at, last_synced_at")
    .eq("organization_id", access.context.organizationId)
    .in("bank_connection_id", connectionIds)
    .order("display_name");
  if (accountsError) return NextResponse.json({ error: "BANK_DATA_READ_FAILED" }, { status: 500 });

  const accountIds = (accounts ?? []).map((account) => account.id);
  const { data: suggestions, error: suggestionsError } = accountIds.length > 0
    ? await access.supabase
      .from("bank_transactions")
      .select("id, bank_account_id, amount_minor, currency, counterparty, description, booked_at, review_status")
      .eq("organization_id", access.context.organizationId)
      .eq("review_status", "suggested")
      .in("bank_account_id", accountIds)
      .order("booked_at", { ascending: false })
      .limit(100)
    : { data: [], error: null };
  if (suggestionsError) return NextResponse.json({ error: "BANK_DATA_READ_FAILED" }, { status: 500 });

  /* Offer the register the last accepted entry of each account went into. */
  const accountsWithRegister = await Promise.all((accounts ?? []).map(async (account) => {
    const { data: last } = await access.supabase
      .from("bank_transactions")
      .select("booking_transaction_id")
      .eq("organization_id", access.context.organizationId)
      .eq("bank_account_id", account.id)
      .not("booking_transaction_id", "is", null)
      .order("reviewed_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const { data: booking } = last?.booking_transaction_id
      ? await access.supabase.from("transactions").select("from_wallet_id, to_wallet_id").eq("id", last.booking_transaction_id).maybeSingle()
      : { data: null };
    return { ...account, last_wallet_id: booking?.to_wallet_id ?? booking?.from_wallet_id ?? null };
  }));

  return NextResponse.json({
    connections: connections ?? [],
    accounts: accountsWithRegister,
    suggestions: suggestions ?? [],
    wallets: wallets.data ?? [],
    categories: categories.data ?? [],
  }, { headers: { "Cache-Control": "no-store" } });
}
