/*
 * CSV files that open correctly in a German spreadsheet: UTF-8 with BOM, semicolons, decimal
 * commas, and no cell that a spreadsheet would run as a formula.
 */

export type CsvValue = string | number | null | undefined;

/** "-1234,50": no grouping, so a spreadsheet reads it as a number. */
export function csvAmount(minor: bigint | number | string) {
  const value = BigInt(minor);
  const zero = BigInt(0);
  const hundred = BigInt(100);
  const absolute = value < zero ? -value : value;
  return `${value < zero ? "-" : ""}${absolute / hundred},${String(absolute % hundred).padStart(2, "0")}`;
}

const PLAIN_NUMBER = /^-?\d+(,\d+)?$/;

export function csvCell(value: CsvValue) {
  const text = String(value ?? "");
  /* A leading = + - @ turns a cell into a formula; a negative amount is the one harmless case. */
  const safe = /^[=+\-@\t\r]/.test(text) && !PLAIN_NUMBER.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function buildCsv(rows: ReadonlyArray<ReadonlyArray<CsvValue>>) {
  return `﻿${rows.map((row) => row.map(csvCell).join(";")).join("\r\n")}`;
}

const TYPE_LABELS: Record<string, string> = { income: "Einnahme", expense: "Ausgabe", transfer: "Übertrag" };
const REVIEW_LABELS: Record<string, string> = { pending: "Zu prüfen", approved: "Geprüft", rejected: "Abgelehnt" };
const ORIGIN_LABELS: Record<string, string> = { manual: "Manuell", bank_sync: "Bankübernahme" };

/** Rows of finance_report_export: title, type, signed cents, currency, date, category, origin, provider id. */
export function bookingsCsv(rows: ReadonlyArray<ReadonlyArray<string | null>>) {
  return buildCsv([
    ["Titel", "Art", "Betrag", "Währung", "Gebucht am", "Kategorie", "Herkunft", "Provider-ID"],
    ...rows.map(([title, type, minor, currency, date, category, origin, provider]) => [
      title,
      TYPE_LABELS[type ?? ""] ?? type,
      minor ? csvAmount(minor) : "",
      currency,
      date,
      category,
      ORIGIN_LABELS[origin ?? ""] ?? origin,
      provider,
    ]),
  ]);
}

/** Rows of finance_report_export for receipts: file, review status, booking id, upload time. */
export function receiptsCsv(rows: ReadonlyArray<ReadonlyArray<string | null>>) {
  return buildCsv([
    ["Datei", "Prüfstatus", "Buchungs-ID", "Hochgeladen"],
    ...rows.map(([file, status, booking, uploaded]) => [file, REVIEW_LABELS[status ?? ""] ?? status, booking, uploaded]),
  ]);
}
