import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { isBankDataEnabled } from "@/lib/open-banking/provider";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { ENABLE_BANKING_PROVIDER } from "../../_shared";
import { syncBankConnection } from "../../_sync";

export const dynamic = "force-dynamic";

function hasValidCronSecret(request: Request) {
  const configuredSecret = process.env.CRON_SECRET;
  if (!configuredSecret) return false;
  const expected = Buffer.from(`Bearer ${configuredSecret}`);
  const provided = Buffer.from(request.headers.get("authorization") ?? "");
  return expected.length === provided.length && timingSafeEqual(expected, provided);
}

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) return NextResponse.json({ error: "CRON_NOT_CONFIGURED" }, { status: 503 });
  if (!hasValidCronSecret(request)) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  if (!isBankDataEnabled()) return NextResponse.json({ skipped: true, reason: "BANK_DATA_DISABLED" });

  const admin = createSupabaseAdminClient();
  const { data: connections, error } = await admin
    .from("bank_connections")
    .select("id, organization_id, created_by")
    .eq("provider", ENABLE_BANKING_PROVIDER)
    .eq("status", "active");
  if (error) return NextResponse.json({ error: "BANK_CONNECTIONS_READ_FAILED" }, { status: 500 });

  let succeeded = 0;
  let failed = 0;
  for (const connection of connections ?? []) {
    const result = await syncBankConnection({
      supabase: admin,
      connectionId: connection.id,
      organizationId: connection.organization_id,
      initiatedBy: null,
      trigger: "cron",
    });
    if (result.ok) succeeded += 1;
    else failed += 1;
  }
  return NextResponse.json({ processed: (connections ?? []).length, succeeded, failed });
}
