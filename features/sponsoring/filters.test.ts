import { describe, expect, it } from "vitest";
import { matchesCompany, ownerOptions } from "./filters";
import type { SponsorCompany } from "./types";

const company = (patch: Partial<SponsorCompany>) => ({
  name: "Testfirma", branch: "", contactName: "", contactEmail: "", contactPhone: "", nextStep: "",
  ownerId: null, ownerName: null, packageName: null, ...patch,
}) as SponsorCompany;

describe("shared company filters", () => {
  it("combines owner and search", () => {
    const mine = company({ ownerId: "me", ownerName: "Alex", branch: "Gastronomie" });
    expect(matchesCompany(mine, { query: "  GASTRO ", owner: "me" }, "me")).toBe(true);
    expect(matchesCompany(mine, { query: "druck", owner: "me" }, "me")).toBe(false);
    expect(matchesCompany(mine, { query: "", owner: "unassigned" }, "me")).toBe(false);
    expect(matchesCompany(mine, { query: "", owner: "person:me" }, "other")).toBe(true);
  });

  it("searches view-specific text when it is given", () => {
    expect(matchesCompany(company({}), { query: "banner", owner: "all" }, "me", ["Entwurf für das Banner"])).toBe(true);
  });

  it("lists other owners once and never repeats the viewer", () => {
    const options = ownerOptions([
      company({ ownerId: "me", ownerName: "Ich selbst" }),
      company({ ownerId: "b", ownerName: "Bo" }),
      company({ ownerId: "b", ownerName: "Bo" }),
    ], "me");
    expect(options.map((item) => item.value)).toEqual(["all", "me", "unassigned", "person:b"]);
  });
});
