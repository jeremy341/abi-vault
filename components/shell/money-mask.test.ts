import { describe, expect, it } from "vitest";
import { formatEuro } from "@/lib/ledger/format";
import { containsMoney } from "./money-mask";

describe("what counts as money", () => {
  it.each([
    formatEuro(220765),
    formatEuro(-5),
    formatEuro(123456789, { sign: "always" }),
    formatEuro(1250, { symbol: false }),
    new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(12),
    new Intl.NumberFormat("de-DE", { style: "currency", currency: "CHF" }).format(12),
    new Intl.NumberFormat("de-DE", { style: "currency", currency: "USD" }).format(12),
    "500 €",
    "1,5k €",
    "€ 40",
    "EUR -4",
    "25 Euro Spende",
    "noch 12,00 € von 100,00 €",
    "Betrag: 12,50",
  ])("hides %s", (text) => expect(containsMoney(text)).toBe(true));

  it.each([
    "05.12.2026",
    "12 Buchungen",
    "45 %",
    "12,50 %",
    "Europa 2026",
    "Beträge in €",
    "Kasse 1",
    "14:30 Uhr",
  ])("leaves %s", (text) => expect(containsMoney(text)).toBe(false));
});
