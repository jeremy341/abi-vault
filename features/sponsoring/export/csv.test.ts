import { describe, expect, it } from "vitest";
import { buildSponsoringCsv, type SponsoringCsvRow } from "./csv";

const row = (overrides: Partial<SponsoringCsvRow> = {}): SponsoringCsvRow => ({
  name: "Musterfirma",
  branch: "Bildung",
  status: "Angeschrieben",
  ownerName: "Mara Müller",
  contactName: "Jörg Schröder",
  contactEmail: "joerg@example.de",
  contactPhone: "+49 30 12345",
  packageName: "Gold",
  askedMinor: 123450,
  pledgedMinor: 98765,
  nextStep: "Angebot senden",
  nextStepOn: "2026-04-03",
  lastContactOn: "2026-03-28",
  notes: "Freut sich auf den Termin",
  ...overrides,
});

describe("buildSponsoringCsv", () => {
  it("uses the German columns, UTF-8 BOM, semicolons, and CRLF records", () => {
    const csv = buildSponsoringCsv([row()]);

    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain("\"Firma\";\"Branche\";\"Stand\";\"Zuständig\";\"Hauptkontakt\";\"E-Mail\";\"Telefon\";\"Paket\";\"Angefragt\";\"Zugesagt\";\"Nächster Schritt\";\"Termin\";\"Letzter Kontakt\";\"Notizen\"");
    expect(csv).toContain("\r\n");
    expect(csv).not.toMatch(/(?<!\r)\n/);
  });

  it("formats euro values and dates for German spreadsheets", () => {
    const csv = buildSponsoringCsv([row()]);

    expect(csv).toContain("\"1.234,50\";\"987,65\"");
    expect(csv).toContain("\"03.04.2026\";\"28.03.2026\"");
  });

  it("neutralizes every supported formula and control prefix", () => {
    const csv = buildSponsoringCsv([row({
      name: "=1+1",
      branch: "+SUM(A1:A2)",
      status: "-2+3",
      ownerName: "@SUM(1)",
      contactName: "\t=1+1",
      contactEmail: "\r=1+1",
    })]);

    expect(csv).toContain("\"'=1+1\"");
    expect(csv).toContain("\"'+SUM(A1:A2)\"");
    expect(csv).toContain("\"'-2+3\"");
    expect(csv).toContain("\"'@SUM(1)\"");
    expect(csv).toContain("\"'\t=1+1\"");
    expect(csv).toContain("\"'\r=1+1\"");
  });

  it("escapes quotes and preserves semicolons and embedded newlines inside cells", () => {
    const csv = buildSponsoringCsv([row({
      contactName: "Müller \"Mimi\"",
      notes: "Erste Zeile; bleibt zusammen\r\nZweite Zeile",
    })]);

    expect(csv).toContain("\"Müller \"\"Mimi\"\"\"");
    expect(csv).toContain("\"Erste Zeile; bleibt zusammen\r\nZweite Zeile\"");
  });

  it("keeps umlauts and writes null amounts and dates as empty cells", () => {
    const csv = buildSponsoringCsv([row({
      name: "Öl & Übersee GmbH",
      branch: "München",
      askedMinor: null,
      pledgedMinor: null,
      nextStepOn: null,
      lastContactOn: null,
    })]);

    expect(csv).toContain("\"Öl & Übersee GmbH\";\"München\"");
    expect(csv).toContain("\"Gold\";\"\";\"\"");
    expect(csv).toContain("\"Angebot senden\";\"\";\"\";");
  });

  it("returns a header row for an empty selection", () => {
    const csv = buildSponsoringCsv([]);

    expect(csv.startsWith("\uFEFF\"Firma\";" )).toBe(true);
    expect(csv.split("\r\n")).toHaveLength(1);
  });
});
