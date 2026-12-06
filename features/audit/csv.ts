/* Spreadsheets read a leading sign, tab or line break as the start of a formula, and some skip spaces first. */
const FORMULA_START = /^\s*[=+\-@\t\r\n]/;

function cell(value: string | null | undefined) {
  const safeValue = value && FORMULA_START.test(value) ? `'${value}` : value ?? "";
  return `"${safeValue.replaceAll('"', '""')}"`;
}

/** Builds a German semicolon CSV and prefixes formula-like cells for spreadsheet safety. */
export function buildAuditCsv(
  headers: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<string | null | undefined>>,
) {
  const header = headers.map(cell).join(";");
  const records = rows.map((row) => row.map(cell).join(";"));
  return `﻿${[header, ...records].join("\r\n")}`;
}
