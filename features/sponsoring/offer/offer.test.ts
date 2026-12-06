import { describe, expect, it } from "vitest";
import { buildOfferHtml, escapeHtml, offerBenefitLines, offerSalutation, offerTitle, type OfferModel } from "./offer";

const model = (overrides: Partial<OfferModel> = {}): OfferModel => ({
  day: "2026-12-07",
  company: "Bäckerei Müller",
  contactName: "Frau Müller",
  packageName: "Gold",
  amountMinor: 100_000,
  benefits: "Logo in der Abizeitung\n- Banner am Abiball",
  intro: "wir planen unseren Abschluss.",
  sender: "Mia Beispiel",
  organisation: "",
  reach: "",
  ...overrides,
});

describe("offerBenefitLines", () => {
  it("splits lines and drops typed list markers", () => {
    expect(offerBenefitLines("Logo\n- Banner\n• Wand\n\n  ")).toEqual(["Logo", "Banner", "Wand"]);
  });

  it("keeps a line that merely starts with a hyphenated word", () => {
    expect(offerBenefitLines("E-Mail-Werbung")).toEqual(["E-Mail-Werbung"]);
  });
});

describe("buildOfferHtml", () => {
  it("shows the package, the exact amount and the day on the letter", () => {
    const html = buildOfferHtml(model());
    expect(html).toContain("Gold");
    expect(html).toContain("1.000,00");
    expect(html).toContain("07.12.2026");
    expect(html).toContain("<li>Logo in der Abizeitung</li><li>Banner am Abiball</li>");
    expect(html).toContain("Guten Tag Frau Müller,");
  });

  it("falls back to the neutral salutation without a contact person", () => {
    expect(offerSalutation("  ")).toBe("Sehr geehrte Damen und Herren,");
    expect(buildOfferHtml(model({ contactName: "" }))).toContain("Sehr geehrte Damen und Herren,");
  });

  it("escapes everything a person typed", () => {
    const html = buildOfferHtml(model({ company: "<script>alert(1)</script>", sender: "A & B", intro: "\"x\" <b>y</b>", benefits: "<img src=x onerror=1>", reach: "<i>mail</i>" }));
    expect(html).not.toContain("<script>alert");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<b>y</b>");
    expect(html).not.toContain("<i>mail</i>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("A &amp; B");
  });

  it("leaves out optional blocks that are empty", () => {
    const html = buildOfferHtml(model({ benefits: "", sender: "", reach: "" }));
    expect(html).not.toContain("Das bekommen Sie dafür");
    expect(html).not.toContain("Bei Fragen erreichen Sie uns");
    expect(html).not.toContain('class="name"');
  });

  it("names the document so the saved PDF has a useful file name", () => {
    expect(offerTitle(model())).toBe("Sponsoring-Angebot Gold für Bäckerei Müller");
    expect(buildOfferHtml(model())).toContain("<title>Sponsoring-Angebot Gold für Bäckerei Müller</title>");
  });

  it("forces a light page so a dark app theme never prints dark", () => {
    expect(buildOfferHtml(model())).toContain("color-scheme: light");
  });
});

describe("escapeHtml", () => {
  it("escapes the five special characters", () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });
});
