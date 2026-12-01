"use server";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { REIMBURSEMENT_ID, requireReimbursementAccess } from "../data/access";
import { toReimbursementRequest, type ReimbursementRow } from "../data/rows";
import type { ReimbursementRequest, ReimbursementReview } from "../schemas/types";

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
