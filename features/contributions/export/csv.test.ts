import { describe, expect, it } from "vitest";
import { buildContributionCsv } from "./csv";

describe("buildContributionCsv", () => {
  it("exports only the supplied view and protects formula-like names", () => {
    const csv = buildContributionCsv([{
      dueId: "due-1",
      planId: "plan-1",
      planTitle: "ZZF6 Beitrag",
      planDescription: null,
      planAmountMinor: 2_500,
      clerkUserId: "user_zzf6",
      personName: "=HYPERLINK(\"https://example.test\")",
      dueAmountMinor: 2_500,
      dueOn: "2026-12-10",
      waivedReason: null,
      paidAmountMinor: 1_000,
      openAmountMinor: 1_500,
      status: "teilweise",
    }], []);

    expect(csv).toContain('"Person";"Beitragsplan";"Status"');
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain('"ZZF6 Beitrag"');
    expect(csv).toContain('"10.12.2026"');
    expect(csv).not.toContain("Ausgefilterte Person");
  });
});
