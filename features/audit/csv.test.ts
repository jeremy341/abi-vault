import { describe, expect, it } from "vitest";
import { buildAuditCsv } from "./csv";

describe("buildAuditCsv", () => {
  it("quotes cells and neutralizes spreadsheet formulas", () => {
    const csv = buildAuditCsv(
      ["Datum", "Buchung"],
      [
        ["27.11.2026", "=HYPERLINK(\"https://example.test\")"],
        ["28.11.2026", "Beleg; \"Kasse\""],
      ],
    );

    expect(csv).toBe(
      '\uFEFF"Datum";"Buchung"\r\n"27.11.2026";"\'=HYPERLINK(""https://example.test"")"\r\n"28.11.2026";"Beleg; ""Kasse"""',
    );
  });
});
