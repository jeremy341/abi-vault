"use server";

import { randomUUID } from "node:crypto";
import { requireWorkspacePermission } from "@/lib/auth/permissions-server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  MAX_SPONSOR_DOCUMENT_SIZE_BYTES,
  SPONSOR_DOCUMENT_KINDS,
  SPONSOR_DOCUMENT_MIME_TYPES,
  sponsorDocumentIdSchema,
  sponsorDocumentUploadSchema,
  sniffSponsorDocumentMime,
  type SponsorDocumentKind,
  type SponsorDocumentMimeType,
} from "@/features/sponsoring/schemas/documents";

const BUCKET = "sponsor-documents";
const SIGNED_URL_SECONDS = 300;

export type SponsorDocument = {
  id: string;
  companyId: string;
  fileName: string;
  mimeType: SponsorDocumentMimeType;
  fileSizeBytes: number;
  kind: SponsorDocumentKind;
  createdAt: string;
  uploadedByName: string;
  canDelete: boolean;
};

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

async function companyStatus(supabase: Supabase, organizationId: string, companyId: string) {
  const { data, error } = await supabase
    .from("sponsor_companies")
    .select("id")
    .eq("id", companyId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (error) return "failed" as const;
  return data ? "found" as const : "missing" as const;
}

function isAllowedMime(value: string): value is SponsorDocumentMimeType {
  return SPONSOR_DOCUMENT_MIME_TYPES.some((mimeType) => mimeType === value);
}

export async function listDocuments(companyId: string) {
  const context = await requireWorkspacePermission("sponsoring:view").catch(() => null);
  if (!context) return { ok: false as const, error: "FORBIDDEN" as const };
  const parsedCompanyId = sponsorDocumentIdSchema.safeParse(companyId);
  if (!parsedCompanyId.success) return { ok: false as const, error: "INVALID_DOCUMENT" as const };

  try {
    const supabase = await createSupabaseServerClient();
    const company = await companyStatus(supabase, context.organizationId, parsedCompanyId.data);
    if (company === "missing") return { ok: false as const, error: "NOT_FOUND" as const };
    if (company === "failed") return { ok: false as const, error: "FAILED" as const };

    const { data, error } = await supabase
      .from("sponsor_documents")
      .select("id, company_id, file_name, mime_type, file_size_bytes, kind, uploaded_by, created_at")
      .eq("organization_id", context.organizationId)
      .eq("company_id", parsedCompanyId.data)
      .order("created_at", { ascending: false });
    if (error) return { ok: false as const, error: "FAILED" as const };

    const uploaderIds = [...new Set((data ?? []).map((document) => document.uploaded_by))];
    const profiles = uploaderIds.length
      ? await supabase.from("profiles").select("clerk_user_id, display_name, email").in("clerk_user_id", uploaderIds)
      : { data: [], error: null };
    const names = new Map((profiles.data ?? []).map((profile) => [
      profile.clerk_user_id,
      profile.display_name || profile.email || "Unbekannt",
    ]));

    const documents: SponsorDocument[] = (data ?? []).map((document) => ({
      id: document.id,
      companyId: document.company_id,
      fileName: document.file_name,
      mimeType: document.mime_type as SponsorDocumentMimeType,
      fileSizeBytes: document.file_size_bytes,
      kind: document.kind as SponsorDocumentKind,
      createdAt: document.created_at,
      uploadedByName: names.get(document.uploaded_by) ?? "Unbekannt",
      canDelete: context.workspaceRole === "lead" || document.uploaded_by === context.clerkUserId,
    }));
    return { ok: true as const, documents };
  } catch {
    return { ok: false as const, error: "FAILED" as const };
  }
}

export async function uploadDocument(formData: FormData) {
  const context = await requireWorkspacePermission("sponsoring:edit").catch(() => null);
  if (!context) return { ok: false as const, error: "FORBIDDEN" as const };

  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false as const, error: "INVALID_FILE" as const };

  if (file.size > MAX_SPONSOR_DOCUMENT_SIZE_BYTES) return { ok: false as const, error: "TOO_LARGE" as const };
  const kindValue = formData.get("kind");
  const parsed = sponsorDocumentUploadSchema.safeParse({
    companyId: formData.get("companyId"),
    kind: kindValue,
    fileName: file.name,
    mimeType: file.type,
    fileSizeBytes: file.size,
  });
  if (!parsed.success) {
    const wrongType = !isAllowedMime(file.type)
      || parsed.error.issues.some((issue) => issue.message === "WRONG_TYPE");
    return { ok: false as const, error: wrongType ? "WRONG_TYPE" as const : "INVALID_DOCUMENT" as const };
  }
  if (!SPONSOR_DOCUMENT_KINDS.includes(parsed.data.kind)) {
    return { ok: false as const, error: "INVALID_DOCUMENT" as const };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const company = await companyStatus(supabase, context.organizationId, parsed.data.companyId);
    if (company === "missing") return { ok: false as const, error: "NOT_FOUND" as const };
    if (company === "failed") return { ok: false as const, error: "FAILED" as const };

    const bytes = new Uint8Array(await file.arrayBuffer());
    if (sniffSponsorDocumentMime(bytes) !== parsed.data.mimeType) {
      return { ok: false as const, error: "WRONG_TYPE" as const };
    }

    const id = randomUUID();
    const storagePath = `${context.organizationId}/${parsed.data.companyId}/${id}-${parsed.data.fileName}`;
    const { error: uploadError } = await supabase.storage.from(BUCKET).upload(storagePath, bytes, {
      contentType: parsed.data.mimeType,
      upsert: false,
    });
    if (uploadError) return { ok: false as const, error: "UPLOAD_FAILED" as const };

    const { error: metadataError } = await supabase.from("sponsor_documents").insert({
      id,
      organization_id: context.organizationId,
      company_id: parsed.data.companyId,
      storage_path: storagePath,
      file_name: parsed.data.fileName,
      mime_type: parsed.data.mimeType,
      file_size_bytes: parsed.data.fileSizeBytes,
      kind: parsed.data.kind,
      uploaded_by: context.clerkUserId,
    });

    if (metadataError) {
      let cleanupFailed = false;
      try {
        const { error: cleanupError } = await createSupabaseAdminClient().storage.from(BUCKET).remove([storagePath]);
        cleanupFailed = Boolean(cleanupError);
      } catch {
        cleanupFailed = true;
      }
      return { ok: false as const, error: cleanupFailed ? "UPLOAD_CLEANUP_FAILED" as const : "SAVE_FAILED" as const };
    }

    return { ok: true as const, id };
  } catch {
    return { ok: false as const, error: "UPLOAD_FAILED" as const };
  }
}

export async function getDocumentUrl(id: string) {
  const context = await requireWorkspacePermission("sponsoring:view").catch(() => null);
  if (!context) return { ok: false as const, error: "FORBIDDEN" as const };
  const parsedId = sponsorDocumentIdSchema.safeParse(id);
  if (!parsedId.success) return { ok: false as const, error: "INVALID_DOCUMENT" as const };

  try {
    const supabase = await createSupabaseServerClient();
    const { data: document, error } = await supabase
      .from("sponsor_documents")
      .select("storage_path, company_id")
      .eq("id", parsedId.data)
      .eq("organization_id", context.organizationId)
      .maybeSingle();
    if (error) return { ok: false as const, error: "FAILED" as const };
    if (!document) return { ok: false as const, error: "NOT_FOUND" as const };

    const company = await companyStatus(supabase, context.organizationId, document.company_id);
    if (company === "missing") return { ok: false as const, error: "NOT_FOUND" as const };
    if (company === "failed") return { ok: false as const, error: "FAILED" as const };

    const { data: signed, error: signedError } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(document.storage_path, SIGNED_URL_SECONDS);
    if (signedError || !signed?.signedUrl) return { ok: false as const, error: "FAILED" as const };
    return { ok: true as const, url: signed.signedUrl };
  } catch {
    return { ok: false as const, error: "FAILED" as const };
  }
}

export async function deleteDocument(id: string) {
  const context = await requireWorkspacePermission("sponsoring:edit").catch(() => null);
  if (!context) return { ok: false as const, error: "FORBIDDEN" as const };
  const parsedId = sponsorDocumentIdSchema.safeParse(id);
  if (!parsedId.success) return { ok: false as const, error: "INVALID_DOCUMENT" as const };

  try {
    const supabase = await createSupabaseServerClient();
    const { data: document, error } = await supabase
      .from("sponsor_documents")
      .select("company_id, storage_path, uploaded_by")
      .eq("id", parsedId.data)
      .eq("organization_id", context.organizationId)
      .maybeSingle();
    if (error) return { ok: false as const, error: "FAILED" as const };
    if (!document) return { ok: false as const, error: "NOT_FOUND" as const };

    const company = await companyStatus(supabase, context.organizationId, document.company_id);
    if (company === "missing") return { ok: false as const, error: "NOT_FOUND" as const };
    if (company === "failed") return { ok: false as const, error: "FAILED" as const };
    if (context.workspaceRole !== "lead" && document.uploaded_by !== context.clerkUserId) {
      return { ok: false as const, error: "FORBIDDEN" as const };
    }

    const { error: storageError } = await supabase.storage.from(BUCKET).remove([document.storage_path]);
    if (storageError) return { ok: false as const, error: "STORAGE_DELETE_FAILED" as const };

    const { data: deleted, error: deleteError } = await supabase
      .from("sponsor_documents")
      .delete()
      .eq("id", parsedId.data)
      .eq("organization_id", context.organizationId)
      .select("id");
    if (deleteError || !deleted?.length) return { ok: false as const, error: "DELETE_FAILED" as const };
    return { ok: true as const };
  } catch {
    return { ok: false as const, error: "FAILED" as const };
  }
}
