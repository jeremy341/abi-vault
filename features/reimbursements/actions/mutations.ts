"use server";

import { receiptPath } from "../data/receipt-path";
import type { ReimbursementReceiptMimeType } from "../schemas/types";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { REIMBURSEMENT_ID, REIMBURSEMENT_RECEIPT_BUCKET, requireReimbursementAccess } from "../data/access";
import { amountToCents, validateReceipt, receiptHasMatchingSignature, validateReimbursementSubmission } from "../schemas/submission";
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
  const path = receiptPath(context.organizationId, id, null, receiptMimeType);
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

const stale = () => ({ ok: false as const, error: "Diese Aktion ist nicht mehr möglich. Lade die Anträge neu." });

function validTarget(id: string, revision: number) {
  return typeof id === "string" && REIMBURSEMENT_ID.test(id) && Number.isSafeInteger(revision) && revision > 0;
}

async function changeReview(id: string, revision: number, action: "request_correction" | "complete" | "withdraw", reason?: string): Promise<ReimbursementActionResult> {
  if (!validTarget(id, revision)) return stale();
  const context = await requireReimbursementAccess(action !== "withdraw").catch(() => null);
  if (!context) return stale();
  const db = await createSupabaseServerClient();
  const result = await db.rpc("review_reimbursement", { p_organization_id: context.organizationId, p_request_id: id,
    p_revision: revision, p_action: action, p_reason: reason || null });
  if (result.error || result.data !== true) return stale();
  revalidatePath(REIMBURSEMENTS_PATH);
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function completeReimbursement(id: string, revision: number) { return changeReview(id, revision, "complete"); }
export async function withdrawReimbursement(id: string, revision: number) { return changeReview(id, revision, "withdraw"); }
export async function requestCorrection(id: string, revision: number, reason: string): Promise<ReimbursementActionResult> {
  if (typeof reason !== "string" || !reason.trim() || [...reason.trim()].length > 500) {
    return { ok: false, error: "Beschreibe die nötige Korrektur in höchstens 500 Zeichen." };
  }
  return changeReview(id, revision, "request_correction", reason.trim());
}

export async function resubmitReimbursement(id: string, revision: number, form: FormData): Promise<ReimbursementActionResult> {
  if (!validTarget(id, revision) || !(form instanceof FormData)) return stale();
  const context = await requireReimbursementAccess().catch(() => null);
  if (!context) return stale();
  const amount = form.get("amount");
  const cents = typeof amount === "string" ? amountToCents(amount.trim()) : null;
  if (cents === null) return { ok: false, error: "Gib einen gültigen Betrag ein." };
  const db = await createSupabaseServerClient();
  const keys = { p_organization_id: context.organizationId, p_request_id: id };
  const current = await db.rpc("list_reimbursements", keys).maybeSingle<{
    is_own: boolean; status: string; revision: number; amount_cents: number; receipt_revision: string | null; receipt_mime_type: ReimbursementReceiptMimeType;
  }>();
  const row = current.data;
  if (current.error || !row?.is_own || row.status !== "needs_correction" || row.revision !== revision) return stale();

  const file = form.get("receipt");
  if (file === null && cents === row.amount_cents) return { ok: false, error: "Ändere den Betrag oder ersetze den Beleg." };
  const input = file === null ? null : validateReceipt(file);
  if (input && !input.ok) return input;
  const receipt = input?.data;
  const token = receipt ? randomUUID() : null;
  const storage = receipt ? createSupabaseAdminClient().storage.from(REIMBURSEMENT_RECEIPT_BUCKET) : null;
  const path = receipt && token ? receiptPath(context.organizationId, id, token, receipt.receiptMimeType) : null;
  if (receipt && path && storage) {
    const bytes = await receipt.receipt.arrayBuffer();
    if (!receiptHasMatchingSignature(bytes, receipt.receiptMimeType)) return { ok: false, error: "Das Dateiformat passt nicht zum Beleg." };
    if ((await storage.upload(path, bytes, { contentType: receipt.receiptMimeType, upsert: false })).error) {
      return { ok: false, error: "Der Ersatzbeleg konnte nicht hochgeladen werden." };
    }
  }

  const result = await db.rpc("resubmit_reimbursement", { ...keys, p_revision: revision, p_amount_cents: cents,
    p_receipt_revision: token, p_receipt_name: receipt?.receiptName ?? null,
    p_receipt_mime_type: receipt?.receiptMimeType ?? null, p_receipt_size: receipt?.receipt.size ?? null });
  if (result.error || result.data !== true) {
    if (path && storage && (!result.error || REJECTED_WITHOUT_COMMIT.has(result.error.code))) await storage.remove([path]).catch(() => null);
    return stale();
  }
  // Old object is never overwritten. Only remove it after the version-checked metadata swap was confirmed.
  if (storage && path) await storage.remove([receiptPath(context.organizationId, id, row.receipt_revision, row.receipt_mime_type)]).catch(() => null);
  revalidatePath(REIMBURSEMENTS_PATH);
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function linkReimbursementBooking(id: string, revision: number, transaction: string): Promise<ReimbursementActionResult> {
  if (!validTarget(id, revision) || typeof transaction !== "string" || !REIMBURSEMENT_ID.test(transaction)) return stale();
  const context = await requireReimbursementAccess(true).catch(() => null);
  if (!context) return stale();
  const db = await createSupabaseServerClient();
  const result = await db.rpc("link_reimbursement_booking", { p_organization_id: context.organizationId,
    p_request_id: id, p_revision: revision, p_transaction_id: transaction });
  if (result.error || result.data !== true) return { ok: false, error: "Diese Buchung ist nicht mehr zuordenbar. Lade die Auswahl neu." };
  revalidatePath(REIMBURSEMENTS_PATH);
  return { ok: true };
}

export async function unlinkReimbursementBooking(id: string, revision: number): Promise<ReimbursementActionResult> {
  if (!validTarget(id, revision)) return stale();
  const context = await requireReimbursementAccess(true).catch(() => null);
  if (!context) return stale();
  const db = await createSupabaseServerClient();
  const result = await db.rpc("unlink_reimbursement_booking", { p_organization_id: context.organizationId, p_request_id: id, p_revision: revision });
  if (result.error || result.data !== true) return stale();
  revalidatePath(REIMBURSEMENTS_PATH);
  return { ok: true };
}
