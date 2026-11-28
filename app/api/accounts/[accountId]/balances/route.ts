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
    .from("bank_accounts")
    .select("id, balance_minor, currency, balance_type, balance_updated_at")
    .eq("id", parsed.data)
    .eq("organization_id", access.context.organizationId)
    .maybeSingle();
  if (error) return NextResponse.json({ error: "BALANCE_READ_FAILED" }, { status: 500 });
  if (!data) return NextResponse.json({ error: "ACCOUNT_NOT_FOUND" }, { status: 404 });
  return NextResponse.json({ balance: data }, { headers: { "Cache-Control": "no-store" } });
}
