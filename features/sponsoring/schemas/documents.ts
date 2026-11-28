import { z } from "zod";

export const MAX_SPONSOR_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024;

export const SPONSOR_DOCUMENT_KINDS = ["letter", "pledge", "logo", "other"] as const;
export type SponsorDocumentKind = (typeof SPONSOR_DOCUMENT_KINDS)[number];

export const SPONSOR_DOCUMENT_KIND_LABELS: Record<SponsorDocumentKind, string> = {
  letter: "Brief",
  pledge: "Zusage",
  logo: "Logo",
  other: "Sonstiges",
};

export const SPONSOR_DOCUMENT_MIME_TYPES = ["application/pdf", "image/jpeg", "image/png"] as const;
export type SponsorDocumentMimeType = (typeof SPONSOR_DOCUMENT_MIME_TYPES)[number];
export const sponsorDocumentMimeTypeSchema = z.enum(SPONSOR_DOCUMENT_MIME_TYPES);
export const sponsorDocumentIdSchema = z.string().uuid();

const EXTENSIONS: Record<SponsorDocumentMimeType, readonly string[]> = {
  "application/pdf": [".pdf"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
};

const UNSAFE_NAME_CHARACTERS = /[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/gu;

/** Keeps a display name while removing path segments and characters that can spoof its extension. */
export function sanitizeDocumentFileName(value: string): string {
  const basename = value.normalize("NFC").replace(/\\/gu, "/").split("/").at(-1) ?? "";
  const cleaned = basename
    .replace(UNSAFE_NAME_CHARACTERS, "")
    .replace(/\s+/gu, " ")
    .replace(/^[.\s]+|[.\s]+$/gu, "")
    .trim();
  if (!cleaned) return "Dokument";

  const dot = cleaned.lastIndexOf(".");
  const hasExtension = dot > 0;
  const extension = hasExtension ? cleaned.slice(dot) : "";
  const stem = hasExtension ? cleaned.slice(0, dot) : cleaned;
  const extensionCharacters = Array.from(extension);
  const safeExtension = extensionCharacters.length <= 16 ? extension : extensionCharacters.slice(-16).join("");
  const stemLimit = Math.max(1, 255 - Array.from(safeExtension).length);
  const safeStem = Array.from(stem).slice(0, stemLimit).join("").replace(/[.\s]+$/gu, "") || "Dokument";
  return `${safeStem}${safeExtension}`;
}

function nameMatchesMime(fileName: string, mimeType: SponsorDocumentMimeType) {
  const lowerName = fileName.toLocaleLowerCase("en-US");
  return EXTENSIONS[mimeType].some((extension) => lowerName.endsWith(extension));
}

export const sponsorDocumentUploadSchema = z.object({
  companyId: z.string().uuid(),
  kind: z.enum(SPONSOR_DOCUMENT_KINDS),
  fileName: z.string().min(1).max(4096),
  mimeType: sponsorDocumentMimeTypeSchema,
  fileSizeBytes: z.number().int().min(1).max(MAX_SPONSOR_DOCUMENT_SIZE_BYTES),
}).strict().superRefine((document, context) => {
  const safeName = sanitizeDocumentFileName(document.fileName);
  if (!nameMatchesMime(safeName, document.mimeType)) {
    context.addIssue({ code: "custom", path: ["fileName"], message: "WRONG_TYPE" });
  }
}).transform((document) => ({
  ...document,
  fileName: sanitizeDocumentFileName(document.fileName),
}));

/** Reads the supported signatures from bytes rather than trusting the browser's MIME label. */
export function sniffSponsorDocumentMime(bytes: Uint8Array): SponsorDocumentMimeType | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) {
    return "image/png";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  const header = [0x25, 0x50, 0x44, 0x46, 0x2d];
  const lastOffset = Math.min(bytes.length - header.length, 1024);
  for (let offset = 0; offset <= lastOffset; offset += 1) {
    if (header.every((byte, index) => bytes[offset + index] === byte)) return "application/pdf";
  }
  return null;
}
