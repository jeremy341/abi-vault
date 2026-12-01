"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { REIMBURSEMENT_ID, REIMBURSEMENT_RECEIPT_BUCKET, requireReimbursementAccess } from "../data/access";
import { REIMBURSEMENT_RECEIPT_TYPES, receiptHasMatchingSignature, validateReimbursementSubmission } from "../schemas/submission";
import type { ReimbursementActionResult } from "../schemas/types";

const REIMBURSEMENTS_PATH = "/dashboard/reimbursements";
const REJECTED_WITHOUT_COMMIT = new Set(["22023", "42501", "P0002", "PGRST202"]);

export async function submitReimbursement(formData: FormData): Promise<ReimbursementActionResult> {
  const context = await requireReimbursementAccess().catch(() => null);
  if (!context) return { ok: false, error: "Du darfst keinen Erstattungsantrag einreichen." };
  if (!(formData instanceof FormData)) return { ok: false, error: "Prüfe deine Angaben." };
  const submission = validateReimbursementSubmission(formData);
  if (!submission.ok) return submission;
  const { amountCents, note, iban, receipt, receiptName, receiptMimeType } = submission.data;
  const bytes = await receipt.arrayBuffer();
  if (!receiptHasMatchingSignature(bytes, receiptMimeType)) {
    return {
      ok: false,
      error: "Der Beleg hat kein passendes Dateiformat.",
      fieldErrors: { receipt: "Lade einen PDF-, JPEG- oder PNG-Beleg hoch." },
    };
  }

  const id = randomUUID();
  const path = `${context.organizationId}/${id}.${REIMBURSEMENT_RECEIPT_TYPES[receiptMimeType]}`;
  const storage = createSupabaseAdminClient().storage.from(REIMBURSEMENT_RECEIPT_BUCKET);
  const supabase = await createSupabaseServerClient();
  const { error: uploadError } = await storage.upload(path, bytes, { contentType: receiptMimeType, upsert: false });
  if (uploadError) return { ok: false, error: "Der Beleg konnte nicht hochgeladen werden." };

  const { error } = await supabase.rpc("submit_reimbursement", {
    p_organization_id: context.organizationId,
    p_request_id: id,
    p_amount_cents: amountCents,
    p_note: note,
    p_iban: iban,
    p_receipt_name: receiptName,
    p_receipt_mime_type: receiptMimeType,
    p_receipt_size: bytes.byteLength,
  });
  if (error) {
    // When the response is ambiguous, keep the private object to avoid breaking a request that did commit.
    if (REJECTED_WITHOUT_COMMIT.has(error.code)) await storage.remove([path]).catch(() => null);
    return { ok: false, error: "Der Erstattungsantrag konnte nicht gespeichert werden." };
  }

  revalidatePath(REIMBURSEMENTS_PATH);
  return { ok: true };
}

export async function completeReimbursement(requestId: string): Promise<ReimbursementActionResult> {
  if (typeof requestId !== "string" || !REIMBURSEMENT_ID.test(requestId)) {
    return { ok: false, error: "Der Erstattungsantrag wurde nicht gefunden." };
  }
  const context = await requireReimbursementAccess(true).catch(() => null);
  if (!context) return { ok: false, error: "Nur Admins dürfen Erstattungen abschließen." };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("complete_reimbursement", {
    p_organization_id: context.organizationId,
    p_request_id: requestId,
  });
  if (error || data !== true) return { ok: false, error: "Der Erstattungsantrag konnte nicht abgeschlossen werden." };

  revalidatePath(REIMBURSEMENTS_PATH);
  return { ok: true };
}
