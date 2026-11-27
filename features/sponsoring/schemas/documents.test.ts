import { describe, expect, it } from "vitest";
import {
  MAX_SPONSOR_DOCUMENT_SIZE_BYTES,
  sanitizeDocumentFileName,
  sniffSponsorDocumentMime,
  sponsorDocumentUploadSchema,
} from "./documents";

const base = {
  companyId: "3f2b8c1e-5d44-4a8e-9f0a-1b2c3d4e5f60",
  kind: "letter" as const,
  fileName: "Zusage.pdf",
  mimeType: "application/pdf" as const,
  fileSizeBytes: 16,
};

describe("sponsorDocumentUploadSchema", () => {
  it("accepts an allowed document at the 10 MB limit and returns a safe name", () => {
    const parsed = sponsorDocumentUploadSchema.safeParse({
      ...base,
      fileName: "../../Zusage.pdf",
      fileSizeBytes: MAX_SPONSOR_DOCUMENT_SIZE_BYTES,
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.fileName).toBe("Zusage.pdf");
  });

  it("rejects an oversized or empty document", () => {
    expect(sponsorDocumentUploadSchema.safeParse({ ...base, fileSizeBytes: MAX_SPONSOR_DOCUMENT_SIZE_BYTES + 1 }).success).toBe(false);
    expect(sponsorDocumentUploadSchema.safeParse({ ...base, fileSizeBytes: 0 }).success).toBe(false);
  });

  it("rejects unsupported MIME types and extensions that disagree with the MIME type", () => {
    expect(sponsorDocumentUploadSchema.safeParse({ ...base, mimeType: "application/x-msdownload" }).success).toBe(false);
    expect(sponsorDocumentUploadSchema.safeParse({ ...base, fileName: "Zusage.exe" }).success).toBe(false);
    expect(sponsorDocumentUploadSchema.safeParse({ ...base, mimeType: "image/png" }).success).toBe(false);
  });

  it("truncates long names without dropping their allowed extension", () => {
    const name = `${"A".repeat(400)}.pdf`;
    const sanitized = sanitizeDocumentFileName(name);

    expect(Array.from(sanitized)).toHaveLength(255);
    expect(sanitized.endsWith(".pdf")).toBe(true);
  });

  it("removes traversal segments while preserving normalized Unicode names", () => {
    expect(sanitizeDocumentFileName("../../x.pdf")).toBe("x.pdf");
    expect(sanitizeDocumentFileName("D:\\Ablage\\Müller – Zusage.pdf")).toBe("Müller – Zusage.pdf");
    expect(sanitizeDocumentFileName("Bu\u0308rovertrag.pdf")).toBe("Bürovertrag.pdf");
  });
});

describe("sniffSponsorDocumentMime", () => {
  it("recognizes only the supported file signatures", () => {
    expect(sniffSponsorDocumentMime(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]))).toBe("application/pdf");
    expect(sniffSponsorDocumentMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffSponsorDocumentMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffSponsorDocumentMime(new Uint8Array([0x4d, 0x5a, 0x90, 0x00]))).toBeNull();
  });
});
