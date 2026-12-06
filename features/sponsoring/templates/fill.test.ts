import { describe, expect, it } from "vitest";
import { buildMailto, fillTemplate, missingPlaceholders } from "./fill";

describe("fillTemplate", () => {
  it("fills company, contact, package, amount, and sender placeholders", () => {
    expect(fillTemplate("{{firma}} · {{ansprechperson}} · {{anrede}} · {{paket}} · {{betrag}} · {{absender}}", {
      firma: "Bäckerei Müller",
      ansprechperson: "Frau Müller",
      paket: "Gold-Paket",
      pledgedMinor: 123456,
      askedMinor: 98765,
      absender: "Alex Beispiel",
    })).toBe("Bäckerei Müller · Frau Müller · Guten Tag Frau Müller · Gold-Paket · 1.234,56 € · Alex Beispiel");
  });

  it("uses the asked amount when there is no pledge and preserves a zero pledge", () => {
    expect(fillTemplate("{{betrag}}", { pledgedMinor: null, askedMinor: 2500 })).toBe("25,00 €");
    expect(fillTemplate("{{betrag}}", { pledgedMinor: 0, askedMinor: 2500 })).toBe("0,00 €");
    expect(fillTemplate("{{betrag}}", {})).toBe("");
  });

  it("uses a neutral salutation when the contact is missing", () => {
    expect(fillTemplate("{{anrede}}|{{ansprechperson}}", { ansprechperson: "  " })).toBe("Sehr geehrte Damen und Herren|");
  });

  it("replaces repeated placeholders and leaves missing known values empty", () => {
    expect(fillTemplate("{{firma}} / {{firma}} / {{paket}} / {{absender}}", { firma: "Verein" })).toBe("Verein / Verein /  / ");
  });

  it("keeps unknown placeholders and malformed or odd braces visible", () => {
    expect(fillTemplate("{{unbekannt}} {{{firma}}} {{firma} {firma} {{firma}}}", { firma: "Bäckerei" })).toBe("{{unbekannt}} {{{firma}}} {{firma} {firma} {{firma}}}");
  });

  it("returns replacement content literally for safe text rendering by the caller", () => {
    expect(fillTemplate("{{firma}}", { firma: "<img src=x onerror=alert(1)>" })).toBe("<img src=x onerror=alert(1)>");
  });
});

describe("missingPlaceholders", () => {
  it("names each used value that is unknown once, and never the salutation", () => {
    expect(missingPlaceholders("{{anrede}} {{paket}} {{paket}} {{betrag}} {{firma}} {{unbekannt}}", { firma: "Verein" })).toEqual(["Paket", "Betrag"]);
  });

  it("is empty when the text only uses known values", () => {
    expect(missingPlaceholders("{{firma}} {{betrag}}", { firma: "Verein", pledgedMinor: 0 })).toEqual([]);
  });
});

describe("buildMailto", () => {
  it("keeps the address readable and encodes subject and line breaks", () => {
    expect(buildMailto(" a@b.example ", "Hallo & Danke", "Eins\nZwei"))
      .toBe("mailto:a@b.example?subject=Hallo%20%26%20Danke&body=Eins%0D%0AZwei");
  });

  it("does not let an address smuggle in further fields", () => {
    expect(buildMailto("a@b.example?bcc=c@d.example", "", "")).toBe("mailto:a@b.example%3Fbcc%3Dc@d.example?subject=&body=");
  });
});
