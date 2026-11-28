import { buildSponsoringCsv, type SponsoringCsvRow } from "@/features/sponsoring/export/csv";
import type { Kassenbericht } from "./types";

const HEADERS = [
  "Buchung",
  "Art",
  "Gebucht am",
  "Kategorie",
  "Kasse",
  "Gebucht von",
  "Belegstatus",
  "Belegdatei",
  "Betrag (EUR)",
  "Betrag mit Vorzeichen (EUR)",
  "Betrag (Cent)",
  "Quelle",
  "Wertstellung",
  "Buchungs-ID",
] as const;

function headerCell(value: string) {
  return `"${value.replaceAll('"', '""')}"`;
}

function safeMinorNumber(value: string) {
  const amount = Number(BigInt(value));
  return Number.isSafeInteger(amount) ? amount : null;
}

function signedMinor(booking: Kassenbericht["bookings"][number]) {
  const amount = BigInt(booking.amountMinor);
  if (booking.type === "expense") return (-amount).toString();
  if (booking.type === "transfer") return "";
  return amount.toString();
}

function csvRow(booking: Kassenbericht["bookings"][number]): SponsoringCsvRow {
  const signed = signedMinor(booking);
  return {
    name: booking.title,
    branch: booking.type === "income" ? "Einnahme" : booking.type === "expense" ? "Ausgabe" : "Übertrag",
    status: booking.date ?? "",
    ownerName: booking.category,
    contactName: booking.register,
    contactEmail: booking.bookedBy,
    contactPhone: booking.receiptStatus,
    packageName: booking.receiptFiles.join(", "),
    askedMinor: safeMinorNumber(booking.amountMinor),
    pledgedMinor: signed ? safeMinorNumber(signed) : null,
    nextStep: booking.origin,
    nextStepOn: booking.valueDate,
    lastContactOn: booking.createdAt.slice(0, 10) || null,
    notes: booking.id,
  };
}

/** Uses the existing safe, semicolon-delimited sponsoring CSV encoder for the booking rows. */
export function buildKassenberichtCsv(report: Kassenbericht) {
  const encoded = buildSponsoringCsv(report.bookings.map(csvRow));
  const bodyStart = encoded.indexOf("\r\n");
  const header = HEADERS.map(headerCell).join(";");
  return bodyStart < 0 ? `\uFEFF${header}` : `\uFEFF${header}${encoded.slice(bodyStart)}`;
}
