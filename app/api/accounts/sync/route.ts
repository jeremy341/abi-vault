import { NextResponse } from "next/server";
import { bankSyncRequestSchema } from "@/features/accounts/actions/bank-data.validation";
import { isSameOriginRequest, requireBankDataAccess } from "../_shared";
import { syncBankConnection } from "../_sync";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "INVALID_ORIGIN" }, { status: 403 });
  const access = await requireBankDataAccess();
  if (!access.ok) return access.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });
  }
  const parsed = bankSyncRequestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });

  const result = await syncBankConnection({
    supabase: access.supabase,
    connectionId: parsed.data.connectionId,
    organizationId: access.context.organizationId,
    initiatedBy: access.context.clerkUserId,
    trigger: "manual",
  });
  if (!result.ok) {
    const status = result.error === "CONNECTION_NOT_FOUND" ? 404
      : result.error === "SYNC_RUN_CREATE_FAILED" ? 409
        : result.error === "CONNECTION_NOT_ACTIVE" || result.error === "CONSENT_EXPIRED" ? 409
          : result.error === "BANK_RATE_LIMIT" ? 429
            : 502;
    return NextResponse.json({ error: result.error, ...(result.errorCode ? { code: result.errorCode } : {}) }, { status });
  }
  return NextResponse.json({ result }, { headers: { "Cache-Control": "no-store" } });
}
