import { receiptPath } from "@/features/reimbursements/data/receipt-path";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { REIMBURSEMENT_ID, REIMBURSEMENT_RECEIPT_BUCKET, requireReimbursementAccess } from "@/features/reimbursements/data/access";
import { REIMBURSEMENT_RECEIPT_LIMIT, REIMBURSEMENT_RECEIPT_TYPES, isReimbursementReceiptMimeType } from "@/features/reimbursements/schemas/submission";

export const dynamic = "force-dynamic";

const PRIVATE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
};

function unavailable() {
  return new Response("Beleg nicht verfügbar.", { status: 404, headers: PRIVATE_HEADERS });
}

export async function GET(_request: Request, { params }: { params: Promise<{ requestId: string }> }) {
  const { requestId } = await params;
  if (!REIMBURSEMENT_ID.test(requestId)) return unavailable();
  const context = await requireReimbursementAccess().catch(() => null);
  if (!context) return unavailable();

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("list_reimbursements", {
    p_organization_id: context.organizationId,
    p_request_id: requestId,
  }).maybeSingle<{ id: string; receipt_revision: string | null; receipt_name: string; receipt_mime_type: string }>();
  if (error || !data || !isReimbursementReceiptMimeType(data.receipt_mime_type)) return unavailable();

  const extension = REIMBURSEMENT_RECEIPT_TYPES[data.receipt_mime_type];
  const path = receiptPath(context.organizationId, data.id, data.receipt_revision, data.receipt_mime_type);
  const result = await createSupabaseAdminClient().storage.from(REIMBURSEMENT_RECEIPT_BUCKET).download(path);
  if (result.error || !result.data || result.data.size > REIMBURSEMENT_RECEIPT_LIMIT) return unavailable();

  const filename = encodeURIComponent(data.receipt_name).replace(/['()*]/g, (char) =>
    `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return new Response(result.data, {
    headers: {
      ...PRIVATE_HEADERS,
      "Content-Type": data.receipt_mime_type,
      "Content-Disposition": `inline; filename="Beleg.${extension}"; filename*=UTF-8''${filename}`,
    },
  });
}
