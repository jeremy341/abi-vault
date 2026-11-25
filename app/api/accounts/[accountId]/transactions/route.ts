import { NextResponse } from "next/server";
import { bankAccountIdSchema } from "@/features/accounts/actions/bank-data.validation";
import { requireBankDataAccess } from "../../_shared";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ accountId: string }> }) {
  const access = await requireBankDataAccess();
  if (!access.ok) return access.response;
  const params = await context.params;
  const parsed = bankAccountIdSchema.safeParse(params.accountId);
  if (!parsed.success) return NextResponse.json({ error: "INVALID_ACCOUNT_ID" }, { status: 400 });

  const { data, error } = await access.supabase
    .from("bank_transactions")
    .select("id, amount_minor, currency, counterparty, description, booked_at, review_status, reviewed_at")
    .eq("bank_account_id", parsed.data)
    .eq("organization_id", access.context.organizationId)
    .order("booked_at", { ascending: false })
    .limit(100);
  if (error) return NextResponse.json({ error: "TRANSACTIONS_READ_FAILED" }, { status: 500 });
  return NextResponse.json({ transactions: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
}
