"use server";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { REIMBURSEMENT_ID, requireReimbursementAccess } from "../data/access";
import { toReimbursementRequest, type ReimbursementRow } from "../data/rows";
import type { ReimbursementEvent, BookingChoice, ReimbursementRequest, ReimbursementReview } from "../schemas/types";

export async function listReimbursements(): Promise<{ requests: ReimbursementRequest[]; canReview: boolean }> {
  const { organizationId, role } = await requireReimbursementAccess();
  const supabase = await createSupabaseServerClient();
  const requests: ReimbursementRequest[] = [];
  const pageSize = 250;

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.rpc("list_reimbursements", {
      p_organization_id: organizationId,
    }).order("submitted_at", { ascending: false }).order("id", { ascending: false }).range(offset, offset + pageSize - 1);

    if (error || !data) throw new Error("Die Erstattungsanträge konnten nicht geladen werden.");
    const rows = data as ReimbursementRow[];
    requests.push(...rows.map(toReimbursementRequest));
    if (rows.length < pageSize) break;
  }
  return { requests, canReview: role === "admin" };
}

export async function getReimbursementForReview(requestId: string): Promise<ReimbursementReview | null> {
  if (typeof requestId !== "string" || !REIMBURSEMENT_ID.test(requestId)) return null;
  const context = await requireReimbursementAccess(true).catch(() => null);
  if (!context) return null;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_reimbursement_for_review", {
    p_organization_id: context.organizationId,
    p_request_id: requestId,
  }).maybeSingle<ReimbursementRow & { iban: string | null }>();
  if (error || !data) return null;
  return { ...toReimbursementRequest(data), iban: data.iban };
}

export async function getReimbursementHistory(id: string) {
  if (typeof id !== "string" || !REIMBURSEMENT_ID.test(id)) throw new Error("Antrag nicht gefunden.");
  const { organizationId } = await requireReimbursementAccess();
  const db = await createSupabaseServerClient();
  const { data, error } = await db.rpc("reimbursement_history", { p_organization_id: organizationId, p_request_id: id });
  if (error) throw new Error("Verlauf nicht verfügbar.");
  return (data ?? []) as ReimbursementEvent[];
}

export async function listReimbursementBookingChoices(id: string) {
  if (typeof id !== "string" || !REIMBURSEMENT_ID.test(id)) throw new Error("Antrag nicht gefunden.");
  const { organizationId } = await requireReimbursementAccess(true);
  const db = await createSupabaseServerClient();
  const choices: BookingChoice[] = [];
  for (let offset = 0; ; offset += 250) {
    const { data, error } = await db.rpc("reimbursement_booking_choices", { p_organization_id: organizationId, p_request_id: id })
      .order("booked_at", { ascending: false, nullsFirst: false }).order("id").range(offset, offset + 249);
    if (error || !data) throw new Error("Buchungen nicht verfügbar.");
    choices.push(...data as BookingChoice[]);
    if (data.length < 250) return choices;
  }
}
