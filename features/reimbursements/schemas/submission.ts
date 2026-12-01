import type { ReimbursementFieldErrors, ReimbursementReceiptMimeType } from "./types";

export const REIMBURSEMENT_RECEIPT_LIMIT = 4 * 1024 * 1024;
export const REIMBURSEMENT_RECEIPT_TYPES = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
} as const satisfies Record<ReimbursementReceiptMimeType, string>;

export function isReimbursementReceiptMimeType(value: string): value is ReimbursementReceiptMimeType {
  return Object.hasOwn(REIMBURSEMENT_RECEIPT_TYPES, value);
}

export function amountToCents(value: string): number | null {
  const match = /^([0-9]{1,6})(?:[,.]([0-9]{1,2}))?$/.exec(value);
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return cents > 0 ? cents : null;
}

function isValidIban(iban: string) {
  if (
    !/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/.test(iban) ||
    (iban.startsWith("DE") && !/^DE[0-9]{20}$/.test(iban))
  ) return false;

  let remainder = 0;
  for (const char of iban.slice(4) + iban.slice(0, 4)) {
    const code = char.charCodeAt(0);
    remainder = code <= 57
      ? (remainder * 10 + code - 48) % 97
      : (remainder * 100 + code - 55) % 97;
  }
  return remainder === 1;
}

function formText(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export function validateReimbursementSubmission(form: FormData):
  | {
    ok: true;
    data: {
      amountCents: number;
      note: string;
      iban: string | null;
      receipt: File;
      receiptName: string;
      receiptMimeType: ReimbursementReceiptMimeType;
    };
  }
  | { ok: false; error: string; fieldErrors: ReimbursementFieldErrors } {
  const fieldErrors: ReimbursementFieldErrors = {};
  const amountCents = amountToCents(formText(form, "amount"));
  const note = formText(form, "note");
  const iban = formText(form, "iban").replace(/\s/g, "").toUpperCase();
  const receipt = form.get("receipt");

  if (amountCents === null) fieldErrors.amount = "Gib einen Betrag von 0,01 € bis 999.999,99 € ein.";
  if (!note || [...note].length > 1000) fieldErrors.note = "Beschreibe den Einkauf in höchstens 1.000 Zeichen.";
  if (iban && !isValidIban(iban)) fieldErrors.iban = "Prüfe die IBAN und versuche es erneut.";

  const checked = validateReceipt(receipt);
  if (!checked.ok) fieldErrors.receipt = checked.error;

  if (Object.keys(fieldErrors).length || amountCents === null || !checked.ok) {
    return { ok: false, error: "Prüfe deine Angaben.", fieldErrors };
  }
  return { ok: true, data: { amountCents, note, iban: iban || null, ...checked.data } };
}

export function validateReceipt(receipt: FormDataEntryValue | null):
  | { ok: true; data: { receipt: File; receiptMimeType: ReimbursementReceiptMimeType; receiptName: string } }
  | { ok: false; error: string } {
  if (!(receipt instanceof File) || !receipt.size) {
    return { ok: false, error: "Wähle einen Beleg aus." };
  } else if (receipt.size > REIMBURSEMENT_RECEIPT_LIMIT) {
    return { ok: false, error: "Der Beleg darf höchstens 4 MB groß sein." };
  } else if (!isReimbursementReceiptMimeType(receipt.type)) {
    return { ok: false, error: "Lade einen PDF-, JPEG- oder PNG-Beleg hoch." };
  } else {
    const receiptMimeType = receipt.type;
    let receiptName = [...receipt.name.replace(/[\p{Cc}\p{Cf}\\/]/gu, "").trim()].slice(0, 120).join("");
    if (!receiptName) receiptName = "Beleg." + REIMBURSEMENT_RECEIPT_TYPES[receiptMimeType];
    return { ok: true, data: { receipt, receiptName, receiptMimeType } };
  }
}

const SIGNATURES = {
  "application/pdf": [0x25, 0x50, 0x44, 0x46, 0x2d],
  "image/jpeg": [0xff, 0xd8, 0xff],
  "image/png": [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
} as const;

export function receiptHasMatchingSignature(bytes: ArrayBuffer, mimeType: ReimbursementReceiptMimeType) {
  const view = new Uint8Array(bytes);
  return SIGNATURES[mimeType].every((byte, index) => byte === view[index]);
}
