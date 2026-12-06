import { describe, expect, it } from "vitest";
import type { SponsorCompany } from "@/features/sponsoring/types";
import { isThanksEntry, templateFor, thanksDue } from "./thanks";

const company = (id: string, name: string, status: SponsorCompany["status"]) => ({ id, name, status }) as SponsorCompany;

describe("isThanksEntry", () => {
  it("recognises the entries the app writes and plain thanks", () => {
    expect(isThanksEntry("Danke gesagt (ohne Abi Vault).")).toBe(true);
    expect(isThanksEntry("Vorlage „Danke für die Unterstützung“ verschickt.")).toBe(true);
    expect(isThanksEntry("  danke-Brief abgegeben")).toBe(true);
  });

  it("does not take other entries for thanks", () => {
    expect(isThanksEntry("Wir haben Danke gesagt")).toBe(false);
    expect(isThanksEntry("Vorlage „Freundlich nachfassen“ verschickt.")).toBe(false);
  });
});

describe("thanksDue", () => {
  const companies = [company("a", "Zeta", "paid"), company("b", "Alpha", "paid"), company("c", "Mitte", "pledged"), company("d", "Nein", "declined"), company("e", "Dank", "paid")];

  it("lists only paid companies that nobody has thanked, sorted by name", () => {
    const due = thanksDue(companies, [{ companyId: "e", summary: "Danke gesagt (ohne Abi Vault)." }, { companyId: "a", summary: "Rechnung geschickt" }]);
    expect(due.map((item) => item.name)).toEqual(["Alpha", "Zeta"]);
  });

  it("is empty when everyone is thanked", () => {
    expect(thanksDue([company("a", "A", "paid")], [{ companyId: "a", summary: "Danke!" }])).toEqual([]);
  });
});

describe("templateFor", () => {
  const templates = [{ name: "Erste Kontaktaufnahme" }, { name: "Freundlich nachfassen" }, { name: "Danke für die Unterstützung" }];
  it("finds the template by its name", () => {
    expect(templateFor(templates, "thanks")?.name).toBe("Danke für die Unterstützung");
    expect(templateFor(templates, "followup")?.name).toBe("Freundlich nachfassen");
  });

  it("returns null when nothing fits", () => {
    expect(templateFor([{ name: "Brief" }], "thanks")).toBeNull();
  });
});
