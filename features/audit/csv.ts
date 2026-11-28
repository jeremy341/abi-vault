function cell(value: string | null | undefined) {
  const safeValue = value && /^[=+\-@\t\r]/.test(value) ? `'${value}` : value ?? "";
  return `"${safeValue.replaceAll('"', '""')}"`;
}

/** Builds a German semicolon CSV and prefixes formula-like cells for spreadsheet safety. */
export function buildAuditCsv(
  headers: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<string | null | undefined>>,
) {
  const header = headers.map(cell).join(";");
  const records = rows.map((row) => row.map(cell).join(";"));
  return `\uFEFF${[header, ...records].join("\r\n")}`;
}
