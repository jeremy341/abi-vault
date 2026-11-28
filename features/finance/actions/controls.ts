"use server";

import { actionFailure, actionSuccess, type ActionResult } from "@/lib/api/result";
import { requirePermission } from "@/lib/auth/permissions-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { financeControlsSchema, type FinanceControlsInput } from "@/features/finance/schemas/controls";

export type FinanceControlSettings = {
  fourEyes: boolean;
  receiptRequiredAboveMinor: string | null;
  cashCountConfirmAboveMinor: string | null;
  receiptReminderDays: number;
};

type FinanceControlsRpcRow = {
  four_eyes: boolean;
  receipt_required_above_minor: string | null;
  cash_count_confirm_above_minor: string | null;
  receipt_reminder_days: number;
};

export async function getFinanceControls(): Promise<ActionResult<FinanceControlSettings>> {
  await requirePermission("viewOperationalTransactions");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_finance_controls");
  const row = (data as unknown as FinanceControlsRpcRow[] | null)?.[0];
  if (error || !row) return actionFailure("DATABASE_ERROR", "Die Kontrollen konnten nicht geladen werden.");
  return actionSuccess({
    fourEyes: row.four_eyes,
    receiptRequiredAboveMinor: row.receipt_required_above_minor,
    cashCountConfirmAboveMinor: row.cash_count_confirm_above_minor,
    receiptReminderDays: row.receipt_reminder_days,
  });
}

export async function saveFinanceControls(input: FinanceControlsInput): Promise<ActionResult<null>> {
  const parsed = financeControlsSchema.safeParse(input);
  if (!parsed.success) return actionFailure("INVALID_PAYLOAD", "Bitte prüfe die Angaben zu den Kontrollen.");

  const context = await requirePermission("manageFinanceControls");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("finance_controls").upsert({
    organization_id: context.organizationId,
    four_eyes: parsed.data.fourEyes,
    receipt_required_above_minor: parsed.data.receiptRequiredAboveMinor,
    cash_count_confirm_above_minor: parsed.data.cashCountConfirmAboveMinor,
    receipt_reminder_days: parsed.data.receiptReminderDays,
    updated_by: context.clerkUserId,
  }, { onConflict: "organization_id" });

  if (error) return actionFailure("DATABASE_ERROR", "Die Kontrollen konnten nicht gespeichert werden.");
  return actionSuccess(null);
}
