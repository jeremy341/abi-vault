import { describe, expect, it } from "vitest";
import { attentionItems, attentionLabel, setupSteps } from "./attention";
import type { SponsorCompany } from "@/features/sponsoring/types";

const company = (name: string, patch: Partial<SponsorCompany>) => ({
  id: name, name, status: "contacted", nextStep: "", nextStepOn: "", lastContactOn: "2026-12-04", booking: null, ...patch,
}) as SponsorCompany;

describe("attentionItems", () => {
  const today = "2026-12-05";

  it("orders overdue, due, quiet, unplanned and open money", () => {
    const items = attentionItems([
      company("Zusage", { status: "pledged" }),
      company("Ohne Plan", {}),
      company("Still", { status: "replied", lastContactOn: "2026-11-01" }),
      company("Bald", { nextStep: "Anrufen", nextStepOn: "2026-12-07" }),
      company("Zu spät", { nextStep: "Anrufen", nextStepOn: "2026-12-02" }),
      company("Kasse", { status: "paid" }),
    ], today);
    expect(items.map((item) => [item.company.name, item.reason, item.days])).toEqual([
      ["Zu spät", "overdue", 3],
      ["Bald", "due", 2],
      ["Still", "quiet", 34],
      ["Ohne Plan", "unplanned", null],
      ["Kasse", "unbooked", null],
      ["Zusage", "unpaid", null],
    ]);
  });

  it("leaves settled, declined, idle ideas and steps planned further out alone", () => {
    expect(attentionItems([
      company("Gebucht", { status: "paid", booking: { state: "booked", transactionId: "t", amountMinor: "100" } }),
      company("Absage", { status: "declined", nextStepOn: "2026-01-01" }),
      company("Idee", { status: "idea", lastContactOn: null }),
      company("Später", { nextStepOn: "2026-12-20", lastContactOn: "2026-01-01" }),
      company("Frisch", { nextStep: "Auf Antwort warten", lastContactOn: "2026-11-22" }),
    ], today)).toEqual([]);
  });

  it("counts the quiet limit and a company without any contact", () => {
    const items = attentionItems([company("Grenze", { lastContactOn: "2026-11-21" }), company("Nie", { lastContactOn: null })], today);
    expect(items.map((item) => [item.company.name, item.days])).toEqual([["Nie", null], ["Grenze", 14]]);
    expect(attentionLabel(items[0])).toBe("Noch kein Kontakt eingetragen");
  });
});

describe("setupSteps", () => {
  it("keeps the setup order and drops steps that could not be read", () => {
    expect(setupSteps({ hasGoal: false, packageCount: 0, companyCount: 2, templateCount: 0 }).map((step) => [step.key, step.done]))
      .toEqual([["goal", false], ["packages", false], ["company", true], ["template", false]]);
    expect(setupSteps({ hasGoal: null, packageCount: 1, companyCount: 0, templateCount: null }).map((step) => step.key)).toEqual(["packages", "company"]);
  });
});
