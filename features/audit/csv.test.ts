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

describe("buildAuditCsv formula guard", () => {
  it("also neutralizes formulas that start after spaces or a line break", () => {
    const csv = buildAuditCsv(["A"], [["  =1+1"], ["\n+cmd"], ["-5,00 €"], ["normal"]]);
    expect(csv).toBe("﻿\"A\"\r\n\"'  =1+1\"\r\n\"'\n+cmd\"\r\n\"'-5,00 €\"\r\n\"normal\"");
  });
});
