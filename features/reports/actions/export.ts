"use server";

import { bookingsCsv, receiptsCsv } from "@/features/reports/csv";
import { requirePermission } from "@/lib/auth/permissions-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function exportReport(kind: "bookings" | "receipts") {
  const context = await requirePermission("exportData");
  const supabase = await createSupabaseServerClient();
  const receipts = kind === "receipts";
  const { data, error } = await supabase.rpc("finance_report_export", {
    p_organization_id: context.organizationId,
    p_receipts: receipts,
  });
  if (error || !Array.isArray(data)) return { ok: false as const, error: "EXPORT_FAILED" };

  const rows = data as (string | null)[][];
  const name = receipts ? "belegliste" : "buchungen";
  return {
    ok: true as const,
    filename: `abi-vault-${name}-${new Date().toISOString().slice(0, 10)}.csv`,
    content: receipts ? receiptsCsv(rows) : bookingsCsv(rows),
  };
}
