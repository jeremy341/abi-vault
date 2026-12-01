import { describe, expect, it } from "vitest";
import {
  REIMBURSEMENT_RECEIPT_LIMIT,
  REIMBURSEMENT_RECEIPT_TYPES,
  receiptHasMatchingSignature,
  validateReimbursementSubmission,
} from "./submission";

const PDF_HEADER = new TextEncoder().encode("%PDF-1.7\n");
const JPEG_HEADER = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]);
const PNG_HEADER = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function fileFromBytes(bytes: Uint8Array, name = "receipt.pdf", type = "application/pdf") {
  return new File([arrayBuffer(bytes)], name, { type });
}

function validForm(overrides: { amount?: string; note?: string; iban?: string; receipt?: File } = {}) {
  const form = new FormData();
  form.set("amount", overrides.amount ?? "12.34");
  form.set("note", overrides.note ?? "Busfahrt zum Wettbewerb");
  form.set("iban", overrides.iban ?? "DE89370400440532013000");
  form.set("receipt", overrides.receipt ?? fileFromBytes(PDF_HEADER));
  return form;
}

function arrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const result = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(result).set(bytes);
  return result;
}

describe("reimbursement submission validation", () => {
  it("converts decimal euros exactly to cents and normalizes optional text fields", () => {
    const form = validForm({ amount: "12,34", note: "  Busfahrt zum Wettbewerb  ", iban: " de89 3704 0044 0532 0130 00 " });
    const result = validateReimbursementSubmission(form);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.amountCents).toBe(1234);
    expect(result.data.note).toBe("Busfahrt zum Wettbewerb");
    expect(result.data.iban).toBe("DE89370400440532013000");
    expect(result.data.receiptMimeType).toBe("application/pdf");
    expect(result.data.receiptName).toBe("receipt.pdf");
  });

  it.each([
    ["0.01", 1],
    ["1.2", 120],
    ["1,23", 123],
    ["999999.99", 99_999_999],
  ])("accepts %s euros and returns integer cents", (amount, expectedCents) => {
    const result = validateReimbursementSubmission(validForm({ amount }));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.amountCents).toBe(expectedCents);
  });

  it.each(["", "0", "0.00", "-1", "1000000", "1.001", "1e2", "1.2.3", "1,2.3"]) (
    "rejects malformed or out-of-range amount %j without rounding",
    (amount) => {
      const result = validateReimbursementSubmission(validForm({ amount }));
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.fieldErrors.amount).toBeTruthy();
    },
  );

  it("requires a nonblank note and caps it at 1,000 Unicode code points", () => {
    const blank = validateReimbursementSubmission(validForm({ note: "   \n\t" }));
    expect(blank.ok).toBe(false);
    if (!blank.ok) expect(blank.fieldErrors.note).toBeTruthy();

    expect(validateReimbursementSubmission(validForm({ note: "🙂".repeat(1000) })).ok).toBe(true);
    const tooLong = validateReimbursementSubmission(validForm({ note: "🙂".repeat(1001) }));
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) expect(tooLong.fieldErrors.note).toBeTruthy();
  });

  it("treats a blank IBAN as optional and validates German length and checksum", () => {
    const withoutIban = validateReimbursementSubmission(validForm({ iban: "   " }));
    expect(withoutIban.ok).toBe(true);
    if (withoutIban.ok) expect(withoutIban.data.iban).toBeNull();

    const invalidChecksum = validateReimbursementSubmission(validForm({ iban: "DE89370400440532013001" }));
    expect(invalidChecksum.ok).toBe(false);
    if (!invalidChecksum.ok) expect(invalidChecksum.fieldErrors.iban).toBeTruthy();

    const invalidLength = validateReimbursementSubmission(validForm({ iban: "DE8937040044053201300" }));
    expect(invalidLength.ok).toBe(false);
    if (!invalidLength.ok) expect(invalidLength.fieldErrors.iban).toBeTruthy();
  });

  it("allows a receipt at exactly 4 MiB and rejects one byte over the limit", () => {
    expect(REIMBURSEMENT_RECEIPT_LIMIT).toBe(4 * 1024 * 1024);
    const atLimit = new Uint8Array(REIMBURSEMENT_RECEIPT_LIMIT);
    atLimit.set(PDF_HEADER);
    const accepted = validateReimbursementSubmission(validForm({ receipt: fileFromBytes(atLimit) }));
    expect(accepted.ok).toBe(true);
    if (accepted.ok) expect(accepted.data.receipt.size).toBe(REIMBURSEMENT_RECEIPT_LIMIT);

    const overLimit = new Uint8Array(REIMBURSEMENT_RECEIPT_LIMIT + 1);
    overLimit.set(PDF_HEADER);
    const rejected = validateReimbursementSubmission(validForm({ receipt: fileFromBytes(overLimit) }));
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) expect(rejected.fieldErrors.receipt).toBeTruthy();
  });

  it("rejects missing, empty, unsupported-type, and fake-signature receipts", () => {
    const missing = new FormData();
    missing.set("amount", "2.50");
    missing.set("note", "Test");
    const noReceipt = validateReimbursementSubmission(missing);
    expect(noReceipt.ok).toBe(false);
    if (!noReceipt.ok) expect(noReceipt.fieldErrors.receipt).toBeTruthy();

    const empty = validateReimbursementSubmission(validForm({ receipt: fileFromBytes(new Uint8Array(), "empty.pdf") }));
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.fieldErrors.receipt).toBeTruthy();

    const unsupported = validateReimbursementSubmission(validForm({ receipt: fileFromBytes(PDF_HEADER, "receipt.txt", "text/plain") }));
    expect(unsupported.ok).toBe(false);
    if (!unsupported.ok) expect(unsupported.fieldErrors.receipt).toBeTruthy();

    expect(receiptHasMatchingSignature(arrayBuffer(PDF_HEADER), "application/pdf")).toBe(true);
    expect(receiptHasMatchingSignature(arrayBuffer(PDF_HEADER), "image/png")).toBe(false);
  });

  it("recognizes only the declared PDF, JPEG, and PNG magic bytes", () => {
    expect(REIMBURSEMENT_RECEIPT_TYPES).toEqual({
      "application/pdf": "pdf",
      "image/jpeg": "jpg",
      "image/png": "png",
    });
    expect(receiptHasMatchingSignature(arrayBuffer(PDF_HEADER), "application/pdf")).toBe(true);
    expect(receiptHasMatchingSignature(arrayBuffer(JPEG_HEADER), "image/jpeg")).toBe(true);
    expect(receiptHasMatchingSignature(arrayBuffer(PNG_HEADER), "image/png")).toBe(true);

    expect(receiptHasMatchingSignature(arrayBuffer(JPEG_HEADER), "application/pdf")).toBe(false);
    expect(receiptHasMatchingSignature(arrayBuffer(PNG_HEADER.subarray(0, 7)), "image/png")).toBe(false);
    expect(receiptHasMatchingSignature(arrayBuffer(new Uint8Array()), "application/pdf")).toBe(false);
  });

  it("strips path/control characters and bounds the stored receipt name", () => {
    const pathLike = fileFromBytes(PDF_HEADER, "..\\folder/receipt\u0000\u202e.pdf");
    const result = validateReimbursementSubmission(validForm({ receipt: pathLike }));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.receiptName).not.toMatch(/[\\/\p{Cc}\p{Cf}]/u);
    }

    const longName = fileFromBytes(PDF_HEADER, `${"🙂".repeat(150)}.pdf`);
    const capped = validateReimbursementSubmission(validForm({ receipt: longName }));
    expect(capped.ok).toBe(true);
    if (capped.ok) expect([...capped.data.receiptName].length).toBe(120);

    const unusableName = fileFromBytes(PDF_HEADER, "/\\\u0000\u202e\u200b");
    const fallback = validateReimbursementSubmission(validForm({ receipt: unusableName }));
    expect(fallback.ok).toBe(true);
    if (fallback.ok) expect(fallback.data.receiptName).toBe("Beleg.pdf");
  });
});

