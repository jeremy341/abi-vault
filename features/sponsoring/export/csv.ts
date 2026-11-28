export type SponsoringCsvRow = {
  name: string;
  branch: string;
  status: string;
  ownerName: string | null;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  packageName: string | null;
  askedMinor: number | null;
  pledgedMinor: number | null;
  nextStep: string;
  nextStepOn: string | null;
  lastContactOn: string | null;
  notes: string;
};

const HEADERS = [
  "Firma",
  "Branche",
  "Stand",
  "Zuständig",
  "Hauptkontakt",
  "E-Mail",
  "Telefon",
  "Paket",
  "Angefragt",
  "Zugesagt",
  "Nächster Schritt",
  "Termin",
  "Letzter Kontakt",
  "Notizen",
] as const;

const euroNumber = new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function amount(minor: number | null) {
  return minor === null ? "" : euroNumber.format(minor / 100);
}

function germanDate(value: string | null) {
  if (!value) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(value);
  if (!match) return "";
  return `${match[3]}.${match[2]}.${match[1]}`;
}

function cell(value: string | null) {
  const safeValue = value && /^[=+\-@\t\r]/.test(value) ? `'${value}` : value ?? "";
  return `"${safeValue.replaceAll('"', '""')}"`;
}

function rowCells(row: SponsoringCsvRow) {
  return [
    row.name,
    row.branch,
    row.status,
    row.ownerName,
    row.contactName,
    row.contactEmail,
    row.contactPhone,
    row.packageName,
    amount(row.askedMinor),
    amount(row.pledgedMinor),
    row.nextStep,
    germanDate(row.nextStepOn),
    germanDate(row.lastContactOn),
    row.notes,
  ];
}

/** Builds a UTF-8, semicolon-delimited CSV with spreadsheet formula neutralization. */
export function buildSponsoringCsv(rows: ReadonlyArray<SponsoringCsvRow>) {
  const header = HEADERS.map(cell).join(";");
  const records = rows.map((row) => rowCells(row).map(cell).join(";"));
  return `\uFEFF${[header, ...records].join("\r\n")}`;
}
