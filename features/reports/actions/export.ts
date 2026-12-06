"use server";

import { requirePermission } from "@/lib/auth/permissions-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function csvCell(value: unknown) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export async function exportReport(format: "Excel" | "Prüfprotokoll") {
  const context = await requirePermission("exportData");
  const supabase = await createSupabaseServerClient();
  const receipts = format === "Prüfprotokoll";
  const { data, error } = await supabase.rpc("finance_report_export", {
    p_organization_id: context.organizationId,
    p_receipts: receipts,
  });
  if (error || !Array.isArray(data)) return { ok: false as const, error: "EXPORT_FAILED" };

  const header = receipts
    ? ["Datei", "Status", "Transaktions-ID", "Hochgeladen"]
    : ["Titel", "Typ", "Betrag (Cent)", "Währung", "Gebucht am", "Kategorie", "Herkunft", "Provider-ID"];
  const rows = [header, ...(data as (string | null)[][])];
  const name = receipts ? "pruefprotokoll" : "transaktionen";
  return {
    ok: true as const,
    filename: `abi-vault-${name}-${new Date().toISOString().slice(0, 10)}.csv`,
    content: rows.map((row) => row.map(csvCell).join(",")).join("\n"),
  };
}
